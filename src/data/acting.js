// Akting karakter mengikuti video referensi. Setiap baris: [detik, yaw, pitch, roll, condong] dalam derajat.
//  yaw + = menoleh ke kanan layar (kiri orangnya), pitch + = menunduk, roll + = memiringkan kepala, condong + = badan maju.
//  Di antara dua baris geraknya diperhalus, jadi tetap fungsi waktu dan aman saat timeline digeser.
export const PILOT = [
  [0, 0, 0, 0], [10.5, -26, -4, 0], [11.1, -8, -10, 0], [11.7, 0, -12, 0], [12.25, -14, -4, 0],
  [29.4, -12, 12, -5], [29.95, -7, 10, -5], [30.4, 0, 2, 0], [31.2, 2, 0, 0],                       // merapikan sisi kepala dengan tangan kiri
  [35.07, 12, 0, 0], [35.6, 2, 2, 0], [36.4, -4, 4, 0], [38.5, 0, 0, 0], [42.4, -2, 4, 0],
  [46.8, 0, 6, 0], [47.7, -10, 13, 0], [48.3, 4, 9, 7], [48.8, 8, 10, 9],
  [52.4, -16, 4, 0], [53.6, -20, 5, 0], [54.3, 4, 2, 0], [55, 18, 4, 0], [55.8, 22, -4, 0], [56.4, 8, 0, 0], [57, 0, 6, 0], [57.48, -16, 8, 0],
  [73.4, -3, 0, 0], [74.4, 0, 2, 0],
  [82.73, -24, 7, 0], [83.4, -20, 8, 0], [83.9, 0, 2, 0], [84.98, 2, 0, 0],
  [87.15, 8, 0, 0], [87.6, -6, 2, 0], [87.98, -14, 3, 0], [88.73, -6, 12, 0], [89.3, -4, 7, 0], [89.9, 2, 0, 0],
  [90.9, 4, -3, 0], [91.57, 2, 0, 0], [93.65, -5, 0, 0], [94.07, 0, 1, 0], [96.4, 4, -4, 0], [96.9, 0, 0, 0],
  [107.4, 0, -4, 0], [108.57, 2, 2, 0], [110.98, -5, 6, 0], [111.5, 4, 12, 5], [112.07, 7, 16, 8], [114, 0, 0, 0],
];

// urutan sama dengan PEOPLE: utara (N), komandan (S), perempuan (E), barat (W)
export const ROOM = [
  [[0, 20, 0, 0, 0], [12.25, -24, 0, 0, 0], [13, -12, -2, 0, 0], [13.67, 12, -9, 0, 2], [17, 0, 0, 0, 0], [17.83, 0, 3, 0, 1],
    [19.25, -48, 0, 0, 0], [19.6, -6, 2, 5, 4], [20.42, 3, 3, 7, 5], [26.17, 12, 3, 0, 0], [26.5, -5, 6, 3, 2], [27, 5, 0, 0, 1],
    [116.65, -5, 7, 0, 3], [117.6, 0, 3, 0, 3]],
  [[0, 0, 0, 0, 0], [4.08, -50, 0, 0, 0], [4.7, -32, 0, 0, 0], [5.3, -8, 2, 0, 1], [5.92, 0, -4, 0, 1],
    [17.83, -5, 0, 0, 0], [18.2, 38, 0, 0, 0], [18.6, 42, 2, 0, 0], [18.95, 4, 0, 0, 0], [19.25, 0, 0, 0, 0],
    [28, -2, 4, 0, 0], [29.5, 4, 0, 0, 1], [45.4, -5, 3, 0, 0], [46.82, 2, -2, 0, 1], [103.9, -2, 3, 0, 0], [105.98, 3, 0, 0, 0],
    [115.32, 0, 0, 0, 0], [115.75, 0, 18, 0, 2], [116.2, 0, 16, 0, 2], [116.65, 2, 4, 0, 1]],
  [[0, -20, 0, 0, 0], [15.25, -46, 0, 0, 0], [16, -38, -2, 0, 3], [17, -40, 0, 0, 5], [21.67, -14, -12, 0, 1], [22.42, -4, -10, 0, 1]],
  [[0, 0, 0, 0, 0], [0.92, 0, 0, 0, 0], [1.7, -4, 2, 0, 0], [2.3, -15, 3, 0, 1], [2.58, -15, 3, 0, 1], [13.67, -3, 3, 0, 0], [15.25, 3, 0, 0, 0],
    [20.42, -12, -3, 0, 1], [20.9, -4, -8, 0, 2], [21.67, 4, -3, 0, 1], [27, -10, 4, 10, 1], [27.4, -2, 2, 13, 2], [28, 5, 6, 9, 1]],
];
/** Rentang saat orang itu berbicara: kepala mengangguk kecil mengikuti ucapan. [orang, mulai, selesai] */
const TALK = [[1, 4.08, 5.92], [0, 12.9, 13.67], [0, 19.4, 20.42], [3, 20.42, 21.67], [0, 26.17, 27], [3, 27, 28], [2, 21.67, 22.42]];

const D = Math.PI / 180;
/** Kemiringan kurva pada baris i: nol di titik balik, selain itu diteruskan, jadi gerak mengalir dan tidak berhenti di tiap baris. */
function slope(keys, i, k) {
  if (i <= 0 || i >= keys.length - 1) return 0;
  const v = (j) => keys[j][k] ?? 0, a = (v(i) - v(i - 1)) / (keys[i][0] - keys[i - 1][0]), b = (v(i + 1) - v(i)) / (keys[i + 1][0] - keys[i][0]);
  return a * b > 0 ? 2 * a * b / (a + b) : 0;
}
export function pose(keys, t) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = Math.min(1, Math.max(0, (t - a[0]) / h)), w = 1 - u;
  const [yaw, pitch, roll, lean] = [1, 2, 3, 4].map((k) => D * (w * w * (1 + 2 * u) * (a[k] ?? 0) + u * u * (3 - 2 * u) * (b[k] ?? 0)
    + h * u * w * (w * slope(keys, i, k) - u * slope(keys, i + 1, k))));          // kurva Hermite
  return { yaw, pitch, roll, lean };
}
const ease = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
/** 0..1: seberapa kuat orang itu sedang berbicara (naik dan turun perlahan). */
export const talking = (who, t) => Math.max(0, ...TALK.map(([p, a, b]) => (p === who ? ease(a - 0.15, a + 0.25, t) * (1 - ease(b - 0.25, b + 0.15, t)) : 0)));

/** Tangan kiri pilot: 0 = di throttle, 1 = menyentuh sisi kepala (0:29 - 0:30). */
export const handUp = (t) => ease(28.6, 29.3, t) * (1 - ease(30.35, 31.1, t));
