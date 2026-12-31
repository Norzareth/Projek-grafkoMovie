import * as THREE from 'three';

// Awan di sekitar jalur pendakian (0:29 - 0:42): bidang bertekstur transparan yang diam di dunia dan menghadap kamera.
// Jet terbang melewatinya, sementara lembah di bawahnya tetap terrain yang sama dengan shot lain.
const rnd = (n, k) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

/** Satu gumpalan awan: banyak lingkaran lembut, bagian bawah lebih kelabu. */
function cloudTexture(seed) {
  const W = 256, H = 128, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  for (let i = 0; i < 150; i++) {
    const a = rnd(i, seed) * 6.283, q = Math.sqrt(rnd(i, seed + 1));
    const x = W / 2 + Math.cos(a) * q * W * 0.36, y = H * 0.56 + Math.sin(a) * q * H * 0.26, r = 6 + (1 - q) * 20 + rnd(i, seed + 2) * 10;
    const light = Math.round(255 - 70 * THREE.MathUtils.smoothstep(y, H * 0.45, H * 0.85));
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${light},${light},${light},0.32)`); gr.addColorStop(1, `rgba(${light},${light},${light},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function createClouds(scene, from, to, flightAt) {
  const group = new THREE.Group(), maps = [1, 11, 21].map(cloudTexture), plane = new THREE.PlaneGeometry(1, 0.5);
  const add = (i, x, y, z, size) => {
    const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: maps[i % 3], color: new THREE.Color(1.75, 1.62, 1.3), transparent: true, depthWrite: false }));
    m.position.set(x, y, z);
    m.scale.setScalar(size);
    group.add(m);
  };
  const mid = flightAt(37).pos;
  for (let i = 0; i < 80; i++) {                                              // hamparan awan di kiri, kanan, dan belakang jalur
    const side = i % 2 ? 1 : -1, far = rnd(i, 1);
    add(i, mid.x + side * (130 + far * 1500), mid.y - 110 + rnd(i, 2) * 420 * (0.4 + far), mid.z - 1900 + rnd(i, 3) * 2500, 170 + 420 * far * rnd(i, 4) + 120 * far);
  }
  for (let i = 0; i < 9; i++) {                                               // gumpalan yang ditembus jet
    const p = flightAt(36 + i * 0.24).pos;
    add(i, p.x + (rnd(i, 6) - 0.5) * 70, p.y + (rnd(i, 7) - 0.5) * 50, p.z, 70 + 50 * rnd(i, 8));
  }
  group.visible = false;
  scene.add(group);
  return {
    object: group,
    update(time, on, camera) {
      group.visible = on && time >= from && time < to;
      if (!group.visible) return;
      for (const m of group.children) {
        m.lookAt(camera.position);                                           // selalu menghadap kamera, tetap tegak terhadap cakrawala
        m.material.opacity = 0.92 * THREE.MathUtils.smoothstep(m.position.distanceTo(camera.position), 8, 60);   // memudar saat menempel di lensa
      }
    },
  };
}
