import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const D2R = Math.PI / 180;
export const INDOOR_X = -8000;      // ruang rapat berada di x = -9000
const MIN_CLEARANCE = 4;     // jarak minimum kamera dari permukaan tanah
const WALL_MARGIN = 0.15;    // jarak kamera dari bounding box benda padat
const JET_RADIUS = 10;        // bola collision di sekitar badan jet

// ------------------------------------------------------------------
//  COLLISION: kamera tidak boleh menembus tanah, gunung, badan jet, bangunan, orang, meja, atau dinding ruang rapat
// ------------------------------------------------------------------
export class CollisionSolver {
  constructor(world) { this.world = world; this._box = new THREE.Box3(); }

  /**
   * Mengubah `pos` (Vector3, dimodifikasi langsung) bila menabrak sesuatu.
   * anchor : titik yang dilihat kamera (target / jet). Dipakai untuk "line of sight":
   *          bila ada dinding antara anchor dan kamera, kamera ditarik mendekat ke anchor.
   * mode   : 'full' | 'ground' | 'none'
   * return : true bila terjadi tabrakan
   */
  resolve(pos, anchor, mode) {
    if (mode === 'none') return false;
    const ground = this.world.groundY;
    let hit = false;

    // 1) Line of sight: marching dari anchor ke kamera, berhenti sebelum masuk ke tanah
    if (mode === 'full' && anchor) {
      const N = 32;
      let safe = -1;
      for (let i = 1; i <= N; i++) {
        const t = i / N;
        const x = anchor.x + (pos.x - anchor.x) * t;
        const y = anchor.y + (pos.y - anchor.y) * t;
        const z = anchor.z + (pos.z - anchor.z) * t;
        if (y < ground(x, z) + MIN_CLEARANCE) { safe = (i - 1) / N; break; }
      }
      if (safe >= 0) {
        pos.lerpVectors(anchor, pos, Math.max(safe, 0.02));
        hit = true;
      }
    }

    // 2) Tidak boleh di bawah permukaan tanah
    const gy = ground(pos.x, pos.z) + MIN_CLEARANCE;
    if (pos.y < gy) { pos.y = gy; hit = true; }

    // 3) Tidak boleh masuk ke badan jet
    if (mode === 'full') {
      const c = this.world.jet.position;
      const d = pos.distanceTo(c);
      if (d < JET_RADIUS) {
        if (d < 1e-4) pos.y += JET_RADIUS;
        else pos.sub(c).setLength(JET_RADIUS).add(c);
        hit = true;
      }
    }
    return hit;
  }

  /** Bounding box (Box3): di ruang rapat kamera ditahan di dalam kotak ruangan; dari benda padat kamera didorong keluar. */
  resolveBoxes(pos, indoor, time) {
    let hit = false;
    if (indoor && !this.world.ROOM_BOX.containsPoint(pos)) { this.world.ROOM_BOX.clampPoint(pos, pos); hit = true; }
    for (const { box, until = Infinity } of this.world.solids) {
      if (time >= until) continue;
      const b = this._box.copy(box).expandByScalar(WALL_MARGIN);
      if (!b.containsPoint(pos)) continue;
      // keluar lewat sisi terdekat (tidak lewat bawah, karena di sana ada lantai)
      const out = [['x', b.min.x], ['x', b.max.x], ['z', b.min.z], ['z', b.max.z], ['y', b.max.y]];
      const [axis, side] = out.reduce((p, q) => (Math.abs(q[1] - pos[q[0]]) < Math.abs(p[1] - pos[p[0]]) ? q : p));
      pos[axis] = side;
      hit = true;
    }
    return hit;
  }

  /** Collision untuk kamera yang digerakkan pengguna (orbit, fly, free). */
  resolveManual(pos, anchor, time) {
    const indoor = pos.x < INDOOR_X;
    const hit = indoor ? false : this.resolve(pos, anchor, 'full');
    return this.resolveBoxes(pos, indoor, time) || hit;
  }
}

// ------------------------------------------------------------------
//  FLY CAMERA: kamera bebas dengan kontrol yaw, pitch, roll, gerak, dan zoom
//   Mouse : yaw + pitch             Wheel : movement speed (Ctrl + Wheel : zoom)
//   J / L : yaw kiri/kanan          I / K : pitch naik/turun       Q / E : roll
//   W S A D : maju/mundur/geser     R / V : naik/turun             Shift : cepat
// ------------------------------------------------------------------
export class FlyCamera {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.enabled = false;
    this.keys = new Set();
    this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.fov = camera.fov;
    this.speed = 160;
    this.drag = false;

    window.addEventListener('keydown', (e) => { if (this.enabled) this.keys.add(e.code); });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    dom.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      this.drag = true;
      dom.setPointerCapture(e.pointerId);
      if (dom.requestPointerLock) {
        const request = dom.requestPointerLock();
        if (request && typeof request.catch === 'function') {
          request.catch((error) => console.warn('Pointer lock unavailable; use mouse drag to look around.', error));
        }
      }
    });
    dom.addEventListener('pointerup', () => { this.drag = false; });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== dom) this.drag = false;
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.enabled || (!this.drag && document.pointerLockElement !== dom)) return;
      this.yaw -= e.movementX * 0.0035;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0035, -1.5, 1.5);
    });
    dom.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      if (e.deltaY === 0) return;
      if (e.ctrlKey) {                         // Ctrl + scroll = zoom lensa
        this.fov = THREE.MathUtils.clamp(this.fov + Math.sign(e.deltaY) * 3, 8, 100);
        return;
      }
      const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      this.speed = THREE.MathUtils.clamp(this.speed * factor, 1, 2000);
    }, { passive: false });
  }

  enable() {
    const cam = this.camera;
    cam.rotation.order = 'YXZ';
    const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
    this.yaw = e.y; this.pitch = e.x; this.roll = e.z;
    this.fov = cam.fov;
    this.speed = cam.position.x < INDOOR_X ? 3 : 160;          // ruang rapat hanya 11 x 10 m
    this.keys.clear();
    this.enabled = true;
  }
  disable() { this.enabled = false; this.drag = false; this.keys.clear(); }

  update(dt) {
    if (!this.enabled) return;
    const k = this.keys;
    const has = (c) => (k.has(c) ? 1 : 0);

    this.yaw += (has('KeyJ') - has('KeyL')) * 1.0 * dt;     // yaw+ = kiri
    this.pitch = THREE.MathUtils.clamp(this.pitch + (has('KeyI') - has('KeyK')) * 0.9 * dt, -1.5, 1.5);
    this.roll += (has('KeyQ') - has('KeyE')) * 1.2 * dt;     // roll+ = miring kiri

    const cam = this.camera;
    cam.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ');

    const boost = (k.has('ShiftLeft') || k.has('ShiftRight')) ? 4 : 1;
    const step = this.speed * boost * dt;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const forwardInput = has('KeyW') - has('KeyS');
    const strafeInput = has('KeyD') - has('KeyA');
    const inputLength = Math.hypot(forwardInput, strafeInput);
    const moveScale = inputLength > 1 ? 1 / inputLength : 1;
    cam.position.addScaledVector(fwd, forwardInput * step * moveScale);
    cam.position.addScaledVector(right, strafeInput * step * moveScale);
    cam.position.y += (has('KeyR') - has('KeyV')) * step;

    const f = 1 - Math.exp(-10 * dt);
    cam.fov += (this.fov - cam.fov) * f;
    cam.updateProjectionMatrix();
  }
}

// ------------------------------------------------------------------
//  CAMERA RIG: mengatur semua mode kamera
//   directed : kamera dikendalikan Director (shot sinematik)
//   orbit    : OrbitControls mengelilingi jet (mouse drag = orbit, wheel = zoom/dolly)
//   fly      : kamera bebas (yaw/pitch/roll/zoom manual)
//   free     : OrbitControls dengan target diam (untuk merekam pose kamera)
// ------------------------------------------------------------------
const Y_PI = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

function wob(t, f, p) {
  return Math.sin(t * f + p) + 0.5 * Math.sin(t * f * 2.31 + p * 1.7) + 0.25 * Math.sin(t * f * 4.7 + p * 0.3);
}

export class CameraRig {
  constructor({ camera, dom, director, world }) {
    this.camera = camera;
    this.director = director;
    this.world = world;
    this.mode = 'directed';

    this.orbit = new OrbitControls(camera, dom);
    this.orbit.enabled = false;
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.minDistance = 4;
    this.orbit.maxDistance = 4000;
    this.orbit.zoomSpeed = 1.4;
    this.orbit.panSpeed = 1.2;
    this.orbit.autoRotateSpeed = 3.0;

    this.fly = new FlyCamera(camera, dom);
    this.solver = new CollisionSolver(world);

    this.collisionEnabled = true;
    this.collided = false;
    this.shakeEnabled = true;

    this.aspect = 2.39;
    this.focusPoint = new THREE.Vector3();
    this.jetDistance = 100;
    this.lastTargetWorld = new THREE.Vector3();
    this._lastJet = null;
    this._tmp = new THREE.Vector3();
  }

  setMode(m) {
    if (m === this.mode) return;
    const jet = this.world.jet;
    jet.updateMatrixWorld(true);

    this.orbit.enabled = false;
    this.fly.disable();
    this.mode = m;
    this.camera.near = 0.5;
    this.camera.updateProjectionMatrix();

    // radar dan layar HUD bukan tempat di dunia: kamera bebas dimulai di belakang jet
    if (m === 'orbit' || (m === 'fly' && this._offWorld)) {
      const target = jet.position.clone();
      target.y += 1.5;
      const off = new THREE.Vector3(10, 7, -32).applyQuaternion(jet.quaternion);
      this.camera.position.copy(target).add(off);
      this.camera.fov = 38;
      this.camera.updateProjectionMatrix();
      this.orbit.target.copy(target);
      this.camera.lookAt(target);
      if (m === 'fly') { this.fly.enable(); return; }
      this.orbit.enabled = true;
      this._lastJet = null;
      this.orbit.update();
    } else if (m === 'free') {
      this.orbit.target.copy(this.lastTargetWorld);
      this.orbit.enabled = true;
      this.orbit.update();
    } else if (m === 'fly') {
      this.fly.enable();
    } else {
      this.camera.up.set(0, 1, 0);
    }
  }

  nudgeFov(d) {
    if (this.mode === 'directed') return;
    if (this.mode === 'fly') this.fly.fov = THREE.MathUtils.clamp(this.fly.fov + d, 8, 100);
    else {
      this.camera.fov = THREE.MathUtils.clamp(this.camera.fov + d, 8, 100);
      this.camera.updateProjectionMatrix();
    }
  }

  /** Dipanggil tiap frame setelah jet diperbarui. Mengembalikan { aspect, ev }. */
  update(dt, time) {
    const jet = this.world.jet;
    const cam = this.camera;
    const ev = this.director.evaluate(time);

    if (this.mode === 'directed') {
      this._offWorld = !!(ev.shot.diorama || ev.shot.overlay);
      this._applyDirected(ev, time);
      this.aspect = ev.shot.aspect;
    } else if (this.mode === 'orbit') {
      // kamera ikut bergerak bersama jet, sementara user memutar/zoom dengan mouse
      const follow = this.world.flight(time).follow;
      this._lastJet ??= follow.clone();
      const d = this._tmp.copy(follow).sub(this._lastJet);
      cam.position.add(d);
      this.orbit.target.add(d);
      this._lastJet.copy(follow);
      this.orbit.update();
      this.collided = this.collisionEnabled ? this.solver.resolveManual(cam.position, this.orbit.target, time) : false;
      this.lastTargetWorld.copy(this.orbit.target);
    } else if (this.mode === 'fly') {
      this.fly.update(dt);
      this.collided = this.collisionEnabled ? this.solver.resolveManual(cam.position, null, time) : false;
      cam.getWorldDirection(this._tmp);
      this.lastTargetWorld.copy(cam.position).addScaledVector(this._tmp, 60);
    } else if (this.mode === 'free') {
      this.orbit.update();
      this.collided = this.collisionEnabled ? this.solver.resolveManual(cam.position, null, time) : false;
      this.lastTargetWorld.copy(this.orbit.target);
    }

    // titik fokus untuk shadow
    this.jetDistance = cam.position.distanceTo(jet.position);
    if (this.jetDistance < 700) this.focusPoint.copy(jet.position);
    else {
      cam.getWorldDirection(this._tmp);
      this.focusPoint.copy(cam.position).addScaledVector(this._tmp, 350);
    }
    return { aspect: this.aspect, ev };
  }

  _applyDirected(ev, time) {
    const jet = this.world.jet;
    const cam = this.camera;
    const shot = ev.shot;
    const space = shot.space || 'world';
    const frame = space === 'world' ? null : this.world.jetFrame(space, shot, time);   // { matrix, quat }

    const pos = ev.pos.clone();
    const tgt = ev.target.clone();
    if (frame) {
      pos.applyMatrix4(frame.matrix);
      tgt.applyMatrix4(frame.matrix);
    }

    // track [mulai, penuh, geser]: kamera menoleh dari titik awal lalu mengikuti jet
    if (shot.track) {
      const [from, to, off = [0, 0, 0]] = shot.track;
      const w = to > from ? THREE.MathUtils.smoothstep(ev.local, from, to) : 1;
      tgt.lerp(this._tmp.copy(jet.position).add(new THREE.Vector3(...off)), w);
    }

    // at: kamera mengarah ke jet (kamera diam: ke tempat jet pada waktu acuan)
    if (ev.at) tgt.copy(shot.still ? this.world.flight(shot.anchor).pos : jet.position);

    // collision (sebelum orientasi diterapkan)
    const anchor = ev.type === 'euler' ? jet.position : tgt;
    this.collided = this.collisionEnabled ? this.solver.resolve(pos, anchor, shot.collision || 'full') : false;
    cam.position.copy(pos);

    if (ev.type === 'euler') {
      // orientasi langsung dari pitch / yaw / roll
      const base = frame ? frame.quat.clone().multiply(Y_PI) : new THREE.Quaternion();
      const qe = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(ev.rot[0] * D2R, ev.rot[1] * D2R, ev.rot[2] * D2R, 'YXZ')
      );
      cam.quaternion.copy(base.multiply(qe));
      cam.getWorldDirection(this._tmp);
      this.lastTargetWorld.copy(pos).addScaledVector(this._tmp, 60);
    } else {
      cam.up.set(0, 1, 0);
      if (shot.mount && frame) cam.up.applyQuaternion(frame.quat);   // kamera terpasang di jet: horizon yang miring
      cam.lookAt(tgt);
      cam.up.set(0, 1, 0);
      cam.rotateZ(ev.roll * D2R);
      if (ev.at) {
        // geser pandangan (yaw lalu pitch) supaya jet berada di titik layar at = [kiri..kanan, atas..bawah], 0..1
        const half = Math.tan(ev.fov * D2R / 2);
        cam.rotateY(Math.atan((2 * ev.at[0] - 1) * half * cam.aspect));
        cam.rotateX(-Math.atan((1 - 2 * ev.at[1]) * half));
      }
      this.lastTargetWorld.copy(tgt);
    }

    // handheld shake
    const amp = this.shakeEnabled ? (shot.shake || 0) : 0;
    if (amp > 0) {
      cam.rotateX(wob(time, 1.9, 0.0) * amp * 0.004);
      cam.rotateY(wob(time, 1.5, 2.1) * amp * 0.004);
      cam.rotateZ(wob(time, 1.1, 4.3) * amp * 0.003);
    }

    // kamera di dalam kokpit butuh bidang potong yang sangat dekat
    const near = shot.near ?? (shot.mount || ev.type === 'euler' ? 0.06 : 0.5);
    if (Math.abs(cam.fov - ev.fov) > 1e-4 || cam.near !== near) {
      cam.fov = ev.fov;
      cam.near = near;
      cam.updateProjectionMatrix();
    }
  }
}
