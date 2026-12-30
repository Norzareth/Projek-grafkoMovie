// Tata letak dunia: lokasi ruang rapat, orang-orang di dalamnya, dan titik target ledakan.
import { heightAt, floorCenter } from '../world/terrainMath.js';

// Ruang rapat (meeting_room) dipindah jauh dari ngarai supaya tidak terlihat dari luar.
// Koordinat "raw" = koordinat asli model; roomPos() mengubahnya ke koordinat dunia.
export const ROOM_RAW_CENTER = [18.35, 0, -14.73];
export const ROOM_WORLD_CENTER = [-9000, 0, 0];
export const ROOM_OFFSET = [
  ROOM_WORLD_CENTER[0] - ROOM_RAW_CENTER[0],
  0,
  ROOM_WORLD_CENTER[2] - ROOM_RAW_CENTER[2],
];
export const roomPos = (x, y, z) => [x + ROOM_OFFSET[0], y + ROOM_OFFSET[1], z + ROOM_OFFSET[2]];

// Orang di ruang rapat (koordinat raw ruangan). yaw: 0 = menghadap +Z, PI = -Z, -PI/2 = -X, PI/2 = +X.
// Model berpose berdiri diturunkan sampai pinggul sejajar dudukan (kaki tertutup meja).
// duduk di kursi yang ada di dua sisi panjang meja (urutan: close-up N, S, E, W)
export const PEOPLE = [
  { model: 'man',       x: 17.55, z: -15.65, yaw: Math.PI / 2 },
  { model: 'commander', x: 19.4,  z: -15.65, yaw: -Math.PI / 2 },
  { model: 'woman',     x: 17.55, z: -13.7,  yaw: Math.PI / 2 },
  { model: 'man',       x: 19.4,  z: -13.7,  yaw: -Math.PI / 2 },
];
export const SEAT_HEIGHT = 1;

// Titik target ledakan: dasar ngarai di sepanjang jalur terbang.
const TZ = 2500;
const TX = floorCenter(TZ);
export const TARGET = [TX, heightAt(TX, TZ), TZ];
