import * as THREE from 'three';

// Dua bom bawaan model jet (dipisahkan di assets.js): menempel di jet, lepas pada 1:36,
// lalu tiba di target tepat saat ledakan (1:53). Fungsi murni dari waktu timeline.
export const RELEASE = 95.8, HIT = 113.24;

export function createBombs(scene, stateAt, target, jet) {
  const bombs = [];                                    // { mesh, home, side }
  const hit = new THREE.Vector3(...target), v = new THREE.Vector3(), start = new THREE.Vector3();
  const put = (mesh, parent) => { if (mesh.parent !== parent) parent.add(mesh); };
  return {
    /** Dipanggil setelah model jet dimuat. Posisi awal mesh = tempat gantungnya pada jet. */
    attach(meshes) { meshes.forEach((mesh) => bombs.push({ mesh, home: mesh.position.clone(), side: Math.sign(mesh.position.x) })); },
    update(time) {
      for (const { mesh, home, side } of bombs) {
        const t = time - RELEASE - (side > 0 ? 0.14 : 0);
        mesh.visible = time < HIT;
        if (t <= 0) {                                                       // masih tergantung
          put(mesh, jet);
          mesh.position.copy(home);
          mesh.quaternion.identity();
          continue;
        }
        put(mesh, scene);
        if (t < 1.6) {                                                      // jatuh menjauhi jet
          const st = stateAt(Math.min(time, RELEASE + 1.6));
          mesh.position.copy(v.set(home.x + side * t * 0.8, home.y - 5.5 * t * t, home.z - 1.5 * t).applyQuaternion(st.quat)).add(st.pos);
          mesh.quaternion.copy(st.quat); mesh.rotateX(0.12 * t);
        } else {                                                            // detik terakhir: menukik ke target
          const f = THREE.MathUtils.clamp((time - (HIT - 1.2)) / 1.2, 0, 1);
          start.copy(hit).add(v.set(-60 + side * 4, 210, -190));
          mesh.position.lerpVectors(start, hit, f);
          mesh.lookAt(hit);
          mesh.visible = f > 0 && time < HIT;
        }
      }
    },
  };
}
