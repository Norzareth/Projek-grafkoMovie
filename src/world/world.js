import * as THREE from 'three';

// ---------- noise sederhana (tanpa library) ----------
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
function fbm(x, y) {
  let amp = 0.5, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < 5; i++) {
    sum += vnoise(x * f, y * f) * amp;
    norm += amp; amp *= 0.5; f *= 2.03;
  }
  return sum / norm;
}

export function heightAt(x, z) {
  const n = fbm(x * 0.0012 + 10, z * 0.0012 + 10);
  return Math.pow(n, 2.2) * 520;
}

// ---------- jet placeholder (hidung = +Z) ----------
function buildJet() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x6f7780, roughness: 0.6, metalness: 0.3, flatShading: true });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 10, 8), mat);
  body.rotateX(Math.PI / 2);
  g.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.2, 8), mat);
  nose.rotateX(Math.PI / 2);
  nose.position.z = 6.6;
  g.add(nose);

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.8, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.1, metalness: 0.8 })
  );
  canopy.scale.set(0.9, 0.8, 2.2);
  canopy.position.set(0, 0.85, 2.2);
  g.add(canopy);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(12, 0.15, 4), mat);
  wing.position.z = -1;
  g.add(wing);

  const stab = new THREE.Mesh(new THREE.BoxGeometry(5, 0.12, 1.8), mat);
  stab.position.set(0, 0, -4.6);
  g.add(stab);

  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.6, 2), mat);
    fin.position.set(side * 1.1, 1.4, -4.4);
    fin.rotation.z = -side * 0.25;
    g.add(fin);
  }
  return g;
}

// ---------- dunia ----------
export function createWorld(scene) {
  const haze = new THREE.Color(0xd2c7ae);
  scene.background = haze;
  scene.fog = new THREE.Fog(haze, 600, 5500);

  scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x8a7350, 0.9));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
  sun.position.set(-800, 600, 400);
  scene.add(sun);

  // terrain low-poly
  const SIZE = 6000, SEG = 220;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0xc9a66b), rock = new THREE.Color(0x6b5a48), grass = new THREE.Color(0x6f7d45);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const t = Math.min(h / 380, 1);
    c.copy(sand).lerp(grass, Math.min(t * 2.2, 1) * 0.6).lerp(rock, Math.max(t - 0.35, 0) * 1.6);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  scene.add(terrain);

  // jalur terbang jet (loop, tinggi relatif terhadap terrain)
  const pts = [];
  const N = 20;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const x = Math.cos(a) * 1500 + Math.sin(a * 3) * 250;
    const z = Math.sin(a) * 1100 + Math.cos(a * 2) * 250;
    pts.push(new THREE.Vector3(x, heightAt(x, z) + 45, z));
  }
  const path = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
  const pathLength = path.getLength();

  const jet = buildJet();
  scene.add(jet);

  const SPEED = 140; // unit/detik
  const _p = new THREE.Vector3(), _q = new THREE.Vector3();
  function updateJet(time) {
    const u = ((time * SPEED) / pathLength) % 1;
    path.getPointAt(u, _p);
    path.getPointAt((u + 0.003) % 1, _q);
    jet.position.copy(_p);
    jet.lookAt(_q);                              // +Z menghadap arah terbang
    jet.rotateZ(Math.sin(time * 0.7) * 0.35);    // banking pelan
    jet.updateMatrixWorld(true);
  }

  return { terrain, jet, updateJet, path };
}
