// ============================================================
//  DATA SHOT — di sinilah "camerawork" kamu diatur.
//
//  Tiap shot:
//   id, name   : label
//   duration   : detik
//   aspect     : 2.39 (scope) atau 1.89 (IMAX-ish). Di video referensi:
//                0:00–0:34 = 2.39, mulai ±0:34 = 1.89.
//   space      : 'world' -> koordinat dunia
//                'jet'   -> koordinat relatif terhadap jet (hidung jet = +Z,
//                           atas = +Y, kanan jet = -X). Cocok untuk kamera kokpit,
//                           over-shoulder, dan tracking.
//   shake      : kekuatan handheld (0 = tidak ada, 1 = lumayan terasa)
//   keys[]     : { t, pos:[x,y,z], target:[x,y,z], roll(derajat), fov(derajat vertikal), ease? }
//                ease (opsional, berlaku untuk segmen setelah key ini):
//                'linear' | 'in' | 'out' | 'inOut'
//
//  Cara mengisi angka paling mudah: pakai Free cam (F), atur pose kamera,
//  lalu tekan P -> baris key tersalin ke clipboard, paste ke sini.
//  Minimal 2 key per shot (key pertama t=0, terakhir t=duration).
// ============================================================

export const shots = [
  {
    id: 'map',
    name: 'Peta top-down',
    duration: 6,
    aspect: 2.39,
    space: 'world',
    shake: 0,
    keys: [
      { t: 0, pos: [0, 1100, 500],   target: [0, 0, 0],     roll: 0, fov: 30 },
      { t: 6, pos: [250, 1000, 150], target: [250, 0, -500], roll: 10, fov: 30, ease: 'inOut' },
    ],
  },
  {
    id: 'chase',
    name: 'Tracking jet dari belakang-atas',
    duration: 6,
    aspect: 2.39,
    space: 'jet',
    shake: 0.2,
    keys: [
      { t: 0, pos: [10, 6, -26], target: [0, 0, 6], roll: 0,  fov: 32 },
      { t: 6, pos: [-6, 3, -18], target: [0, 0, 6], roll: -4, fov: 32, ease: 'inOut' },
    ],
  },
  {
    id: 'cockpit',
    name: 'Kokpit depan (placeholder)',
    duration: 6,
    aspect: 1.89,
    space: 'jet',
    shake: 0.5,
    keys: [
      { t: 0, pos: [0, 2.2, 7],  target: [0, 1.5, -6], roll: 0, fov: 40 },
      { t: 6, pos: [0, 2.0, 5.5], target: [0, 1.5, -6], roll: 6, fov: 34, ease: 'inOut' },
    ],
  },
  {
    id: 'valley',
    name: 'Over-shoulder lembah (placeholder)',
    duration: 6,
    aspect: 1.89,
    space: 'jet',
    shake: 0.8,
    keys: [
      { t: 0, pos: [-1.2, 3.2, 1.0], target: [6, 2, 20], roll: 0,   fov: 45 },
      { t: 3, pos: [-1.2, 3.2, 1.0], target: [5, 1, 22], roll: -25, fov: 50 },
      { t: 6, pos: [-1.2, 3.2, 1.0], target: [4, 2, 22], roll: 10,  fov: 45 },
    ],
  },
];
