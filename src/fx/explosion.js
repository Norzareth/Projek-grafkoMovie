import * as THREE from 'three';

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Ledakan debu: posisi partikel adalah fungsi waktu (aman untuk scrub / loncat shot). */
export function createExplosion(scene, at) {
  const N = 420;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

  const vel = new Float32Array(N * 3);
  let s = 12345;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < N; i++) {
    const th = rnd() * Math.PI * 2;
    const ph = Math.acos(1 - rnd() * 0.85);          // setengah bola ke atas
    const sp = 18 + rnd() * 80;
    vel[i * 3] = Math.sin(ph) * Math.cos(th) * sp;
    vel[i * 3 + 1] = Math.cos(ph) * sp * 0.9;
    vel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * sp;
  }

  const mat = new THREE.PointsMaterial({
    map: puffTexture(), size: 70, sizeAttenuation: true, transparent: true,
    depthWrite: false, opacity: 0.85, color: 0xc9a06a,
  });
  const points = new THREE.Points(geo, mat);
  points.position.set(at[0], at[1], at[2]);
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);

  const flash = new THREE.PointLight(0xffa040, 0, 500, 2);
  flash.position.set(at[0], at[1] + 12, at[2]);
  scene.add(flash);

  const TOTAL = 6;
  return {
    object: points,
    /** t = detik sejak ledakan; t < 0 menyembunyikan efek. */
    update(t) {
      if (t < 0 || t > TOTAL) { points.visible = false; flash.intensity = 0; return; }
      points.visible = true;
      const k = 1.5;
      const grow = (1 - Math.exp(-t * k)) / k;
      for (let i = 0; i < N; i++) {
        pos[i * 3] = vel[i * 3] * grow;
        pos[i * 3 + 1] = Math.max(0, vel[i * 3 + 1] * grow - 4.9 * t * t * 0.5);
        pos[i * 3 + 2] = vel[i * 3 + 2] * grow;
      }
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 0.85 * Math.max(0, 1 - t / TOTAL);
      mat.size = 70 + t * 25;
      flash.intensity = 30000 * Math.exp(-t * 6);
    },
  };
}
