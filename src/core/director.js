import * as THREE from 'three';

const EASE = {
  linear: (s) => s,
  in: (s) => s * s,
  out: (s) => 1 - (1 - s) * (1 - s),
  inOut: (s) => s * s * (3 - 2 * s),
};

/**
 * Director: menyusun semua shot menjadi satu timeline global
 * dan menghitung pose kamera pada waktu tertentu.
 */
export class Director {
  constructor(shots) {
    this.shots = shots;
    let acc = 0;
    for (const s of shots) {
      s.start = acc;
      acc += s.duration;
      s.keys.sort((a, b) => a.t - b.t);
      s._pos = new THREE.CatmullRomCurve3(s.keys.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
      s._tgt = new THREE.CatmullRomCurve3(s.keys.map((k) => new THREE.Vector3(...k.target)), false, 'centripetal');
    }
    this.total = acc;
  }

  indexAt(time) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      if (time >= this.shots[i].start) return i;
    }
    return 0;
  }

  /** Pose kamera (dalam ruang shot: world atau jet) pada waktu global `time`. */
  evaluate(time) {
    const index = this.indexAt(time);
    const shot = this.shots[index];
    const local = THREE.MathUtils.clamp(time - shot.start, 0, shot.duration);
    const keys = shot.keys;
    const n = keys.length;

    let seg = n - 2;
    for (let k = 0; k < n - 1; k++) {
      if (local < keys[k + 1].t) { seg = k; break; }
    }
    const a = keys[seg];
    const b = keys[seg + 1];
    const raw = THREE.MathUtils.clamp((local - a.t) / Math.max(b.t - a.t, 1e-6), 0, 1);
    const s = (EASE[a.ease] || EASE.linear)(raw);
    const u = (seg + s) / (n - 1);

    return {
      index,
      shot,
      local,
      pos: shot._pos.getPoint(u),
      target: shot._tgt.getPoint(u),
      roll: THREE.MathUtils.lerp(a.roll ?? 0, b.roll ?? 0, s),
      fov: THREE.MathUtils.lerp(a.fov, b.fov, s),
    };
  }
}
