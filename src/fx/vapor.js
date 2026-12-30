import * as THREE from 'three';

// Uap air putih dari akar sayap saat jet berbelok tajam (0:06 dan 1:01). Fungsi murni dari waktu timeline.
const RANGES = [[5.9, 8.4], [61.07, 62.6]];
const LIFE = 0.85, N = 64;
const rnd = (n, k) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

export function createVapor(scene, stateAt) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c), group = new THREE.Group();
  scene.add(group);
  for (let i = 0; i < N * 2; i++) group.add(new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xf4efe0, transparent: true, depthWrite: false })));
  const v = new THREE.Vector3();
  return {
    object: group,
    update(time, on) {
      const r = on && RANGES.find(([a, b]) => time >= a && time < b + LIFE);
      group.visible = !!r;
      if (!r) return;
      group.children.forEach((s, i) => {
        const k = i >> 1, side = i % 2 ? 1 : -1, age = ((k + (time * N / LIFE) % 1) / N) * LIFE, born = time - age;
        s.visible = born >= r[0] - 0.6 && born <= r[1];
        if (!s.visible) return;
        const st = stateAt(born), f = age / LIFE;
        s.position.copy(v.set(side * 2.6, 0.5, -2.5).applyQuaternion(st.quat)).add(st.pos);
        s.position.y -= age * 3;
        s.scale.setScalar(0.7 + f * 5 + rnd(k, 1) * f * 1.5);
        s.material.opacity = 0.34 * (1 - f) * Math.min(1, age * 14) * (0.7 + 0.3 * rnd(k, 2));
      });
    },
  };
}
