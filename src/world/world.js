import * as THREE from 'three';
import { heightAt, floorCenter, colorAt, SIZE } from './terrainMath.js';
import { createAssets } from './assets.js';
import { createExplosion } from '../fx/explosion.js';
import { TARGET } from '../data/layout.js';
import { createDiorama } from './diorama.js';
import { createScenery } from './scenery.js';
import { createDowndraft } from '../fx/downdraft.js';
import { createClouds } from './clouds.js';
import { createCanopyDust } from '../fx/canopyDust.js';
import { createVegetation, groundTexture } from './vegetation.js';

// ===================== PENGATURAN =====================
const SEGMENTS = 360;       // detail mesh terrain
const CHUNKS = 10;          // petak terrain per sisi (untuk culling)
const FLIGHT_ALT = 240;     // tinggi jet di atas dasar ngarai
const JET_SPEED = 140;      // unit/detik
const PATH_Z_START = -3600;
const PATH_Z_END = 3600;
const WATER_Y = 2.2;
// [detik, z, tinggi, roll (derajat), geser samping]
const FLIGHT = [
  [[0,-2650,230,0,0],[10,-2050,200,-35,10],[23,-1300,180,10,0],[35,-560,210,0,0]],
  [[35,-2300,1000,-4,0],[38.5,-1750,1012,6,0],[42,-1200,1000,-3,0]],
  [[42,-2600,190,0,0],[47,-2080,160,10,0],[49,-1850,150,60,8],[51,-1620,150,-70,-8],[53,-1390,152,75,8],[54.2,-1250,156,-60,-5],[55.8,-1060,160,-360,0],[57,-910,155,-285,6],[59,-660,155,-425,-8],[61,-420,165,-335,4],[64,-60,185,-400,0],[66,200,200,-360,0]],
  [[66,700,220,0,0],[70,900,100,0,0],[75,1100,22,3,0],[77,1180,28,0,0],[79,1250,100,0,0],[82,1318,190,35,0],[83,1340,230,0,0],[84.3,1378,295,180,0],[85.1,1402,335,360,0],[87,1460,420,360,0],[89,1540,400,360,0],[91,1620,330,352,0],[92.5,1690,400,370,0],[94,1750,560,540,0],[97,1870,680,540,0],[99.5,1970,590,720,0],[103.5,2110,430,720,0],[107,2250,265,720,0],[107.8,2285,252,720,0],[108.6,2315,268,720,0],[110,2360,335,720,0],[112,2420,440,720,0],[114,2480,540,720,0],[117,2580,650,720,0]],
];
function flightAt(t) {
  const seg = FLIGHT.find((s) => t < s[s.length - 1][0]) || FLIGHT[FLIGHT.length - 1];
  let i = 0;
  while (i < seg.length - 2 && t > seg[i + 1][0]) i++;
  const p0 = seg[Math.max(i - 1, 0)], p1 = seg[i], p2 = seg[i + 1], p3 = seg[Math.min(i + 2, seg.length - 1)];
  const u = THREE.MathUtils.clamp((t - p1[0]) / (p2[0] - p1[0]), 0, 1);
  const v = [1, 2, 3, 4].map((k) => {
    const h = p2[0] - p1[0], m1 = (p2[k] - p0[k]) / Math.max(p2[0] - p0[0], 1e-6) * h, m2 = (p3[k] - p1[k]) / Math.max(p3[0] - p1[0], 1e-6) * h, u2 = u * u, u3 = u2 * u;
    return k === 3 ? p1[k] + (p2[k] - p1[k]) * u2 * (3 - 2 * u)
      : (2*u3-3*u2+1)*p1[k] + (u3-2*u2+u)*m1 + (-2*u3+3*u2)*p2[k] + (u3-u2)*m2;
  });
  const [z, alt, roll, side] = v;
  return { pos: new THREE.Vector3(THREE.MathUtils.lerp(floorCenter(z), TARGET[0], THREE.MathUtils.smoothstep(z, 1000, 1600)) + side, alt, z), roll };
}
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
  geo.computeBoundingSphere();

  // batuan: specular lemah (permukaan kasar), shininess rendah
  const mat = new THREE.MeshPhongMaterial({
    color: 0xffffff, vertexColors: true, flatShading: true, map: groundTexture(SIZE / 90),
    specular: 0x2a1f16, shininess: 6,
  });
  lighting.register(mat);

  // dipecah menjadi petak supaya bagian di luar pandangan (kamera & shadow) tidak digambar
  const group = new THREE.Group();
  const step = SEGMENTS / CHUNKS, row = SEGMENTS + 1, v = new THREE.Vector3();
  for (let cz = 0; cz < CHUNKS; cz++) for (let cx = 0; cx < CHUNKS; cx++) {
    const idx = [], box = new THREE.Box3();
    for (let j = cz * step; j < (cz + 1) * step; j++) for (let i = cx * step; i < (cx + 1) * step; i++) {
      const a = j * row + i, b = a + row;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
      box.expandByPoint(v.fromBufferAttribute(pos, a)).expandByPoint(v.fromBufferAttribute(pos, b + 1));
    }
    const part = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'uv', 'color']) part.setAttribute(n, geo.attributes[n]);
    part.setIndex(idx);
    part.boundingBox = box.expandByScalar(20);
    part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(part, mat);
    mesh.castShadow = true;    // dinding ngarai menjatuhkan bayangan
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { group, geo, mat };
}

// ---------- sungai: pita transparan di dasar ngarai ----------
function buildRiver(lighting) {
  const zs = [];
  for (let z = -SIZE / 2 + 100; z <= 500; z += 80) zs.push(z);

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
  lighting.register(mat, { reflect: 0.25 });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return { mesh, mat };
}

function labelTexture(...lines) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.font = 'bold 50px monospace';
  lines.forEach((l, i) => g.fillText(l, 6, 50 + i * 56));
  return new THREE.CanvasTexture(c);
}

// ---------- dunia ----------
export function createWorld(scene, lighting) {
  const terrain = buildTerrain(lighting);
  const outdoor = new THREE.Group();          // semua yang tidak perlu digambar saat di ruang rapat / HUD
  scene.add(outdoor);
  outdoor.add(terrain.group);
  const solid = terrain.mat;
  const radar = new THREE.MeshLambertMaterial({ color: 0x59646a });
  const vegetation = createVegetation(outdoor, heightAt, floorCenter);
  let radarOn = false;
  const setRadar = (on) => {
    if (on === radarOn) return;
    radarOn = on;
    terrain.group.children.forEach((m) => { m.material = on ? radar : solid; });
    apron.visible = vegetation.visible = scenery.visible = river.mesh.visible = !on;
  };
  const apronGeo = new THREE.PlaneGeometry(16000, 16000, 1, 1).rotateX(-Math.PI / 2);
  apronGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(4).fill([0.70, 0.57, 0.37]).flat(), 3));
  const uv = apronGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 16000 / SIZE, uv.getY(i) * 16000 / SIZE);
  const apron = new THREE.Mesh(apronGeo, solid);
  apron.position.y = -1.5;
  apron.receiveShadow = true;
  outdoor.add(apron);
  const grid = new THREE.Mesh(terrain.geo, new THREE.MeshBasicMaterial({ color: 0x9fb4b0, wireframe: true, transparent: true, opacity: 0.018 }));
  grid.visible = false;
  scene.add(grid);

  const river = buildRiver(lighting);
  outdoor.add(river.mesh);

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

  // lapisan radar (shot peta): ikon jet, jejak, rute putus-putus, kotak
  const route = new THREE.Group();
  route.visible = false;
  const flat = (color, extra = {}) => ({ color, depthTest: false, transparent: true, fog: false, ...extra });
  const seq = (mat) => { const l = new THREE.Line(new THREE.BufferGeometry(), mat); l.frustumCulled = false; l.renderOrder = 6; route.add(l); return l; };
  const trail = seq(new THREE.LineBasicMaterial(flat(0x00d8ff)));
  const ahead = seq(new THREE.LineDashedMaterial(flat(0xffffff, { dashSize: 18, gapSize: 12 })));
  const marker = new THREE.Group();
  const shape = new THREE.Shape([[0, 9], [1.2, 2], [7, -3], [1.5, -2], [3, -7], [0, -5], [-3, -7], [-1.5, -2], [-7, -3], [-1.2, 2]].map((p) => new THREE.Vector2(p[0], p[1])));
  const icon = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial(flat(0x00e5ff, { side: THREE.DoubleSide })));
  const box = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-22, -22], [22, -22], [22, 22], [-22, 22]].map((p) => new THREE.Vector3(p[0], p[1], 0))), new THREE.LineBasicMaterial(flat(0xffffff)));
  icon.renderOrder = box.renderOrder = 7;
  const fin = new THREE.Mesh(icon.geometry.clone().rotateZ(Math.PI / 2), icon.material);   // supaya terlihat dari samping
  fin.renderOrder = 7;
  icon.scale.setScalar(1.8); fin.scale.setScalar(1.8);
  marker.add(icon, fin, box);
  route.add(marker);
  const label = new THREE.Sprite(new THREE.SpriteMaterial(flat(0x00e5ff, { map: labelTexture('F-18', 'SINGLE') })));
  label.scale.set(34, 17, 1); label.position.set(-30, 0, 26); label.renderOrder = 7;
  marker.add(label);
  scene.add(route);
  route.userData.update = (time, camera) => {
    if (!route.visible) return;
    const seg = FLIGHT.find((f) => time < f[f.length - 1][0]) || FLIGHT[FLIGHT.length - 1];
    const span = (from, to) => Array.from({ length: 60 }, (_, i) => flightAt(THREE.MathUtils.clamp(from + (to - from) * i / 59, seg[0][0], seg[seg.length - 1][0] - 0.001)).pos);
    trail.geometry.setFromPoints(span(time - 5, time));
    ahead.geometry.setFromPoints(span(time, time + 6));
    ahead.computeLineDistances();
    const st = stateAt(time);
    marker.position.copy(st.pos);
    marker.quaternion.copy(st.yawQuat);
    const k = camera.position.distanceTo(st.pos) / 320;
    marker.scale.setScalar(k);
  };

  // efek ledakan di titik target
  const explosion = createExplosion(scene, TARGET);
  const diorama = createDiorama(scene);
  const scenery = createScenery(outdoor);
  const canopyDust = createCanopyDust(jet);
  const clouds = createClouds(scene, flightAt, 35, 42);
  const downdraft = createDowndraft(scene, flightAt, heightAt);

  const target = new THREE.Group();
  [80, 62, 44, 26].forEach((r, i) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(r - 7, r, 64), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xd8d0c0 : 0x3a332a, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; target.add(m);
  });
  target.position.set(TARGET[0], TARGET[1] + 0.6, TARGET[2]);
  const missile = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 7, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8e8e8 }));
  const bunker = new THREE.Mesh(new THREE.BoxGeometry(18, 14, 18), new THREE.MeshBasicMaterial({ color: 0x9a3b2a }));
  bunker.position.y = 7; target.add(bunker);
  bunker.add(new THREE.LineSegments(new THREE.EdgesGeometry(bunker.geometry), new THREE.LineBasicMaterial({ color: 0x111111 })));
  missile.add(new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffa030 })));
  missile.children[0].position.z = -4;
  scene.add(target, missile);
  const hit = new THREE.Vector3(...TARGET);
  function updateMissile(time) {
    bunker.visible = time < 113.15 || time > 117;
    const f = (time - 107) / 6.15;               // lepas 1:47, kena 1:53               // lepas 1:51, kena 1:53.15
    missile.visible = f >= 0 && f < 1;
    if (!missile.visible) return;
    missile.position.lerpVectors(flightAt(107).pos.setY(flightAt(107).pos.y - 3), hit, Math.pow(f, 0.65));      // cepat di awal, jadi tidak tersusul jet
    missile.lookAt(hit);
  }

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

  function stateAt(time) {
    const t = Math.max(0, time);
    const now = flightAt(t);
    const next = flightAt(t + 0.08).pos;
    if (next.distanceToSquared(now.pos) < 0.01 || next.distanceTo(now.pos) > 60) next.copy(now.pos).multiplyScalar(2).sub(flightAt(t - 0.08).pos);
    _obj.position.copy(now.pos);
    _obj.up.set(0, 1, 0);
    const aim = THREE.MathUtils.smoothstep(t, 99.8, 101) * (1 - THREE.MathUtils.smoothstep(t, 107.0, 107.7));
    if (aim > 0) {
      const toTarget = new THREE.Vector3(...TARGET).sub(now.pos).setLength(next.distanceTo(now.pos)).add(now.pos);
      next.lerp(toTarget, aim);
    }
    _obj.lookAt(next);
    _f.set(0, 0, 1).applyQuaternion(_obj.quaternion);
    const yawQuat = new THREE.Quaternion().setFromAxisAngle(Y, Math.atan2(_f.x, _f.z));
    _obj.rotateZ(now.roll * Math.PI / 180);
    return { pos: now.pos, quat: _obj.quaternion.clone(), yawQuat, roll: now.roll, pitch: Math.asin(THREE.MathUtils.clamp(_f.y, -1, 1)) };
  }

  // ---------- kendali rig jet ----------
  let jetRig = null;
  const helpers = [];                                // SkeletonHelper jet, pilot, selang, dan peserta briefing
  const controls = { auto: true, skeleton: false, roll: 0, pitch: 0, yaw: 0, flaps: 0, brake: 0, steer: 0, spin: 0, gear: 0 };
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
    helpers.forEach((h) => { h.visible = controls.skeleton; });
  }

  function updateJet(time, shot) {
    const st = stateAt(time, shot);
    jet.position.copy(st.pos);
    jet.quaternion.copy(st.quat);
    updateRig(time, shot);
    updateMissile(time);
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
  const transparents = [jetParts.canopy, river.mesh, explosion.object, clouds.object, canopyDust.object, vegetation];   // semak ikut disembunyikan: terlalu kecil untuk peta DOF
  const assets = createAssets(scene, { jet }, transparents);
  const ready = Promise.allSettled([
    assets.loadJet(jet, jetParts.group).then(({ rig }) => {
      if (!rig) return;
      jetRig = rig;
      jetParts.canopyPivot.visible = false;          // kanopi placeholder diganti kanopi asli
      scene.add(rig.helper);
      transparents.push(rig.helper);                 // tidak ikut pass depth DOF
      helpers.push(rig.helper);
    }).catch((e) => { console.error('[assets] jet/pilot gagal dimuat, memakai placeholder:', e); }),
    assets.loadRoom().catch((e) => { console.error('[assets] ruang rapat gagal dimuat:', e); }),
  ]).then((r) => {
    for (const root of assets.skeletons.filter(Boolean)) {
      const h = new THREE.SkeletonHelper(root);
      h.visible = false; h.material.depthTest = false;
      scene.add(h); helpers.push(h); transparents.push(h);
    }
    return r;
  });

  /** Gambar hanya lokasi yang sedang disorot kamera. */
  function setLocation(indoor, diorama) {
    jet.visible = !indoor && !diorama;
    outdoor.visible = jet.visible && !clouds.object.visible;     // lapisan awan menutup daratan
    if (assets.room) assets.room.visible = indoor;
  }

  return {
    jet,
    updateJet,
    updateCanopy,
    controls,
    setCanopyOpen,
    toggleCanopy,
    get canopyOpen() { return canopyOpen; },
    jetFrame,
    terrain: terrain.group,
    clouds,
    vegetation,
    canopyDust,
    setLocation,
    path,
    route,
    grid,
    setRadar,
    explosion,
    flight: stateAt,
    diorama,
    downdraft,
    groundY: heightAt,
    assets,
    ready,
    // objek transparan (disembunyikan saat pass depth DOF)
    transparents,
    materials: { canopy: jetParts.canopyMat, water: river.mat },
  };
}
