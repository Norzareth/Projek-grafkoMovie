import * as THREE from 'three';

// Detail permukaan: tekstur bintik tanah.
const rnd = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

/** Tekstur abu-abu terang yang menambah relief dan corak tanah dari dekat. */
export function groundTexture(repeat) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const x = rnd(i, 1) * 512, y = rnd(i, 2) * 512, r = 1 + rnd(i, 3) ** 3 * 22;
    const dark = rnd(i, 4) > 0.45;
    g.fillStyle = dark ? 'rgba(90,85,78,0.13)' : 'rgba(255,255,255,0.16)';
    for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {       // sambungan mulus
      if (x + dx < -r || x + dx > 512 + r || y + dy < -r || y + dy > 512 + r) continue;
      g.beginPath(); g.ellipse(x + dx, y + dy, r, r * 0.6, rnd(i, 5) * 3, 0, 7); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}
