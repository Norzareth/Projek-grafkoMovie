import * as THREE from 'three';
import { heightAt, floorCenter, colorAt, SIZE } from './terrainMath.js';
import { createAssets } from './assets.js';
import { createExplosion } from '../fx/explosion.js';
import { TARGET } from '../data/layout.js';

// ===================== PENGATURAN =====================
const SEGMENTS = 360;       // detail mesh terrain
const FLIGHT_ALT = 240;     // tinggi jet di atas dasar ngarai
const JET_SPEED = 140;      // unit/detik
const PATH_Z_START = -3600;
const PATH_Z_END = 3600;
const WATER_Y = 2.2;
const WATER_HALF_WIDTH = 24;
// =======================================================

// ---------- jet placeholder (hidung = +Z) ----------
//  Material Phong: ada komponen ambient, diffuse, DAN specular (highlight mengkilap).
function buildJet(lighting) {
  const g = new THREE.Group();

  const bodyMat = new THREE.MeshPhongMaterial({ color: 0x6f7780, specular: 0xffffff, shininess: 90, flatShading: true });
  lighting.register(bodyMat, { reflect: 0.3 });

  // TRANSPARANSI: kaca kanopi
  const canopyMat = new THREE.MeshPhongMaterial({
    color: 0x1d3550, specular: 0xffffff, shininess: 160,
    transparent: true, opacity: 0.4, depthWrite: false,
  });
  lighting.register(canopyMat, { reflect: 0.6 });

  const add = (mesh, { cast = true } = {}) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 10, 8), bodyMat);
  body.rotateX(Math.PI / 2);
  add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.2, 8), bodyMat);
  nose.rotateX(Math.PI / 2);
  nose.position.z = 6.6;
  add(nose);

  const canopyPivot = new THREE.Group();
  canopyPivot.position.set(0, 0.2, -0.8);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 10), canopyMat);
  canopy.scale.set(0.9, 0.8, 2.2);
  canopy.position.set(0, 0.65, 3.0);
  canopy.renderOrder = 2;
  canopy.castShadow = false;
  canopy.receiveShadow = true;
  canopyPivot.add(canopy);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(12, 0.15, 4), bodyMat);
  wing.position.z = -1;
  add(wing);

  const stab = new THREE.Mesh(new THREE.BoxGeometry(5, 0.12, 1.8), bodyMat);
  stab.position.set(0, 0, -4.6);
  add(stab);

  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.6, 2), bodyMat);
    fin.position.set(side * 1.1, 1.4, -4.4);
    fin.rotation.z = -side * 0.25;
    add(fin);
  }
  return { group: g, canopyPivot, canopy, canopyMat };
}

// ---------- terrain Grand Canyon (procedural) ----------
function buildTerrain(lighting) {
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGMENTS, SEGMENTS);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();

  const nrm = geo.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = colorAt(pos.getY(i), nrm.getY(i), pos.getX(i), pos.getZ(i));
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

  // batuan: specular lemah (permukaan kasar), shininess rendah
  const mat = new THREE.MeshPhongMaterial({
    color: 0xffffff, vertexColors: true, flatShading: true,
    specular: 0x2a1f16, shininess: 6,
  });
  lighting.register(mat);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;      // dinding ngarai menjatuhkan bayangan
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- sungai: pita transparan di dasar ngarai ----------
function buildRiver(lighting) {
  const zs = [];
  for (let z = -SIZE / 2 + 100; z <= SIZE / 2 - 100; z += 80) zs.push(z);

  const positions = [];
  const uvs = [];
  const normals = [];
  zs.forEach((z, i) => {
    const cx = floorCenter(z);
    positions.push(cx - WATER_HALF_WIDTH, WATER_Y, z, cx + WATER_HALF_WIDTH, WATER_Y, z);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, i * 0.2, 1, i * 0.2);
  });
  const indices = [];
  for (let i = 0; i < zs.length - 1; i++) {
    const l0 = i * 2, r0 = i * 2 + 1, l1 = (i + 1) * 2, r1 = (i + 1) * 2 + 1;
    indices.push(l0, l1, r0, r0, l1, r1);       // normal menghadap +Y
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  // TRANSPARANSI + SPECULAR + pantulan langit
  const mat = new THREE.MeshPhongMaterial({
    color: 0x3b5c52, specular: 0xffffff, shininess: 200,
    transparent: true, opacity: 0.7, depthWrite: false,
  });
  lighting.register(mat, { reflect: 0.6 });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return { mesh, mat };
}

// ---------- dunia ----------
export function createWorld(scene, lighting) {
  const terrain = buildTerrain(lighting);
  scene.add(terrain);

  const river = buildRiver(lighting);
  scene.add(river.mesh);

  // jet placeholder (dipakai sampai model asli selesai dimuat, atau bila gagal dimuat)
  const jetParts = buildJet(lighting);
  const jet = new THREE.Group();
  jet.add(jetParts.group);
  jet.add(jetParts.canopyPivot);
  scene.add(jet);
  lighting.addJetLights(jet);

  // jalur jet mengikuti dasar ngarai
  const pts = [];
  for (let z = PATH_Z_START; z <= PATH_Z_END; z += 200) {
    const x = floorCenter(z) + Math.sin(z * 0.004) * 20;
    pts.push(new THREE.Vector3(x, heightAt(x, z) + FLIGHT_ALT, z));
  }
  const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const pathLength = path.getLength();

  // garis rute (hanya tampil pada shot peta/tactical)
  const route = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(path.getSpacedPoints(400)),
    new THREE.LineBasicMaterial({ color: 0x35e0ff, depthTest: false, transparent: true, opacity: 0.95 })
  );
  route.renderOrder = 5;
  route.visible = false;
  route.frustumCulled = false;
  scene.add(route);

  // efek ledakan di titik target
  const explosion = createExplosion(scene, TARGET);

  // ---------- gerak jet: fungsi murni dari waktu (aman untuk scrub) ----------
  // Tiap shot memulai jet di posisi jalur berbeda supaya tidak pernah "loop" di tengah shot.
  const adv = JET_SPEED / pathLength;
  const _obj = new THREE.Object3D();
  const _p = new THREE.Vector3();
  const _q = new THREE.Vector3();
  const _f = new THREE.Vector3();
  const _m = new THREE.Matrix4();
  const ONE = new THREE.Vector3(1, 1, 1);
  const Y = new THREE.Vector3(0, 1, 0);

  function stateAt(time, shot) {
    const start = shot ? shot.start : 0;
    const dur = shot ? shot.duration : 0;
    let u0 = shot && shot.jetU != null ? shot.jetU : (start * adv) % 1;
    if (u0 + dur * adv > 0.985) u0 = 0.02;
    const u = Math.min(0.995, Math.max(0, u0 + (time - start) * adv));
    path.getPointAt(u, _p);
    path.getPointAt(Math.min(u + 0.003, 1), _q);
    _obj.position.copy(_p);
    _obj.up.set(0, 1, 0);
    _obj.lookAt(_q);                                   // +Z menghadap arah terbang
    _f.set(0, 0, 1).applyQuaternion(_obj.quaternion);
    const yawQuat = new THREE.Quaternion().setFromAxisAngle(Y, Math.atan2(_f.x, _f.z));
    _obj.rotateZ(Math.sin(time * 0.7) * 0.35);         // banking pelan
    return { pos: _p.clone(), quat: _obj.quaternion.clone(), yawQuat };
  }

  // ---------- kendali rig jet ----------
  let jetRig = null;
  const controls = { auto: true, skeleton: false, roll: 0, pitch: 0, yaw: 0, flaps: 0, brake: 0, steer: 0, spin: 0, gear: 1 };
  const _dq = new THREE.Quaternion();
  function updateRig(time, shot) {
    if (!jetRig) return;
    let { roll, pitch, yaw } = controls;
    if (controls.auto) {
      // kecepatan sudut jet (sumbu lokal) -> defleksi kemudi, tetap aman untuk scrub
      const h = 0.05;
      _dq.copy(stateAt(time - h, shot).quat).invert().multiply(stateAt(time + h, shot).quat);
      const k = (_dq.w < 0 ? -2 : 2) / (2 * h);
      roll = _dq.z * k * 3;
      pitch = -_dq.x * k * 4;
      yaw = _dq.y * k * 3;
    }
    jetRig.setGear(controls.gear);
    jetRig.pose({ ...controls, roll, pitch, yaw, spin: controls.spin * time });
    jetRig.helper.visible = controls.skeleton;
  }

  function updateJet(time, shot) {
    const st = stateAt(time, shot);
    jet.position.copy(st.pos);
    jet.quaternion.copy(st.quat);
    updateRig(time, shot);
    jet.updateMatrixWorld(true);
  }

  let canopyOpen = false;
  let canopyAmount = 0;
  function setCanopyOpen(open) {
    canopyOpen = false;
  }
  function toggleCanopy() {
    canopyOpen = false;
    return false;
  }
  function updateCanopy(dt) {
    canopyOpen = false;
    canopyAmount = THREE.MathUtils.damp(canopyAmount, 0, 5, dt);
    jetParts.canopyPivot.rotation.x = 0;
    jetParts.canopyPivot.position.y = 0.2;
    jetRig?.setCanopy(0);
    jetParts.canopyMat.opacity = 0.72;
  }

  /** Bingkai acuan kamera untuk shot dengan space 'jet' | 'jetyaw' | 'jetstart'. */
  function jetFrame(space, shot, time) {
    if (space === 'jet') return { matrix: jet.matrixWorld, quat: jet.quaternion };
    const st = stateAt(space === 'jetstart' ? shot.start : time, shot);
    _m.compose(st.pos, st.yawQuat, ONE);
    return { matrix: _m.clone(), quat: st.yawQuat };
  }

  // ---------- aset eksternal (dimuat asinkron) ----------
  const transparents = [jetParts.canopy, river.mesh, explosion.object];
  const assets = createAssets(scene, { jet }, transparents);
  const ready = Promise.allSettled([
    assets.loadJet(jet, jetParts.group).then(({ rig }) => {
      if (!rig) return;
      jetRig = rig;
      jetParts.canopyPivot.visible = false;          // kanopi placeholder diganti kanopi asli
      scene.add(rig.helper);
      transparents.push(rig.helper);                 // tidak ikut pass depth DOF
    }).catch((e) => { console.error('[assets] jet/pilot gagal dimuat, memakai placeholder:', e); }),
    assets.loadRoom().catch((e) => { console.error('[assets] ruang rapat gagal dimuat:', e); }),
  ]);

  return {
    jet,
    updateJet,
    updateCanopy,
    controls,
    setCanopyOpen,
    toggleCanopy,
    get canopyOpen() { return canopyOpen; },
    jetFrame,
    terrain,
    path,
    route,
    explosion,
    groundY: heightAt,
    assets,
    ready,
    // objek transparan (disembunyikan saat pass depth DOF)
    transparents,
    materials: { canopy: jetParts.canopyMat, water: river.mat },
  };
}
