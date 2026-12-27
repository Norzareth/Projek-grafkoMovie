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
export const PEOPLE = [
  { model: 'man',       x: 18.45, z: -17.55, yaw: 0 }, //soldier timur
  { model: 'commander', x: 18.45, z: -11.67, yaw: Math.PI }, //soldier di utara
  { model: 'woman',   x: 20.7,  z: -14.6,  yaw: -Math.PI / 2 },//soldier selatan
  { model: 'man',     x: 15.7,  z: -14.6,  yaw: Math.PI / 2 },//soldier barat
];
export const SEAT_HEIGHT = 1;

// Titik target ledakan: dasar ngarai di sepanjang jalur terbang.
const TZ = 1900;
const TX = floorCenter(TZ);
export const TARGET = [TX, heightAt(TX, TZ), TZ];
