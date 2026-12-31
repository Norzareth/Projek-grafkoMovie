import * as THREE from 'three';
import { ridged } from './terrainMath.js';

// Pegunungan jauh dan garis-garis jalur di gurun, supaya arah dan kecepatan terasa.
const rnd = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

export function createScenery(parent) {
  const scene = new THREE.Group();
  parent.add(scene);
  scene.add(createRange());
  const track = new THREE.MeshBasicMaterial({ color: 0xc9ab74, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 });
  const strip = (x, z, w, len, yaw) => {
    if (Math.hypot(x, z - 2500) < 260) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2), track);
    m.position.set(x, 0.7, z);
    m.rotation.y = yaw;
    scene.add(m);
  };
  for (let i = 0; i < 90; i++) strip((rnd(i, 5) - 0.5) * 1500, 560 + rnd(i, 6) * 2740, 1.5 + rnd(i, 7) * 3, 60 + rnd(i, 8) * 420, (rnd(i, 9) - 0.5) * 1.2);
  return scene;
}

/** Tinggi pegunungan cakrawala di (x, z). Dipakai juga untuk collision kamera. */
export function rangeHeight(x, z) {
  const f = (Math.hypot(x, z - 2300) - 3300) / 1700;
  if (f <= 0 || f > 1 || (Math.abs(x) < 3000 && z < 580)) return 0;
  const n = ridged(x * 0.0013 + 9, z * 0.0013 + 4, 5);
  return Math.sin(Math.min(1, f * 1.25) * Math.PI * 0.62) * (60 + 330 * n * n);
}

/** Deretan pegunungan rendah di cakrawala, mengelilingi gurun. */
function createRange() {
  const A = 300, R = 26, P = [], C = [], idx = [];
  for (let i = 0; i <= A; i++) for (let j = 0; j <= R; j++) {
    const a = (i / A) * Math.PI * 2, f = j / R, r = 3300 + f * 1700;
    const x = Math.cos(a) * r, z = 2300 + Math.sin(a) * r;
    const h = rangeHeight(x, z);
    P.push(x, j === 0 ? -12 : h, z);
    const c = 0.75 + 0.5 * ridged(x * 0.006, z * 0.006, 2);
    C.push(0.2 * c, 0.155 * c, 0.1 * c);
    if (i < A && j < R) { const k = i * (R + 1) + j, m = k + R + 1; idx.push(k, k + 1, m, m, k + 1, m + 1); }
  }
  // bagian yang berada di atas terrain lembah dibuang
  const inside = (k) => Math.abs(P[k * 3]) < 3000 && P[k * 3 + 2] < 580;
  for (let i = idx.length - 3; i >= 0; i -= 3) if (inside(idx[i]) || inside(idx[i + 1]) || inside(idx[i + 2])) idx.splice(i, 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}
