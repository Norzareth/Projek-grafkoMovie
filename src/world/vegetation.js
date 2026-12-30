import * as THREE from 'three';

// Detail permukaan: tekstur bintik tanah dan semak (InstancedMesh, satu draw call per petak).
const rnd = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

/** Tekstur abu-abu terang yang dikalikan ke warna terrain, supaya permukaan tidak polos. */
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

export function createVegetation(parent, heightAt, floorCenter) {
  const group = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(1, 0);      // 20 segitiga: ada ribuan semak
  const gp = geo.attributes.position;
  for (let i = 0; i < gp.count; i++) {                     // gumpalan tidak rata, bukan bola
    const x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i), k = 0.8 + 0.35 * Math.sin(x * 5 + y * 3) * Math.cos(z * 4 - y * 2);
    gp.setXYZ(i, x * k, y * k * 0.75, z * k);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const PER = 700;
  let n = 0;
  for (let z0 = -2700; z0 < 500; z0 += 400) {              // petak sepanjang ngarai
    const m = new THREE.InstancedMesh(geo, mat, PER);
    for (let i = 0; i < PER; i++, n++) {
      const z = z0 + rnd(n, 1) * 400;
      const x = floorCenter(z) + (rnd(n, 2) - 0.5) * 2 * (30 + rnd(n, 3) * 330);
      const y = heightAt(x, z);
      const slope = Math.abs(heightAt(x + 5, z) - y) + Math.abs(heightAt(x, z + 5) - y);
      const s = slope > 17 || y < 6 ? 0 : 0.8 + rnd(n, 4) ** 3 * 4.2;
      dummy.position.set(x, y + s * 0.3, z);
      dummy.rotation.y = rnd(n, 5) * 6;
      dummy.scale.set(s, s * (0.7 + rnd(n, 6) * 0.6), s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, col.setRGB(0.055 + rnd(n, 7) * 0.05, 0.07 + rnd(n, 8) * 0.04, 0.025));
    }
    m.receiveShadow = true;
    m.computeBoundingSphere();
    group.add(m);
  }
  parent.add(group);
  return group;
}
