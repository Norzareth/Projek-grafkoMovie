import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ROOM_OFFSET, PEOPLE, SEAT_HEIGHT } from '../data/layout.js';

const D2R = Math.PI / 180;
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const url = (f) => `${BASE}models/${f}`;

// ===================== PENGATURAN =====================
const ASSET_BRIGHTNESS = 0.6;   // pengali warna material PBR (jet, pilot, orang). Bisa diubah lewat panel.
const ROOM_BRIGHTNESS = 1.6;    // pengali warna tekstur ruangan (cahaya sudah baked)

// Jet (model asli: hidung -Z, panjang 1902 unit ~ 16.9 m, sumbu tengah x=-318)
const JET = { scale: 0.00889, center: [-318, 297.5, -4694] };
// Kursi pilot dalam koordinat jet (meter, hidung +Z): hasil perhitungan dari posisi HUD & dasbor model
const SEAT = new THREE.Vector3(0, -0.111, 4.07);

// Pose duduk pilot (derajat, Euler XYZ lokal, dikalikan ke rotasi bone saat rest). Hasil solver FK.
const PILOT_POSE = {
  LeftArm: [62.6, 0, 20.5], LeftForeArm: [0, 0, 30.4],
  RightArm: [116.1, 0, -43.2], RightForeArm: [0, 0, 0],
  LeftUpLeg: [90, 0, 0], RightUpLeg: [90, 0, 0],
  LeftLeg: [-90, 0, 0], RightLeg: [-90, 0, 0],
};
// ======================================================

const loader = new GLTFLoader();
const load = (f) => loader.loadAsync(url(f));

export function createAssets(scene, world, transparents) {
  const litMats = [];     // { m, base }  material PBR yang kecerahannya diatur
  const roomMats = [];    // { m, base }
  const glassMats = [];   // { m, base }  material transparan pada jet
  let brightness = ASSET_BRIGHTNESS;
  let roomBrightness = ROOM_BRIGHTNESS;

  const applyLit = () => litMats.forEach(({ m, base }) => m.color.copy(base).multiplyScalar(brightness));
  const applyRoom = () => roomMats.forEach(({ m, base }) => m.color.copy(base).multiplyScalar(roomBrightness));

  /** Atur bayangan, kecerahan, dan material transparan pada sebuah model. */
  function tune(root) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.isSkinnedMesh) o.frustumCulled = false;
      const arr = Array.isArray(o.material) ? o.material : [o.material];
      arr.forEach((m) => {
        if (!m || m.userData.tuned) return;
        m.userData.tuned = true;
        if (m.transparent) {            // kaca kanopi & HUD jet
          glassMats.push({ m, base: m.opacity });
          m.depthWrite = false;
          o.castShadow = false;
          o.renderOrder = 2;
          transparents.push(o);
        }
        if (m.emissive && m.emissive.getHex() !== 0) m.emissiveIntensity *= 0.5;   // HUD hijau jangan menyilaukan
        if (m.color) litMats.push({ m, base: m.color.clone() });
      });
    });
    applyLit();
  }

  function findBones(root) {
    const bones = {};
    root.traverse((o) => {
      if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '').replace(/_\d+$/, '')] = o;
    });
    return bones;
  }

  function applyPose(root, pose) {
    const bones = findBones(root);
    for (const [name, [rx, ry, rz]] of Object.entries(pose)) {
      const b = bones[name];
      if (!b) { console.warn('[assets] bone tidak ditemukan:', name); continue; }
      b.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx * D2R, ry * D2R, rz * D2R, 'XYZ')));
    }
    root.updateMatrixWorld(true);
    return bones;
  }

  // ---------- jet + pilot ----------
  async function loadJet(jetGroup, placeholder) {
    const [jetGltf, pilotGltf] = await Promise.all([load('jet.glb'), load('pilot.glb')]);

    const holder = new THREE.Group();
    const model = jetGltf.scene;
    const S = JET.scale;
    model.scale.setScalar(S);
    model.rotation.y = Math.PI;                         // hidung model -Z -> +Z
    // titik tengah model dipindah ke (0,0,0): p = -R * S * c
    model.position.set(S * JET.center[0], -S * JET.center[1], S * JET.center[2]);
    holder.add(model);
    tune(model);

    // pilot duduk di kursi
    const pilot = SkeletonUtils.clone(pilotGltf.scene);
    const bones = applyPose(pilot, PILOT_POSE);
    tune(pilot);
    const hips = new THREE.Vector3();
    bones.Hips.getWorldPosition(hips);
    pilot.position.copy(SEAT).sub(hips);                // pinggul tepat di kursi, menghadap +Z (searah hidung)
    holder.add(pilot);

    jetGroup.add(holder);
    if (placeholder) jetGroup.remove(placeholder);
    return { holder, pilot };
  }

  // ---------- ruang rapat + orang ----------
  async function loadRoom() {
    const [roomGltf, man2, soldier, woman] = await Promise.all([load('room.glb'), load('man2.glb'), load('soldier.glb'), load('woman.glb')]);
    const room = new THREE.Group();
    room.position.set(ROOM_OFFSET[0], ROOM_OFFSET[1], ROOM_OFFSET[2]);

    // Cahaya ruangan sudah "dipanggang" di tekstur -> pakai material tanpa lampu (Basic)
    const model = roomGltf.scene;
    model.traverse((o) => {
      if (!o.isMesh) return;
      const old = o.material;
      let m;
      if (old.emissiveMap) {                               // lantai/dinding baked
        m = new THREE.MeshBasicMaterial({ map: old.emissiveMap, side: THREE.DoubleSide });
        roomMats.push({ m, base: m.color.clone() });
      } else if (old.transparent) {                        // kaca jendela
        m = new THREE.MeshBasicMaterial({ color: old.color, transparent: true, opacity: old.opacity, depthWrite: false, side: THREE.DoubleSide });
        o.renderOrder = 2;
        transparents.push(o);
      } else if (old.emissive && old.emissive.getHex() !== 0) {   // lampu neon
        m = new THREE.MeshBasicMaterial({ color: old.emissive });
      } else {
        m = new THREE.MeshBasicMaterial({ color: old.color, map: old.map || null, side: THREE.DoubleSide });
        roomMats.push({ m, base: m.color.clone() });
      }
      o.material = m;
    });
    room.add(model);
    applyRoom();

    // orang: model berdiri diturunkan agar pinggul sejajar dudukan (kaki tertutup meja)
    const src = { man2: man2.scene, soldier: soldier.scene, woman: woman.scene };
    const scales = { man2: 1, soldier: 0.01, woman: 0.01 };         // soldier & woman berskala cm
    for (const p of PEOPLE) {
      const person = SkeletonUtils.clone(src[p.model]);
      const holder = new THREE.Group();
      person.scale.setScalar(scales[p.model]);
      tune(person);
      const box = new THREE.Box3().setFromObject(person);
      person.position.y = -box.min.y;                    // telapak kaki di y=0 dulu
      const h = box.max.y - box.min.y;
      holder.add(person);
      holder.position.set(p.x, SEAT_HEIGHT - 0.53 * h, p.z);
      holder.rotation.y = p.yaw;
      room.add(holder);
    }
    scene.add(room);
    return room;
  }

  return {
    loadJet, loadRoom,
    get brightness() { return brightness; },
    get roomBrightness() { return roomBrightness; },
    setBrightness(v) { brightness = v; applyLit(); },
    setRoomBrightness(v) { roomBrightness = v; applyRoom(); },
    setGlassScale(v) { glassMats.forEach(({ m, base }) => { m.opacity = Math.min(1, base * v); }); },
  };
}
