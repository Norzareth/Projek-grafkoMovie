// Skeleton (rig) untuk jet.glb: kanopi, permukaan kendali, dan 3 roda.
// jet.glb tidak punya bone, jadi bagian yang bergerak dipisahkan saat runtime lalu ditempel ke THREE.Bone.
// Semua koordinat di bawah memakai ruang lokal mesh: hidung -Z, atas +Y, KIRI pesawat = -X.
import * as THREE from 'three';

const D2R = Math.PI / 180;
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
export const CANOPY_CLOSED = -20 * D2R;   // model aslinya dalam posisi kanopi TERBUKA

/** Pecah mesh menjadi "pulau" segitiga yang saling tersambung (vertex seposisi dianggap satu). */
export function islands(mesh) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const idx = g.index ? Array.from(g.index.array) : [...Array(pos.count).keys()];
  const ids = new Map();
  const weld = [];
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!ids.has(k)) ids.set(k, ids.size);
    weld.push(ids.get(k));
  }
  const parent = [...Array(ids.size).keys()];
  const find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  for (let t = 0; t < idx.length; t += 3) {
    const a = find(weld[idx[t]]);
    parent[find(weld[idx[t + 1]])] = a;
    parent[find(weld[idx[t + 2]])] = a;
  }
  const map = new Map();
  const v = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    const r = find(weld[idx[t]]);
    if (!map.has(r)) map.set(r, { indices: [], box: new THREE.Box3() });
    const s = map.get(r);
    for (let k = 0; k < 3; k++) {
      s.indices.push(idx[t + k]);
      s.box.expandByPoint(v.fromBufferAttribute(pos, idx[t + k]));
    }
  }
  return [...map.values()];
}

export function subMesh(src, indices, name) {
  const g = src.geometry.clone();
  g.setIndex(indices);
  const out = g.toNonIndexed();
  g.dispose();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  const m = new THREE.Mesh(out, src.material);
  m.name = name;
  return m;
}

// ---------- aturan pemilihan bagian ----------
const inBox = (b, min, max) =>
  b.min.x >= min[0] && b.min.y >= min[1] && b.min.z >= min[2] &&
  b.max.x <= max[0] && b.max.y <= max[1] && b.max.z <= max[2];
const sill = (z) => 1.75 - (z + 7.25) * (0.6 / 3.03);      // tepi bawah kanopi (terbuka)
const isCanopy = (b) =>
  inBox(b, [-0.56, 1.0, -7.35], [0.56, 2.45, -4.15]) && b.min.y >= sill((b.min.z + b.max.z) / 2) - 0.45 &&
  b.max.y >= sill((b.min.z + b.max.z) / 2);
const all = () => true;

const PARTS = [
  { bone: 'canopy', mats: ['012_', '074_', 'Material.001', '072_', '073_'], pick: isCanopy },
  { bone: 'aileron_R', mats: ['064_'], pick: all },
  { bone: 'aileron_L', mats: ['062_'], pick: all },
  { bone: 'stabilator_R', mats: ['060_'], pick: all },
  { bone: 'stabilator_L', mats: ['058_'], pick: all },
  { bone: 'flap_R', mats: ['054_'], pick: (b) => b.min.x > 0 },
  { bone: 'flap_L', mats: ['054_'], pick: (b) => b.max.x < 0 },
  { bone: 'rudder_L', mats: ['051_'], pick: all },
  { bone: 'rudder_R', mats: ['050_'], pick: all },
  { bone: 'airbrake', mats: ['048_'], pick: (b) => b.max.x - b.min.x > 0.8 },
  { bone: 'noseWheel', mats: ['012_'], pick: (b) => inBox(b, [-0.13, -2.08, -6.82], [0.1, -1.53, -6.27]) },
  { bone: 'wheel_L', mats: ['012_'], pick: (b) => inBox(b, [-1.74, -2.19, 0.1], [-1.27, -1.26, 1.03]) },
  { bone: 'wheel_R', mats: ['012_'], pick: (b) => inBox(b, [1.17, -2.2, 0.12], [1.58, -1.28, 1.05]) },
];

/** Garis engsel dari bentuk bagian: titik terdepan (z min) pada kedua ujung bentang. */
function hingeLine(points, span) {
  const vals = points.map((p) => p[span]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const tol = (hi - lo) * 0.08;
  const front = (end) => points
    .filter((p) => Math.abs(p[span] - end) <= tol)
    .reduce((a, b) => (b.z < a.z ? b : a));
  return [front(lo), front(hi)];
}

function jointFor(name, points) {
  const box = new THREE.Box3().setFromPoints(points);
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const along = (pivot, axis, len) => ({ pivot, axis, tip: axis.clone().multiplyScalar(len) });
  if (name === 'canopy') return { pivot: new THREE.Vector3(0, 1.15, -4.22), axis: X, tip: new THREE.Vector3(0, 0.6, -3.03) };
  if (name.startsWith('wheel') || name === 'noseWheel') return along(c, X, size.x);
  if (name.startsWith('stabilator')) return along(c, X, size.x / 2);
  if (name === 'airbrake') return along(new THREE.Vector3(c.x, box.max.y, box.min.z), X, size.x / 2);
  const [a, b] = hingeLine(points, name.startsWith('rudder') ? 'y' : 'x');
  const axis = b.clone().sub(a);
  const len = axis.length();
  axis.normalize();
  return along(a.clone().add(b).multiplyScalar(0.5), axis, len / 2);
}

export function createJetRig(model, animations = []) {
  const meshes = [];
  model.traverse((o) => { if (o.isMesh) meshes.push(o); });
  if (!meshes.length) return null;
  const space = meshes[0].parent;                     // node "F15E"

  const nativeRoot = model.getObjectByName('jet_root');
  const nativeBones = {};
  model.traverse((o) => {
    if (o.isBone) nativeBones[o.name] = o;
  });
  const hasNativeRig = Boolean(nativeRoot || Object.keys(nativeBones).length);
  const root = hasNativeRig ? nativeRoot : new THREE.Bone();
  if (!hasNativeRig) {
    root.name = 'jet_root';
    space.add(root);
  }

  const found = Object.fromEntries(PARTS.map((p) => [p.bone, []]));
  for (const mesh of meshes) {
    if (hasNativeRig && mesh.isSkinnedMesh) continue;
    const rules = PARTS.filter((p) => p.mats.some((m) => mesh.material.name.includes(m)));
    if (!rules.length) continue;
    const rest = [];
    let moved = false;
    const take = new Map();
    for (const isl of islands(mesh)) {
      const rule = rules.find((r) => r.pick(isl.box));
      if (!rule) { rest.push(...isl.indices); continue; }
      moved = true;
      if (!take.has(rule.bone)) take.set(rule.bone, []);
      take.get(rule.bone).push(...isl.indices);
    }
    if (!moved) continue;
    for (const [bone, indices] of take) found[bone].push(subMesh(mesh, indices, `${bone}_${found[bone].length}`));
    if (rest.length) mesh.parent.add(subMesh(mesh, rest, mesh.name));
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }

  const joints = {};
  if (hasNativeRig) {
    for (const name of ['canopy', 'canopy_strut', 'nose_gear', 'nose_wheel', 'main_gear_L', 'main_wheel_L', 'main_gear_R', 'main_wheel_R']) {
      if (nativeBones[name]) joints[name] = { bone: nativeBones[name], axis: name.includes('wheel') ? X.clone() : Y.clone() };
    }
  }
  for (const [name, parts] of Object.entries(found)) {
    if (!parts.length) { console.warn('[jetRig] bagian tidak ditemukan:', name); continue; }
    const points = [];
    for (const m of parts) {
      const a = m.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(a, i));
    }
    const { pivot, axis, tip } = jointFor(name, points);
    const bone = new THREE.Bone();
    bone.name = name;
    let origin = new THREE.Vector3();                  // posisi induk bone di ruang mesh
    let parent = root;
    if (name === 'noseWheel') {                        // hierarki: root -> noseSteer -> noseWheel
      const steer = new THREE.Bone();
      steer.name = 'noseSteer';
      origin = pivot.clone().add(new THREE.Vector3(0, 0.75, 0));
      steer.position.copy(origin);
      root.add(steer);
      parent = steer;
      joints.noseSteer = { bone: steer, axis: Y.clone() };
    }
    bone.position.copy(pivot).sub(origin);
    parent.add(bone);
    const end = new THREE.Bone();                      // hanya agar garis engsel terlihat di SkeletonHelper
    end.name = `${name}_tip`;
    end.position.copy(tip);
    bone.add(end);
    for (const m of parts) { m.position.copy(pivot).negate(); bone.add(m); }
    joints[name] = { bone, axis: axis.clone() };
  }

  const helper = new THREE.SkeletonHelper(root);
  helper.visible = false;

  const rotate = (name, angle) => joints[name]?.bone.quaternion.setFromAxisAngle(joints[name].axis, angle);
  const clamp = (v) => THREE.MathUtils.clamp(v, -1, 1);
  const canopyClip = animations.find((clip) => clip.name === 'CanopyClose');
  const gearClip = animations.find((clip) => clip.name === 'GearRetract');
  const canopyMixer = canopyClip ? new THREE.AnimationMixer(root) : null;
  const gearMixer = gearClip ? new THREE.AnimationMixer(root) : null;
  if (canopyMixer) canopyMixer.clipAction(canopyClip).play();
  if (gearMixer) gearMixer.clipAction(gearClip).play();

  const gearBases = new Map();
  for (const name of ['nose_gear', 'nose_wheel', 'main_gear_L', 'main_wheel_L', 'main_gear_R', 'main_wheel_R']) {
    if (joints[name]) gearBases.set(name, joints[name].bone.quaternion.clone());
  }

  function setNativeGear(down) {
    if (!gearMixer || !gearClip) return;
    gearMixer.setTime(Math.min(gearClip.duration * (1 - THREE.MathUtils.clamp(down, 0, 1)), gearClip.duration - 1e-3));
    for (const [name, joint] of Object.entries(joints)) {
      if (gearBases.has(name)) gearBases.set(name, joint.bone.quaternion.clone());
    }
  }

  return {
    root, joints, helper,
    /** amount: 1 = terbuka, 0 = tertutup */
    setCanopy(amount) {
      amount = THREE.MathUtils.clamp(amount, 0, 1);
      if (joints.canopy) {
        const closedAngle = THREE.MathUtils.lerp(0, -20.5 * D2R, 1 - amount);
        joints.canopy.bone.quaternion.setFromAxisAngle(X, closedAngle);
      }
      if (joints.canopy_strut) {
        joints.canopy_strut.bone.scale.setScalar(amount > 0.5 ? THREE.MathUtils.lerp(0.001, 1, (amount - 0.5) * 2) : 0.001);
      }
      if (root) root.updateMatrixWorld(true);
    },
    /** down: 1 = gear turun, 0 = gear ditarik */
    setGear(down) { setNativeGear(down); },
    /**
     * roll/pitch/yaw : -1..1 (positif = guling kanan, hidung naik, belok kiri)
     * flaps, brake   : 0..1 ; steer : -1..1 ; spin : radian putaran roda
     */
    pose({ roll = 0, pitch = 0, yaw = 0, flaps = 0, brake = 0, steer = 0, spin = 0 }) {
      const r = clamp(roll), p = clamp(pitch), y = clamp(yaw);
      // sudut positif: tepi belakang turun (aileron/flap/stabilator) atau ke kanan (rudder)
      rotate('aileron_L', r * 20 * D2R);
      rotate('aileron_R', -r * 20 * D2R);
      rotate('stabilator_L', -p * 15 * D2R);
      rotate('stabilator_R', -p * 15 * D2R);
      rotate('rudder_L', -y * 25 * D2R);
      rotate('rudder_R', -y * 25 * D2R);
      rotate('flap_L', flaps * 30 * D2R);
      rotate('flap_R', flaps * 30 * D2R);
      rotate('airbrake', -brake * 40 * D2R);
      rotate('noseSteer', steer * 30 * D2R);
      rotate('noseWheel', -spin);
      rotate('wheel_L', -spin);
      rotate('wheel_R', -spin);
      if (joints.nose_gear) {
        const joint = joints.nose_gear.bone;
        joint.quaternion.copy(gearBases.get('nose_gear') || joint.quaternion);
        joint.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Y, steer * 30 * D2R));
      }
      for (const [name, angle] of [
        ['nose_wheel', -spin],
        ['main_wheel_L', -spin],
        ['main_wheel_R', -spin],
      ]) {
        if (!joints[name]) continue;
        joints[name].bone.quaternion.copy(gearBases.get(name) || joints[name].bone.quaternion);
        joints[name].bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(X, angle));
      }
    },
  };
}
