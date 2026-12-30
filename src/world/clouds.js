import * as THREE from 'three';

// Lautan awan untuk shot kokpit di atas awan (0:35 - 0:42). Hanya tampil di rentang itu.
const rnd = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

export function createClouds(scene, flightAt, from, to) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const a = rnd(i, 1) * 6.28, d = Math.sqrt(rnd(i, 2)) * 82;
    const x = 128 + Math.cos(a) * d, y = 138 + Math.sin(a) * d * 0.5, r = 18 + rnd(i, 3) * 28;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.3)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  }
  const map = new THREE.CanvasTexture(c);
  const mats = [0xdfe3e8, 0xc3cad3, 0xa3adb9].map((color) => new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, opacity: 0.7, fog: false }));
  const group = new THREE.Group();
  const a = flightAt(from).pos, b = flightAt(to - 0.01).pos;
  for (let i = 0; i < 46; i++) {
    const s = new THREE.Sprite(mats[i % 3]);
    const f = rnd(i, 4) * 2.0 - 0.95;                      // lebih banyak di belakang jet (arah pandang kamera)
    const side = (rnd(i, 5) - 0.5) * 2;
    const size = 260 + rnd(i, 6) * 380;
    s.position.set(
      a.x + (b.x - a.x) * f + side * 1100 + Math.sign(side) * 200,
      a.y - 300 - rnd(i, 7) * 90 + (Math.abs(side) > 0.55 ? 170 * rnd(i, 8) : 0),
      a.z + (b.z - a.z) * f,
    );
    s.scale.set(size, size * 0.6, 1);
    s.material.rotation = 0;
    group.add(s);
  }
  // lapisan awan rata di bawah jet: menutup daratan dengan satu draw call
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 512;
  const sg = sheet.getContext('2d');
  sg.fillStyle = '#9fa9b5'; sg.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const x = rnd(i, 11) * 512, y = rnd(i, 12) * 512, r = 14 + rnd(i, 13) * 46, l = 175 + rnd(i, 14) * 70;
    for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
      if (x + dx < -r || x + dx > 512 + r || y + dy < -r || y + dy > 512 + r) continue;
      const gr = sg.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, `rgba(${l},${l + 3},${l + 8},0.55)`); gr.addColorStop(1, `rgba(${l},${l + 3},${l + 8},0)`);
      sg.fillStyle = gr; sg.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    }
  }
  const deckMap = new THREE.CanvasTexture(sheet);
  deckMap.colorSpace = THREE.SRGBColorSpace;
  deckMap.wrapS = deckMap.wrapT = THREE.RepeatWrapping; deckMap.repeat.set(11, 11); deckMap.anisotropy = 8;
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: deckMap }));
  deck.position.set(a.x, a.y - 330, a.z);
  group.add(deck);

  group.visible = false;
  scene.add(group);
  return { object: group, update(time, on) { group.visible = on && time >= from && time < to; } };
}
