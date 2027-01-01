import * as THREE from 'three';
import { ROOM, pose, talking } from '../data/acting.js';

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
      const arm = sm(Math.abs(p.x), 0.1 * h, 0.135 * h) * Math.max(sm(p.y, 0.36 * h, 0.42 * h), sm(Math.abs(p.x), 0.17 * h, 0.2 * h));   // jauh ke samping = tangan, walau tergantung rendah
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

  // skeleton duduk (hierarki): pelvis -> spine -> chest -> neck -> head. GPU yang menggerakkan vertex, bukan CPU.
  const bone = (name, y) => { const b = new THREE.Bone(); b.name = name; b.position.y = y; return b; };
  const chain = [['pelvis', 0.52], ['spine', 0.05], ['chest', 0.11], ['neck', 0.14], ['head', 0.05], ['head_tip', 0.12]].map(([n, y]) => bone(n, y * h));
  chain.reduce((a, b) => { a.add(b); return b; });
  const [pelvis, spine, chest, neck, head] = chain;           // head_tip hanya untuk SkeletonHelper
  holder.add(pelvis);
  holder.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([pelvis, spine, chest, neck, head]);
  skinned.forEach((m) => { holder.add(m); m.updateMatrixWorld(true); m.bind(skeleton); });
  idlers.push({ spine, chest, neck, head, phase, h });
  return { h, back };
}

/** Bobot kulit otomatis menurut tinggi: tiap ruas dilebur ke ruas berikutnya supaya badan melengkung halus. */
function addWeights(g, h) {
  const p = g.attributes.position, idx = new Uint16Array(p.count * 4), w = new Float32Array(p.count * 4);
  const joints = [[0.52, 0.62], [0.62, 0.77], [0.8, 0.86], [0.86, 0.91]];          // rentang tinggi peleburan antar ruas
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / h;
    let b = 0;
    while (b < 3 && y > joints[b][1]) b++;
    const k = sm(y, ...joints[b]);
    idx.set([b, b + 1, 0, 0], i * 4);
    w.set([1 - k, k, 0, 0], i * 4);
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
}

/** Goyangan kecil yang tidak terasa berulang, -1..1. */
const drift = (t, p) => 0.5 * Math.sin(t * 0.83 + p) + 0.32 * Math.sin(t * 1.37 + p * 2.1) + 0.18 * Math.sin(t * 2.31 + p * 3.7);

/** Akting + gerak diam. Gerak merambat: kepala lebih dulu, leher, dada, lalu pinggang menyusul. Mengikuti waktu timeline. */
export function idle({ spine, chest, neck, head, phase, h }, time) {        // phase = nomor orang (mulai 1)
  const t = time + phase * 3.7, who = phase - 1;
  const [a, b, c, d] = [0, 0.07, 0.18, 0.3].map((late) => pose(ROOM[who], time - late));
  const over = 0.14 * (a.yaw - d.yaw), breath = Math.sin(t * 1.55);         // over: kepala sedikit lewat dari tujuan, lalu kembali
  const talk = talking(who, time), beat = talk * (0.6 * Math.sin(time * 7.3) + 0.4 * Math.sin(time * 11.9 + 1)) * (0.7 + 0.3 * Math.sin(time * 2.6));
  spine.rotation.set(0.55 * d.lean + 0.012 * drift(t * 0.7, 1), 0.12 * d.yaw + 0.014 * drift(t * 0.6, 2), 0.014 * drift(t * 0.55, 3));
  chest.rotation.set(0.45 * c.lean - 0.01 * breath + 0.012 * beat, 0.2 * c.yaw + 0.03 * talk * drift(time * 2, 4), 0.25 * c.roll - 0.01 * drift(t * 0.55, 3.4));
  chest.position.y = 0.11 * h + 0.0025 * h * breath;                         // bahu naik turun saat bernapas
  neck.rotation.set(0.45 * b.pitch - 0.3 * c.lean + 0.02 * beat, 0.3 * b.yaw + 0.02 * drift(t, 5), 0.35 * b.roll + 0.012 * drift(t * 0.8, 6));
  head.rotation.set(0.55 * a.pitch - 0.3 * d.lean + 0.035 * beat + 0.018 * drift(t * 1.1, 7), 0.38 * a.yaw + over + 0.03 * drift(t * 0.9, 8), 0.4 * a.roll + 0.02 * drift(t * 0.75, 9) + 0.02 * talk * drift(time * 2.4, 10));
}
