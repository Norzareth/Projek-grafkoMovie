import * as THREE from 'three';

const R2D = 180 / Math.PI;
const MODE_ORDER = ['directed', 'orbit', 'fly', 'free'];

/** Kontrol timeline, overlay referensi, slate kamera, dan hotkey. */
export function initUI(app) {
  const $ = (id) => document.getElementById(id);
  const playBtn = $('play');
  const scrub = $('scrub');
  const timeEl = $('time');
  const shotsEl = $('shots');
  const infoEl = $('info');
  const freeBtn = $('free');
  const ovlBtn = $('ovl');
  const ref = $('ref');
  const stage = $('stage');
  const rig = app.rig;
  const lighting = app.lighting;

  let overlayOn = false;

  // elemen tambahan dibuat lewat JS (index.html tidak perlu diubah)
  const row2 = freeBtn.parentElement;
  const modeBtn = document.createElement('button');
  const lightBtn = document.createElement('button');
  const thirdsBtn = document.createElement('button');
  row2.insertBefore(thirdsBtn, freeBtn);
  row2.insertBefore(lightBtn, thirdsBtn);
  row2.insertBefore(modeBtn, lightBtn);

  const slate = document.createElement('div');
  slate.id = 'slate';
  stage.appendChild(slate);
  const thirds = document.createElement('div');
  thirds.id = 'thirds';
  stage.appendChild(thirds);

  // pilih shot (dropdown, karena jumlah shot banyak)
  const shotSel = document.createElement('select');
  app.director.shots.forEach((s, i) => {
    const o = document.createElement('option');
    o.value = String(i);
    o.textContent = `${i + 1}. ${s.name}`;
    shotSel.appendChild(o);
  });
  shotSel.style.maxWidth = '340px';
  shotSel.onchange = () => { app.setTime(app.director.shots[Number(shotSel.value)].start); shotSel.blur(); };
  shotsEl.appendChild(shotSel);
  const jumpShot = (d) => {
    const i = app.director.evaluate(app.getTime()).index;
    const s = app.director.shots[Math.min(app.director.shots.length - 1, Math.max(0, i + d))];
    app.setTime(s.start);
  };

  function cycleMode() {
    const i = MODE_ORDER.indexOf(rig.mode);
    rig.setMode(MODE_ORDER[(i + 1) % MODE_ORDER.length]);
  }
  function cycleView() {
    const v = lighting.VIEWS;
    lighting.setView(v[(v.indexOf(lighting.view) + 1) % v.length]);
  }
  function toggleThirds() {
    thirds.style.display = thirds.style.display === 'block' ? 'none' : 'block';
    thirdsBtn.classList.toggle('on', thirds.style.display === 'block');
  }

  /** Sembunyikan / tampilkan semua kontrol: timeline, slate REC, panel, garis thirds. HUD milik film tetap tampil. */
  function toggleControls() {
    document.body.classList.toggle('clean');
    window.dispatchEvent(new Event('resize'));
  }
  $('hide').onclick = toggleControls;

  playBtn.onclick = () => app.setPlaying(!app.isPlaying());
  scrub.oninput = () => app.setTime((scrub.value / 1000) * app.director.total);
  // garis timeline hanya berhenti mengikuti video selama sedang ditahan; begitu dilepas, ia jalan lagi
  let dragging = false;
  const release = () => { if (dragging) { dragging = false; scrub.blur(); } };
  scrub.addEventListener('pointerdown', () => { dragging = true; });
  ['pointerup', 'pointercancel', 'blur'].forEach((n) => window.addEventListener(n, release));
  freeBtn.onclick = () => app.toggleFree();
  modeBtn.onclick = cycleMode;
  lightBtn.onclick = cycleView;
  thirdsBtn.textContent = 'Thirds (G)';
  thirdsBtn.onclick = toggleThirds;
  $('rec').onclick = () => app.recordPose();

  // overlay referensi
  function loadRef(file) {
    if (!file) return;
    ref.src = URL.createObjectURL(file);
    setOverlay(true);
    app.toast(`Referensi dimuat: ${file.name}`);
  }
  function setOverlay(v) {
    overlayOn = v;
    ref.style.display = v && ref.src ? 'block' : 'none';
    ovlBtn.classList.toggle('on', overlayOn);
  }
  $('file').onchange = (e) => loadRef(e.target.files[0]);
  $('opacity').oninput = (e) => (ref.style.opacity = e.target.value / 100);
  ovlBtn.onclick = () => setOverlay(!overlayOn);

  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f && f.type.startsWith('image/')) loadRef(f);
  });

  // hotkey
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
    const k = e.key;
    const step = e.shiftKey ? 1 : 1 / 24;
    if (k === ' ') { e.preventDefault(); app.setPlaying(!app.isPlaying()); }
    else if (k === 'ArrowRight') app.setTime(app.getTime() + step);
    else if (k === 'ArrowLeft') app.setTime(app.getTime() - step);
    else if (k === 'f' || k === 'F') app.toggleFree();
    else if (k === 'c' || k === 'C') cycleMode();
    else if (k === 'm' || k === 'M') cycleView();
    else if (k === 'g' || k === 'G') toggleThirds();
    else if (k === 't' || k === 'T') { rig.orbit.autoRotate = !rig.orbit.autoRotate; app.toast(`Orbit auto-rotate: ${rig.orbit.autoRotate ? 'ON' : 'OFF'}`); }
    else if (k === 'p' || k === 'P') app.recordPose();
    else if (k === 'o' || k === 'O') setOverlay(!overlayOn);
    else if (k === 'h' || k === 'H') toggleControls();
    else if (k === '[') app.nudgeFov(-1);
    else if (k === ']') app.nudgeFov(1);
    else if (k === ',') jumpShot(-1);
    else if (k === '.') jumpShot(1);
  });
  document.addEventListener('click', (e) => {
    if (e.target.tagName === 'BUTTON') e.target.blur();
  });

  const _e = new THREE.Euler();
  const sgn = (v) => (v >= 0 ? '+' : '') + v.toFixed(1);

  function refresh() {
    const t = app.getTime();
    const d = app.director;
    const ev = d.evaluate(t);
    const cam = app.camera;

    if (!dragging) scrub.value = (t / d.total) * 1000;
    if (document.activeElement !== shotSel) shotSel.value = String(ev.index);
    timeEl.textContent = `${t.toFixed(2)} / ${d.total.toFixed(2)}`;
    playBtn.textContent = app.isPlaying() ? '❚❚' : '▶';
    freeBtn.classList.toggle('on', rig.mode === 'fly');
    freeBtn.textContent = `Fly cam (F)${rig.mode === 'fly' ? ` · ${rig.fly.speed.toFixed(0)}` : ''}`;
    modeBtn.textContent = `Kamera: ${rig.mode.toUpperCase()} (C)`;
    modeBtn.classList.toggle('on', rig.mode !== 'directed');
    lightBtn.textContent = `Light: ${lighting.view.toUpperCase()} (M)`;
    lightBtn.classList.toggle('on', lighting.view !== 'full');

    infoEl.textContent =
      `shot ${ev.index + 1}/${d.shots.length}: ${ev.shot.name} | t=${ev.local.toFixed(2)}s | ` +
      `${rig.aspect}:1 | light: ${lighting.presetName}${lighting.auto ? ' (auto)' : ''}`;

    // slate kamera ala viewfinder: timecode, lensa, yaw/pitch/roll, collision
    _e.setFromQuaternion(cam.quaternion, 'YXZ');
    const yaw = _e.y * R2D, pitch = _e.x * R2D, roll = _e.z * R2D;
    const mm = 12 / Math.tan((cam.fov * Math.PI / 180) / 2);     // ekuivalen full-frame 36x24 mm
    const fr = Math.floor(t * 24);
    const tc = [Math.floor(fr / 86400), Math.floor(fr / 1440) % 60, Math.floor(fr / 24) % 60, fr % 24]
      .map((n) => String(n).padStart(2, '0')).join(':');
    slate.innerHTML =
      `<span class="rec">●</span> REC  TC ${tc}  ${rig.mode.toUpperCase()}\n` +
      `LENS ${mm.toFixed(0)}mm  FOV ${cam.fov.toFixed(1)}°\n` +
      `YAW ${sgn(yaw)}°  PITCH ${sgn(pitch)}°  ROLL ${sgn(roll)}°` +
      (rig.collided ? `\n<span class="warn">COLLISION</span>` : '');
  }

  return { refresh };
}
