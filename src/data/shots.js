// ============================================================
//  TIMELINE SHOT (0:00 - 1:57) — mengikuti laporan, detik demi detik.
//  Setiap shot = satu rentang waktu pada video referensi (reference_vid_grafkom.mp4).
//
//  type     : 'lookat' | 'orbit' | 'euler'      (lihat komentar di director.js)
//  space    : 'world'    koordinat dunia
//             'jet'      relatif ke jet (hidung +Z, atas +Y, kiri jet +X), ikut banking jet
//             'jetyaw'   relatif ke jet, hanya mengikuti arah hadap (tanpa pitch/roll)
//             'jetstart' relatif ke posisi & arah jet pada AWAL shot, lalu DIAM di dunia
//  collision: 'full' | 'ground' | 'none'
//  lighting : 'golden' | 'noon' | 'dusk' | 'tactical' | 'indoor'
//  dof      : { focus: 'jet' | jarak(m), aperture, maxblur } atau null
//  overlay  : HUD 2D di atas layar (time / gwarn / mfd)   fx: efek khusus (explosion)
//  Angka kamera adalah titik awal. Sesuaikan lewat Free cam (F) + Record pose (P).
// ============================================================
import { roomPos, TARGET } from './layout.js';

const AS_SCOPE = 2.39;     // 0:00 - 0:34
const AS_IMAX = 1.89;      // 0:34 - akhir
const aspectAt = (t) => (t < 34 ? AS_SCOPE : AS_IMAX);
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
  closeS: (d) => ({ id: 'room-S', name: 'Close-up peserta (selatan)', type: 'lookat', space: 'world', lighting: 'indoor', collision: 'none', shake: 0.2,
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

  // --- peta (tactical) ---
  map: (d, o = {}) => ({ id: 'map', name: 'Peta misi', type: 'lookat', space: 'jetyaw', lighting: 'tactical', collision: 'none', shake: 0,
    keys: [{ t: 0, pos: [0, o.h0 ?? 1500, -150], target: [0, 0, 300], roll: 0, fov: o.f0 ?? 30 },
           { t: d, pos: [0, o.h1 ?? 1450, -120], target: [0, 0, 300], roll: o.roll ?? 10, fov: o.f1 ?? 30, ease: 'inOut' }] }),

  // --- jet dari luar ---
  jetSide: (d) => ({ id: 'jet-side', name: 'Jet tracking (zoom in)', type: 'lookat', space: 'jet', lighting: 'golden', collision: 'full', shake: 0.25,
    dof: { focus: 'jet', aperture: 0.0006, maxblur: 0.008 },
    keys: [{ t: 0, pos: [14, -0.5, -16], target: [0, 0.3, 2], roll: 0, fov: 42 },
           { t: d, pos: [11, 0.6, -6], target: [0, 0.3, 2], roll: -3, fov: 20, ease: 'inOut' }] }),
  aerial: (d, o = {}) => ({ id: 'aerial', name: 'Aerial wide', type: 'lookat', space: 'jetyaw', lighting: 'golden', collision: 'full', shake: 0.1,
    keys: [{ t: 0, pos: [-90, 170, -260], target: [0, 0, 40], roll: 0, fov: 50 },
           { t: d, pos: [-60, 150, -120], target: [0, 0, 40], roll: o.roll ?? 4, fov: 50, ease: 'inOut' }] }),
  rear: (d) => ({ id: 'rear', name: 'Jet dari belakang (afterburner)', type: 'lookat', space: 'jet', lighting: 'golden', collision: 'full', shake: 0.2,
    keys: [{ t: 0, pos: [0.5, 1.8, -13], target: [0, 0, -6], roll: -3, fov: 28 },
           { t: d, pos: [1.5, 2.5, -22], target: [0, 0, -6], roll: -3, fov: 40, ease: 'inOut' }] }),
  orbit: (d) => ({ id: 'orbit', name: 'Orbit 360° mengelilingi jet', type: 'orbit', space: 'jet', lighting: 'dusk', collision: 'full', shake: 0.1,
    dof: { focus: 'jet', aperture: 0.0006, maxblur: 0.008 },
    keys: [{ t: 0, angle: 180, radius: 34, height: 6, target: [0, 0.5, 1], roll: 0, fov: 34 },
           { t: d, angle: 540, radius: 20, height: 9, target: [0, 0.5, 1], roll: 0, fov: 34 }] }),
  headOn: (d, o = {}) => ({ id: 'head-on', name: 'Wide head-on (kamera diam di tanah)', type: 'lookat', space: 'jetstart', lighting: 'golden', collision: 'ground', shake: 0.1,
    dof: { focus: 250, aperture: 0.00005, maxblur: 0.006 },
    keys: [{ t: 0, pos: [8, -236, 330], target: [0, -40, 0], roll: 0, fov: o.f0 ?? 25 },
           { t: d, pos: [8, -236, 330], target: [0, -40, 140 * d], roll: 0, fov: o.f1 ?? 18, ease: 'inOut' }] }),
  desertWide: (d) => ({ id: 'desert-wide', name: 'Wide gurun (kamera diam)', type: 'lookat', space: 'jetstart', lighting: 'golden', collision: 'ground', shake: 0,
    keys: [{ t: 0, pos: [30, -236, 420], target: [0, -120, 0], roll: 0, fov: 22 },
           { t: d, pos: [30, -236, 420], target: [0, -120, 100 * d], roll: 0, fov: 22 }] }),
  climb: (d) => ({ id: 'climb', name: 'Jet menanjak dari bawah', type: 'lookat', space: 'jetstart', lighting: 'golden', collision: 'ground', shake: 0.2,
    keys: [{ t: 0, pos: [10, -236, 60], target: [0, 0, 0], roll: 0, fov: 40 },
           { t: d, pos: [10, -236, 60], target: [0, 120, 160 * d], roll: 0, fov: 30, ease: 'inOut' }] }),
  topDown: (d) => ({ id: 'top-down', name: 'Jet dari atas (pitch -90°)', type: 'lookat', space: 'jetyaw', lighting: 'golden', collision: 'full', shake: 0.1,
    keys: [{ t: 0, pos: [0, 70, -2], target: [0, 0, 1], roll: 0, fov: 45 },
           { t: d, pos: [0, 75, -2], target: [0, 0, 1], roll: 0, fov: 45 }] }),

  // --- kokpit ---
  pilotClose: (d, o = {}) => ({ id: 'pilot-close', name: 'Close-up wajah pilot', type: 'lookat', space: 'jet', lighting: o.light ?? 'golden', collision: 'ground', shake: o.shake ?? 0.15,
    dof: { focus: 1.4, aperture: 0.004, maxblur: 0.01 },
    keys: [{ t: 0, pos: [0.25, 0.75, 5.55], target: [0.05, 0.62, 4.25], roll: 0, fov: 24 },
           { t: d, pos: [0.25, 0.75, 5.55], target: [0.05, 0.62, 4.25], roll: 0, fov: 22 }] }),
  hand: (d) => ({ id: 'hand', name: 'Insert tangan pada tuas', type: 'lookat', space: 'jet', lighting: 'golden', collision: 'ground', shake: 0.1,
    dof: { focus: 0.8, aperture: 0.006, maxblur: 0.012 },
    keys: [{ t: 0, pos: [-0.55, 0.45, 5.05], target: [-0.07, 0.03, 4.47], roll: 0, fov: 30 },
           { t: d, pos: [-0.55, 0.45, 5.05], target: [-0.07, 0.03, 4.47], roll: 0, fov: 24, ease: 'inOut' }] }),
  cockpit: (d, o = {}) => ({ id: 'cockpit-front', name: 'Kamera depan kokpit', type: 'lookat', space: 'jet', lighting: o.light ?? 'noon', collision: 'ground', shake: o.shake ?? 0.3,
    keys: [{ t: 0, pos: [0.2, 0.8, 5.9], target: [0.1, 0.55, 4.2], roll: o.roll0 ?? 0, fov: 40 },
           { t: d, pos: [0.2, 0.75, 5.2], target: [0.1, 0.55, 4.2], roll: o.roll1 ?? 6, fov: 30, ease: 'inOut' }] }),
  overShoulder: (d, o = {}) => ({ id: 'over-shoulder', name: 'Over-shoulder', type: 'lookat', space: 'jet', lighting: 'dusk', collision: 'ground', shake: o.shake ?? 0.8,
    keys: [{ t: 0, pos: [-0.5, 0.8, 3.4], target: [0.3, 0.5, 6.5], roll: 0, fov: 45 },
           { t: d / 2, pos: [-0.5, 0.8, 3.4], target: [0.3, 0.2, 7.0], roll: -25, fov: 50 },
           { t: d, pos: [-0.5, 0.8, 3.4], target: [0.3, 0.5, 6.5], roll: 10, fov: 45 }] }),
  frontRoll: (d) => ({ id: 'front-roll', name: 'Rotate: pitch, yaw, roll + zoom', type: 'euler', space: 'jet', lighting: 'dusk', collision: 'ground', shake: 0.3,
    keys: [{ t: 0,         pos: [0, 1.3, 8.0], rot: [0, 0, 0],      fov: 60 },
           { t: d * 0.25,  pos: [0, 1.3, 8.0], rot: [18, 0, 0],     fov: 50 },   // pitch naik + zoom in
           { t: d * 0.5,   pos: [0, 1.3, 8.0], rot: [-12, 28, 0],   fov: 40 },   // pitch turun + yaw kiri
           { t: d * 0.75,  pos: [0, 1.3, 8.0], rot: [0, -28, 90],   fov: 62 },   // yaw kanan + roll + zoom out
           { t: d,         pos: [0, 1.3, 8.0], rot: [0, 0, 360],    fov: 62 }] }),
  canopyDust: (d) => ({ id: 'canopy-dust', name: 'Dari dalam kokpit, kanopi berdebu', type: 'lookat', space: 'jet', lighting: 'golden', collision: 'ground', shake: 0.6,
    keys: [{ t: 0, pos: [0, 0.4, 4.4], target: [0.2, 0.6, 7.5], roll: 0, fov: 55 },
           { t: d, pos: [0, 0.4, 4.4], target: [0.2, 0.7, 7.5], roll: 3, fov: 55 }] }),

  // --- ledakan ---
  explosion: (d) => ({ id: 'explosion', name: 'Ledakan debu di target', type: 'lookat', space: 'world', lighting: 'golden', collision: 'ground', shake: 0.3,
    fx: { type: 'explosion', at: 0.15 },
    dof: { focus: 160, aperture: 0.00004, maxblur: 0.006 },
    keys: [{ t: 0, pos: [TARGET[0] - 70, TARGET[1] + 6, TARGET[2] - 160], target: [TARGET[0], TARGET[1] + 10, TARGET[2]], roll: 0, fov: 34 },
           { t: d, pos: [TARGET[0] - 70, TARGET[1] + 6, TARGET[2] - 160], target: [TARGET[0], TARGET[1] + 30, TARGET[2]], roll: 0, fov: 50, ease: 'out' }] }),
};

// ---------- overlay 2D (HUD) ----------
const hud = (d, overlay) => ({ id: 'hud', name: `HUD ${overlay.type}`, type: 'lookat', space: 'world', lighting: 'tactical', collision: 'none', shake: 0, overlay,
  keys: [{ t: 0, pos: [0, 10, 10], target: [0, 0, 0], roll: 0, fov: 30 }, { t: d, pos: [0, 10, 10], target: [0, 0, 0], roll: 0, fov: 30 }] });
const TIME_GREEN = '#6dff8a';
const TIME_WHITE = '#e6f4ff';

// ---------- urutan sesuai laporan: [mulai, selesai, pembuat] (detik pada video referensi) ----------
const PLAN = [
  [0, 3, T.roomWide], [3, 4, (d) => T.map(d, { roll: 6 })], [4, 6, T.closeN],
  [6, 11, T.jetSide], [11, 12, T.pilotClose],
  [12, 15, T.closeW], [15, 17, T.closeE], [17, 20, T.closeS], [20, 22, T.closeN],
  [22, 25, T.aerial],
  [25, 26, (d) => hud(d, { type: 'time', from: '-02:15.00', to: '-02:14.00', color: TIME_GREEN })],
  [26, 28, T.closeE], [28, 29, T.closeW],
  [29, 31, (d) => T.pilotClose(d, { shake: 0.4 })],
  [31, 33, T.hand],
  [33, 35, T.rear],
  [35, 42, (d) => T.cockpit(d, { light: 'noon' })],
  [42, 44, (d) => T.map(d, { h0: 1100, h1: 1000, roll: 5 })],
  [44, 45, (d) => hud(d, { type: 'time', from: '-02:14.75', to: '-02:13.75', color: TIME_GREEN })],
  [45, 47, T.closeN],
  [47, 49, (d) => T.cockpit(d, { light: 'dusk', shake: 0.7, roll0: 15, roll1: -15 })],
  [49, 52, (d) => T.overShoulder(d)],
  [52, 56, T.frontRoll],
  [56, 61, (d) => T.overShoulder(d, { shake: 1.0 })],
  [61, 64, T.orbit],
  [64, 66, (d) => hud(d, { type: 'time', from: '-00:40.25', to: '-00:39.25', color: TIME_WHITE })],
  [66, 67, T.map],
  [67, 70, T.jetSide], [70, 72, (d) => T.headOn(d)],
  [72, 73, (d) => T.map(d, { h0: 1100, h1: 1000, roll: 5 })],
  [73, 74, (d) => T.pilotClose(d, { light: 'golden' })],
  [74, 75, T.hand],
  [75, 76, T.rear], [76, 77, T.desertWide],
  [77, 79, T.climb], [79, 80, (d) => T.aerial(d, { roll: -4 })],
  [80, 82, T.map],
  [82, 83, (d) => T.aerial(d, { roll: -12 })],
  [83, 85, T.frontRoll],
  [85, 86, T.topDown],
  [86, 87, T.map],
  [87, 88, (d) => T.cockpit(d, { light: 'dusk', shake: 0.7 })], [88, 89, (d) => T.overShoulder(d, { shake: 0.9 })], [89, 90, (d) => T.cockpit(d, { light: 'dusk', shake: 0.7 })],
  [90, 91, T.canopyDust],
  [91, 92, T.pilotClose],
  [92, 93, T.hand],
  [93, 95, (d) => hud(d, { type: 'mfd' })],
  [95, 96, T.hand], [96, 97, T.pilotClose], [97, 98, T.hand],
  [98, 99, (d) => T.headOn(d, { f0: 30, f1: 24 })],
  [99, 101, T.desertWide],
  [101, 103, (d) => T.map(d, { h0: 1200, h1: 900, f0: 30, f1: 18, roll: 0 })],
  [103, 104, (d) => hud(d, { type: 'time', from: '-00:06.75', to: '-00:05.75', color: TIME_WHITE })],
  [104, 106, T.closeN],
  [106, 107, (d) => hud(d, { type: 'gwarn', text: '8.5 G' })],
  [107, 109, (d) => T.cockpit(d, { light: 'golden', shake: 0.7 })],
  [109, 110, T.hand],
  [110, 111, (d) => hud(d, { type: 'mfd' })], [111, 112, T.pilotClose], [112, 113, (d) => hud(d, { type: 'mfd' })],
  [113, 114, T.explosion],
  [114, 115, (d) => hud(d, { type: 'time', from: '-00:00.16', to: '-00:00.00', color: TIME_GREEN })],
  [115, 117, T.closeN],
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
function fmt(t) { return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
// pecah shot 33-35 di 34 detik agar perpindahan letterbox terjadi tepat di 0:34
{
  const i = shots.findIndex((s) => s.timeRange[0] === 33);
  const s = shots[i];
  const d1 = 1, d2 = s.duration ?? 2;
  const mk = (from, to, aspect, tag) => {
    const c = T.rear(to - from);
    c.duration = to - from;
    c.id = `${c.id}@${from}${tag}`; c.name = `${c.name} (${fmt(from)} – ${fmt(to)})`; c.aspect = aspect; c.timeRange = [from, to];
    return c;
  };
  shots.splice(i, 1, mk(33, 34, AS_SCOPE, 'a'), mk(34, 35, AS_IMAX, 'b'));
}
