import * as THREE from 'three';

// Diorama radar: gunung 3D tersendiri (jauh dari dunia utama) dengan lintasan dan target.
export const DIORAMA = [9000, 0, 0];
const rough = (x, z) => Math.sin(x * 0.045 + z * 0.02) * 9 + Math.sin(x * 0.11 - z * 0.07) * 5 + Math.sin(z * 0.19 + x * 0.013) * 4;
const ridge = (x) => 25 + 190 * Math.pow(Math.min(Math.abs(x) / 260, 1), 1.7);
const height = (x, z) => ridge(x) * (1 - 0.35 * Math.abs(z + 20) / 140) + rough(x, z) * 1.6;

export function createDiorama(scene) {
  const group = new THREE.Group();
  group.position.set(...DIORAMA);
  group.visible = false;
  const geo = new THREE.PlaneGeometry(640, 240, 90, 36).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, z > 118 ? -90 + rough(x, z) : height(x, z));      // tepi depan turun jadi tebing
  }
  const flatGeo = geo.toNonIndexed();
  flatGeo.computeVertexNormals();
  const n = flatGeo.attributes.normal, q = flatGeo.attributes.position;
  const col = [];
  const light = new THREE.Vector3(-0.5, 0.7, 0.5).normalize(), v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    const c = 0.015 + 0.16 * Math.max(0, v.fromBufferAttribute(n, i).dot(light)) + 0.025 * Math.abs(Math.sin(q.getX(i) * 0.31));
    col.push(c * 0.9, c, c * 1.05);
  }
  flatGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  group.add(new THREE.Mesh(flatGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(4000, 2400), new THREE.MeshBasicMaterial({ color: 0x0b1114, fog: false }));
  back.position.set(0, 0, -600);
  group.add(back);

  const top = (extra) => ({ depthTest: false, transparent: true, fog: false, ...extra });
  const path = new THREE.CatmullRomCurve3([-280, -200, -120, -50, 20, 100, 180, 270].map((x) => new THREE.Vector3(x, ridge(x) + 32, 70)));
  const tube = new THREE.Mesh(new THREE.TubeGeometry(path, 120, 1.6, 6), new THREE.MeshBasicMaterial(top({ color: 0x00e5ff })));
  const target = new THREE.Group();
  for (const r of [5, 13, 21, 29]) target.add(new THREE.Mesh(new THREE.RingGeometry(r - 1.6, r, 48), new THREE.MeshBasicMaterial(top({ color: 0xffffff, side: THREE.DoubleSide }))));
  target.position.set(0, ridge(0) - 12, 112);
  const dash = new THREE.Line(new THREE.BufferGeometry().setFromPoints([target.position, path.getPointAt(0.72)]), new THREE.LineDashedMaterial(top({ color: 0xffffff, dashSize: 9, gapSize: 6 })));
  dash.computeLineDistances();
  const jet = new THREE.Mesh(new THREE.ConeGeometry(7, 20, 3), new THREE.MeshBasicMaterial(top({ color: 0x9ff6ff })));
  [tube, target, dash, jet].forEach((o) => { o.renderOrder = 8; group.add(o); });
  scene.add(group);

  const up = new THREE.Vector3(0, 1, 0);
  return {
    object: group,
    /** f = 0..1 posisi jet di sepanjang lintasan */
    update(f) {
      const u = THREE.MathUtils.clamp(f, 0, 1);
      jet.position.copy(path.getPointAt(u));
      jet.quaternion.setFromUnitVectors(up, path.getTangentAt(u));
    },
  };
}
