// Matematika terrain: lembah V yang berkelok, keluar ke gurun datar. Murni JS (tanpa three) supaya mudah diuji.
export const RIM = 430;     // tinggi rata-rata punggungan di atas dasar lembah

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
// noise punggungan: garis tajam seperti punggung bukit yang tererosi (0..1)
export function ridged(x, y, oct = 4) {
  let amp = 0.55, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(2 * vnoise(x * f, y * f) - 1);
    sum += n * n * amp; norm += amp; amp *= 0.5; f *= 2.07;
  }
  return sum / norm;
}

/** Posisi x dasar lembah pada koordinat z. Dipakai untuk jalur terbang, sungai, dan semak. */
export function floorCenter(z) {
  return 210 * Math.sin(z * 0.0011 + 0.6) + 85 * Math.sin(z * 0.0029 + 1.3);
}
/** Posisi x sungai: berkelok kecil di dasar lembah. */
export const riverX = (z) => floorCenter(z) + 16 * Math.sin(z * 0.013) + 8 * Math.sin(z * 0.031 + 1);

export function heightAt(x, z) {
  if (z >= 900) return 0;                                        // gurun datar
  const d = x - floorCenter(z), s = d < 0 ? 3.7 : 11.3, ad = Math.abs(d);
  const warp = (fbm(x * 0.004 + 3, z * 0.004 + 7, 3) - 0.5) * 150 * smooth(40, 220, ad);
  const a = Math.max(0, ad + warp - 26);                         // jarak dari dasar lembah
  // profil V: lereng curam yang membulat di punggungan
  const top = RIM * (0.75 + 0.6 * fbm(z * 0.0017 + s, s, 2)) + 420 * (fbm(x * 0.0017 + 5, z * 0.0017, 3) - 0.38) * smooth(260, 900, ad);
  const base = top * Math.tanh((a / 400) * 1.35);
  // lereng dibelah punggungan kecil yang menurun ke dasar lembah
  const spur = ridged(z * 0.0052 + s, a * 0.0017 + s, 4);
  let h = base * (0.6 + 0.62 * spur);
  h += (ridged(x * 0.021, z * 0.021, 3) - 0.4) * 24 * smooth(20, 130, a);
  h *= smooth(6, 60, Math.abs(x - riverX(z)) - 6);               // alur sungai
  return Math.max(h, 0) * (1 - smooth(380, 900, z));
}

// ---------- warna ----------
const mix = (a, b, m) => [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m];
export const SAND = [0.47, 0.34, 0.175];

/** Warna RGB linear (0..1). normalY = komponen Y normal permukaan (1 = datar). */
export function colorAt(h, normalY, x, z) {
  const patch = fbm(x * 0.009 + 31, z * 0.009 + 17, 4), fine = fbm(x * 0.05, z * 0.05, 2);
  let c = mix([0.115, 0.082, 0.048], [0.27, 0.195, 0.105], smooth(0.3, 0.72, fine * 0.5 + patch * 0.5));   // batu cokelat
  c = mix(c, [0.33, 0.25, 0.135], smooth(0.8, 0.97, normalY) * 0.7);                                       // tanah di bagian landai
  const grass = smooth(0.4, 0.6, patch) * smooth(0.5, 0.8, normalY) * (1 - smooth(300, 520, h));
  c = mix(c, [0.155, 0.165, 0.05], grass * 0.8);                                                          // rumput dan semak
  c = mix(c, SAND, smooth(350, 850, z) * (1 - 0.75 * smooth(6, 70, h)));
  const n = 0.92 + hash(Math.floor(x / 9), Math.floor(z / 9)) * 0.16;
  return [c[0] * n, c[1] * n, c[2] * n];
}
