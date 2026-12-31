import * as THREE from 'three';
import { heightAt, floorCenter, colorAt, riverX, SAND } from './terrainMath.js';
import { createAssets } from './assets.js';
import { createExplosion } from '../fx/explosion.js';
import { TARGET, PEOPLE, roomPos } from '../data/layout.js';
import { createDiorama } from './diorama.js';
import { createBombs, HIT } from '../fx/bombs.js';
import { createVapor } from '../fx/vapor.js';
import { createScenery, rangeHeight } from './scenery.js';
import { createDowndraft } from '../fx/downdraft.js';
import { createClouds } from './clouds.js';
import { createCanopyDust } from '../fx/canopyDust.js';
import { createVegetation, groundTexture } from './vegetation.js';

// ===================== PENGATURAN =====================
// Baris/kolom mesh terrain: [dari, sampai, jarak]. Rapat di lembah, renggang di kejauhan.
const ROWS = [[-7200, -5800, 50], [-5800, 580, 9.5], [580, 2800, 90]];      // sepanjang z
const COLS = [[-2800, -700, 35], [-700, 700, 10], [700, 2800, 35]];           // jarak dari dasar lembah
const CHUNK = 30;           // sisi petak terrain dalam kotak grid (untuk culling)
const DETAIL = 90;          // ukuran ubin tekstur bintik tanah (unit)
const WATER_Y = 2.2;
// [detik, z, tinggi, roll (derajat), geser samping]
// Satu jalur tanpa putus dari awal sampai akhir: potongan film hanya berganti kamera, jet tidak pernah meloncat.
// roll +: miring kanan (sayap kanan turun), 180: terbalik. Sudut mengikuti video referensi.
const FLIGHT = [
  // 0:00 lembah, miring 90 derajat di 0:06, lalu naik di atas pegunungan (0:33)
  [0,-5710,220,0,0],[5.9,-5340,212,70,0],[6.6,-5280,210,88,0],[10.4,-4940,200,84,0],[10.9,-4890,200,20,0],[12.2,-4780,198,4,0],[22.4,-4130,185,14,0],[24.75,-3910,180,-6,0],[29.5,-3530,330,0,0],[33.2,-3250,560,0,0],[34.2,-3180,590,-6,0],[34.65,-3150,600,-40,0],[35.07,-3120,610,-86,0],[35.6,-3068,623,-146,0],[36.1,-3021,634,-178,0],[36.6,-2975,640,-196,0],
  // 0:35 berguling satu putaran penuh menembus awan (-360 = tegak), lalu turun kembali ke lembah saat layar menampilkan radar dan ruang rapat
  [37.6,-2880,640,-318,0],[38.5,-2790,630,-356,0],[40.5,-2595,560,-360,0],[42.4,-2400,470,-3,0],[44.6,-2165,300,0,0],[46,-2002,190,2,0],
  // 0:46 menyusuri lembah: miring kanan 85, membalik ke kiri di 0:54, lalu meliuk
  [46.8,-1920,165,3,0],[48.8,-1750,160,12,0],[49.6,-1680,158,18,0],[50.6,-1590,155,34,0],[51.6,-1500,152,52,0],[52.4,-1430,150,84,4],[54.15,-1260,150,80,4],[54.45,-1232,150,8,0],[54.8,-1200,150,-76,-4],[56.4,-1050,152,-70,-4],[56.9,-1000,153,-20,0],[57.4,-955,155,8,0],[57.6,-936,155,48,0],[59.3,-780,158,58,4],[60.0,-715,160,-30,0],[60.55,-665,160,-22,0],[61.07,-615,150,62,0],[61.5,-570,140,80,0],[62.0,-520,145,82,0],[62.4,-480,156,74,0],[63.0,-415,172,40,0],[63.3,-382,178,2,0],[63.6,-348,182,-36,0],[64.0,-302,184,-66,0],[64.32,-265,187,-78,0],
  // 1:06 melewati bukit terakhir, lalu turun ke gurun
  [64.9,-190,208,-30,0],[65.6,-87,248,0,0],[66.57,60,285,12,0],[67.9,262,180,0,0],[68.6,382,108,0,0],[69.23,492,44,2,0],[69.8,582,23,0,0],[70.4,672,19,0,0],
  // 1:11 terbang rendah dan datar di gurun, baru menanjak setelah tuas ditarik (1:15)
  [71.2,785,19,0,0],[71.9,877,19,0,0],[74.4,1192,19,0,0],[75.15,1280,19,0,0],[75.4,1309,22,0,0],[76.0,1368,42,0,0],[76.7,1422,95,0,0],
  // 1:17 menanjak, miring, lalu terbalik melewati puncak (1:24)
  [77.48,1468,165,34,0],[78.2,1518,245,14,0],[78.9,1563,325,4,0],[80.3,1628,440,0,0],[81.57,1688,540,-38,0],[82.7,1743,610,-78,0],[83.3,1771,634,-114,0],[83.9,1799,650,-166,0],[84.3,1818,653,-180,0],[84.98,1853,640,-180,0],
  // 1:25 menukik dalam keadaan terbalik, 1:27 berguling balik sampai tegak (1:29) ke arah target, melepas bom (1:36), menarik naik (1:38)
  [85.2,1867,626,-180,0],[86.15,1931,560,-180,0],[86.9,1973,519,-158,0],[87.15,1987,505,-144,0],[87.95,2032,465,-80,0],[88.1,2040,457,-66,0],[88.7,2070,430,-8,0],[89.9,2128,360,2,0],[93.6,2267,240,0,0],[96.4,2368,170,0,0],[97.9,2440,135,0,0],[98.45,2475,128,0,0],[99.1,2512,165,0,0],
  // 1:40 menanjak tajam menjauhi target
  [100.57,2575,320,0,0],[103.9,2800,520,0,0],[105.5,2950,640,0,0],[107.4,3070,682,0,0],[108.6,3150,708,0,0],[110,3225,810,2,0],[113,3400,1190,0,0],[118,3700,1750,0,0],
];
// putaran di 0:36 selesai pada -360: baris sebelumnya digeser satu putaran supaya sudutnya menyambung ke 0
for (const k of FLIGHT) k[3] += k[0] < 41 ? 360 : 0;
/** Titik kasar pada tabel (belum ada bobot dan inersia). */
function keyAt(t) {
  const seg = FLIGHT;
  let i = 0;
  while (i < seg.length - 2 && t > seg[i + 1][0]) i++;
  const p0 = seg[Math.max(i - 1, 0)], p1 = seg[i], p2 = seg[i + 1], p3 = seg[Math.min(i + 2, seg.length - 1)];
  const u = THREE.MathUtils.clamp((t - p1[0]) / (p2[0] - p1[0]), 0, 1);
  const v = [1, 2, 3, 4].map((k) => {
    const h = p2[0] - p1[0], m1 = (p2[k] - p0[k]) / Math.max(p2[0] - p0[0], 1e-6) * h, m2 = (p3[k] - p1[k]) / Math.max(p3[0] - p1[0], 1e-6) * h, u2 = u * u, u3 = u2 * u;
    return (2*u3-3*u2+1)*p1[k] + (u3-2*u2+u)*m1 + (-2*u3+3*u2)*p2[k] + (u3-u2)*m2;
  });
  const [z, alt, roll, side] = v;
  return [THREE.MathUtils.lerp(floorCenter(z), TARGET[0], THREE.MathUtils.smoothstep(z, 500, 1200)) + side, alt, z, roll];
}

// ---------- jalur terbang dengan bobot ----------
//  Jet tidak langsung patuh pada tabel: gulingan mengikuti pegas teredam (ada ayunan kecil di akhir), jet hanyut ke arah
//  sayap yang turun, dan hidung mendahului arah gerak saat ditarik. Dihitung sekali di awal, jadi tetap fungsi waktu.
const RATE = 120, G = 9.8;
const FLOWN = (() => {
  const end = FLIGHT[FLIGHT.length - 1][0], n = Math.round(end * RATE) + 1, dt = 1 / RATE;
  const raw = Array.from({ length: n }, (_, i) => keyAt(i * dt));
  // pegas teredam: percepatan = k * (tujuan - posisi) - c * kecepatan
  const K = 90, DAMP = 13.5, AHEAD = Math.round(DAMP / K * RATE);           // tujuan diambil sedikit di depan supaya tidak terlambat
  let roll = raw[0][3], rollV = 0, x = 0, v = 0;
  for (let i = 0; i < n; i++) {
    rollV += (K * (raw[Math.min(i + AHEAD, n - 1)][3] - roll) - DAMP * rollV) * dt; roll += rollV * dt;
    v += (-1.3 * G * Math.sin(roll * Math.PI / 180) - 1.2 * v - 1.1 * x) * dt; x += v * dt;      // hanyut ke sisi sayap yang turun
    raw[i][3] = roll; raw[i][0] += x;
  }
  const smooth = (src, sec) => {                                            // rata-rata Gauss: percepatan ikut mulus
    const r = Math.round(sec * RATE * 2.5), w = Array.from({ length: 2 * r + 1 }, (_, j) => Math.exp(-0.5 * ((j - r) / (sec * RATE)) ** 2)), sum = w.reduce((a, b) => a + b);
    const first = src[0], last = src[n - 1], slope = (k, a, b) => src[b][k] - src[a][k];
    return src.map((p, i) => [0, 1, 2].map((k) => w.reduce((s, wj, j) => {
      const m = i + j - r;
      return s + wj * (m < 0 ? first[k] + m * slope(k, 0, 1) : m >= n ? last[k] + (m - n + 1) * slope(k, n - 2, n - 1) : src[m][k]);
    }, 0) / sum));
  };
  const pos = smooth(raw, 0.22);
  return { n, pos, follow: smooth(pos, 0.3), roll: raw.map((p) => p[3]) };
})();
const _a = new THREE.Vector3();
const sample = (list, t, out) => {
  const f = THREE.MathUtils.clamp(t * RATE, 0, FLOWN.n - 1.001), i = Math.floor(f);
  return out.fromArray(list[i]).lerp(_a.fromArray(list[i + 1]), f - i);
};
function flightAt(t) {
  const f = THREE.MathUtils.clamp(t * RATE, 0, FLOWN.n - 1.001), i = Math.floor(f);
  return { pos: sample(FLOWN.pos, t, new THREE.Vector3()), roll: THREE.MathUtils.lerp(FLOWN.roll[i], FLOWN.roll[i + 1], f - i) };
}
/** Goyangan udara: beberapa sinus dengan frekuensi berbeda, -1..1. */
const gust = (t, p) => 0.5 * Math.sin(t * 1.7 + p) + 0.3 * Math.sin(t * 3.9 + p * 2.3) + 0.2 * Math.sin(t * 7.3 + p * 4.1);
const WATER_HALF_WIDTH = 9;
const RIVER_END = 290;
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

// ---------- terrain: lembah V (prosedural) ----------
const steps = (parts) => parts.flatMap(([a, b, d], k) => Array.from({ length: Math.round((b - a) / d) + (k === parts.length - 1 ? 1 : 0) }, (_, i) => a + i * d));

function buildTerrain(lighting) {
  const zs = steps(ROWS), us = steps(COLS), row = us.length, count = zs.length * row;
  const P = new Float32Array(count * 3), C = new Float32Array(count * 3), D = new Float32Array(count * 2);
  zs.forEach((z, j) => us.forEach((u, i) => {
    const k = j * row + i, x = floorCenter(z) + u;            // kolom mengikuti kelokan lembah
    P.set([x, heightAt(x, z), z], k * 3);
    D.set([x / DETAIL, z / DETAIL], k * 2);
  }));
  const all = [];
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < row - 1; i++) {
    const a = j * row + i, b = a + row;
    all.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(D, 2));
  geo.setIndex(all);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal, pos = geo.attributes.position;
  for (let k = 0; k < count; k++) C.set(colorAt(P[k * 3 + 1], nrm.getY(k), P[k * 3], P[k * 3 + 2]), k * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  geo.computeBoundingSphere();

  // batuan: specular lemah (permukaan kasar), shininess rendah; bump memberi tekstur kasar pada lereng
  const map = groundTexture(1);
  const mat = new THREE.MeshPhongMaterial({
    color: 0xffffff, vertexColors: true, map, bumpMap: map, bumpScale: 2.5,
    specular: 0x2a1f16, shininess: 6,
  });
  mat.onBeforeCompile = (s) => {                 // dua skala dicampur supaya ubin tidak terlihat berulang dari atas
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb *= mix(texture2D(map, vMapUv).rgb, texture2D(map, vMapUv * 0.137 + 0.31).rgb, 0.62) * mix(vec3(1.0), texture2D(map, vMapUv * 0.031).rgb, 0.8) * 1.2;');
    // relief memudar saat satu piksel mencakup banyak texel (dilihat dari jauh), supaya tanah tidak berkedip
    s.fragmentShader = s.fragmentShader.replace('#include <bumpmap_pars_fragment>', THREE.ShaderChunk.bumpmap_pars_fragment
      .replace('return vec2( dBx, dBy );', 'vec2 px = fwidth( vBumpMapUv ) * 512.0;\n\t\treturn vec2( dBx, dBy ) * ( 1.0 - smoothstep( 0.7, 2.2, max( px.x, px.y ) ) );'));
  };
  lighting.register(mat);

  // dipecah menjadi petak supaya bagian di luar pandangan (kamera & shadow) tidak digambar
  const group = new THREE.Group(), v = new THREE.Vector3();
  for (let j0 = 0; j0 < zs.length - 1; j0 += CHUNK) for (let i0 = 0; i0 < row - 1; i0 += CHUNK) {
    const idx = [], box = new THREE.Box3();
    const j1 = Math.min(j0 + CHUNK, zs.length - 1), i1 = Math.min(i0 + CHUNK, row - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const a = j * row + i, b = a + row;
      box.expandByPoint(v.fromBufferAttribute(pos, a));
      if (j < j1 && i < i1) idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const part = new THREE.BufferGeometry();
    for (const n in geo.attributes) part.setAttribute(n, geo.attributes[n]);
    part.setIndex(idx);
    part.boundingBox = box;
    part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(part, mat);
    mesh.castShadow = true;    // dinding lembah menjatuhkan bayangan
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  /** Tinggi permukaan mesh yang benar-benar digambar (bukan rumusnya), supaya semak tidak melayang atau terkubur. */
  const cell = (list, v) => { let i = 0; while (i < list.length - 2 && v >= list[i + 1]) i++; return i; };
  const surfaceAt = (x, z) => {
    const j = cell(zs, z), fz = THREE.MathUtils.clamp((z - zs[j]) / (zs[j + 1] - zs[j]), 0, 1);
    const u = x - THREE.MathUtils.lerp(floorCenter(zs[j]), floorCenter(zs[j + 1]), fz);
    const i = cell(us, u), fu = THREE.MathUtils.clamp((u - us[i]) / (us[i + 1] - us[i]), 0, 1);
    const y = (a, b) => P[((j + a) * row + i + b) * 3 + 1];
    return fu + fz <= 1 ? y(0, 0) + fu * (y(0, 1) - y(0, 0)) + fz * (y(1, 0) - y(0, 0))
      : y(1, 1) + (1 - fu) * (y(1, 0) - y(1, 1)) + (1 - fz) * (y(0, 1) - y(1, 1));
  };
  return { group, geo, mat, surfaceAt };
}

// ---------- sungai: pita transparan di dasar ngarai ----------
function buildRiver(lighting) {
  const zs = [];
  for (let z = -5800; z <= RIVER_END; z += 20) zs.push(z);

  const positions = [];
  const uvs = [];
  const normals = [];
  zs.forEach((z, i) => {
    const cx = riverX(z), w = WATER_HALF_WIDTH * Math.min(1, (RIVER_END - z) / 500);      // mengering sebelum gurun
    positions.push(cx - w, WATER_Y, z, cx + w, WATER_Y, z);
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
    color: 0x4a4a30, specular: 0xffffff, shininess: 200,
    transparent: true, opacity: 0.7, depthWrite: false,
  });
  lighting.register(mat, { reflect: 0.1 });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return { mesh, mat };
}


// ---------- dunia ----------
export function createWorld(scene, lighting) {
  const terrain = buildTerrain(lighting);
  const outdoor = new THREE.Group();          // semua yang tidak perlu digambar saat di ruang rapat / HUD
  scene.add(outdoor);
  outdoor.add(terrain.group);
  const solid = terrain.mat;
  const vegetation = createVegetation(outdoor, terrain.surfaceAt, floorCenter);
  const apronGeo = new THREE.CircleGeometry(12000, 48).rotateX(-Math.PI / 2);
  apronGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(apronGeo.attributes.position.count).fill(SAND).flat(), 3));
  const uv = apronGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 24000 / DETAIL, uv.getY(i) * 24000 / DETAIL);
  // gurun luas ada di bawah terrain: polygonOffset mencegah keduanya berebut tampil (z-fighting) dari ketinggian
  const apronMat = solid.clone();
  apronMat.onBeforeCompile = solid.onBeforeCompile;
  Object.assign(apronMat, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 24 });
  lighting.register(apronMat);
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.set(0, -1.5, -1500);
  apron.receiveShadow = true;
  outdoor.add(apron);

  const river = buildRiver(lighting);
  outdoor.add(river.mesh);

  // jet placeholder (dipakai sampai model asli selesai dimuat, atau bila gagal dimuat)
  const jetParts = buildJet(lighting);
  const jet = new THREE.Group();
  jet.add(jetParts.group);
  jet.add(jetParts.canopyPivot);
  scene.add(jet);
  lighting.addJetLights(jet);

  // efek ledakan di titik target
  const explosion = createExplosion(scene, TARGET);
  const diorama = createDiorama(scene, lighting);
  const scenery = createScenery(outdoor);
  const canopyDust = createCanopyDust(jet);
  const clouds = createClouds(scene, 29.5, 42.4, flightAt);
  const downdraft = createDowndraft(scene, flightAt, heightAt);

  const target = new THREE.Group();
  // lingkaran tanah terang dengan garis batu gelap
  const decal = (level) => ({ polygonOffset: true, polygonOffsetFactor: -level, polygonOffsetUnits: -8 * level });   // urutan lapisan di atas tanah
  const disc = (r0, r1, color, y) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 72).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color, ...decal(y ? 3 : 2) }));
    m.position.y = y; m.receiveShadow = true; target.add(m);
  };
  disc(0, 84, 0xb9a078, 0);
  for (const r of [82, 58, 34]) disc(r - 0.9, r + 0.9, 0x4a3c2a, 0.25);
  target.position.set(TARGET[0], TARGET[1] + 0.6, TARGET[2]);
  // bangunan sasaran: peti kemas putih, hancur saat bom tiba
  const bunker = new THREE.Mesh(new THREE.BoxGeometry(24, 10, 11), new THREE.MeshPhongMaterial({ color: 0xa8a498, specular: 0x333333 }));
  bunker.position.y = 5; bunker.rotation.y = 0.5; bunker.castShadow = true;
  target.add(bunker);
  // jalan tanah yang bertemu di target, seperti pada layar bidik
  for (const a of [0.7, 2.35, 3.9, 5.5]) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(7, 420).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb99c69, ...decal(1) }));
    road.position.set(Math.sin(a) * 290, -0.1, Math.cos(a) * 290); road.rotation.y = a;
    target.add(road);
  }
  scene.add(target);
  const bombs = createBombs(scene, stateAt, TARGET, jet);
  const vapor = createVapor(scene, stateAt);

  // ---------- gerak jet: fungsi murni dari waktu (aman untuk scrub) ----------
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
    const h = 0.05, ahead = flightAt(t + h).pos, behind = flightAt(t - h).pos;
    const next = now.pos.clone().add(ahead).sub(behind);                    // arah gerak
    const accel = ahead.add(behind).addScaledVector(now.pos, -2).divideScalar(h * h);
    accel.y += G;
    if (next.distanceToSquared(now.pos) < 1e-6) next.z += 1;
    _obj.position.copy(now.pos);
    _obj.up.set(0, 1, 0);
    const aim = THREE.MathUtils.smoothstep(t, 89.2, 89.9) * (1 - THREE.MathUtils.smoothstep(t, 96.6, 97.6));
    if (aim > 0) {
      const toTarget = new THREE.Vector3(...TARGET).sub(now.pos).setLength(next.distanceTo(now.pos)).add(now.pos);
      next.lerp(toTarget, aim);
    }
    _obj.lookAt(next);
    _f.set(0, 0, 1).applyQuaternion(_obj.quaternion);
    // bingkai kamera sedikit tertinggal dari jet, jadi jet bergerak di dalam layar dan tidak terpaku di tengah
    const follow = sample(FLOWN.follow, t, new THREE.Vector3()), heading = sample(FLOWN.follow, t + 0.1, new THREE.Vector3()).sub(sample(FLOWN.follow, t - 0.1, _p));
    const yawQuat = new THREE.Quaternion().setFromAxisAngle(Y, Math.atan2(heading.x, heading.z));
    const pitch = Math.asin(THREE.MathUtils.clamp(_f.y, -1, 1));
    _obj.rotateZ((now.roll + 1.6 * gust(t, 0.4)) * Math.PI / 180);
    const pull = accel.dot(_q.set(0, 1, 0).applyQuaternion(_obj.quaternion));                       // gaya angkat ke arah punggung jet
    _obj.rotateX(-THREE.MathUtils.clamp(0.0016 * pull, -0.1, 0.16) - 0.008 * gust(t, 2.1));        // ditarik = hidung naik
    _obj.rotateY(0.007 * gust(t, 5.2));
    return { pos: now.pos, follow, quat: _obj.quaternion.clone(), yawQuat, roll: now.roll, pitch };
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
    bunker.visible = time < HIT;
    bombs.update(time);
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
    if (space === 'jet') {
      // kamera telat mengikuti gulingan: yang di luar jet 0,05 detik; yang terpasang di badan jet hanya miring sedikit (posisinya tetap)
      const late = stateAt(time - (shot.mount ? 0.04 : 0.05)).quat, quat = jet.quaternion.clone().multiply(stateAt(time).quat.invert().multiply(late));
      return { matrix: shot.mount ? jet.matrixWorld : _m.compose(jet.position, quat, ONE).clone(), quat };
    }
    const st = stateAt(space === 'jetstart' ? shot.start : time, shot);
    _m.compose(st.follow, st.yawQuat, ONE);
    return { matrix: _m.clone(), quat: st.yawQuat };
  }

  // ---------- benda padat untuk collision kamera (bounding box) ----------
  const box = (a, b) => new THREE.Box3(new THREE.Vector3(...a), new THREE.Vector3(...b));
  const ROOM_BOX = box(roomPos(13.1, 0.25, -19.6), roomPos(23.6, 3.3, -9.9));          // ruang rapat: kamera ditahan di DALAM kotak ini
  bunker.updateWorldMatrix(true, false);
  const solids = [
    { box: new THREE.Box3().setFromObject(bunker), until: HIT },                       // bangunan sasaran, hilang setelah ledakan
    { box: box(roomPos(17.95, 0, -17), roomPos(19, 0.85, -11.5)) },                    // meja
    ...PEOPLE.map((p) => ({ box: box(roomPos(p.x - 0.35, 0, p.z - 0.35), roomPos(p.x + 0.35, 1.6, p.z + 0.35)) })),
  ];

  // ---------- aset eksternal (dimuat asinkron) ----------
  const assets = createAssets(scene, { jet }, lighting);
  const ready = Promise.allSettled([
    assets.loadJet(jet, jetParts.group).then(({ rig, bombs: detached }) => {
      bombs.attach(detached);
      if (!rig) return;
      jetRig = rig;
      jetParts.canopyPivot.visible = false;          // kanopi placeholder diganti kanopi asli
      scene.add(rig.helper);
      helpers.push(rig.helper);
    }).catch((e) => { console.error('[assets] jet/pilot gagal dimuat, memakai placeholder:', e); }),
    assets.loadRoom().catch((e) => { console.error('[assets] ruang rapat gagal dimuat:', e); }),
  ]).then((r) => {
    for (const root of assets.skeletons.filter(Boolean)) {
      const h = new THREE.SkeletonHelper(root);
      h.visible = false; h.material.depthTest = false;
      scene.add(h); helpers.push(h);
    }
    return r;
  });

  /** Gambar hanya lokasi yang sedang disorot kamera. */
  function setLocation(indoor, diorama) {
    jet.visible = !indoor && !diorama;
    outdoor.visible = jet.visible;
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
    vapor,
    setLocation,
    explosion,
    flight: stateAt,
    diorama,
    downdraft,
    groundY: (x, z) => Math.max(heightAt(x, z), rangeHeight(x, z)),
    solids,
    ROOM_BOX,
    assets,
    ready,
    materials: { canopy: jetParts.canopyMat, water: river.mat },
  };
}
