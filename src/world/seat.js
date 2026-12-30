import * as THREE from 'three';

// Membengkokkan mesh orang berdiri menjadi pose duduk (juga untuk model tanpa tulang).
// Ruang lokal holder: kaki di y = 0, menghadap +Z.
const sm = THREE.MathUtils.smoothstep;

export function seatPerson(holder, person, dropArms, idlers, phase) {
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
        const elbow = 0.62 * h, f = 1.15 * arm * sm(-p.y, -elbow - w, -elbow + w);   // lengan bawah ke pangkuan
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
    for (const p of pts) if (p.y > hipY - 0.04 * h && p.y < 0.76 * h && Math.abs(p.x) < 0.13 * h) back = Math.min(back, p.z);
    const g = new THREE.BufferGeometry();
    for (const n of ['uv', 'color']) if (o.geometry.attributes[n]) g.setAttribute(n, o.geometry.attributes[n]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3));
    g.setIndex(o.geometry.index);
    for (const gr of o.geometry.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, o.material);
    m.castShadow = m.receiveShadow = true;
    holder.add(m);
    idlers.push({ g, base: g.attributes.position.array.slice(), h, phase });
  }
  holder.remove(person);
  return { h, back };
}

/** Gerak diam: napas, badan bergoyang pelan, kepala menoleh & mengangguk. Mengikuti waktu timeline. */
export function idle({ g, base, h, phase }, time) {
  const pos = g.attributes.position, out = pos.array;
  const t = time + phase * 3.7;
  const breath = Math.sin(t * 1.7) * 0.006 * h;
  const sway = Math.sin(t * 0.6) * 0.012 * h, lean = Math.sin(t * 0.43 + 1) * 0.01 * h;
  const yaw = 0.28 * Math.sin(t * 0.55) * Math.sin(t * 0.23 + phase), nod = 0.07 * Math.sin(t * 0.9 + phase);
  const neck = 0.84 * h;
  for (let i = 0; i < out.length; i += 3) {
    let x = base[i], y = base[i + 1], z = base[i + 2];
    const head = sm(y, neck - 0.02 * h, neck + 0.02 * h);
    if (head > 0) {
      const a = yaw * head, b = nod * head, dy = y - neck;
      [x, z] = [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a)];
      [y, z] = [neck + dy * Math.cos(b) - z * Math.sin(b), z * Math.cos(b) + dy * Math.sin(b)];
    }
    const up = sm(y, 0.52 * h, 0.85 * h);          // pinggul diam, makin ke atas makin bergerak
    out[i] = x + sway * up;
    out[i + 1] = y + breath * up;
    out[i + 2] = z + lean * up + breath * up * 0.6;
  }
  pos.needsUpdate = true;
}
