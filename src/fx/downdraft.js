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
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xdcc8a0, transparent: true, depthWrite: false }));
    s.visible = false;
    scene.add(s);
    return s;
  });

  return (time, hidden, camera) => {
    const newest = Math.floor(time * RATE);
    puffs.forEach((s, k) => {
      const n = newest - k, born = n / RATE, age = time - born;
      s.visible = false;
      if (hidden || born < 0 || age > LIFE) return;
      const p = flightAt(born).pos;
      if (p.z < 950 || p.distanceTo(flightAt(time).pos) > 600) return;   // hanya gurun, bukan adegan lain
      const climb = Math.max(0, flightAt(born + 0.3).pos.y - p.y) / 0.3;  // menanjak = semburan lebih kuat
      const power = THREE.MathUtils.clamp((230 - p.y) / 140, 0, 1) * (1 + Math.min(climb / 60, 1));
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
