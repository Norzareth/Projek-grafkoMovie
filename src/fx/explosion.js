import * as THREE from 'three';

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 46; i++) {                     // gumpalan tidak rata, bukan bola halus
    const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 36, r = 9 + rnd() * 17;
    const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const l = 170 + rnd() * 85;
    gr.addColorStop(0, `rgba(${l},${l},${l},0.42)`);
    gr.addColorStop(1, `rgba(${l},${l},${l},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

/** Ledakan debu: posisi partikel adalah fungsi waktu (aman untuk scrub / loncat shot). */
export function createExplosion(scene, at) {
  const N = 420;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

  const vel = new Float32Array(N * 3);
  let s = 12345;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const col = new Float32Array(N * 3), base = [];
  for (let i = 0; i < N; i++) {
    const th = rnd() * Math.PI * 2, kind = rnd();
    let out, up;
    if (kind < 0.5) { const v = 14 + 78 * Math.sqrt(rnd()), tilt = 0.85 * rnd() * rnd(); out = v * Math.sin(tilt); up = v * Math.cos(tilt) * (0.55 + 0.45 * rnd()); }        // kolom debu ke atas
    else if (kind < 0.82) { out = 30 + rnd() * 75; up = 2 + rnd() * 14; }   // gelombang debu di tanah
    else { out = 14 + rnd() * 50; up = 25 + rnd() * 70; }                  // serpihan gelap terlempar
    vel[i * 3] = Math.cos(th) * out; vel[i * 3 + 1] = up; vel[i * 3 + 2] = Math.sin(th) * out;
    const l = kind < 0.82 ? 0.55 + rnd() * 0.45 : 0.12 + rnd() * 0.12;
    base.push(kind < 0.82 ? [0.86 * l, 0.63 * l, 0.36 * l] : [0.34, 0.215, 0.11]);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

  const mat = new THREE.PointsMaterial({
    map: puffTexture(), size: 20, sizeAttenuation: true, transparent: true,
    depthWrite: false, opacity: 0.8, vertexColors: true,
  });
  const points = new THREE.Points(geo, mat);
  points.position.set(at[0], at[1], at[2]);
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);

  const flash = new THREE.PointLight(0xffa040, 0, 500, 2);
  flash.position.set(at[0], at[1] + 12, at[2]);
  scene.add(flash);

  // serpihan kayu/tanah dan dua panel bangunan yang terlempar
  const M = 260, dummy = new THREE.Object3D();
  const chunks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.6, 1.5), new THREE.MeshLambertMaterial({ color: 0x4a3622 }), M);
  chunks.position.copy(points.position); chunks.frustumCulled = false; chunks.visible = false;
  const fly = Array.from({ length: M }, () => {
    const a = rnd() * 6.28, out = 6 + rnd() * 46, up = 22 + rnd() * 62;
    return [Math.cos(a) * out, up, Math.sin(a) * out, 0.35 + rnd() * rnd() * 1.7, rnd() * 9 - 4.5, rnd() * 9 - 4.5];
  });
  const panelMat = new THREE.MeshPhongMaterial({ color: 0xe2dfd5, specular: 0x444444, side: THREE.DoubleSide });
  const panels = [[-15, 13, -4, 1.1, 0.4], [9, 21, 2, -0.8, 1.5]].map((d) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(15, 0.4, 10), panelMat);
    m.userData.d = d; m.visible = false; m.castShadow = true; scene.add(m);
    return m;
  });
  scene.add(chunks);

  const TOTAL = 6;
  return {
    objects: [points, chunks, ...panels],
    /** t = detik sejak ledakan; t < 0 menyembunyikan efek. */
    update(t) {
      if (t < 0 || t > TOTAL) {
        points.visible = chunks.visible = false; panels.forEach((m) => { m.visible = false; }); flash.intensity = 0;
        return;
      }
      points.visible = chunks.visible = true;
      for (let i = 0; i < M; i++) {
        const [vx, vy, vz, s, rx, rz] = fly[i];
        dummy.position.set(vx * t, Math.max(0, vy * t - 13 * t * t), vz * t);
        dummy.rotation.set(rx * t, 0, rz * t); dummy.scale.setScalar(s); dummy.updateMatrix();
        chunks.setMatrixAt(i, dummy.matrix);
      }
      chunks.instanceMatrix.needsUpdate = true;
      panels.forEach((m) => {
        const [vx, vy, vz, rx, rz] = m.userData.d;
        m.visible = true;
        m.position.set(at[0] + vx * t, at[1] + 5 + Math.max(-4, vy * t - 11 * t * t), at[2] + vz * t);
        m.rotation.set(rx * t * 1.4, 0.5, rz * t * 1.2 + 0.3);
      });
      const k = 1.5;
      mat.size = 14 + 14 * Math.min(1, t * 2) + t * 9;
      const floor = mat.size * 0.12;                        // gumpalan debu duduk di atas tanah, tepinya tidak terpotong lurus
      const grow = (1 - Math.exp(-t * k)) / k;
      for (let i = 0; i < N; i++) {
        pos[i * 3] = vel[i * 3] * grow;
        pos[i * 3 + 1] = Math.max(floor * (0.7 + 0.6 * ((i * 7) % 10) / 10), vel[i * 3 + 1] * grow - 4.9 * t * t * 0.5);
        pos[i * 3 + 2] = vel[i * 3 + 2] * grow;
      }
      const fire = 0.5 * Math.exp(-t * 14);                 // kilat api di awal, lalu menjadi debu
      for (let i = 0; i < N; i++) {
        const hot = fire * (i % 3 ? 1 : 0.35);
        col[i * 3] = base[i][0] + (3.2 - base[i][0]) * hot;
        col[i * 3 + 1] = base[i][1] + (1.3 - base[i][1]) * hot;
        col[i * 3 + 2] = base[i][2] + (0.3 - base[i][2]) * hot;
      }
      geo.attributes.color.needsUpdate = true;
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 0.8 * Math.max(0, 1 - t / TOTAL);
      flash.intensity = 30000 * Math.exp(-t * 6);
    },
  };
}
