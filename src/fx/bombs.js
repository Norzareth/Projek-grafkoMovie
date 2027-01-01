import * as THREE from 'three';

// Dua bom bawaan model jet (dipisahkan di assets.js): menempel di jet, lepas pada 1:36,
// melambung tinggi lewat satu jalur tanpa putus, lalu menukik cepat dan tiba di target tepat saat ledakan (1:53). Fungsi murni dari waktu timeline.
export const RELEASE = 95.8, HIT = 113.24;
const CLEAR = 0.7;          // detik pertama setelah lepas: bom didorong menjauhi perut jet
const DIVE = 3.75;          // lama jatuh dari puncak lintasan sampai target (detik)
const APEX = [-30, 450, -80], DRIFT = [0, 0, 25];           // puncak lintasan relatif terhadap target, dan kecepatan bom di sana
const FILMED = [96.4, 113.07];      // di antara dua waktu ini bom tidak ada di video, jadi kamera film tidak menggambarnya (kamera bebas tetap)
const NOSE = new THREE.Vector3(0, 0, 1);
/** Kurva Hermite: dari p0 (kecepatan v0) ke p1 (kecepatan v1) dalam T detik. */
const hermite = (out, p0, v0, p1, v1, T, t) => {
  const u = t / T, u2 = u * u, u3 = u2 * u;
  return out.set(0, 0, 0).addScaledVector(p0, 2 * u3 - 3 * u2 + 1).addScaledVector(v0, (u3 - 2 * u2 + u) * T)
    .addScaledVector(p1, 3 * u2 - 2 * u3).addScaledVector(v1, (u3 - u2) * T);
};

export function createBombs(scene, stateAt, target, jet) {
  const bombs = [];                                    // { mesh, home, side, drop, path }
  const v = new THREE.Vector3(), ahead = new THREE.Vector3(), q = new THREE.Quaternion();
  const put = (mesh, parent) => { if (mesh.parent !== parent) parent.add(mesh); };
  /** Posisi bom t detik setelah lepas, selama masih di dekat jet. */
  const nearJet = ({ home, side, drop }, t, out) => {
    const st = stateAt(drop + t);
    return out.set(home.x + side * t * 0.8, home.y - 5.5 * t * t, home.z - 0.6 * t).applyQuaternion(st.quat).add(st.pos);
  };
  /** Naik dari jet ke puncak (Hermite), lalu jatuh p = puncak + v t + 1/2 a t^2, dengan a dipilih supaya bom tiba di target tepat pada HIT. */
  const makePath = (b) => {
    const p0 = nearJet(b, CLEAR, new THREE.Vector3()), h = 0.01;
    const v0 = nearJet(b, CLEAR + h, new THREE.Vector3()).sub(nearJet(b, CLEAR - h, v)).divideScalar(2 * h);
    const hit = new THREE.Vector3(...target).add(v.set(b.side * 3, 4, 0)), top = new THREE.Vector3(...APEX).add(hit), v1 = new THREE.Vector3(...DRIFT);
    const a = hit.sub(top).addScaledVector(v1, -DIVE).multiplyScalar(2 / (DIVE * DIVE));
    return { p0, v0, top, v1, a, rise: HIT - DIVE - b.drop - CLEAR };
  };
  const position = (b, t, out) => {
    if (t < CLEAR) return nearJet(b, t, out);
    const { p0, v0, top, v1, a, rise } = b.path ??= makePath(b), s = t - CLEAR - rise;
    if (s < 0) return hermite(out, p0, v0, top, v1, rise, s + rise);
    return out.copy(top).addScaledVector(v1, s).addScaledVector(a, 0.5 * s * s);
  };
  return {
    /** Dipanggil setelah model jet dimuat. Posisi awal mesh = tempat gantungnya pada jet. */
    attach(meshes) {
      meshes.forEach((mesh) => {
        const side = Math.sign(mesh.position.x);
        bombs.push({ mesh, home: mesh.position.clone(), side, drop: RELEASE + (side > 0 ? 0.14 : 0) });
      });
    },
    update(time, directed) {
      for (const b of bombs) {
        const { mesh, home, drop } = b, t = time - drop;
        mesh.visible = time < HIT && !(directed && time > FILMED[0] && time < FILMED[1]);
        if (t <= 0) {                                                       // masih tergantung
          put(mesh, jet);
          mesh.position.copy(home);
          mesh.quaternion.identity();
          continue;
        }
        put(mesh, scene);
        position(b, t, mesh.position);
        q.copy(stateAt(Math.min(time, drop + CLEAR)).quat);                 // mula-mula searah jet, lalu hidung bom mengikuti arah jatuhnya
        mesh.quaternion.setFromUnitVectors(NOSE, position(b, t + 0.05, ahead).sub(mesh.position).normalize());
        mesh.quaternion.slerp(q, 1 - THREE.MathUtils.smoothstep(t, 0.2, 2.5));
      }
    },
  };
}
