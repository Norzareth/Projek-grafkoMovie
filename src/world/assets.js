import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { createJetRig } from './jetRig.js';
import { ROOM_OFFSET, PEOPLE, SEAT_HEIGHT } from '../data/layout.js';

const D2R = Math.PI / 180;
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const url = (f) => `${BASE}models/${f}`;

// ===================== PENGATURAN =====================
const ASSET_BRIGHTNESS = 0.6;   // pengali warna material PBR (jet, pilot, orang). Bisa diubah lewat panel.
const ROOM_BRIGHTNESS = 1.1;    // pengali warna tekstur ruangan (cahaya sudah baked)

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
const BRIEFING_MAN_POSE = {
  LeftArm: [87.01, 14.63, 15.41], LeftForeArm: [-5.78, -0.82, 16.07],
  RightArm: [85.33, -13.64, -14.78], RightForeArm: [-3.96, 0.56, -16.17],
};
// ======================================================

const loader = new GLTFLoader();
loader.register((parser) => ({
  name: 'KHR_materials_pbrSpecularGlossiness',
  getMaterialType(materialIndex) {
    const material = parser.json.materials[materialIndex];
    return material?.extensions?.KHR_materials_pbrSpecularGlossiness ? THREE.MeshStandardMaterial : null;
  },
  extendMaterialParams(materialIndex, materialParams) {
    const extension = parser.json.materials[materialIndex]?.extensions?.KHR_materials_pbrSpecularGlossiness;
    if (!extension) return null;
    if (extension.diffuseFactor) {
      materialParams.color.setRGB(...extension.diffuseFactor.slice(0, 3), THREE.SRGBColorSpace);
      materialParams.opacity = extension.diffuseFactor[3] ?? 1;
    }
    materialParams.metalness = 0;
    materialParams.roughness = 1 - (extension.glossinessFactor ?? 1);
    if (extension.diffuseTexture) {
      return parser.assignTexture(materialParams, 'map', extension.diffuseTexture, THREE.SRGBColorSpace);
    }
    return null;
  },
}));
const load = (f) => loader.loadAsync(url(f));

function modelHeight(root, scale) {
  const model = SkeletonUtils.clone(root);
  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (o.isSkinnedMesh) o.skeleton.update();
  });
  return new THREE.Box3().setFromObject(model, true).getSize(new THREE.Vector3()).y;
}

import { seatPerson, idle } from './seat.js';
import { createCockpitControls } from './cockpitControls.js';

export function createAssets(scene, world, transparents) {
  const heads = [];
  const idlers = [];
  let pilotIdle = null;
  let controls = null;
  let room = null;
  const skeletons = [];   // akar skeleton (pilot, peserta) untuk SkeletonHelper
  const litMats = [];     // { m, base }  material PBR yang kecerahannya diatur
  const roomMats = [];    // { m, base }
  const glassMats = [];   // { m, base }  material transparan pada jet
  let brightness = ASSET_BRIGHTNESS;
  let roomBrightness = ROOM_BRIGHTNESS;

  const applyLit = () => litMats.forEach(({ m, base }) => m.color.copy(base).multiplyScalar(brightness));
  const applyRoom = () => roomMats.forEach(({ m, base }) => m.color.copy(base).multiplyScalar(roomBrightness));

  /** Atur bayangan, kecerahan, dan material transparan pada sebuah model. */
  function tune(root, gain = 1) {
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
          m.envMapIntensity = 0.35;
          o.castShadow = false;
          o.renderOrder = 2;
          transparents.push(o);
        }
        if (m.emissive && m.emissive.getHex() !== 0) m.emissiveIntensity *= 0.5;   // HUD hijau jangan menyilaukan
        // panel kokpit tanpa tekstur aslinya putih polos: jadikan layar/panel gelap
        if (gain > 1 && !m.map && !m.transparent && !/remaphydrabody/.test(m.name)) { m.color.setHex(0x14181a); m.roughness = 0.6; m.metalness = 0; }
        if (m.color) litMats.push({ m, base: m.color.clone().multiplyScalar(m.transparent ? 0.3 : gain) });   // kaca gelap: tidak memutih kena matahari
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
    const rig = createJetRig(model, jetGltf.animations); // harus sebelum tune() (mesh dipecah)
    tune(model, 2);                                      // abu-abu terang seperti jet pada referensi

    // pilot duduk di kursi
    const pilot = SkeletonUtils.clone(pilotGltf.scene);
    const bones = applyPose(pilot, PILOT_POSE);
    tune(pilot);
    const hips = new THREE.Vector3();
    bones.Hips.getWorldPosition(hips);
    pilot.position.copy(SEAT).sub(hips);                // pinggul tepat di kursi, menghadap +Z (searah hidung)
    holder.add(pilot);
    controls = createCockpitControls(holder, pilot, bones);
    skeletons.push(pilot);
    // pilot ikut miring: badan & kepala bereaksi pada bank dan pitch jet
    const rest = ['Spine', 'Spine1', 'Neck', 'Head'].map((n) => bones[n] && [bones[n], bones[n].quaternion.clone(), n]).filter(Boolean);
    const e = new THREE.Euler(), q = new THREE.Quaternion();
    pilotIdle = (time, { roll, pitch, dizzy = 0 }) => {
      const side = Math.sin(roll * D2R);                      // -1..1, nol saat tegak/terbalik
      const g = THREE.MathUtils.clamp(pitch / 0.5, -1, 1);    // menanjak = terdorong ke kursi
      for (const [bone, base, name] of rest) {
        const head = name === 'Neck' || name === 'Head';
        e.set(
          -g * (head ? 0.06 : 0.07) + 0.015 * Math.sin(time * 1.9) + dizzy * (head ? 0.3 : 0.08),   // kepala terkulai
          head ? side * 0.22 + 0.12 * Math.sin(time * 0.7) : 0,   // menoleh ke arah belokan
          side * (head ? 0.16 : 0.11),
        );
        bone.quaternion.copy(base).multiply(q.setFromEuler(e));
      }
    };

    jetGroup.add(holder);
    if (placeholder) jetGroup.remove(placeholder);
    return { holder, pilot, rig };
  }

  // sandaran kursi biru + emblem, seperti ruang briefing pada referensi
  let seatMats = null;
  function headrest(h, back) {
    if (!seatMats) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const disc = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(64, 64, r, 0, 7); g.fill(); };
      disc(63, '#b3202a'); disc(46, '#e9e4d8'); disc(42, '#1f3f8f');
      g.fillStyle = '#e9e4d8';
      g.beginPath(); [[64, 28], [72, 62], [98, 84], [70, 80], [64, 98], [58, 80], [30, 84], [56, 62]].forEach(([x, y]) => g.lineTo(x, y)); g.fill();
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      seatMats = [new THREE.MeshStandardMaterial({ color: 0x1c3566, roughness: 0.5 }), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.7 })];
    }
    const s = new THREE.Shape();
    const w = 0.17 * h, t = 0.36 * h, r = 0.05 * h;
    s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w * 0.92, t - r); s.quadraticCurveTo(w * 0.9, t, w * 0.9 - r, t);
    s.lineTo(-w * 0.9 + r, t); s.quadraticCurveTo(-w * 0.9, t, -w * 0.92, t - r); s.lineTo(-w, 0);
    const group = new THREE.Group();
    const pad = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.05 * h, bevelSize: 0.012 * h, bevelThickness: 0.012 * h, bevelSegments: 3 }), seatMats[0]);
    group.add(pad);
    for (const [z, ry] of [[0.066 * h, 0], [-0.016 * h, Math.PI]]) {
      const badge = new THREE.Mesh(new THREE.CircleGeometry(0.06 * h, 32), seatMats[1]);
      badge.position.set(0.09 * h, 0.27 * h, z); badge.rotation.y = ry;
      group.add(badge);
    }
    group.position.set(0, 0.5 * h, back - 0.075 * h);
    return group;
  }

  // ---------- ruang rapat + orang ----------
  async function loadRoom() {
    const [roomGltf, man, commander, woman] = await Promise.all([load('room.glb'), load('man.glb'), load('commander.glb'), load('woman.glb')]);
    room = new THREE.Group();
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
    const src = { man: man.scene, commander: commander.scene, woman: woman.scene };
    const womanScale = 0.01;
    const womanHeight = modelHeight(woman.scene, womanScale);
    const scales = {
      man: 1,
      commander: womanHeight / modelHeight(commander.scene, 1),
      woman: womanScale,
    };
    for (const p of PEOPLE) {
      // posisi kepala dipakai untuk membidik close-up
      const person = SkeletonUtils.clone(src[p.model]);
      if (p.model === 'man') applyPose(person, BRIEFING_MAN_POSE);
      const holder = new THREE.Group();
      person.scale.setScalar(scales[p.model]);
      tune(person);
      person.updateMatrixWorld(true);
      person.traverse((o) => {
        if (o.isSkinnedMesh) o.skeleton.update();
      });
      const box = new THREE.Box3().setFromObject(person, true);
      person.position.y = -box.min.y;
      const h = box.max.y - box.min.y;
      holder.add(person);
      const { h: full, back } = seatPerson(holder, person, p.model !== 'man', idlers, PEOPLE.indexOf(p) + 1);
      // pinggul di dudukan kursi, telapak kaki di lantai
      // dudukan ~0.5, sandaran di x = 17.48 (kursi barat) / 19.47 (kursi timur)
      const west = p.yaw > 0;
      const x = west ? THREE.MathUtils.clamp(17.49 - back, p.x, 17.82) : THREE.MathUtils.clamp(19.46 + back, 19.13, p.x);
      holder.position.set(x, 0.51 + 0.065 * full - 0.52 * full, p.z);
      holder.rotation.y = p.yaw;
      holder.add(headrest(full, back));
      skeletons.push(holder);
      room.add(holder);
      room.updateMatrixWorld(true);
      scene.updateMatrixWorld(true);
      heads.push(holder.localToWorld(new THREE.Vector3(0, 0.93 * full, 0.01 * full)));
    }
    scene.add(room);
    return room;
  }

  return {
    loadJet, loadRoom, heads, skeletons,
    get room() { return room; },
    get grip() { return controls?.grip; },
    animate(time, flightAt, inRoom, dizzy = 0) {
      if (!inRoom) pilotIdle?.(time, { ...flightAt(time), dizzy });
      if (inRoom) { idlers.forEach((d) => idle(d, time)); return; }
      controls?.update(flightAt, time, dizzy);
    },
    get brightness() { return brightness; },
    get roomBrightness() { return roomBrightness; },
    setBrightness(v) { brightness = v; applyLit(); },
    setRoomBrightness(v) { roomBrightness = v; applyRoom(); },
    setGlassScale(v) { glassMats.forEach(({ m, base }) => { m.opacity = Math.min(1, base * v); }); },
  };
}
