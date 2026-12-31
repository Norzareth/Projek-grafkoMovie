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
//  lighting : 'golden' | 'noon' | 'dusk' | 'tactical' | 'radar' | 'indoor'
//  dof      : { focus: 'jet' | jarak(m), aperture, maxblur } atau null
//  mount    : true = kamera terpasang di badan jet, jadi horizon ikut miring saat jet berguling
//  speed    : kekuatan motion blur di tepi layar (0..0.3)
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

// ---------- template kamera ----------
const T = {
  // --- ruang rapat ---
  roomWide: (d) => ({ id: 'room-wide', name: 'Ruang briefing (wide)', type: 'lookat', space: 'world', lighting: 'indoor', collision: 'none', shake: 0.15,
    keys: [{ t: 0, pos: r(23.6, 2.0, -10.4), target: r(18.3, 1.0, -14.6), roll: 0, fov: 50 },
           { t: d, pos: r(23.0, 1.9, -10.9), target: r(18.3, 1.0, -14.6), roll: 0, fov: 46, ease: 'inOut' }] }),
  closeN: (d) => ({ id: 'room-N', name: 'Close-up peserta (utara)', type: 'lookat', space: 'world', lighting: 'indoor', collision: 'none', shake: 0.2,
    dof: { focus: 1.7, aperture: 0.003, maxblur: 0.008 },
    keys: [{ t: 0, pos: r(18.6, 1.32, -14.95), target: r(18.45, 1.25, -16.5), roll: 0, fov: 30 },
           { t: d, pos: r(18.6, 1.32, -14.95), target: r(18.45, 1.25, -16.5), roll: 0, fov: 25, ease: 'inOut' }] }),
  closeS: (d) => ({ id: 'room-S', name: 'Close-up komandan', type: 'lookat', space: 'world', lighting: 'indoor', collision: 'none', shake: 0.2,
    dof: { focus: 1.7, aperture: 0.003, maxblur: 0.008 },
    keys: [{ t: 0, pos: r(18.35, 1.32, -14.4), target: r(18.45, 1.25, -12.7), roll: 0, fov: 30 },
           { t: d, pos: r(18.35, 1.32, -14.4), target: r(18.45, 1.25, -12.7), roll: 0, fov: 25, ease: 'inOut' }] }),
  closeE: (d) => ({ id: 'room-E', name: 'Close-up peserta (timur)', type: 'lookat', space: 'world', lighting: 'indoor', collision: 'none', shake: 0.2,
    dof: { focus: 1.6, aperture: 0.003, maxblur: 0.008 },
    keys: [{ t: 0, pos: r(19.1, 1.32, -14.6), target: r(20.65, 1.25, -14.6), roll: 0, fov: 30 },
           { t: d, pos: r(19.1, 1.32, -14.6), target: r(20.65, 1.25, -14.6), roll: 0, fov: 25, ease: 'inOut' }] }),
  closeW: (d) => ({ id: 'room-W', name: 'Close-up peserta (barat)', type: 'lookat', space: 'world', lighting: 'indoor', collision: 'none', shake: 0.2,
    dof: { focus: 1.6, aperture: 0.003, maxblur: 0.008 },
    keys: [{ t: 0, pos: r(17.3, 1.32, -14.6), target: r(15.75, 1.25, -14.6), roll: 0, fov: 30 },
           { t: d, pos: r(17.3, 1.32, -14.6), target: r(15.75, 1.25, -14.6), roll: 0, fov: 25, ease: 'inOut' }] }),

  // --- radar ---
  // pemandangan radar 3D: lihat src/world/diorama.js. cam = [posisi awal, posisi akhir, target, roll, fov]
  diorama: (d, o) => ({ id: 'radar-' + o.scene, name: 'Radar 3D: ' + o.scene, type: 'lookat', space: 'world', lighting: 'radar', collision: 'none', shake: 0, sunElev: o.sun[0], sunAzim: o.sun[1],
    diorama: { scene: o.scene, from: o.from, to: o.to },
    keys: [0, 1].map((k) => ({ t: k * d, pos: [9000 + o.cam[k][0], o.cam[k][1], o.cam[k][2]], target: [9000 + o.cam[2][0], o.cam[2][1], o.cam[2][2]], roll: o.roll ?? 0, fov: o.fov ?? 38 })) }),

  // --- jet dari luar ---
  // jet miring 90 derajat, dilihat dari sisi atas badannya: jauh (dengan uap air), lalu dekat
  knifeFar: (d) => ({ id: 'knife-far', name: 'Jet miring 90° (jauh)', type: 'lookat', space: 'jetyaw', lighting: 'golden', collision: 'full', shake: 0.6, speed: 0.06,
    dof: { focus: 'jet', aperture: 0.0002, maxblur: 0.005 },
    keys: [{ t: 0, pos: [-105, 6, 25], target: [0, 4, -9], roll: 0, fov: 20 },
           { t: d, pos: [-105, 40, 5], target: [0, 0, 2], roll: 0, fov: 17 }] }),
  knifeNear: (d) => ({ id: 'knife-near', name: 'Jet miring 90° (dekat)', type: 'lookat', space: 'jetyaw', lighting: 'golden', collision: 'ground', shake: 1.2, speed: 0.16,
    dof: { focus: 'jet', aperture: 0.0006, maxblur: 0.008 },
    keys: [{ t: 0, pos: [-38, 12, -2], target: [0, 0, -4], roll: 0, fov: 20 },
           { t: d, pos: [-38, 12, 3], target: [0, -1, 1], roll: 0, fov: 20 }] }),
  hillPass: (d) => ({ id: 'hill-pass', name: 'Jet kecil di depan perbukitan', type: 'lookat', space: 'jetyaw', lighting: 'golden', collision: 'full', shake: 0.3, speed: 0.05,
    keys: [{ t: 0, pos: [-120, 34, 30], target: [0, 6, -14], roll: 0, fov: 34 },
           { t: d, pos: [-105, 52, 6], target: [0, -2, 4], roll: 0, fov: 26 }] }),
  rear: (d) => ({ id: 'rear', name: 'Jet dari belakang (afterburner)', type: 'lookat', space: 'jetyaw', lighting: 'golden', collision: 'ground', shake: 0.5,
    keys: [{ t: 0, pos: [1.2, 5.4, -18.7], target: [0.3, -0.6, 0], roll: -4, fov: 26 },
           { t: d, pos: [3.2, 7, -22], target: [-1, -1.5, 0], roll: -8, fov: 40, ease: 'inOut' }] }),
  // jet muncul dari lembah, mendekat, miring kiri-kanan, lalu lewat di atas kamera
  valley: (d) => ({ id: 'valley', name: 'Jet meliuk keluar dari lembah', type: 'lookat', space: 'jetstart', lighting: 'dusk', collision: 'ground', shake: 0.7, track: [0.8, 1.5],
    dof: { focus: 'jet', aperture: 0.00012, maxblur: 0.006 },
    keys: [{ t: 0, pos: [-75, -4, 513], target: [-9, 8, 96], roll: 0, fov: 18 },
           { t: 0.9, pos: [-75, -4, 513], target: [-9, 8, 96], roll: 0, fov: 11, ease: 'inOut' },
           { t: 1.6, pos: [-75, -4, 513], target: [-9, 8, 96], roll: 0, fov: 8.5 },
           { t: 2.4, pos: [-75, -4, 513], target: [-9, 8, 96], roll: 0, fov: 4.8 },
           { t: d, pos: [-75, -4, 513], target: [-9, 8, 96], roll: 0, fov: 4.2 }] }),
  // Orbit 360° mengelilingi jet di dalam lembah. Tidak ada di video; ditambahkan untuk rubrik Orbit Rotate.
  orbit: (d) => ({ id: 'orbit', name: 'Orbit 360° mengelilingi jet', type: 'orbit', space: 'jetyaw', lighting: 'dusk', collision: 'full', shake: 0.1,
    dof: { focus: 'jet', aperture: 0.0006, maxblur: 0.008 },
    keys: [{ t: 0, angle: 180, radius: 34, height: 6, target: [0, 0.5, 1], roll: 0, fov: 34 },
           { t: d, angle: 540, radius: 20, height: 9, target: [0, 0.5, 1], roll: 0, fov: 34 }] }),
  ridge: (d) => ({ id: 'ridge', name: 'Sapuan lereng, jet muncul di balik bukit', type: 'lookat', space: 'jetstart', lighting: 'golden', collision: 'ground', shake: 0.8, speed: 0.22, track: [0.25, 0.85, [0, -10, 0]],
    keys: [{ t: 0, pos: [120, -90, 60], target: [-160, -80, 210], roll: 0, fov: 26 },
           { t: d, pos: [120, -90, 60], target: [-60, -20, 260], roll: 0, fov: 26 }] }),
  headOn: (d) => ({ id: 'head-on', name: 'Jet dari depan bawah', type: 'lookat', space: 'jetyaw', lighting: 'golden', collision: 'ground', shake: 1.4,
    dof: { focus: 40, aperture: 0.0005, maxblur: 0.006 },
    keys: [{ t: 0, pos: [0, -13, 31], target: [0, -1, 0], roll: 0, fov: 24 },
           { t: d, pos: [2, -34, 76], target: [-1, -3, 0], roll: 0, fov: 24 }] }),
  desertSide: (d) => ({ id: 'desert-side', name: 'Terbang rendah di gurun', type: 'lookat', space: 'jetyaw', lighting: 'golden', sunElev: 62, shadowRange: 120, collision: 'ground', shake: 0.4, speed: 0.05,
    keys: [{ t: 0, pos: [-150, 74, 120], target: [0, -4, 4], roll: 0, fov: 11 },
           { t: d, pos: [-150, 68, 96], target: [0, -4, -5], roll: 0, fov: 11 }] }),
  desertWide: (d) => ({ id: 'desert-wide', name: 'Jet mendekat rendah (wide)', type: 'lookat', space: 'jetstart', lighting: 'golden', collision: 'ground', shake: 0,
    keys: [{ t: 0, pos: [3, -15, 150], target: [0, 4, 0], roll: 0, fov: 22 },
           { t: d, pos: [3, -15, 150], target: [0, 9, 0], roll: 0, fov: 22 }] }),
  pullUp: (d) => ({ id: 'pull-up', name: 'Jet mulai menanjak (belakang)', type: 'lookat', space: 'jetyaw', lighting: 'golden', collision: 'ground', shake: 1,
    keys: [{ t: 0, pos: [0, -2, -34], target: [0, 1.5, 0], roll: 0, fov: 26 },
           { t: d, pos: [0, -4, -40], target: [0, 1, 0], roll: 0, fov: 26 }] }),
  dustRing: (d) => ({ id: 'dust-ring', name: 'Cincin debu di gurun (wide)', type: 'lookat', space: 'jetstart', lighting: 'golden', collision: 'ground', shake: 0,
    keys: [{ t: 0, pos: [0, -40, -270], target: [0, 14, 0], roll: 0, fov: 24 },
           { t: d, pos: [0, -40, -270], target: [0, 30, 0], roll: 0, fov: 28 }] }),
  climb: (d) => ({ id: 'climb', name: 'Jet menanjak dan berguling', type: 'lookat', space: 'jetyaw', lighting: 'golden', collision: 'ground', shake: 1,
    keys: [{ t: 0, pos: [15, -14, -30], target: [0, 1, 0], roll: 0, fov: 27 },
           { t: d, pos: [8, -26, -34], target: [0, -8, 0], roll: 0, fov: 27, ease: 'inOut' }] }),
  climbFront: (d) => ({ id: 'climb-front', name: 'Jet menanjak ke arah kamera, debu di belakang', type: 'lookat', space: 'jetyaw', lighting: 'golden', collision: 'ground', shake: 0.5,
    keys: [{ t: 0, pos: [2, 74, 40], target: [0, 9, 0], roll: 0, fov: 22 },
           { t: d, pos: [1, 24, 21], target: [0, 4, 0], roll: 0, fov: 30, ease: 'in' }] }),
  climbSide: (d) => ({ id: 'climb-side', name: 'Jet berguling saat menanjak', type: 'lookat', space: 'jetyaw', lighting: 'golden', collision: 'ground', shake: 0.6, speed: 0.06,
    keys: [{ t: 0, pos: [44, 24, -14], target: [0, 1, 5], roll: 0, fov: 32 },
           { t: d, pos: [56, 9, -20], target: [0, 5, 3], roll: 0, fov: 30 }] }),
  // tepat di atas punggung jet yang menukik; hidung mengarah ke bawah layar
  topDown: (d) => ({ id: 'top-down', name: 'Jet menukik, dari atas (pitch -90°)', type: 'euler', space: 'jet', lighting: 'golden', collision: 'ground', shake: 0.6,
    keys: [{ t: 0, pos: [0, 30, 1], rot: [-90, 180, 6], fov: 40, ease: 'in' },
           { t: d, pos: [2, 120, 24], rot: [-90, 180, -4], fov: 40 }] }),
  // di bawah perut jet: dua bom lepas ke arah target
  bombs: (d) => ({ id: 'bombs', name: 'Bom dilepas (dari bawah jet)', type: 'lookat', space: 'jet', mount: true, near: 0.5, lighting: 'golden', collision: 'none', shake: 1,
    keys: [{ t: 0, pos: [0, -2.7, -11], target: [0, -5.2, 2], roll: 0, fov: 62 },
           { t: d, pos: [0, -2.7, -11], target: [0, -5.6, 2], roll: 0, fov: 62 }] }),
  levelOff: (d) => ({ id: 'level-off', name: 'Jet menarik naik di atas gurun', type: 'lookat', space: 'jetstart', lighting: 'golden', collision: 'ground', shake: 0.8, speed: 0.08, track: [0, 0],
    keys: [{ t: 0, pos: [0, 24, 78], target: [0, 0, 0], roll: 0, fov: 13 },
           { t: d, pos: [0, 34, 78], target: [0, 0, 0], roll: 0, fov: 36 }] }),
  desertFar: (d) => ({ id: 'desert-far', name: 'Gurun luas, jet titik kecil di langit', type: 'lookat', space: 'jetstart', lighting: 'golden', collision: 'ground', shake: 0,
    keys: [{ t: 0, pos: [-30, -150, -680], target: [0, -20, 0], roll: 0, fov: 28 },
           { t: d, pos: [-30, -150, -680], target: [0, 110, 0], roll: 0, fov: 28 }] }),

  // --- kokpit ---
  pilotClose: (d, o = {}) => ({ id: 'pilot-close', name: 'Close-up wajah pilot', type: 'lookat', space: 'jet', mount: true, speed: o.speed ?? 0, lighting: o.light ?? 'golden', collision: 'none', shake: o.shake ?? 0.15,
    dof: { focus: 1.4, aperture: 0.004, maxblur: 0.01 },
    keys: [{ t: 0, pos: [0.25, 0.75, 5.55], target: [0.05, 0.62, 4.25], roll: 0, fov: o.fov ?? 24 },
           { t: d, pos: [0.25, 0.75, 5.55], target: [0.05, 0.62, 4.25], roll: 0, fov: (o.fov ?? 24) - 2 }] }),
  hand: (d) => ({ id: 'hand', name: 'Insert tangan pada tuas', type: 'lookat', space: 'jet', mount: true, lighting: 'golden', collision: 'none', shake: 0.1,
    dof: { focus: 0.8, aperture: 0.006, maxblur: 0.012 },
    keys: [{ t: 0, pos: [-0.55, 0.45, 5.05], target: [-0.07, 0.03, 4.47], roll: 0, fov: 30 },
           { t: d, pos: [-0.55, 0.45, 5.05], target: [-0.07, 0.03, 4.47], roll: 0, fov: 24, ease: 'inOut' }] }),
  handNear: (d) => ({ id: 'hand-near', name: 'Jempol di tombol tuas (dekat)', type: 'lookat', space: 'jet', mount: true, lighting: 'golden', collision: 'none', shake: 0.1,
    dof: { focus: 0.8, aperture: 0.006, maxblur: 0.012 },
    keys: [{ t: 0, pos: [-0.55, 0.45, 5.05], target: [-0.07, 0.03, 4.47], roll: 0, fov: 30 },
           { t: d, pos: [-0.55, 0.45, 5.05], target: [-0.07, 0.03, 4.47], roll: 0, fov: 24, ease: 'inOut' }] }),
  cockpit: (d, o = {}) => ({ id: 'cockpit-front', name: 'Kamera depan kokpit', type: 'lookat', space: 'jet', mount: true, speed: o.speed ?? 0.12, lighting: o.light ?? 'noon', collision: 'none', shake: o.shake ?? 0.3,
    keys: [{ t: 0, pos: [0.2, 0.8, 5.9], target: [0.1, 0.55, 4.2], roll: o.roll0 ?? 0, fov: 40 },
           { t: d, pos: [0.2, 0.78, d < 2 ? 5.8 : 5.2], target: [0.1, 0.55, 4.2], roll: o.roll1 ?? 0, fov: d < 2 ? 39 : 30, ease: 'inOut' }] }),
  overShoulder: (d, o = {}) => {
    // from 1: pilot di sisi kanan layar, selain itu di sisi kiri
    const [pos, target] = o.from === 1 ? [[0.27, 0.82, 3.45], [-0.35, 0.45, 6.5]] : [[-0.29, 0.7, 3.66], [-0.12, 0.5, 6.5]];
    return { id: 'over-shoulder', name: 'Over-shoulder', type: 'lookat', space: 'jet', mount: true, speed: 0.2, lighting: o.light ?? 'dusk', collision: 'none', shake: o.shake ?? 0.8,
      keys: [{ t: 0, pos, target, roll: 0, fov: 58 },
             { t: d / 2, pos, target, roll: -3, fov: 60 },
             { t: d, pos, target, roll: 2, fov: 58 }] };
  },
  // pitch + yaw + zoom dari key kamera; roll 360° datang dari jet yang berguling (kamera terpasang di jet)
  frontRoll: (d, o = {}) => ({ id: 'front-roll', name: 'Jet berguling dilihat dari depan kokpit (pitch, yaw, roll, zoom)', type: 'euler', space: 'jet', speed: 0.2, lighting: o.light ?? 'dusk', collision: 'none', shake: 0.5,
    keys: [{ t: 0,         pos: [0, 1.0, 6.05], rot: [-9, 180, 0],     fov: 58 },
           { t: d * 0.3,   pos: [0, 1.0, 6.05], rot: [-7, 182, 2],     fov: 54 },   // pitch naik + yaw kiri + zoom in
           { t: d * 0.6,   pos: [0, 1.0, 6.05], rot: [-10, 178, -2],   fov: 56 },   // pitch turun + yaw kanan
           { t: d,         pos: [0, 1.0, 6.05], rot: [-9, 180, 0],     fov: 58 }] }),
  canopyDust: (d) => ({ id: 'canopy-dust', name: 'Dari dalam kokpit, kanopi berdebu', type: 'lookat', space: 'jet', mount: true, speed: 0.12, dust: true, lighting: 'golden', collision: 'none', shake: 0.6,
    keys: [{ t: 0, pos: [0, 0.6, 4.5], target: [0, 0.42, 8], roll: 0, fov: 60 },
           { t: d, pos: [0, 0.6, 4.56], target: [0, 0.4, 8], roll: 3, fov: 60 }] }),

  // --- ledakan ---
  explosion: (d) => ({ id: 'explosion', name: 'Bom mengenai bangunan sasaran', type: 'lookat', space: 'world', lighting: 'golden', collision: 'ground', shake: 0.8,
    fx: { type: 'explosion', at: 0.42 },
    dof: { focus: 110, aperture: 0.00004, maxblur: 0.006 },
    keys: [{ t: 0, pos: [TARGET[0] - 34, TARGET[1] + 9, TARGET[2] - 74], target: [TARGET[0] - 30, TARGET[1] + 95, TARGET[2]], roll: 0, fov: 40 },
           { t: 0.2, pos: [TARGET[0] - 34, TARGET[1] + 9, TARGET[2] - 74], target: [TARGET[0] - 26, TARGET[1] + 78, TARGET[2]], roll: 0, fov: 40, ease: 'inOut' },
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
  [5.92, 8.72, T.knifeFar], [8.72, 10.5, T.knifeNear], [10.5, 12.25, (d) => T.pilotClose(d, { shake: 0.5 })],
  [12.25, 13.67, near(T.closeN, -0.15)], [13.67, 15.25, T.closeW], [15.25, 17, near(T.closeE, -0.12)], [17, 17.83, T.closeN],
  [17.83, 19.25, near(T.closeS, 0.1)], [19.25, 20.42, T.closeN], [20.42, 21.67, near(T.closeW, -0.12)], [21.67, 22.42, T.closeE],
  [22.42, 24.75, T.hillPass],
  [24.75, 26.17, time([0, '-04:00.00', GREEN], [0.5, '-02:15.00', GREEN])],
  [26.17, 27, near(T.closeN, 0.12)], [27, 28, near(T.closeW, 0.1)], [28, 29.5, near(T.closeS, -0.18)],
  [29.5, 31.23, (d) => T.pilotClose(d, { shake: 0.4 })], [31.23, 32.65, T.hand], [32.65, 33.23, T.handNear],
  [33.23, 35.07, T.rear],
  [35.07, 42.4, (d) => T.cockpit(d, { light: 'noon', speed: 0 })],
  [42.4, 43.73, (d) => T.diorama(d, { scene: 'gate', from: 0.2, to: 0.4, sun: [24, -22], cam: [[0, 85, 0], [6, 85, -26], [2, 85, -400]], fov: 40 })],
  [43.73, 45.4, time([0, '-02:15.00', GREEN], [0.62, '-02:15.00', WHITE, true])],
  [45.4, 46.82, near(T.closeS, -0.15)],
  [46.82, 48.82, (d) => T.cockpit(d, { light: 'golden', shake: 0.7, speed: 0.16 })],
  [48.82, 52.4, (d) => T.overShoulder(d, { from: 1 })], [52.4, 55.82, T.frontRoll],
  [55.82, 57.48, (d) => T.pilotClose(d, { light: 'dusk', shake: 1.2, speed: 0.12, fov: 32 })],
  [57.48, 58.4, (d) => T.overShoulder(d, { shake: 1.0 })], [58.4, 61.07, T.orbit],
  [61.07, 64.32, T.valley],
  [64.32, 65.57, time([0, '-00:40.45', WHITE, true])],
  [65.57, 66.57, (d) => T.diorama(d, { scene: 'cross', from: 0.19, to: 0.235, sun: [34, -110], cam: [[-60, 430, 370], [-56, 422, 362], [-56, 0, -10]], fov: 42 })],
  [66.57, 67.9, T.ridge], [67.9, 69.23, T.headOn], [69.23, 71.23, T.desertSide], [71.23, 71.9, T.desertWide],
  [71.9, 73.4, (d) => T.diorama(d, { scene: 'wall', from: 0.33, to: 0.385, sun: [48, -92], cam: [[185, 54, 400], [60, 54, 420], [22, 74, -60]], fov: 44 })],
  [73.4, 74.4, (d) => T.pilotClose(d, { fov: 30 })], [74.4, 75.23, T.hand], [75.23, 75.98, T.pullUp], [75.98, 77.48, T.dustRing],
  [77.48, 78.9, T.climb], [78.9, 80.32, T.climbFront],
  [80.32, 81.57, (d) => T.diorama(d, { scene: 'wall', from: 0.63, to: 0.675, sun: [30, 32], cam: [[-310, 318, 96], [-280, 304, 96], [0, 140, -58]], fov: 37 })],
  [81.57, 82.73, T.climbSide], [82.73, 84.98, (d) => T.frontRoll(d, { light: 'golden' })], [84.98, 86.15, T.topDown],
  [86.15, 87.15, (d) => T.diorama(d, { scene: 'bowl', from: 0.425, to: 0.445, sun: [42, -62], cam: [[-50, 62, 480], [-46, 60, 472], [64, 112, 0]], roll: -3, fov: 42 })],
  [87.15, 87.98, (d) => T.frontRoll(d, { light: 'golden' })], [87.98, 88.73, (d) => T.overShoulder(d, { shake: 0.8, light: 'golden', from: 1 })],
  [88.73, 89.9, (d) => T.pilotClose(d, { fov: 34, shake: 0.8 })], [89.9, 90.9, T.canopyDust], [90.9, 91.57, (d) => T.pilotClose(d, { fov: 28 })], [91.57, 92.57, T.handNear],
  [92.57, 93.65, mfd()], [93.65, 94.07, (d) => T.pilotClose(d, { fov: 32 })], [94.07, 95.07, mfd()], [95.07, 95.57, T.hand],
  [95.57, 96.4, T.bombs], [96.4, 96.9, (d) => T.pilotClose(d, { fov: 30 })], [96.9, 97.32, T.handNear], [97.32, 98.2, T.hand],
  [98.2, 99.23, T.levelOff], [99.23, 100.57, T.desertFar],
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
  const s = make(d);
  s.duration = d;
  s.id = `${s.id}@${a}`;
  s.name = `${s.name} (${fmt(a)} – ${fmt(b)})`;
  s.aspect = aspectAt(a);
  s.timeRange = [a, b];
  shots.push(s);
  cursor = b;
}
function fmt(t) { return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; }
