import * as THREE from 'three';

// Pegunungan jauh dan garis-garis jalur di gurun, supaya arah dan kecepatan terasa.
const rnd = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

export function createScenery(parent) {
  const scene = new THREE.Group();
  parent.add(scene);
  const rock = new THREE.MeshLambertMaterial({ color: 0x6f6455, flatShading: true });
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 1.5 - Math.PI * 0.25;          // setengah lingkar di ujung gurun
    const r = 2500 + rnd(i, 1) * 500, h = 160 + rnd(i, 2) * 260;
    const geo = new THREE.ConeGeometry(300 + rnd(i, 3) * 260, h, 14, 7);
    const p = geo.attributes.position;
    for (let v = 0; v < p.count; v++) {                  // punggungan kasar, bukan piramida
      const x = p.getX(v), y = p.getY(v), z = p.getZ(v);
      const k = Math.sin(x * 0.031 + z * 0.017 + i) * Math.cos(z * 0.043 - y * 0.02);
      p.setXYZ(v, x * (1 + 0.28 * k), y * (0.82 + 0.3 * Math.sin(x * 0.023 + z * 0.029 + i * 3)), z * (1 + 0.28 * k));
    }
    const m = new THREE.Mesh(geo.toNonIndexed(), rock);
    m.geometry.computeVertexNormals();
    m.position.set(Math.cos(a) * r, h / 2 - 20, 1700 + Math.sin(a) * r);
    m.rotation.y = rnd(i, 4) * 6;
    scene.add(m);
  }
  const track = new THREE.MeshBasicMaterial({ color: 0x6e5a3c, transparent: true, opacity: 0.28, depthWrite: false });
  const strip = (x, z, w, len, yaw) => {
    if (Math.hypot(x, z - 2500) < 260) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2), track);
    m.position.set(x, 0.7, z);
    m.rotation.y = yaw;
    scene.add(m);
  };
  for (let i = 0; i < 90; i++) strip((rnd(i, 5) - 0.5) * 900, 1150 + rnd(i, 6) * 1600, 2 + rnd(i, 7) * 5, 30 + rnd(i, 8) * 160, (rnd(i, 9) - 0.5) * 1.2);
  return scene;
}
