import * as THREE from 'three';
import { handUp } from '../data/acting.js';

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
  const grip = V().set(0, shR.y - 0.55 * L, shR.z + 0.7 * L);  // dalam jangkauan, tetapi tidak menempel ke perut
  const throttle = V().set(shL.x + 0.12 * L - 0.06, shL.y - 0.6 * L, shL.z + 0.55 * L + 0.03);   // digeser ke dalam: lengan tidak menembus bibir kokpit

  // Phong: highlight specular pada tuas terlihat saat di-close-up
  const phong = (color, shininess) => new THREE.MeshPhongMaterial({ color, specular: 0x9a9a9a, shininess });
  const black = phong(0x1b1d20, 50), grey = phong(0x43484d, 90), red = phong(0xb02a20, 70);
  const lever = (at, length) => {
    const bone = new THREE.Bone();
    bone.position.copy(at).y -= length;
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); bone.add(m); };
    add(new THREE.CylinderGeometry(0.045 * L, 0.065 * L, 0.08 * L, 16), grey, 0, 0, 0);          // pangkal
    add(new THREE.CylinderGeometry(0.022 * L, 0.028 * L, length, 8), grey, 0, length / 2, 0); // batang
    add(new THREE.CapsuleGeometry(0.036 * L, 0.2 * L, 4, 12), black, 0, length, 0);          // gagang
    add(new THREE.SphereGeometry(0.011 * L, 12, 12), red, 0, length + 0.14 * L, 0);     // tombol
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
  const ear = V().setFromMatrixPosition(bones.Head.matrixWorld);
  holder.worldToLocal(ear).add(V().set(0.42 * L, 0.02 * L, 0.1 * L));      // di samping kepala, sisi kiri pilot
  const fingers = Object.entries(bones).filter(([n]) => /(Left|Right)Hand(Index|Middle|Ring|Pinky)[123]/.test(n));
  // tekukan tiap ruas jari dan letak gagang (y, z di ruang tulang tangan), diukur dari kulit tangan model ini
  // supaya gagang tepat di rongga genggaman: jari menempel, tidak menembus
  const GRIP = { Right: { curl: [1.05, 0.6, 0.6], at: [8.88, 7.35] }, Left: { curl: [0.3, 1.05, 0.6], at: [15.93, 3.79] } };
  const curlOf = (n) => GRIP[n.startsWith('Left') ? 'Left' : 'Right'].curl[n.at(-1) - 1];
  const open = fingers.filter(([n]) => n.startsWith('Left')).map(([n, b]) => [b, b.quaternion.clone(), curlOf(n)]);
  fingers.forEach(([n, b]) => b.rotateX(curlOf(n)));             // jari menggenggam

  // Bentuk genggaman tiap tangan dalam ruang tulang tangan: jari ke +Y, menekuk pada sumbu X,
  // gagang harus lewat di tengah lengkungan jari, sejajar sumbu X.
  holder.updateWorldMatrix(true, true);
  const grips = ['Right', 'Left'].map((s, i) => {
    // model tidak punya tulang jempol: sisi jempol +X di tangan kanan, cerminnya -X di tangan kiri
    const up = V().set(i ? -1 : 1, 0, 0), fwd = V().set(0, 1, 0);
    const center = V().set(0, ...GRIP[s].at);
    const basis = new THREE.Matrix4().makeBasis(V().crossVectors(up, fwd), up, fwd);
    return { center, inv: new THREE.Quaternion().setFromRotationMatrix(basis).invert() };
  });

  const X = V().set(1, 0, 0), _curl = new THREE.Quaternion();
  const wrap = (d) => ((d + 540) % 360) - 180;
  return {
    grip,
    update(flightAt, time, dizzy = 0) {
      const a = flightAt(time + 0.05), b = flightAt(time + 0.4), now = flightAt(time);
      // tuas bergerak sedikit lebih dulu, jet menyusul
      const rollRate = THREE.MathUtils.clamp(wrap(b.roll - a.roll) / 0.35 / 120, -1, 1);
      const pitchRate = THREE.MathUtils.clamp((b.pitch - a.pitch) / 0.35 / 0.5, -1, 1);
      const bank = Math.sin(now.roll * Math.PI / 180), climb = THREE.MathUtils.clamp(now.pitch / 0.6, -1, 1);
      // tarik = menanjak (ke arah pilot, -Z); ke samping = bank (kanan pilot = -X)
      stick.rotation.set(-(0.12 * climb + 0.26 * pitchRate) + 0.02 * Math.sin(time * 5.3), 0,
        0.22 * bank + 0.3 * rollRate + 0.02 * Math.sin(time * 4.1));
      power.rotation.x = 0.18 * climb + 0.06 * Math.sin(time * 0.8);
      const lift = handUp(time);
      open.forEach(([b, q0, curl]) => b.quaternion.copy(q0).multiply(_curl.setFromAxisAngle(X, THREE.MathUtils.lerp(curl, 0.2, lift))));
      arms.flat().forEach((bone, i) => bone.quaternion.copy(restQ[i]));
      holder.updateWorldMatrix(true, true);
      const q = holder.getWorldQuaternion(new THREE.Quaternion());
      [[stick, len, -1], [power, len * 0.7, 1]].forEach(([lv, h, s], i) => {
        const knob = lv.localToWorld(V().set(0, h, 0));
        const hand = arms[i][2], { center, inv } = grips[i];
        const up = V().set(0, 1, 0).applyQuaternion(lv.getWorldQuaternion(new THREE.Quaternion()));
        const fwd = V().set(-s * 0.6, 0, 0.8).applyQuaternion(q);                         // jari ke depan, serong ke dalam
        fwd.addScaledVector(up, -fwd.dot(up)).normalize();
        const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(up, fwd), up, fwd)).multiply(inv);
        // pergelangan ditaruh supaya gagang tepat di lengkungan jari; saat hampir pingsan tangan melorot
        const goal = knob.addScaledVector(up, -0.06 * L * dizzy).sub(center.clone().multiply(hand.getWorldScale(V())).applyQuaternion(turn));
        let pole = V().set(s, -0.7, -0.1);
        if (i) {
          pole.set(0.4, -0.9, -0.3);                                   // siku kiri dekat badan: bibir kokpit ada tepat di sampingnya
          if (lift > 0) {                                     // telapak ke arah kepala, jari ke atas
            const u = V().set(0, 0, -1).applyQuaternion(q), f = V().set(-0.15, 1, 0).applyQuaternion(q);
            f.addScaledVector(u, -f.dot(u)).normalize();
            turn.slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(u, f), u, f)).multiply(inv), lift);
            goal.lerp(holder.localToWorld(ear.clone()), lift).add(V().set(0.1 * L, 0, 0.12 * L).multiplyScalar(4 * lift * (1 - lift)).applyQuaternion(q));
          }
        }
        reach(arms[i], goal, pole.applyQuaternion(q));
        hand.quaternion.copy(hand.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn));
        hand.updateWorldMatrix(false, true);
      });
    },
  };
}
