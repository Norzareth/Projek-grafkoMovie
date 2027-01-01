import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { createJetRig, islands, subMesh } from './jetRig.js';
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
// (punggung menempel di sandaran, paha di atas bantalan)
const SEAT = new THREE.Vector3(0, -0.045, 4.195);
const PILOT_SCALE = 0.89;          // topi tidak menyentuh kaca kanopi

// Pose duduk pilot (derajat, Euler XYZ lokal, dikalikan ke rotasi bone saat rest). Hasil solver FK.
const PILOT_POSE = {
  LeftArm: [62.6, 0, 20.5], LeftForeArm: [0, 0, 30.4],
  RightArm: [116.1, 0, -43.2], RightForeArm: [0, 0, 0],
  LeftUpLeg: [90, 0, 10], RightUpLeg: [90, 0, -10],        // lutut sedikit terbuka: konsol tengah ada di antaranya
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
import { PILOT, pose } from '../data/acting.js';

/** Ubah material PBR bawaan GLB menjadi Phong: ambient + diffuse (L.N) + specular (R.V) dari lampu di scene. */
function toPhong(m) {
  const { name, color, map, normalMap, normalScale, transparent, opacity, side, alphaTest, vertexColors, emissive, emissiveMap, emissiveIntensity } = m;
  const p = new THREE.MeshPhongMaterial({ name, color, map, normalMap, normalScale, transparent, opacity, side, alphaTest, vertexColors, emissive, emissiveMap, emissiveIntensity });
  p.specular.setHex(transparent ? 0x8a8a8a : 0x5a564e);
  p.shininess = transparent ? 90 : 28;
  return p;
}

/** Panel kokpit memakai warna kunci ungu pada teksturnya: piksel ungu dicat abu-abu gelap. */
function darkPanel(map) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = map.image.width; c.height = map.image.height;
  g.drawImage(map.image, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) if (Math.min(d[i], d[i + 2]) > d[i + 1] * 1.25 && d[i + 2] > 97) d[i] = d[i + 1] = d[i + 2] = 48;
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c), { flipY, colorSpace, wrapS, wrapT, channel } = map;
  return Object.assign(t, { flipY, colorSpace, wrapS, wrapT, channel });
}

export function createAssets(scene, world, lighting) {
  const heads = [];
  const idlers = [];
  let pilotIdle = null;
  let controls = null;
  let room = null;
  const skeletons = [];   // akar skeleton (pilot, peserta) untuk SkeletonHelper
  const litMats = [];     // { m, base, entry }  material Phong jet dan pilot; entry = catatan di lighting (tombol M, slider specular)
  const roomMats = [];    // { m, base }
  const glassMats = [];   // { m, base }  material transparan pada jet
  let brightness = ASSET_BRIGHTNESS;
  let roomBrightness = ROOM_BRIGHTNESS;

  const applyLit = () => {
    litMats.forEach(({ base, entry }) => entry.color.copy(base).multiplyScalar(brightness));
    lighting.applyMaterials();
  };
  // entri material Phong berasal dari lighting.register, jadi warnanya dipasang lewat applyMaterials
  const applyRoom = () => { roomMats.forEach(({ m, base }) => m.color.copy(base).multiplyScalar(roomBrightness)); lighting.applyMaterials(); };

  /** Atur bayangan, kecerahan, dan material transparan pada sebuah model. */
  function tune(root, gain = 1, jet = gain > 1) {
    const phong = new Map();                       // material yang dipakai bersama tetap satu
    const convert = (m) => { if (!phong.has(m)) phong.set(m, toPhong(m)); return phong.get(m); };
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.isSkinnedMesh) o.frustumCulled = false;
      const arr = Array.isArray(o.material) ? o.material : [o.material];
      arr.forEach((m) => {
        if (!m || m.userData.tuned) return;
        m.userData.tuned = true;
        if (m.transparent) {            // kaca kanopi & HUD jet
          m.opacity *= 0.45;            // Phong tidak menambah kilau langit, jadi kaca lebih tipis
          glassMats.push({ m, base: m.opacity });
          m.depthWrite = false;
          o.castShadow = false;
          o.renderOrder = 2;
        }
        if (m.emissive && m.emissive.getHex() !== 0) m.emissiveIntensity *= 0.5;   // HUD hijau jangan menyilaukan
        // panel kokpit tanpa tekstur aslinya putih polos: jadikan layar/panel gelap
        if (jet && !m.map && !m.transparent && !/remaphydrabody/.test(m.name)) { m.color.setHex(0x14181a); }
        if (/hydra\.026/.test(m.name) && m.map) m.map = darkPanel(m.map);
        litMats.push({ m, entry: lighting.register(m, { reflect: m.transparent ? 0.3 : 0 }), base: m.color.clone().multiplyScalar(m.transparent ? 0.3 : gain) });   // kaca gelap: tidak memutih kena matahari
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

  /** Pisahkan dua bom belakang dari mesh jet (satu kiri, satu kanan) supaya bisa dilepas pada 1:36.
   *  Bom lain pada model dibuang: jet hanya membawa dua bom, jadi kosong setelah keduanya dijatuhkan. */
  function detachBombs(holder) {
    holder.updateMatrixWorld(true);
    let src = null;
    holder.traverse((o) => {
      if (o.isMesh && /Mat_hydra\.015_/.test(o.material.name)) src = o;
      if (o.isMesh && /Mat_hydra\.01[67]_/.test(o.material.name)) o.visible = false;          // empat bom hijau
    });
    if (!src) { console.warn('[assets] bom pada model jet tidak ditemukan'); return []; }
    const m = holder.matrixWorld.clone().invert().multiply(src.matrixWorld), left = [], right = [];
    for (const { indices, box } of islands(src)) {
      const c = box.clone().applyMatrix4(m).getCenter(new THREE.Vector3());
      if (c.z < -2.2) (c.x > 0 ? left : right).push(...indices);
    }
    const bombs = [left, right].filter((l) => l.length).map((indices, i) => {
      const bomb = subMesh(src, indices, i ? 'bom_kanan' : 'bom_kiri');
      bomb.geometry.applyMatrix4(m);
      bomb.geometry.computeBoundingBox();
      const c = bomb.geometry.boundingBox.getCenter(new THREE.Vector3());
      bomb.geometry.translate(-c.x, -c.y, -c.z);
      bomb.geometry.computeBoundingSphere();
      bomb.position.copy(c);
      bomb.castShadow = bomb.receiveShadow = true;
      return bomb;
    });
    src.visible = false;
    return bombs;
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
    tune(model, 5.5);                                    // abu-abu terang seperti jet pada referensi

    const bombs = detachBombs(holder);

    // pilot duduk di kursi
    const pilot = SkeletonUtils.clone(pilotGltf.scene);
    pilot.scale.multiplyScalar(PILOT_SCALE);
    const bones = applyPose(pilot, PILOT_POSE);
    tune(pilot, 0.75, false);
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
      const act = pose(PILOT, time);
      for (const [bone, base, name] of rest) {
        const head = name === 'Neck' || name === 'Head';
        e.set(
          -g * (head ? (g > 0 ? 0.05 : -0.02) : 0.07) + 0.015 * Math.sin(time * 1.9) + dizzy * (head ? 0.3 : 0.08)   // kepala terkulai
            + (head ? 0.5 * act.pitch - 0.1 : 0),                                                     // -0.1: pandangan lurus ke depan
          head ? side * 0.08 + 0.5 * act.yaw + 0.02 * Math.sin(time * 0.7) : 0,
          side * (head ? 0.07 : 0.045) + (head ? 0.5 * act.roll : 0),          // condong secukupnya: kepala tetap di dalam kanopi
        );
        bone.quaternion.copy(base).multiply(q.setFromEuler(e));
      }
    };

    jetGroup.add(holder);
    if (placeholder) jetGroup.remove(placeholder);
    return { holder, pilot, rig, bombs };
  }

  /** Lengan kursi dibuang hanya pada komandan dan karakter perempuan: badan mereka lebih lebar dari kursinya. */
  function clearSeats(model) {
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh || !/bureau_sol/.test(o.name) || !o.geometry.index) return;
      const pos = o.geometry.attributes.position, index = o.geometry.index.array, keep = [];
      const c = new THREE.Vector3(), v = new THREE.Vector3();
      for (let i = 0; i < index.length; i += 3) {
        c.set(0, 0, 0);
        for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(pos, index[i + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3);
        const armrest = c.y > 0.49 && c.y < 0.72 && PEOPLE.some((p) => p.model !== 'man' && Math.abs(Math.abs(c.z - p.z) - 0.27) < 0.035
          && (p.yaw > 0 ? c.x > 17.43 && c.x < 17.72 : c.x > 19.18 && c.x < 19.46));
        if (!armrest) keep.push(index[i], index[i + 1], index[i + 2]);
      }
      o.geometry.setIndex(keep);
    });
  }

  // ---------- ruang rapat + orang ----------
  async function loadRoom() {
    const [roomGltf, man, commander, woman, soldier] = await Promise.all([load('room.glb'), load('man.glb'), load('commander.glb'), load('woman.glb'), load('soldier.glb')]);
    room = new THREE.Group();
    room.position.set(ROOM_OFFSET[0], ROOM_OFFSET[1], ROOM_OFFSET[2]);

    // Cahaya dinding sudah "dipanggang" di tekstur -> pakai material tanpa lampu (Basic)
    const model = roomGltf.scene;
    model.traverse((o) => {
      if (!o.isMesh) return;
      const old = o.material;
      let m;
      if (/sol/.test(o.name)) {                            // lantai, meja, kursi: Phong, supaya menerima cahaya dan bayangan
        m = new THREE.MeshPhongMaterial({ map: old.emissiveMap, specular: 0x1c1c1c, shininess: 40, side: THREE.DoubleSide });
        o.castShadow = o.receiveShadow = true;
        roomMats.push({ m: lighting.register(m), base: m.color.clone() });
      } else if (old.emissiveMap) {                        // dinding baked
        m = new THREE.MeshBasicMaterial({ map: old.emissiveMap, side: THREE.DoubleSide });
        roomMats.push({ m, base: m.color.clone() });
      } else if (old.transparent) {                        // kaca jendela
        m = new THREE.MeshBasicMaterial({ color: old.color, transparent: true, opacity: old.opacity, depthWrite: false, side: THREE.DoubleSide });
        o.renderOrder = 2;
      } else if (old.emissive && old.emissive.getHex() !== 0) {   // lampu neon
        m = new THREE.MeshBasicMaterial({ color: old.emissive });
      } else {
        m = new THREE.MeshBasicMaterial({ color: old.color, map: old.map || null, side: THREE.DoubleSide });
        roomMats.push({ m, base: m.color.clone() });
      }
      o.material = m;
    });
    room.add(model);
    clearSeats(model);
    applyRoom();

    // orang: model berdiri diturunkan agar pinggul sejajar dudukan (kaki tertutup meja)
    const helmet = [];
    soldier.scene.traverse((o) => { if (o.material?.name === 'material') helmet.push(o); });
    helmet.forEach((o) => o.removeFromParent());             // helm tempur dilepas: ini ruang rapat
    // badan di balik baju dibuang supaya kulit tidak menembus kain; yang disisakan kepala, leher, dan dada di bukaan kerah (satuan model)
    soldier.scene.traverse((o) => {
      if (o.material?.name !== 'Body') return;
      const p = o.geometry.attributes.position, idx = o.geometry.index.array, keep = [];
      const open = (i) => p.getZ(i) > 156 || (p.getZ(i) > 132 && Math.abs(p.getX(i)) < 9);      // sumbu tegak model ini Z
      for (let i = 0; i < idx.length; i += 3) if (open(idx[i]) && open(idx[i + 1]) && open(idx[i + 2])) keep.push(idx[i], idx[i + 1], idx[i + 2]);
      o.geometry.setIndex(keep);
    });
    const src = { man: man.scene, commander: commander.scene, woman: woman.scene, soldier: soldier.scene };
    const womanScale = 0.01;
    const womanHeight = modelHeight(woman.scene, womanScale);
    const scales = {
      man: 1,
      commander: womanHeight / modelHeight(commander.scene, 1),
      woman: womanScale,
      soldier: womanHeight / modelHeight(soldier.scene, 1),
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
      const { h: full, back } = seatPerson(holder, person, p.model !== 'man', idlers, PEOPLE.indexOf(p) + 1, p.model === 'commander' ? 0.5 : 1.15);   // tangan komandan di pangkuan, tidak menembus meja
      // pinggul di dudukan kursi, telapak kaki di lantai
      // dudukan ~0.5, sandaran di x = 17.48 (kursi barat) / 19.47 (kursi timur)
      const west = p.yaw > 0;
      const x = west ? THREE.MathUtils.clamp(17.49 - back, p.x, 17.82) : THREE.MathUtils.clamp(19.46 + back, 19.13, p.x);
      const away = p.model === 'commander' ? 0.025 : 0;        // komandan mundur sedikit: lengannya tidak menyentuh tepi meja saat menoleh
      holder.position.set(x + away, 0.51 + 0.065 * full - 0.52 * full, p.z);
      holder.rotation.y = p.yaw;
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
    /** Close-up tangan diambil lewat kaca kanopi: kacanya disembunyikan supaya tidak silau. */
    setGlassVisible(v) { glassMats.forEach(({ m }) => { m.visible = v; }); },
    setGlassScale(v) { glassMats.forEach(({ m, base }) => { m.opacity = Math.min(1, base * v); }); },
  };
}
