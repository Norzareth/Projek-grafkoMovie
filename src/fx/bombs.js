import * as THREE from 'three';

// Dua bom bawaan model jet (dipisahkan di assets.js): menempel di jet, lepas pada 1:36,
// lalu jatuh terus tanpa pernah naik dan tiba di target tepat saat ledakan (1:53). Fungsi murni dari waktu timeline.
export const RELEASE = 95.8, HIT = 113.24;
const CLEAR = 0.7;          // detik pertama setelah lepas: bom didorong menjauhi perut jet
const FILMED = [96.4, 113.07];      // di antara dua waktu ini bom tidak ada di video, jadi kamera film tidak menggambarnya (kamera bebas tetap)
const NOSE = new THREE.Vector3(0, 0, 1);
export function createBombs(scene, stateAt, target, jet) {
  const bombs = [];                                    // { mesh, home, side, drop, path }
  const v = new THREE.Vector3(), ahead = new THREE.Vector3(), q = new THREE.Quaternion();
  const put = (mesh, parent) => { if (mesh.parent !== parent) parent.add(mesh); };
  /** Posisi bom t detik setelah lepas, selama masih di dekat jet. */
  const nearJet = ({ home, side, drop }, t, out) => {
    const st = stateAt(drop + t);
    return out.set(home.x + side * t * 0.8, home.y - 5.5 * t * t, home.z - 0.6 * t).applyQuaternion(st.quat).add(st.pos);
  };
  /** Jatuh bebas dari kecepatan lepasnya: p = p0 + v0 s + sisa * (s/T)^n. Sisa dipilih supaya bom tiba di target tepat pada HIT; n tegak besar = makin cepat menjelang tanah. */
  const makePath = (b) => {
    const p0 = nearJet(b, CLEAR, new THREE.Vector3()), h = 0.01, T = HIT - b.drop - CLEAR;
    const v0 = nearJet(b, CLEAR + h, new THREE.Vector3()).sub(nearJet(b, CLEAR - h, v)).divideScalar(2 * h);
    return { p0, v0, T, rest: new THREE.Vector3(...target).add(v.set(b.side * 3, 4, 0)).sub(p0).addScaledVector(v0, -T) };
  };
  const position = (b, t, out) => {
    if (t < CLEAR) return nearJet(b, t, out);
    const { p0, v0, T, rest } = b.path ??= makePath(b), s = t - CLEAR, u = s / T;
    return out.set(rest.x * u ** 2, rest.y * u ** 5, rest.z * u ** 2).add(p0).addScaledVector(v0, s);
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
