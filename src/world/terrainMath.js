// Terrain: public/models/wind_river_canyon_wy_usa.glb, file asli dari Sketchfab tanpa diubah
// ("Wind River Canyon, WY, USA" oleh Sara Carena, CC BY-NC-SA 4.0, data elevasi dan foto satelit asli).
// Di sini model hanya diskalakan dan digeser. Tinggi tanah untuk collision, jalur jet, sungai, dan semak dibaca dari titik-titik modelnya.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const SCALE = 0.318;                       // 1 unit dunia = sekitar 3,1 meter
const OFFSET = [0, -75, -3323];            // ngarai di z -5700..200, dataran (gurun) setelahnya
const COLS = 571, ROWS = 840;              // susunan titik model: kolom (barat-timur) x baris (utara-selatan)

export const canyon = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/wind_river_canyon_wy_usa.glb`);
canyon.scene.scale.setScalar(SCALE);
canyon.scene.position.fromArray(OFFSET);
canyon.scene.updateMatrixWorld(true);
canyon.scene.getObjectByName('Adornments_1').visible = false;      // panah utara dan batang skala peta
export const parts = canyon.scene.getObjectByName('TerrainNode_0').children;

// ---------- tinggi tanah dari titik model ----------
const BOUNDS = new THREE.Box3();
for (const m of parts) BOUNDS.expandByObject(m);
const { min, max } = BOUNDS, DX = (max.x - min.x) / (COLS - 1), DZ = (max.z - min.z) / (ROWS - 1);
const H = new Float32Array(COLS * ROWS);
const v = new THREE.Vector3();
for (const m of parts) {
  const p = m.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
    H[Math.round((v.z - min.z) / DZ) * COLS + Math.round((v.x - min.x) / DX)] = v.y;
  }
}

/** Interpolasi bilinear pada kisi tinggi h (cols kolom), c dan r boleh pecahan. */
function bilinear(h, cols, rows, c, r) {
  const i = Math.min(cols - 2, Math.max(0, Math.floor(c))), j = Math.min(rows - 2, Math.max(0, Math.floor(r))), f = c - i, g = r - j, k = j * cols + i;
  return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + cols] * (1 - f) + h[k + cols + 1] * f) * g;
}
/** Di luar model, medan diteruskan sebagai cerminan model itu sendiri, jadi tidak ada tepi yang terpotong. */
const mirror = (t, n) => { const q = ((t % (2 * n)) + 2 * n) % (2 * n); return q > n ? 2 * n - q : q; };
const mirrored = (x, z) => [mirror((x - min.x) / DX, COLS - 1), mirror((z - min.z) / DZ, ROWS - 1)];

// daratan jauh di luar model: cerminan yang sama dengan kisi lebih kasar (sekitar 100 unit) supaya ringan, tepat berimpit di tepi model
const CX = (max.x - min.x) / 56, CZ = (max.z - min.z) / 114;
const FAR = { x: min.x - 62 * CX, z: min.z - 40 * CZ, cols: 181, rows: 231 };
const farH = Float32Array.from({ length: FAR.cols * FAR.rows }, (_, k) => bilinear(H, COLS, ROWS, ...mirrored(FAR.x + (k % FAR.cols) * CX, FAR.z + Math.floor(k / FAR.cols) * CZ)));
const inside = (x, z) => x >= min.x && x <= max.x && z >= min.z && z <= max.z;

/** Tinggi tanah di titik (x, z). */
export function heightAt(x, z) {
  return inside(x, z) ? bilinear(H, COLS, ROWS, (x - min.x) / DX, (z - min.z) / DZ)
    : bilinear(farH, FAR.cols, FAR.rows, (x - FAR.x) / CX, (z - FAR.z) / CZ);
}

/** Mesh daratan jauh. uv mengikuti cermin yang sama, jadi memakai tekstur model. */
export function farGeometry() {
  const w = (FAR.cols - 1) * CX, l = (FAR.rows - 1) * CZ;
  const geo = new THREE.PlaneGeometry(w, l, FAR.cols - 1, FAR.rows - 1).rotateX(-Math.PI / 2).translate(FAR.x + w / 2, 0, FAR.z + l / 2);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const [c, r] = mirrored(p.getX(i), p.getZ(i));
    p.setY(i, farH[i]);
    uv.setXY(i, c / (COLS - 1), r / (ROWS - 1));
  }
  geo.computeVertexNormals();
  // bagian di bawah model dibuang; satu baris di tepinya diturunkan sebagai penutup celah
  const within = (k, e) => p.getX(k) > min.x + e && p.getX(k) < max.x - e && p.getZ(k) > min.z + e && p.getZ(k) < max.z - e;
  const idx = geo.index.array, keep = [];
  for (let i = 0; i < idx.length; i += 3) if (![0, 1, 2].some((k) => within(idx[i + k], 1.5 * CX))) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  geo.setIndex(keep);
  for (let i = 0; i < p.count; i++) if (within(i, 0.5 * CX)) p.setY(i, p.getY(i) - 20);
  return geo;
}

// ---------- bayangan gunung ----------
/**
 * Matahari dan gunung sama-sama diam, jadi bayangan gunung cukup dihitung sekali saat loading. Shadow map hanya mencakup daerah di
 * sekitar jet; tanpa ini bayangan gunung terpotong di batasnya dan ikut bergeser bersama jet.
 * Tiap baris ditelusuri menjauhi matahari: tinggi bayangan = max(tanah, tinggi bayangan sebelumnya - jarak * tan(elevasi)).
 * shortcut: matahari harus tepat dari barat (-x, sunAzim 270); arah lain perlu penelusuran serong.
 */
export function createTerrainShade(sunElev) {
  const a = THREE.MathUtils.degToRad(sunElev), tan = Math.tan(a), toSun = new THREE.Vector3(-Math.cos(a), Math.sin(a), 0);
  const sweep = (h, cols, dx, start) => {
    const s = Float32Array.from(h);
    for (let k = 0; k < s.length; k++) s[k] = Math.max(h[k], (k % cols ? s[k - 1] : start(k / cols)) - dx * tan);
    return s;
  };
  const farS = sweep(farH, FAR.cols, CX, () => -Infinity);
  const nearS = sweep(H, COLS, DX, (r) => bilinear(farS, FAR.cols, FAR.rows, (min.x - FAR.x) / CX, (min.z + r * DZ - FAR.z) / CZ));
  const top = (x, z) => inside(x, z) ? bilinear(nearS, COLS, ROWS, (x - min.x) / DX, (z - min.z) / DZ)
    : bilinear(farS, FAR.cols, FAR.rows, (x - FAR.x) / CX, (z - FAR.z) / CZ);
  /** Titik yang tertutup gunung: normalnya dibelokkan dari matahari, sehingga N.L = 0 dan tinggal cahaya ambient. */
  return (geo, matrix) => {
    const p = geo.attributes.position, n = geo.attributes.normal, L = toSun.clone().transformDirection(matrix.clone().invert()), q = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i).applyMatrix4(matrix);
      const shade = THREE.MathUtils.smoothstep(top(q.x, q.z) - heightAt(q.x, q.z), 0, 3);
      q.fromBufferAttribute(n, i);
      const lit = q.dot(L) + 0.1;
      if (shade > 0 && lit > 0) { q.addScaledVector(L, -lit * shade).normalize(); n.setXYZ(i, q.x, q.y, q.z); }
    }
  };
}

// ---------- sungai dan jalur terbang ----------
// titik panduan sungai [kolom, baris] dari foto satelit; di sekitarnya dicari titik terendah
const GUIDE = [[136, 90], [145, 100], [160, 190], [178, 222], [215, 232], [255, 262], [283, 325], [248, 370], [300, 388], [342, 430], [335, 460], [300, 490], [296, 540], [305, 600], [278, 635], [270, 680], [278, 715]];
// jalur setelah ngarai [x, z]: melewati bukit terakhir lalu dataran di barat danau
const PLAIN = [[-430, 230], [-450, 400], [-560, 620], [-700, 850], [-1080, 1400], [-1650, 2300], [-1750, 2500], [-1800, 12000]];
const STEP = 10, Z0 = -6200, N = 1900;
const along = (list, a, b, t) => {          // nilai list[..][a] pada posisi t di list[..][b]
  let i = 0;
  while (i < list.length - 2 && t > list[i + 1][b]) i++;
  const p = list[i], q = list[i + 1];
  return p[a] + (q[a] - p[a]) * THREE.MathUtils.clamp((t - p[b]) / (q[b] - p[b]), 0, 1);
};
const blur = (src, sigma) => {
  const r = Math.ceil(sigma * 2.5), w = Array.from({ length: 2 * r + 1 }, (_, j) => Math.exp(-0.5 * ((j - r) / sigma) ** 2)), sum = w.reduce((a, b) => a + b);
  return src.map((_, i) => w.reduce((s, k, j) => s + k * src[Math.min(src.length - 1, Math.max(0, i + j - r))], 0) / sum);
};
const at = (list) => (z) => { const f = THREE.MathUtils.clamp((z - Z0) / STEP, 0, N - 1.001), i = Math.floor(f); return list[i] + (list[i + 1] - list[i]) * (f - i); };
const zs = Array.from({ length: N }, (_, i) => Z0 + i * STEP);
const low = zs.map((z) => {
  const c = Math.round(along(GUIDE, 0, 1, (z - min.z) / DZ));
  let best = c;
  for (let i = c - 12; i <= c + 12; i++) if (heightAt(min.x + i * DX, z) < heightAt(min.x + best * DX, z)) best = i;
  return min.x + best * DX;
});
/** Posisi x sungai dan tinggi airnya. */
export const riverX = at(blur(low, 3));
export const riverY = at(blur(low.map((x, i) => heightAt(x, zs[i])), 12));
const exit = (z) => THREE.MathUtils.smoothstep(z, -350, 250);
/** Posisi x jalur terbang: di atas sungai, lalu ke dataran. */
export const floorCenter = at(blur(blur(low, 6).map((x, i) => x + (along(PLAIN, 0, 1, zs[i]) - x) * exit(zs[i])), 12));
/** Tinggi dasar di bawah jalur terbang; ketinggian pada tabel terbang dihitung dari sini. */
export const floorLevel = at(blur(zs.map((z, i) => {
  const m = THREE.MathUtils.clamp((z + 200) / 900, 0, 1);
  let top = -Infinity;                     // titik tertinggi di sekitar jalur, supaya terbang rendah tidak menyentuh gundukan
  for (let k = -80; k <= 80; k += 20) top = Math.max(top, heightAt(floorCenter(z + k), z + k));
  return riverY(z) * (1 - m) + top * m;
}), 8));
