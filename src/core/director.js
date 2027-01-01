import * as THREE from 'three';

const EASE = {
  linear: (s) => s,
  in: (s) => s * s,
  out: (s) => 1 - (1 - s) * (1 - s),
  inOut: (s) => s * s * (3 - 2 * s),
};
const lerp = THREE.MathUtils.lerp;
const lerp3 = (a, b, s) => [lerp(a[0], b[0], s), lerp(a[1], b[1], s), lerp(a[2], b[2], s)];

/** Kurva Hermite lewat semua key (jarak waktu boleh berbeda): kecepatan tidak patah di key mana pun. */
const through = (keys, seg, u, get) => {
  const at = (i) => keys[THREE.MathUtils.clamp(i, 0, keys.length - 1)], slope = (i, j, v) => (v(at(j)) - v(at(i))) / Math.max(at(j).t - at(i).t, 1e-6);
  const one = (v) => {
    const h = keys[seg + 1].t - keys[seg].t, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v(keys[seg]) + (u3 - 2 * u2 + u) * h * slope(seg - 1, seg + 1, v) + (3 * u2 - 2 * u3) * v(keys[seg + 1]) + (u3 - u2) * h * slope(seg, seg + 2, v);
  };
  const first = get(keys[0]);
  return Array.isArray(first) ? first.map((_, i) => one((k) => get(k)[i])) : one(get);
};

/**
 * Director: menyusun semua shot jadi satu timeline dan menghitung pose kamera.
 * Tipe shot: 'lookat' (spline), 'orbit' (mengelilingi target), 'euler' (pitch/yaw/roll langsung).
 */
export class Director {
  constructor(shots) {
    this.shots = shots;
    let acc = 0;
    for (const s of shots) {
      s.type = s.type || 'lookat';
      s.start = s.timeRange?.[0] ?? acc;         // tepat di potongan, tanpa galat penjumlahan
      acc = s.start + s.duration;
      s.keys.sort((a, b) => a.t - b.t);
      if (s.type === 'lookat' && !s.keys[0].at) {
        s._pos = new THREE.CatmullRomCurve3(s.keys.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
        s._tgt = new THREE.CatmullRomCurve3(s.keys.map((k) => new THREE.Vector3(...k.target)), false, 'centripetal');
      }
    }
    this.total = acc;
  }

  indexAt(time) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      if (time >= this.shots[i].start) return i;
    }
    return 0;
  }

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
    const easeName = a.ease || (shot.type === 'euler' ? 'inOut' : 'linear');
    const s = (EASE[easeName] || EASE.linear)(raw);

    const out = {
      index, shot, local, type: shot.type,
      roll: lerp(a.roll ?? 0, b.roll ?? 0, s),
      fov: lerp(a.fov, b.fov, s),
      rot: null, pos: null, target: null,
    };

    if (shot.type === 'orbit') {
      const tg = lerp3(a.target, b.target, s);
      const ang = lerp(a.angle, b.angle, s) * Math.PI / 180;
      const r = lerp(a.radius, b.radius, s);
      const h = lerp(a.height, b.height, s);
      out.target = new THREE.Vector3(...tg);
      out.pos = new THREE.Vector3(tg[0] + r * Math.sin(ang), tg[1] + h, tg[2] + r * Math.cos(ang));
    } else if (a.at) {
      // posisi jet di layar ditentukan oleh key; arah kamera dihitung di cameraRig
      for (const k of ['at', 'roll', 'fov']) out[k] = through(keys, seg, raw, (q) => q[k]);
      out.pos = new THREE.Vector3(...through(keys, seg, raw, (q) => q.pos));
      out.target = new THREE.Vector3();
    } else if (shot.type === 'euler') {
      out.pos = new THREE.Vector3(...lerp3(a.pos, b.pos, s));
      out.rot = lerp3(a.rot, b.rot, s);        // [pitch, yaw, roll] derajat
      out.target = out.pos.clone();
    } else {
      const u = (seg + s) / (n - 1);
      out.pos = shot._pos.getPoint(u);
      out.target = shot._tgt.getPoint(u);
    }
    return out;
  }
}
