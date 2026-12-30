// Matematika terrain bergaya Grand Canyon. Murni JS (tanpa three) supaya mudah diuji.
export const SIZE = 5600;   // sisi terrain (unit)
export const RIM = 420;     // tinggi tepi ngarai di atas dasar sungai

// ---------- noise ----------
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct = 5) {
  let amp = 0.5, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += vnoise(x * f, y * f) * amp;
    norm += amp; amp *= 0.5; f *= 2.03;
  }
  return sum / norm;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
// teras: dataran datar + tebing curam (ciri lapisan batuan Grand Canyon)
function terrace(h, step, w) {
  const k = h / step, f = Math.floor(k), r = k - f;
  return (f + smooth(0.5 - w, 0.5 + w, r)) * step;
}

// ---------- sungai & ngarai ----------
/** Posisi x garis tengah sungai pada koordinat z (sungai mengalir sepanjang sumbu z). */
export function riverCenter(z) {
  return 650 * Math.sin(z * 0.0009 + 0.6) + 260 * Math.sin(z * 0.0024 + 1.3) + 90 * Math.sin(z * 0.0061 + 0.7);
}

const warpAt = (x, z) => (fbm(x * 0.0016 + 3, z * 0.0016 + 7, 4) - 0.5) * 700 * 0.6;

/** Posisi x dasar ngarai sebenarnya (sudah memperhitungkan warp). Dipakai untuk jalur terbang. */
export function floorCenter(z) {
  let x = riverCenter(z);
  for (let i = 0; i < 8; i++) x = riverCenter(z) - warpAt(x, z);
  return x;
}

export function heightAt(x, z) {
  // dinding tidak lurus: geser jarak ke sungai dengan noise
  const d = Math.abs(x - riverCenter(z) + warpAt(x, z));

  // lebar ngarai berubah sepanjang aliran
  const W = 750 + (fbm(z * 0.0007 + 20, 5.5, 2) - 0.5) * 900;
  const t = d / W;

  // profil: jurang dalam sempit -> platform landai -> tebing atas -> tepi
  const p = 0.30 * smooth(0.0, 0.12, t) + 0.12 * smooth(0.12, 0.5, t) + 0.58 * smooth(0.5, 0.78, t);
  let h = RIM * p;

  // detail kasar di dinding (hilang di dasar dan di tepi)
  const wall = p * (1 - p) * 4;
  h += (fbm(x * 0.006, z * 0.006, 4) - 0.5) * 160 * wall;

  // dataran di luar tepi: sedikit bergelombang
  if (t > 0.78) h += (fbm(x * 0.0015 + 11, z * 0.0015 + 4, 3) - 0.5) * 45 * smooth(0.78, 1.2, t);

  // ngarai samping: parit mengikuti garis noise (|2n-1| ~ 0), makin dalam makin dekat ngarai utama
  const u = Math.abs(2 * fbm(x * 0.0022 + 50, z * 0.0022 + 90, 4) - 1) / 0.22;
  if (u < 1) {
    const base = 0.12 + 0.88 * smooth(0.75, 3.2, t);                 // 0.12 dekat ngarai -> 1 (hilang) jauh
    const trench = RIM * (base + (1 - base) * smooth(0, 1, u));
    h = Math.min(h, trench);
  }

  h = terrace(Math.max(h, 0), 70, 0.2);

  return Math.max(h, 0) * (1 - smooth(500, 1000, z));
}

// ---------- warna lapisan batuan ----------
const BANDS = [
  [0.06, [0.36, 0.33, 0.24]], [0.30, [0.38, 0.30, 0.22]], [0.55, [0.45, 0.37, 0.28]],
  [0.80, [0.40, 0.37, 0.33]], [1.01, [0.55, 0.50, 0.43]],
];
const mix = (a, b, m) => [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m];

/** Warna RGB (0..1). normalY = komponen Y normal permukaan (1 = datar). */
export function colorAt(h, normalY, x, z) {
  let f = h / RIM + Math.sin(h * 0.22) * 0.012 + (hash(Math.floor(h / 6), 3) - 0.5) * 0.015;
  let i = 0;
  while (i < BANDS.length - 1 && f >= BANDS[i][0]) i++;
  let c = BANDS[i][1];
  if (i < BANDS.length - 1) c = mix(c, BANDS[i + 1][1], smooth(BANDS[i][0] - 0.015, BANDS[i][0], f));

  // permukaan datar: tertutup debu pasir (teras, platform)
  const flat = smooth(0.78, 0.96, normalY);
  c = mix(c, [0.78, 0.64, 0.42], flat * 0.55);

  // lembah: rumput kering kehijauan di bagian landai (seperti lembah pada referensi)
  const grass = smooth(0.4, 0.62, fbm(x * 0.007 + 31, z * 0.007 + 17, 3)) * smooth(0.55, 0.85, normalY);
  c = mix(c, [0.37, 0.41, 0.20], grass * 0.75 * (1 - smooth(300, 900, z)));

  // dataran atas: semak/pinus kehijauan tak beraturan
  if (h > RIM * 0.93) {
    const g = smooth(0.45, 0.65, fbm(x * 0.004 + 9, z * 0.004 + 2, 3));
    c = mix(c, [0.43, 0.46, 0.28], g * flat * 0.8);
  }
  // dasar sungai
  if (h < 10) c = mix(c, [0.33, 0.40, 0.33], 0.7);
  const d = smooth(500, 1000, z);
  c = mix(c, [0.70, 0.57, 0.37], d);
  const n = 0.93 + hash(Math.floor(x / 9), Math.floor(z / 9)) * 0.14; // variasi halus
  return [c[0] * n, c[1] * n, c[2] * n];
}
