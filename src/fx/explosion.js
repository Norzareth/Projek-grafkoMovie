import * as THREE from 'three';

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 46; i++) {                     // gumpalan tidak rata, bukan bola halus
    const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 36, r = 9 + rnd() * 17;
    const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const l = 170 + rnd() * 85;
    gr.addColorStop(0, `rgba(${l},${l},${l},0.42)`);
    gr.addColorStop(1, `rgba(${l},${l},${l},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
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
  const col = new Float32Array(N * 3), base = [];
  for (let i = 0; i < N; i++) {
    const th = rnd() * Math.PI * 2, kind = rnd();
    let out, up;
    if (kind < 0.5) { out = 4 + rnd() * 26; up = 40 + rnd() * 130; }        // kolom debu ke atas
    else if (kind < 0.82) { out = 60 + rnd() * 90; up = 4 + rnd() * 22; }   // gelombang debu di tanah
    else { out = 30 + rnd() * 90; up = 50 + rnd() * 110; }                  // serpihan gelap terlempar
    vel[i * 3] = Math.cos(th) * out; vel[i * 3 + 1] = up; vel[i * 3 + 2] = Math.sin(th) * out;
    const l = kind < 0.82 ? 0.55 + rnd() * 0.45 : 0.12 + rnd() * 0.12;
    base.push([0.80 * l, 0.62 * l, 0.40 * l]);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

  const mat = new THREE.PointsMaterial({
    map: puffTexture(), size: 34, sizeAttenuation: true, transparent: true,
    depthWrite: false, opacity: 0.8, vertexColors: true,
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
      const fire = Math.exp(-t * 7);                 // kilat api di awal, lalu menjadi debu
      for (let i = 0; i < N; i++) {
        const hot = fire * (i % 3 ? 1 : 0.35);
        col[i * 3] = base[i][0] + (3.2 - base[i][0]) * hot;
        col[i * 3 + 1] = base[i][1] + (1.3 - base[i][1]) * hot;
        col[i * 3 + 2] = base[i][2] + (0.3 - base[i][2]) * hot;
      }
      geo.attributes.color.needsUpdate = true;
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 0.8 * Math.max(0, 1 - t / TOTAL);
      mat.size = 26 + 30 * Math.min(1, t * 2) + t * 14;
      flash.intensity = 30000 * Math.exp(-t * 6);
    },
  };
}
