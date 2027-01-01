// ============================================================
//  TIMELINE SHOT (0:00 - 1:57) — batas shot diukur dari potongan asli video referensi.
//  Setiap shot = satu rentang waktu pada video referensi (reference_vid_grafkom.mp4).
//
//  type     : 'lookat' | 'orbit' | 'euler'      (lihat komentar di director.js)
//  space    : 'world'    koordinat dunia
//             'jet'      relatif ke jet (hidung +Z, atas +Y, kiri jet +X), ikut banking jet
//             'jetyaw'   relatif ke jet, hanya mengikuti arah hadap (tanpa pitch/roll)
//             'jetstart' relatif ke posisi & arah jet pada AWAL shot, lalu DIAM di dunia
//  collision: 'full' | 'ground' | 'none'
//  lighting : 'golden' | 'noon' | 'awan' | 'dusk' | 'cockpit' | 'tactical' | 'radar' | 'indoor'
//  mount    : true = kamera terpasang di badan jet, jadi horizon ikut miring saat jet berguling
//  at       : key menentukan letak jet di layar; arah kamera dihitung dari situ (lihat framed)
//  track    : [mulai, penuh, geser] kamera menoleh lalu mengikuti jet
//  side     : close-up orang digeser dari tengah layar (meter)
//  overlay  : HUD 2D di atas layar (time / gwarn / mfd)   fx: efek khusus (explosion)
//  Angka kamera adalah titik awal. Sesuaikan lewat Free cam (F) + Record pose (P).
// ============================================================
import { roomPos, TARGET } from './layout.js';

const AS_SCOPE = 2.39;     // 0:00 - 0:33
const AS_IMAX = 1.89;      // 0:33 - akhir
const aspectAt = (t) => (t < 33.2 ? AS_SCOPE : AS_IMAX);
const r = (x, y, z) => roomPos(x, y, z);

// ---------- kamera yang membingkai jet ----------
//  Tiap baris diukur dari video: [detik, [x, y] jet di layar (0..1), lebar sayap / lebar layar, [azimut, elevasi] kamera dari jet, fov, roll].
//  azimut 0 = dari depan jet, 180 = dari belakang, -90 = dari kanan jet (hidung ke kanan layar). Jarak kamera dihitung dari ukuran jet di layar.
//  anchor = kamera berdiri diam di dunia, diukur dari tempat jet pada detik itu (still: arahnya juga diam).
const JET_SPAN = 11.8;
function framed(start, shot, rows) {
  const keys = rows.map(([time, at, size, [az, el], fov, roll = 0]) => {
    const dist = JET_SPAN / (size * 2 * Math.tan(fov * Math.PI / 360) * aspectAt(start)), a = az * Math.PI / 180, e = el * Math.PI / 180;
    return { t: time - start, at, pos: [dist * Math.cos(e) * Math.sin(a), dist * Math.sin(e), dist * Math.cos(e) * Math.cos(a)], fov, roll };
  });
  return { type: 'lookat', space: shot.anchor ? 'jetstart' : 'jetyaw', lighting: 'golden', collision: 'ground', shake: 0.5, ...shot, keys };
}
/** Kamera diam: satu posisi, hanya arah pandang yang mengikuti titik-titik layar. */
const stand = (size, dir, fov, points) => points.map(([t, at]) => [t, at, size, dir, fov]);

// ---------- template kamera ----------
const T = {
  // --- ruang rapat ---
  roomWide: (d) => ({ id: 'room-wide', name: 'Ruang briefing (wide)', type: 'lookat', space: 'world', lighting: 'indoor', collision: 'none', shake: 0.15,
    keys: [{ t: 0, pos: r(23.6, 2.0, -10.4), target: r(18.3, 1.0, -14.6), roll: 0, fov: 50 },
           { t: d, pos: r(23.0, 1.9, -10.9), target: r(18.3, 1.0, -14.6), roll: 0, fov: 46, ease: 'inOut' }] }),
  closeN: (d) => ({ id: 'room-N', name: 'Close-up peserta (utara)', type: 'lookat', space: 'world', lighting: 'indoor', collision: 'none', shake: 0.2,
    keys: [{ t: 0, pos: r(18.6, 1.32, -14.95), target: r(18.45, 1.25, -16.5), roll: 0, fov: 21 },
           { t: d, pos: r(18.6, 1.32, -14.95), target: r(18.45, 1.25, -16.5), roll: 0, fov: 18, ease: 'inOut' }] }),
  closeS: (d) => ({ id: 'room-S', name: 'Close-up komandan', type: 'lookat', space: 'world', lighting: 'indoor', collision: 'none', shake: 0.2,
    keys: [{ t: 0, pos: r(18.35, 1.32, -14.4), target: r(18.45, 1.25, -12.7), roll: 0, fov: 21 },
           { t: d, pos: r(18.35, 1.32, -14.4), target: r(18.45, 1.25, -12.7), roll: 0, fov: 18, ease: 'inOut' }] }),
  closeE: (d) => ({ id: 'room-E', name: 'Close-up peserta (timur)', type: 'lookat', space: 'world', lighting: 'indoor', collision: 'none', shake: 0.2,
    keys: [{ t: 0, pos: r(19.1, 1.32, -14.6), target: r(20.65, 1.25, -14.6), roll: 0, fov: 21 },
           { t: d, pos: r(19.1, 1.32, -14.6), target: r(20.65, 1.25, -14.6), roll: 0, fov: 18, ease: 'inOut' }] }),
  closeW: (d) => ({ id: 'room-W', name: 'Close-up peserta (barat)', type: 'lookat', space: 'world', lighting: 'indoor', collision: 'none', shake: 0.2,
    keys: [{ t: 0, pos: r(17.3, 1.32, -14.6), target: r(15.75, 1.25, -14.6), roll: 0, fov: 21 },
           { t: d, pos: r(17.3, 1.32, -14.6), target: r(15.75, 1.25, -14.6), roll: 0, fov: 18, ease: 'inOut' }] }),

  // --- radar ---
  // pemandangan radar 3D: lihat src/world/diorama.js. cam = [posisi awal, posisi akhir, target, roll, fov]
  diorama: (d, o) => ({ id: 'radar-' + o.scene, name: 'Radar 3D: ' + o.scene, type: 'lookat', space: 'world', lighting: 'radar', collision: 'none', shake: 0, sunElev: o.sun[0], sunAzim: o.sun[1],
    diorama: { scene: o.scene, from: o.from, to: o.to },
    keys: [0, 1].map((k) => ({ t: k * d, pos: [9000 + o.cam[k][0], o.cam[k][1], o.cam[k][2]], target: [9000 + o.cam[2][0], o.cam[2][1], o.cam[2][2]], roll: o.roll ?? 0, fov: o.fov ?? 38 })) }),

  // --- jet dari luar ---
  // jet miring 90 derajat, dilihat dari sisi atas badannya: jauh (dengan uap air), lalu dekat
  knifeFar: (d, a) => framed(a, { id: 'knife-far', name: 'Jet miring 90° menjauh (zoom out)', shake: 0.6 }, [
    [5.88, [-0.08, -0.1], 0.42, [-95, 4], 12],
    [6.2, [0.25, 0.5], 0.36, [-97, 5], 13],
    [6.5, [0.43, 0.63], 0.27, [-100, 7], 15],
    [6.8, [0.59, 0.55], 0.215, [-103, 9], 18],
    [7.1, [0.645, 0.48], 0.175, [-105, 11], 21],
    [7.7, [0.65, 0.54], 0.125, [-108, 14], 26],
    [8.3, [0.55, 0.65], 0.1, [-110, 16], 31],
    [8.85, [0.53, 0.64], 0.085, [-110, 17], 34],
  ]),
  knifeNear: (d, a) => framed(a, { id: 'knife-near', name: 'Jet miring 90° (dekat)', shake: 0.3 }, [
    [8.83, [0.56, 0.52], 0.32, [-97, 12], 20],
    [9.4, [0.52, 0.49], 0.33, [-96, 12], 20],
    [10.0, [0.47, 0.5], 0.33, [-94, 12], 20],
    [10.5, [0.49, 0.5], 0.33, [-92, 12], 20],
  ]),
  hillPass: (d, a) => framed(a, { id: 'hill-pass', name: 'Jet kecil di depan perbukitan (zoom in)', shake: 0.3, collision: 'full' }, [
    [22.38, [0.335, 0.39], 0.023, [-72, 12], 46],
    [22.9, [0.335, 0.44], 0.036, [-72, 12], 34],
    [23.3, [0.355, 0.455], 0.046, [-72, 12], 28],
    [23.7, [0.32, 0.375], 0.056, [-72, 12], 24],
    [24.1, [0.29, 0.33], 0.069, [-72, 12], 21],
    [24.71, [0.36, 0.39], 0.088, [-72, 12], 18],
  ]),
  rear: (d, a) => framed(a, { id: 'rear', name: 'Jet dari belakang, afterburner (zoom out)', shake: 0.5 }, [
    [33.21, [0.47, 0.12], 1.209, [180, 7], 14],
    [33.6, [0.46, 0.15], 1.116, [180, 8], 15],
    [33.9, [0.46, 0.17], 1.023, [180, 8], 16.5],
    [34.2, [0.47, 0.22], 0.911, [180, 9], 18.5],
    [34.5, [0.43, 0.28], 0.856, [180, 9], 19.5],
    [34.8, [0.36, 0.34], 0.837, [180, 10], 20],
    [35.04, [0.36, 0.38], 0.818, [180, 10], 20.5],
  ]),
  // jet muncul dari lembah, mendekat, miring kiri-kanan, lalu lewat di atas kamera
  valley: (d, a) => framed(a, { id: 'valley', name: 'Jet meliuk keluar dari lembah', anchor: 63.9, lighting: 'dusk', shake: 0.7 }, [
    ...stand(0.75, [0, -10], 5.5, [[61.08, [0.53, 1.35]], [61.5, [0.53, 0.85]], [61.9, [0.57, 0.57]], [62.2, [0.615, 0.42]], [62.5, [0.62, 0.43]], [62.8, [0.74, 0.6]], [63.1, [0.74, 0.64]], [63.4, [0.64, 0.7]], [63.7, [0.45, 0.72]], [63.9, [0.37, 0.55]], [64.1, [0.2, 0.15]], [64.25, [-0.05, -0.1]]]),
  ]),
  // Orbit 360° mengelilingi jet di dalam lembah. Tidak ada di video; ditambahkan untuk rubrik Orbit Rotate.
  orbit: (d) => ({ id: 'orbit', name: 'Orbit 360° mengelilingi jet', type: 'orbit', space: 'jetyaw', lighting: 'dusk', collision: 'full', shake: 0.1,
    keys: [{ t: 0, angle: 180, radius: 34, height: 6, target: [0, 0.5, 1], roll: 0, fov: 34 },
           { t: d, angle: 540, radius: 20, height: 9, target: [0, 0.5, 1], roll: 0, fov: 34 }] }),
  ridge: (d) => ({ id: 'ridge', name: 'Jet lewat di atas lereng', type: 'lookat', space: 'jetstart', anchor: 66.54, lighting: 'golden', collision: 'ground', shake: 0.8,
    keys: [[0, [0.66, 0.44], -98], [0.5, [0.6, 0.47], -96], [d, [0.52, 0.48], -92]]
      .map(([t, at, y]) => ({ t, at, pos: [468, y, -188], roll: 0, fov: 9 })) }),
  headOn: (d, a) => framed(a, { id: 'tail-away', name: 'Jet menjauh, dari belakang', shake: 1.4 }, [
    [67.67, [0.45, -1.3], 1.5, [180, -40], 14],
    [67.95, [0.45, 0.06], 1.25, [180, -14], 14],
    [68.2, [0.39, 0.43], 1, [180, -9], 14],
    [68.5, [0.42, 0.4], 0.92, [180, -7], 14],
    [68.8, [0.5, 0.56], 0.82, [180, -5], 14],
    [69.21, [0.5, 0.58], 0.74, [180, -4], 14],
  ]),
  desertSide: (d, a) => framed(a, { id: 'desert-side', name: 'Terbang rendah di gurun', sunElev: 62, sunAzim: 312, shadowRange: 120, shake: 0.4 }, [
    [69.2, [0.435, 0.43], 0.074, [-50, 15], 20],
    [69.8, [0.475, 0.49], 0.088, [-50, 15], 20],
    [70.3, [0.475, 0.48], 0.097, [-50, 15], 20],
    [70.8, [0.635, 0.52], 0.114, [-50, 15], 20],
    [71.17, [0.79, 0.55], 0.134, [-50, 15], 20],
  ]),
  desertWide: (d, a) => framed(a, { id: 'desert-wide', name: 'Jet lewat di atas kamera (wide)', anchor: 71.3, still: true, shake: 0 }, [
    ...stand(0.15, [0, -14], 31, [[71.17, [0.49, 0.5]], [71.9, [0.49, 0.5]]]),
  ]),
  pullUp: (d, a) => framed(a, { id: 'pull-up', name: 'Jet mulai menanjak (belakang)', shake: 1 }, [
    [75.17, [0.52, 0.5], 1, [180, -14], 14],
    [75.4, [0.5, 0.46], 0.94, [180, -18], 14],
    [75.55, [0.49, 0.32], 0.9, [180, -19], 14],
    [75.7, [0.47, 0.08], 0.84, [180, -19], 14],
    [75.96, [0.49, -0.12], 0.76, [180, -19], 14],
  ]),
  dustRing: (d, a) => framed(a, { id: 'dust-ring', name: 'Cincin debu di gurun (wide)', anchor: 76.3, shake: 0 }, [
    ...stand(0.08, [180, -9], 24, [[75.96, [0.5, 0.52]], [76.3, [0.5, 0.43]], [76.7, [0.51, 0.33]], [77.1, [0.5, 0.2]], [77.42, [0.515, 0.09]]]),
  ]),
  climb: (d, a) => framed(a, { id: 'climb', name: 'Jet menanjak dan berguling', shake: 1 }, [
    [77.42, [0.49, 0.38], 0.482, [166, -18], 20, -12],
    [77.55, [0.55, 0.41], 0.468, [166, -18], 20, -12],
    [77.8, [0.67, 0.46], 0.432, [168, -18], 20, -10],
    [78.1, [0.61, 0.3], 0.41, [170, -20], 20, -8],
    [78.4, [0.6, 0.19], 0.396, [174, -22], 20, -4],
    [78.83, [0.45, 0.12], 0.396, [178, -24], 20, 0],
  ]),
  climbFront: (d, a) => framed(a, { id: 'climb-front', name: 'Jet menanjak ke arah kamera, debu di belakang', anchor: 80, shake: 0.5 }, [
    ...stand(0.28, [0, 63], 10, [[78.83, [0.505, 0.42]], [78.95, [0.505, 0.44]], [79.3, [0.51, 0.48]], [79.7, [0.505, 0.55]], [80, [0.485, 0.72]], [80.25, [0.49, 0.94]], [80.32, [0.49, 1.08]]]),
  ]),
  climbSide: (d, a) => framed(a, { id: 'climb-side', name: 'Jet berguling saat menanjak', shake: 0.6 }, [
    [81.57, [0.68, 0.55], 0.195, [90, 35], 28],
    [81.9, [0.68, 0.6], 0.195, [90, 27], 28],
    [82.2, [0.62, 0.73], 0.19, [90, 12], 28],
    [82.5, [0.6, 0.7], 0.17, [90, 7], 28],
    [82.75, [0.53, 0.55], 0.14, [90, 6], 28],
  ]),
  // tepat di atas jet yang menukik terbalik (perutnya terlihat); hidung mengarah ke bawah layar
  topDown: (d, a) => framed(a, { id: 'top-down', name: 'Jet menukik, dari atas (pitch -90°)', shake: 0.6 }, [
    [84.96, [0.43, 0.52], 0.334, [0, 88], 40, 6],
    [85.3, [0.5, 0.39], 0.264, [0, 88], 40, 4],
    [85.6, [0.53, 0.29], 0.189, [0, 88], 40, 2],
    [85.9, [0.5, 0.39], 0.141, [0, 88], 40, -1],
    [86.1, [0.49, 0.43], 0.128, [0, 88], 40, -3],
  ]),
  // di bawah perut jet: dua bom lepas ke arah target
  bombs: (d) => ({ id: 'bombs', name: 'Bom dilepas (dari bawah jet)', type: 'lookat', space: 'jet', mount: true, near: 0.5, lighting: 'golden', collision: 'none', shake: 1,
    keys: [{ t: 0, pos: [0, -2.35, -7.1], target: [0, -2, 2], roll: 0, fov: 75 },
           { t: d, pos: [0, -2.35, -7.1], target: [0, -2.1, 2], roll: 0, fov: 75 }] }),
  levelOff: (d, a) => framed(a, { id: 'level-off', name: 'Jet menarik naik di atas gurun', shake: 0.8 }, [
    [98.46, [0.47, 0.45], 0.6, [0, 15], 30],
    [98.6, [0.47, 0.46], 0.6, [0, 14], 30],
    [98.75, [0.455, 0.45], 0.6, [0, 11], 30],
    [98.9, [0.46, 0.37], 0.58, [0, 6], 30],
    [99.1, [0.46, 0.1], 0.57, [0, -2], 30],
  ]),
  desertFar: (d, a) => framed(a, { id: 'desert-far', name: 'Gurun luas, jet titik kecil di langit (tilt up)', anchor: 99.25, shake: 0 }, [
    ...stand(0.02, [180, -3], 26, [[99.08, [0.49, 0.06]], [99.25, [0.49, 0.15]], [99.5, [0.5, 0.29]], [99.8, [0.5, 0.325]], [100.2, [0.49, 0.41]], [100.5, [0.49, 0.45]]]),
  ]),
  // --- kokpit ---
  pilotClose: (d, o = {}) => ({ id: 'pilot-close', name: 'Close-up wajah pilot', type: 'lookat', space: 'jet', mount: true, lighting: o.light ?? 'golden', collision: 'none', shake: o.shake ?? 0.15,
    keys: [{ t: 0, pos: [0.05, 0.63, 4.82], target: [0.01, 0.55, 4.2], roll: 0, fov: (o.fov ?? 24) + 10 },
           { t: d, pos: [0.05, 0.63, 4.82], target: [0.01, 0.55, 4.2], roll: 0, fov: (o.fov ?? 24) + 8 }] }),
  hand: (d) => ({ id: 'hand', name: 'Insert tangan pada tuas', type: 'lookat', space: 'jet', mount: true, lighting: 'cockpit', collision: 'none', shake: 0.1,
    keys: [{ t: 0, pos: [-0.55, 0.45, 5.05], target: [-0.07, 0.03, 4.47], roll: 0, fov: 30 },
           { t: d, pos: [-0.55, 0.45, 5.05], target: [-0.07, 0.03, 4.47], roll: 0, fov: 24, ease: 'inOut' }] }),
  handNear: (d) => ({ id: 'hand-near', name: 'Jempol di tombol tuas (dekat)', type: 'lookat', space: 'jet', mount: true, lighting: 'cockpit', collision: 'none', shake: 0.1,
    keys: [{ t: 0, pos: [-0.55, 0.45, 5.05], target: [-0.07, 0.03, 4.47], roll: 0, fov: 30 },
           { t: d, pos: [-0.55, 0.45, 5.05], target: [-0.07, 0.03, 4.47], roll: 0, fov: 24, ease: 'inOut' }] }),
  cockpit: (d, o = {}) => ({ id: 'cockpit-front', name: 'Kamera depan kokpit', type: 'lookat', space: 'jet', mount: true, lighting: o.light ?? 'noon', collision: 'none', shake: o.shake ?? 0.3,
    keys: [{ t: 0, pos: [0, 0.7, 4.82], target: [0, 0.5, 4.2], roll: o.roll0 ?? 0, fov: d < 2 ? 78 : 84 },
           { t: d, pos: [0, 0.7, 4.82], target: [0, 0.5, 4.2], roll: o.roll1 ?? 0, fov: d < 2 ? 76 : 66, ease: 'inOut' }] }),
  overShoulder: (d, o = {}) => {
    // from 1: pilot di sisi kanan layar, selain itu di sisi kiri
    const [pos, target] = o.from === 1 ? [[0.27, 0.82, 3.45], [-0.35, 0.45, 6.5]] : [[-0.29, 0.7, 3.66], [-0.12, 0.5, 6.5]];
    return { id: 'over-shoulder', name: 'Over-shoulder', type: 'lookat', space: 'jet', mount: true, lighting: o.light ?? 'dusk', collision: 'none', shake: o.shake ?? 0.8,
      keys: [{ t: 0, pos, target, roll: 0, fov: 58 },
             { t: d / 2, pos, target, roll: -3, fov: 60 },
             { t: d, pos, target, roll: 2, fov: 58 }] };
  },
  // pitch + yaw + zoom dari key kamera; roll 360° datang dari jet yang berguling (kamera terpasang di jet)
  frontRoll: (d, o = {}) => ({ id: 'front-roll', name: 'Jet berguling dilihat dari depan kokpit (pitch, yaw, roll, zoom)', type: 'euler', space: 'jet', mount: true, lighting: o.light ?? 'dusk', collision: 'none', shake: 0.5,
    keys: [{ t: 0,         pos: [0, 0.7, 4.82], rot: [-17, 180, 0],    fov: 80 },
           { t: d * 0.3,   pos: [0, 0.7, 4.82], rot: [-15, 182, 2],    fov: 74 },   // pitch naik + yaw kiri + zoom in
           { t: d * 0.6,   pos: [0, 0.7, 4.82], rot: [-18, 178, -2],   fov: 77 },   // pitch turun + yaw kanan
           { t: d,         pos: [0, 0.7, 4.82], rot: [-17, 180, 0],    fov: 80 }] }),
  canopyDust: (d) => ({ id: 'canopy-dust', name: 'Dari dalam kokpit, kanopi berdebu', type: 'lookat', space: 'jet', mount: true, dust: true, lighting: 'golden', collision: 'none', shake: 0.6,
    keys: [{ t: 0, pos: [0, 0.6, 4.5], target: [0, 0.42, 8], roll: 0, fov: 60 },
           { t: d, pos: [0, 0.6, 4.56], target: [0, 0.4, 8], roll: 3, fov: 60 }] }),

  // --- ledakan ---
  explosion: (d) => ({ id: 'explosion', name: 'Bom mengenai bangunan sasaran', type: 'lookat', space: 'world', lighting: 'golden', collision: 'ground', shake: 0.8,
    fx: { type: 'explosion', at: 0.42 },
    keys: [{ t: 0, pos: [TARGET[0] - 34, TARGET[1] + 9, TARGET[2] - 74], target: [TARGET[0] - 30, TARGET[1] + 95, TARGET[2]], roll: 0, fov: 40 },
           { t: 0.2, pos: [TARGET[0] - 34, TARGET[1] + 9, TARGET[2] - 74], target: [TARGET[0] - 14, TARGET[1] + 60, TARGET[2]], roll: 0, fov: 40, ease: 'inOut' },
           { t: 0.44, pos: [TARGET[0] - 34, TARGET[1] + 9, TARGET[2] - 74], target: [TARGET[0] - 8, TARGET[1] + 14, TARGET[2]], roll: 0, fov: 42, ease: 'out' },
           { t: d, pos: [TARGET[0] - 34, TARGET[1] + 9, TARGET[2] - 74], target: [TARGET[0] - 4, TARGET[1] + 17, TARGET[2]], roll: 0, fov: 44 }] }),
};

// ---------- overlay 2D (HUD) ----------
const hud = (d, overlay) => ({ id: 'hud', name: `HUD ${overlay.type}`, type: 'lookat', space: 'world', lighting: overlay.type === 'mfd' ? 'golden' : 'tactical', collision: 'none', shake: 0, overlay,
  keys: [{ t: 0, pos: [0, 10, 10], target: [0, 0, 0], roll: 0, fov: 30 }, { t: d, pos: [0, 10, 10], target: [0, 0, 0], roll: 0, fov: 30 }] });
const GREEN = '#4be36a', WHITE = '#dff3f0';
const time = (...steps) => (d) => hud(d, { type: 'time', steps });
const mfd = (dim) => (d) => hud(d, { type: 'mfd', dim });          // semua layar bidik memakai gaya yang sama
const near = (t, side) => (d) => ({ ...t(d), side });              // orang di sepertiga layar
const G = [[0, '8.0 G'], [0.45, '8.5 G'], [0.95, '9.0 G']];

// ---------- urutan: [mulai, selesai, pembuat] (detik pada video referensi, diukur dari potongannya) ----------
const PLAN = [
  [0, 0.92, T.roomWide], [0.92, 2.58, near(T.closeW, 0.12)],
  [2.58, 4.08, (d) => T.diorama(d, { scene: 'map', from: 0.3, to: 0.35, sun: [30, 150], cam: [[-10, 330, 215], [30, 318, 205], [10, 0, 8]], roll: -4, fov: 42 })],
  [4.08, 5.92, near(T.closeS, 0.15)],
  [5.92, 8.83, T.knifeFar], [8.83, 10.5, T.knifeNear], [10.5, 12.25, (d) => T.pilotClose(d, { shake: 0.5 })],
  [12.25, 13.67, near(T.closeN, -0.15)], [13.67, 15.25, T.closeW], [15.25, 17, near(T.closeE, -0.12)], [17, 17.83, T.closeN],
  [17.83, 19.25, near(T.closeS, 0.1)], [19.25, 20.42, T.closeN], [20.42, 21.67, near(T.closeW, -0.12)], [21.67, 22.42, T.closeE],
  [22.42, 24.75, T.hillPass],
  [24.75, 26.17, time([0, '-04:00.00', GREEN], [0.5, '-02:15.00', GREEN])],
  [26.17, 27, near(T.closeN, 0.12)], [27, 28, near(T.closeW, 0.1)], [28, 29.5, near(T.closeS, -0.18)],
  [29.5, 31.23, (d) => T.pilotClose(d, { shake: 0.4 })], [31.23, 32.65, T.hand], [32.65, 33.23, T.handNear],
  [33.23, 35.07, T.rear],
  [35.07, 42.4, (d) => T.cockpit(d, { light: 'awan' })],
  [42.4, 43.73, (d) => T.diorama(d, { scene: 'gate', from: 0.2, to: 0.4, sun: [24, -22], cam: [[0, 85, 0], [6, 85, -26], [2, 85, -400]], fov: 40 })],
  [43.73, 45.4, time([0, '-02:15.00', GREEN], [0.62, '-02:15.00', WHITE, true])],
  [45.4, 46.82, near(T.closeS, -0.15)],
  [46.82, 48.82, (d) => T.cockpit(d, { light: 'golden', shake: 0.7 })],
  [48.82, 52.4, (d) => T.overShoulder(d, { from: 1 })], [52.4, 55.82, T.frontRoll],
  [55.82, 57.48, (d) => T.pilotClose(d, { light: 'dusk', shake: 1.2, fov: 32 })],
  [57.48, 58.4, (d) => T.overShoulder(d, { shake: 1.0 })], [58.4, 61.07, T.orbit],
  [61.07, 64.32, T.valley],
  [64.32, 65.57, time([0, '-00:40.45', WHITE, true])],
  [65.57, 66.57, (d) => T.diorama(d, { scene: 'cross', from: 0.19, to: 0.235, sun: [34, -110], cam: [[-60, 430, 370], [-56, 422, 362], [-56, 0, -10]], fov: 42 })],
  [66.57, 67.67, T.ridge], [67.67, 69.2, T.headOn], [69.2, 71.17, T.desertSide], [71.17, 71.9, T.desertWide],
  [71.9, 73.4, (d) => T.diorama(d, { scene: 'wall', from: 0.33, to: 0.385, sun: [48, -92], cam: [[185, 54, 400], [60, 54, 420], [22, 74, -60]], fov: 44 })],
  [73.4, 74.4, (d) => T.pilotClose(d, { fov: 30 })], [74.4, 75.23, T.hand], [75.23, 75.98, T.pullUp], [75.98, 77.42, T.dustRing],
  [77.42, 78.83, T.climb], [78.83, 80.32, T.climbFront],
  [80.32, 81.57, (d) => T.diorama(d, { scene: 'wall', from: 0.63, to: 0.675, sun: [30, 32], cam: [[-310, 318, 96], [-280, 304, 96], [0, 140, -58]], fov: 37 })],
  [81.57, 82.73, T.climbSide], [82.73, 84.98, (d) => T.frontRoll(d, { light: 'golden' })], [84.98, 86.15, T.topDown],
  [86.15, 87.15, (d) => T.diorama(d, { scene: 'bowl', from: 0.425, to: 0.445, sun: [42, -62], cam: [[-50, 62, 480], [-46, 60, 472], [64, 112, 0]], roll: -3, fov: 42 })],
  [87.15, 87.98, (d) => T.frontRoll(d, { light: 'golden' })], [87.98, 88.73, (d) => T.overShoulder(d, { shake: 0.8, light: 'golden', from: 1 })],
  [88.73, 89.9, (d) => T.pilotClose(d, { fov: 34, shake: 0.8 })], [89.9, 90.9, T.canopyDust], [90.9, 91.57, (d) => T.pilotClose(d, { fov: 28 })], [91.57, 92.57, T.handNear],
  [92.57, 93.65, mfd()], [93.65, 94.07, (d) => T.pilotClose(d, { fov: 32 })], [94.07, 95.07, mfd()], [95.07, 95.57, T.hand],
  [95.57, 96.4, T.bombs], [96.4, 96.9, (d) => T.pilotClose(d, { fov: 30 })], [96.9, 97.32, T.handNear], [97.32, 98.2, T.hand],
  [98.2, 99.08, T.levelOff], [99.08, 100.57, T.desertFar],
  [100.57, 102.73, (d) => T.diorama(d, { scene: 'bowl', from: 0.765, to: 0.79, sun: [42, -62], cam: [[20, 235, 330], [-70, 262, 450], [-44, 82, -30]], roll: -4, fov: 42 })],
  [102.73, 103.9, time([0, '-00:07.48', WHITE, true])],
  [103.9, 105.98, near(T.closeS, -0.18)],
  [105.98, 107.4, (d) => hud(d, { type: 'gwarn', steps: G })],
  [107.4, 108.57, (d) => T.cockpit(d, { light: 'golden', shake: 1.2 })], [108.57, 109.73, T.handNear],
  [109.73, 110.98, mfd(1)], [110.98, 112.07, (d) => T.pilotClose(d, { fov: 42, shake: 0.8 })], [112.07, 112.82, mfd(2)],
  [112.82, 114.32, T.explosion],
  [114.32, 115.32, time([0, '-00:00.16', GREEN])],
  [115.32, 116.65, near(T.closeS, -0.15)], [116.65, 117.6, T.closeN],
];

export const shots = [];
let cursor = 0;
for (const [a, b, make] of PLAN) {
  if (a !== cursor) console.warn(`[shots] celah/tumpang tindih pada ${cursor}s -> ${a}s`);
  const d = b - a;
  const s = make(d, a);
  s.duration = d;
  s.id = `${s.id}@${a}`;
  s.name = `${s.name} (${fmt(a)} – ${fmt(b)})`;
  s.aspect = aspectAt(a);
  s.timeRange = [a, b];
  shots.push(s);
  cursor = b;
}
function fmt(t) { return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; }
