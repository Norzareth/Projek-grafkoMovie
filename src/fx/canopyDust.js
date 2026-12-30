import * as THREE from 'three';

// Butiran debu transparan yang melesat melewati kanopi (shot 'canopy-dust'). Ruang lokal jet, hidung +Z.
const rnd = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

export function createCanopyDust(jet) {
  const N = 380, NEAR = 7, FAR = 40;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  const pos = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(c), color: new THREE.Color(1.6, 1.42, 1.12), size: 0.17, fog: false, transparent: true, opacity: 0.5, depthWrite: false,
  }));
  points.frustumCulled = false; points.visible = false;
  jet.add(points);
  return {
    object: points,
    update(time, on) {
      points.visible = on;
      if (!on) return;
      for (let i = 0; i < N; i++) {
        const f = (rnd(i, 1) + time * (0.8 + rnd(i, 2))) % 1;
        const a = rnd(i, 3) * 6.28, r = 1 + rnd(i, 4) * 9;
        pos.set([Math.cos(a) * r, 0.8 + Math.sin(a) * r, FAR - (FAR - NEAR) * f], i * 3);
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
