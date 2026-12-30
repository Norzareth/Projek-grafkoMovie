import GUI from 'lil-gui';

/** Panel kontrol Kamera & Lighting (lil-gui). Dipakai untuk mendemonstrasikan setiap poin rubrik. */
export function initPanel({ rig, lighting, postfx, world }) {
  const gui = new GUI({ title: 'Kamera & Lighting', width: 270 });
  gui.close();

  // proxy agar tampilan ikut berubah saat mode diganti lewat hotkey
  const p = {
    mode: rig.mode,
    collision: rig.collisionEnabled,
    shake: rig.shakeEnabled,
    autoOrbit: rig.orbit.autoRotate,
    dof: postfx.dofEnabled,
    postfx: postfx.enabled,
    preset: 'auto',
    view: lighting.view,
  };

  // ---------------- JET ----------------
  const fj = gui.addFolder('Jet');
  const c = world.controls;
  fj.add(c, 'skeleton').name('Tampilkan skeleton (semua)');
  fj.add(c, 'auto').name('Kemudi otomatis');
  fj.add(c, 'roll', -1, 1, 0.01).name('Aileron (manual)');
  fj.add(c, 'pitch', -1, 1, 0.01).name('Stabilator (manual)');
  fj.add(c, 'yaw', -1, 1, 0.01).name('Rudder (manual)');
  fj.add(c, 'flaps', 0, 1, 0.01).name('Flap');
  fj.add(c, 'brake', 0, 1, 0.01).name('Air brake');
  fj.add(c, 'gear', 0, 1, 0.01).name('Landing gear turun');
  fj.add(c, 'steer', -1, 1, 0.01).name('Belok roda depan');
  fj.add(c, 'spin', 0, 20, 0.1).name('Putaran roda');

  // ---------------- KAMERA ----------------
  const fc = gui.addFolder('Kamera');
  fc.add(p, 'mode', ['directed', 'orbit', 'fly', 'free']).name('Mode (C)').listen()
    .onChange((v) => { rig.setMode(v); });
  fc.add(p, 'collision').name('Collision').onChange((v) => { rig.collisionEnabled = v; });
  fc.add(p, 'shake').name('Handheld shake').onChange((v) => { rig.shakeEnabled = v; });
  fc.add(p, 'autoOrbit').name('Orbit auto-rotate (T)').listen().onChange((v) => { rig.orbit.autoRotate = v; });
  fc.add(rig.orbit, 'autoRotateSpeed', -10, 10, 0.1).name('Kecepatan orbit');
  fc.add(p, 'dof').name('Depth of field').onChange((v) => { postfx.dofEnabled = v; });
  fc.add(p, 'postfx').name('Bloom/grade/grain').onChange((v) => { postfx.enabled = v; });
  fc.add(postfx, 'bloomScale', 0, 3, 0.05).name('Bloom');

  // ---------------- LIGHTING ----------------
  const fl = gui.addFolder('Lighting');
  fl.add(p, 'preset', ['auto', ...lighting.PRESET_NAMES]).name('Preset tema')
    .onChange((v) => {
      lighting.auto = v === 'auto';
      if (!lighting.auto) lighting.setPreset(v);
    });
  fl.add(p, 'view', lighting.VIEWS).name('Komponen (M)').listen()
    .onChange((v) => lighting.setView(v));
  fl.add(lighting.user, 'amb', 0, 3, 0.01).name('Ambient');
  fl.add(lighting.user, 'sun', 0, 3, 0.01).name('Diffuse (matahari)');
  fl.add(lighting.user, 'spec', 0, 4, 0.01).name('Specular').onChange(() => lighting.applyMaterials());
  fl.add(lighting.user, 'shine', 0.1, 4, 0.01).name('Shininess').onChange(() => lighting.applyMaterials());

  const fs = fl.addFolder('Shadow');
  fs.add(lighting.user, 'shadows').name('Aktif');
  fs.add({ q: '2048' }, 'q', ['1024', '2048', '4096']).name('Kualitas')
    .onChange((v) => lighting.setShadowQuality(Number(v)));

  const ft = fl.addFolder('Transparency');
  ft.add({ v: 1 }, 'v', 0, 2.5, 0.01).name('Kaca kanopi jet').onChange((v) => world.assets.setGlassScale(v));
  ft.add(world.materials.water, 'opacity', 0, 1, 0.01).name('Air sungai');

  const fa = fl.addFolder('Kecerahan aset');
  fa.add({ v: world.assets.brightness }, 'v', 0.1, 2, 0.01).name('Jet, pilot, orang').onChange((v) => world.assets.setBrightness(v));
  fa.add({ v: world.assets.roomBrightness }, 'v', 0.3, 3, 0.01).name('Ruang rapat').onChange((v) => world.assets.setRoomBrightness(v));

  const fe = fl.addFolder('Environment');
  fe.add(lighting.user, 'env').name('Sky + fog + pantulan').onChange(() => lighting.applyMaterials());
  fe.add(lighting.user, 'envScale', 0, 2, 0.01).name('Kekuatan pantulan').onChange(() => lighting.applyMaterials());
  fe.add(lighting.user, 'exposure', 0.3, 2, 0.01).name('Exposure');

  return {
    /** Dipanggil tiap frame: menyamakan tampilan dengan state asli (hotkey, dsb). */
    sync() {
      p.mode = rig.mode;
      p.view = lighting.view;
      p.autoOrbit = rig.orbit.autoRotate;
    },
  };
}
