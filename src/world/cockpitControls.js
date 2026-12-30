import * as THREE from 'three';

// Tuas kemudi (stick) + throttle dengan tulang sendiri, dan IK dua tulang supaya
// tangan pilot benar-benar memegang serta menggerakkannya.
const V = () => new THREE.Vector3();
const wp = (o) => o.getWorldPosition(V());

function aim(bone, from, to) {                       // putar bone agar arah 'from' menjadi 'to' (dunia)
  const q = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize())
    .multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
  bone.updateWorldMatrix(false, true);
}

function reach(arm, target, pole) {
  const [upper, fore, hand] = arm;
  const a = wp(upper), b = wp(fore), c = wp(hand);
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  const dir = target.clone().sub(a);
  const d = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
  dir.normalize();
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();   // arah siku
  const cos = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const elbow = a.clone().addScaledVector(dir, l1 * cos).addScaledVector(side, l1 * Math.sqrt(1 - cos * cos));
  aim(upper, b.sub(a), elbow.sub(a));
  aim(fore, wp(hand).sub(wp(fore)), target.clone().sub(wp(fore)));
}

export function createCockpitControls(holder, pilot, bones) {
  holder.updateWorldMatrix(true, true);
  const arms = ['Right', 'Left'].map((s) => [bones[s + 'Arm'], bones[s + 'ForeArm'], bones[s + 'Hand']]);
  if (arms.flat().some((b) => !b)) return null;
  const local = (o) => holder.worldToLocal(wp(o));
  const [ua, fa, ha] = arms[0];
  const L = local(ua).distanceTo(local(fa)) + local(fa).distanceTo(local(ha));
  const shR = local(arms[0][0]), shL = local(arms[1][0]);      // pilot menghadap +Z, kanan = -X
  const grip = V().set(0, shR.y - 0.55 * L, shR.z + 0.6 * L);  // selalu dalam jangkauan
  const throttle = V().set(shL.x + 0.12 * L, shL.y - 0.6 * L, shL.z + 0.55 * L);

  // Phong: highlight specular pada tuas terlihat saat di-close-up
  const phong = (color, shininess) => new THREE.MeshPhongMaterial({ color, specular: 0x9a9a9a, shininess });
  const black = phong(0x1b1d20, 50), grey = phong(0x43484d, 90), red = phong(0xb02a20, 70);
  const lever = (at, length) => {
    const bone = new THREE.Bone();
    bone.position.copy(at).y -= length;
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); bone.add(m); };
    add(new THREE.CylinderGeometry(0.045 * L, 0.065 * L, 0.08 * L, 16), grey, 0, 0, 0);          // pangkal
    add(new THREE.CylinderGeometry(0.022 * L, 0.028 * L, length, 8), grey, 0, length / 2, 0); // batang
    add(new THREE.CapsuleGeometry(0.045 * L, 0.12 * L, 4, 10), black, 0, length, 0);          // gagang
    add(new THREE.SphereGeometry(0.011 * L, 12, 12), red, 0, length + 0.11 * L, -0.02 * L);     // tombol
    holder.add(bone);
    return bone;
  };
  const len = 0.34 * L;
  const stick = lever(grip, len), power = lever(throttle, len * 0.7);
  stick.name = 'stick_bone'; power.name = 'throttle_bone';

  const lamp = new THREE.PointLight(0xffe2c0, 1.6, 2.5 * L, 1);   // isi cahaya kokpit supaya tangan terlihat
  lamp.position.set(-0.35 * L, grip.y + 0.55 * L, grip.z - 0.1 * L);
  holder.add(lamp);

  const restQ = arms.flat().map((b) => b.quaternion.clone());
  const fingers = Object.entries(bones).filter(([n]) => /(Left|Right)Hand(Index|Middle|Ring|Pinky)[123]/.test(n));
  fingers.forEach(([, b]) => b.rotateX(0.9));                    // jari menggenggam

  const wrap = (d) => ((d + 540) % 360) - 180;
  return {
    grip,
    update(flightAt, time, dizzy = 0) {
      const a = flightAt(time - 0.12), b = flightAt(time + 0.18), now = flightAt(time);
      const rollRate = THREE.MathUtils.clamp(wrap(b.roll - a.roll) / 0.3 / 120, -1, 1);
      const pitchRate = THREE.MathUtils.clamp((b.pitch - a.pitch) / 0.3 / 0.5, -1, 1);
      const bank = Math.sin(now.roll * Math.PI / 180), climb = THREE.MathUtils.clamp(now.pitch / 0.6, -1, 1);
      // tarik = menanjak (ke arah pilot, -Z); ke samping = bank (kanan pilot = -X)
      stick.rotation.set(-(0.25 * climb + 0.3 * pitchRate) + 0.02 * Math.sin(time * 5.3), 0,
        0.22 * bank + 0.3 * rollRate + 0.02 * Math.sin(time * 4.1));
      power.rotation.x = 0.18 * climb + 0.06 * Math.sin(time * 0.8);
      arms.flat().forEach((bone, i) => bone.quaternion.copy(restQ[i]));
      holder.updateWorldMatrix(true, true);
      const q = holder.getWorldQuaternion(new THREE.Quaternion());
      [[stick, len, -1], [power, len * 0.7, 1]].forEach(([lv, h, s], i) => {
        const knob = lv.localToWorld(V().set(0, h, 0));
        const goal = lv.localToWorld(V().set(s * 0.1 * L, h + 0.015 * L - 0.14 * L * dizzy, -0.07 * L - 0.06 * L * dizzy));    // pergelangan di samping gagang
        reach(arms[i], goal, V().set(s, -0.8, -0.3).applyQuaternion(q));
        const hand = arms[i][2], tip = hand.children.find((c) => c.isBone && !/Thumb/.test(c.name));
        if (tip) aim(hand, wp(tip).sub(wp(hand)), knob.clone().sub(wp(hand)));           // telapak menghadap gagang
      });
    },
  };
}
