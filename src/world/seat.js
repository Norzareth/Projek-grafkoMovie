import * as THREE from 'three';

// Membengkokkan mesh orang berdiri menjadi pose duduk (juga untuk model tanpa tulang).
// Ruang lokal holder: kaki di y = 0, menghadap +Z.
const sm = THREE.MathUtils.smoothstep;

export function seatPerson(holder, person, dropArms, idlers, phase, bend = 1.15) {
  holder.updateMatrixWorld(true);
  const meshes = [];
  person.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const baked = meshes.map((o) => {
    if (o.isSkinnedMesh) o.skeleton.update();
    const src = o.geometry.attributes.position;
    const pts = Array.from({ length: src.count }, (_, i) => o.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(o.matrixWorld));
    return { o, pts };
  });
  const box = new THREE.Box3();
  baked.forEach((b) => b.pts.forEach((p) => box.expandByPoint(p)));
  const h = box.max.y - box.min.y, c = box.getCenter(new THREE.Vector3()), y0 = box.min.y;
  const shX = 0.11 * h, shY = 0.79 * h, hipY = 0.52 * h, kneeY = 0.28 * h, w = 0.04 * h;
  let hand = { x: 0, y: shY };
  baked.forEach((b) => b.pts.forEach((p) => { p.x -= c.x; p.z -= c.z; p.y -= y0; if (p.x > hand.x) hand = { x: p.x, y: p.y }; }));
  const spread = Math.max(0, Math.atan2(hand.x - shX, shY - hand.y) - 0.14);

  let back = 0;
  const skinned = [];
  for (const { o, pts } of baked) {
    for (const p of pts) {
      const arm = sm(Math.abs(p.x), 0.1 * h, 0.135 * h) * sm(p.y, 0.36 * h, 0.42 * h);
      if (arm > 0) {
        const s = Math.sign(p.x);
        if (dropArms) {                                   // turunkan lengan pose-A
          const a = -s * spread * arm, dx = p.x - s * shX, dy = p.y - shY;
          p.x = s * shX + dx * Math.cos(a) - dy * Math.sin(a);
          p.y = shY + dx * Math.sin(a) + dy * Math.cos(a);
        }
        const elbow = 0.62 * h, f = bend * arm * sm(-p.y, -elbow - w, -elbow + w);   // lengan bawah ke pangkuan
        const dy = p.y - elbow, dz = p.z;
        p.y = elbow + dy * Math.cos(f) + dz * Math.sin(f);
        p.z = dz * Math.cos(f) - dy * Math.sin(f);
      }
      const leg = 1 - arm;
      if (leg <= 0 || p.y > hipY + w) continue;
      const a = (Math.PI / 2) * sm(-p.y, -hipY - w, -hipY + w) * leg;
      const dy = p.y - hipY, dz = p.z;
      const thighY = hipY + dy * Math.cos(a) + dz * Math.sin(a), thighZ = dz * Math.cos(a) - dy * Math.sin(a);
      const k = sm(-p.y, -kneeY - w, -kneeY + w) * leg;
      const shinY = hipY + (p.y - kneeY) * 1.22, shinZ = (hipY - kneeY) + dz;
      p.y = THREE.MathUtils.lerp(thighY, shinY, k);
      p.z = THREE.MathUtils.lerp(thighZ, shinZ, k);
    }
    for (const p of pts) if (p.y > hipY - 0.04 * h && p.y < 0.8 * h && Math.abs(p.x) < 0.16 * h) back = Math.min(back, p.z);
    const g = new THREE.BufferGeometry();
    for (const n of ['uv', 'color']) if (o.geometry.attributes[n]) g.setAttribute(n, o.geometry.attributes[n]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3));
    g.setIndex(o.geometry.index);
    for (const gr of o.geometry.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    g.computeVertexNormals();
    addWeights(g, h);
    const m = new THREE.SkinnedMesh(g, o.material);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    skinned.push(m);
  }
  holder.remove(person);

  // skeleton duduk: pelvis -> chest -> head. GPU yang menggerakkan vertex, bukan CPU.
  const bone = (name, y) => { const b = new THREE.Bone(); b.name = name; b.position.y = y; return b; };
  const pelvis = bone('pelvis', 0.52 * h), chest = bone('chest', 0.06 * h), head = bone('head', 0.26 * h);
  pelvis.add(chest); chest.add(head);
  const top = bone('head_tip', 0.15 * h); head.add(top);      // hanya untuk SkeletonHelper
  holder.add(pelvis);
  holder.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([pelvis, chest, head]);
  skinned.forEach((m) => { holder.add(m); m.updateMatrixWorld(true); m.bind(skeleton); });
  idlers.push({ pelvis, chest, head, phase });
  return { h, back };
}

/** Bobot kulit otomatis menurut tinggi: panggul diam, dada, lalu kepala. */
function addWeights(g, h) {
  const p = g.attributes.position, idx = new Uint16Array(p.count * 4), w = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const head = sm(y, 0.82 * h, 0.87 * h);
    const chest = sm(y, 0.52 * h, 0.7 * h) * (1 - head);
    idx.set([0, 1, 2, 0], i * 4);
    w.set([1 - chest - head, chest, head, 0], i * 4);
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
}

/** Gerak diam: napas, badan bergoyang pelan, kepala menoleh & mengangguk. Mengikuti waktu timeline. */
export function idle({ chest, head, phase }, time) {
  const t = time + phase * 3.7;
  chest.rotation.set(0.02 * Math.sin(t * 0.43 + 1), 0.03 * Math.sin(t * 0.31), 0.025 * Math.sin(t * 0.6));
  chest.scale.setScalar(1 + 0.008 * Math.sin(t * 1.7));
  head.rotation.set(0.07 * Math.sin(t * 0.9 + phase), 0.28 * Math.sin(t * 0.55) * Math.sin(t * 0.23 + phase), 0.03 * Math.sin(t * 0.7));
}
