/** Kontrol timeline, overlay referensi, dan hotkey. */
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

  let overlayOn = false;

  // tombol shot
  app.director.shots.forEach((s, i) => {
    const b = document.createElement('button');
    b.textContent = String(i + 1);
    b.title = s.name;
    b.onclick = () => app.setTime(s.start);
    shotsEl.appendChild(b);
  });

  playBtn.onclick = () => app.setPlaying(!app.isPlaying());
  scrub.oninput = () => app.setTime((scrub.value / 1000) * app.director.total);
  freeBtn.onclick = () => app.toggleFree();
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

  // drag & drop gambar ke jendela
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
    else if (k === 'p' || k === 'P') app.recordPose();
    else if (k === 'o' || k === 'O') setOverlay(!overlayOn);
    else if (k === '[') app.nudgeFov(-1);
    else if (k === ']') app.nudgeFov(1);
    else if (/^[1-9]$/.test(k)) {
      const s = app.director.shots[Number(k) - 1];
      if (s) app.setTime(s.start);
    }
  });
  // lepas fokus tombol supaya Space tidak men-trigger klik ganda
  document.addEventListener('click', (e) => {
    if (e.target.tagName === 'BUTTON') e.target.blur();
  });

  function refresh() {
    const t = app.getTime();
    const d = app.director;
    const e = d.evaluate(t);
    if (document.activeElement !== scrub) scrub.value = (t / d.total) * 1000;
    timeEl.textContent = `${t.toFixed(2)} / ${d.total.toFixed(2)}`;
    playBtn.textContent = app.isPlaying() ? '❚❚' : '▶';
    freeBtn.classList.toggle('on', app.isFree());
    infoEl.textContent =
      `shot ${e.index + 1}/${d.shots.length}: ${e.shot.name} | t=${e.local.toFixed(2)}s | ` +
      `FOV ${app.camera.fov.toFixed(1)}° | ${e.shot.aspect}:1 | ${app.isFree() ? 'FREE' : 'DIRECTED'}`;
  }

  return { refresh };
}
