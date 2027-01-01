import * as THREE from 'three';

// Pasir terangkat oleh hembusan jet saat terbang rendah / menanjak di atas gurun.
// Dihitung dari waktu timeline, jadi tetap sama saat digeser maju-mundur.
const RATE = 45, LIFE = 3.2;
const rnd = (n, k) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

export function createDowndraft(scene, flightAt, heightAt) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 40; i++) {                        // gumpalan tidak rata, bukan bola halus
    const x = 64 + (rnd(i, 1) - 0.5) * 70, y = 64 + (rnd(i, 2) - 0.5) * 70, r = 10 + rnd(i, 3) * 20;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.28)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  const map = new THREE.CanvasTexture(c);
  const puffs = Array.from({ length: Math.ceil(RATE * LIFE) }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xf0d09a, transparent: true, depthWrite: false }));
    s.visible = false;
    scene.add(s);
    return s;
  });

  // cincin debu yang mengembang di tempat jet menarik naik (1:15), seperti donat asap
  const RING_AT = 75.55, ring = Array.from({ length: 90 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xe2c48a, transparent: true, depthWrite: false }));
    s.visible = false; scene.add(s);
    return s;
  });
  const c0 = flightAt(RING_AT).pos;
  const updateRing = (time, hidden) => ring.forEach((s, i) => {
    const t = time - RING_AT - 0.1 * rnd(i, 3);
    s.visible = !hidden && t > 0 && t < 8;
    if (!s.visible) return;
    const e = 1 - Math.exp(-t * 1.3), R = 5 + 30 * e, r = 1.5 + 7 * e, th = (i / 90) * 6.283 + rnd(i, 1) * 0.1, ph = rnd(i, 2) * 6.283 + t * 1.6;
    const q = R + r * Math.cos(ph);
    s.position.set(c0.x + Math.cos(th) * q, heightAt(c0.x, c0.z) + r * 1.05 + r * Math.sin(ph) + 1, c0.z + Math.sin(th) * q);
    s.scale.setScalar(4 + 8 * e + rnd(i, 4) * 6);
    s.material.rotation = rnd(i, 5) * 6.28;
    s.material.opacity = 0.5 * Math.min(1, t * 5) * (1 - t / 8);
  });

  return (time, hidden, camera) => {
    updateRing(time, hidden);
    const newest = Math.floor(time * RATE);
    puffs.forEach((s, k) => {
      const n = newest - k, born = n / RATE, age = time - born;
      s.visible = false;
      if (hidden || born < 0 || age > LIFE) return;
      const p = flightAt(born).pos;
      if (p.z < 560 || p.distanceTo(flightAt(time).pos) > 600) return;   // hanya gurun, bukan adegan lain
      const climb = Math.max(0, flightAt(born + 0.3).pos.y - p.y) / 0.3;  // menanjak = semburan lebih kuat
      const power = THREE.MathUtils.clamp((230 - p.y + heightAt(p.x, p.z)) / 140, 0, 1) * (1 + 0.2 * Math.min(climb / 60, 1));
      if (power <= 0.05) return;
      const side = n % 2 ? 1 : -1, f = age / LIFE, ease = 1 - (1 - f) * (1 - f);
      const x = p.x + side * (5 + ease * (20 + 30 * rnd(n, 4)) * power);
      const z = p.z + (rnd(n, 5) - 0.5) * 14;
      s.position.set(x, heightAt(x, z) + 2 + ease * (6 + 22 * rnd(n, 6)) * power, z);
      s.scale.setScalar((5 + ease * (20 + 30 * rnd(n, 8))) * (0.6 + 0.4 * power));   // ukuran acak, tidak seperti kubah
      s.material.rotation = rnd(n, 7) * 6.28;
      s.material.opacity = Math.min(1, age * 6) * (1 - f) * 0.6 * Math.min(power, 1);
      // puff yang menempel di lensa dipudarkan supaya tidak menutup layar
      s.material.opacity *= THREE.MathUtils.smoothstep(s.position.distanceTo(camera.position), 25, 110);
      s.visible = true;
    });
  };
}
