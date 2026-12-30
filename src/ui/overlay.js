/** Overlay 2D (HUD countdown, peringatan G, layar MFD) di atas canvas, dikendalikan data shot. */
function parseTime(str) {
  const neg = str.trim().startsWith('-');
  const [mm, rest] = str.replace('-', '').split(':');
  return (neg ? -1 : 1) * (Number(mm) * 60 + Number(rest));
}
function formatTime(v) {
  const neg = v < 0; const a = Math.abs(v);
  const mm = Math.floor(a / 60); const ss = a - mm * 60;
  return `${neg ? '-' : ''}${String(mm).padStart(2, '0')}:${ss.toFixed(2).padStart(5, '0')}`;
}

// bezel MFD: tombol di empat sisi, tengahnya tembus ke kamera pod
const btn = (x, y) => `<rect x="${x}" y="${y}" width="22" height="17" rx="3" fill="#8e9296" stroke="#0c0d0e" stroke-width="2"/><rect x="${x + 6}" y="${y + 7}" width="10" height="3" fill="#1d1f21"/>`;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const MFD_SVG = `
<svg viewBox="-44 -44 488 388" height="112%" overflow="visible" xmlns="http://www.w3.org/2000/svg" font-family="monospace" font-size="13" font-weight="bold">
  <path fill-rule="evenodd" fill="#1b1d1f" d="M-600 -300H1000V700H-600Z M12 0H388Q400 0 400 12V288Q400 300 388 300H12Q0 300 0 288V12Q0 0 12 0Z"/>
  <rect x="-42" y="-42" width="484" height="384" rx="16" fill="none" stroke="#34383b" stroke-width="3"/>
  <rect x="-3" y="-3" width="406" height="306" rx="14" fill="none" stroke="#000" stroke-width="6"/>
  ${range(5, (i) => btn(-34, 28 + i * 56) + btn(412, 28 + i * 56) + btn(60 + i * 64, -32) + btn(60 + i * 64, 315))}
  <g stroke="#e8ece8" fill="none" stroke-width="1.8">
    <path d="M200 60V122M200 178V240M96 150H166M234 150H304"/><path d="M110 92V208M290 92V208"/><rect x="186" y="136" width="28" height="28"/>
    <circle cx="200" cy="150" r="1.5"/>
  </g>
  <g fill="#e8ece8"><text x="14" y="22">OPR</text><text x="92" y="22">NAR</text><text x="150" y="22">WFOV</text><text x="214" y="22">TV</text><text x="258" y="22">RTCL</text>
  <text x="176" y="44">LTD/R</text><text x="12" y="92">Z</text><text x="12" y="108">O</text><text x="12" y="124">O</text><text x="12" y="140">M</text><text x="350" y="104">TRIG</text>
  <text x="14" y="272">522</text><text x="14" y="288">M 0.82</text><text x="340" y="288">960</text><text x="370" y="200">UFC</text></g>
</svg>`;

// latar HUD hitungan mundur: titik-titik acak + lingkaran putus-putus
const HUD_BG = `<svg class="hud-bg" viewBox="0 0 400 210" preserveAspectRatio="xMidYMid slice"><g fill="#8fa3a8">${range(46, (i) => `<rect x="${(i * 97.3) % 400}" y="${(i * i * 13.7) % 210}" width="1.3" height="1.3" opacity="${0.25 + (i % 5) * 0.12}"/>`)}</g>
  <g stroke="#7d9095" fill="none" stroke-width="1"><path d="M24 36l5 5m0-5l-5 5M42 36h6m-6 2.5h6m-6 2.5h6M62 41l3-5l3 5zM80 38.5h6m-3-3v6"/></g>
  <circle cx="105" cy="222" r="32" fill="none" stroke="#b9c7ca" stroke-width="1.6" stroke-dasharray="14 5"/></svg>`;

export function initOverlay(stage) {
  const el = document.createElement('div');
  el.id = 'overlay';
  stage.appendChild(el);
  let key = null;
  let digits = null;

  function build(shot) {
    const o = shot.overlay;
    el.innerHTML = '';
    digits = null;
    if (o.type === 'time') {
      el.innerHTML = `${HUD_BG}<div class="hud-time"><div class="hud-label">TIME ON TARGET</div><div class="hud-row"><i class="hud-hatch"></i><div class="hud-digits"></div></div></div>`;
      digits = el.querySelector('.hud-digits');
      digits.style.color = o.color || '#6dff8a';
    } else if (o.type === 'gwarn') {
      el.innerHTML = `<div class="hud-g"><span>${o.text}</span></div>`;
    } else if (o.type === 'aim') {
      el.innerHTML = `<div class="hud-aim"><svg viewBox="-100 -100 200 200" width="60%" height="90%" fill="none" stroke="#6dff8a" stroke-width="1"><circle r="26"/><circle r="2"/><path d="M-60 0H-30M30 0H60M0 -60V-30M0 30V60M-80 -60h20M-80 -60v20M80 -60h-20M80 -60v20M-80 60h20M-80 60v-20M80 60h-20M80 60v-20"/></svg></div>`;
    } else if (o.type === 'mfd') {
      el.innerHTML = `<div class="hud-mfd">${MFD_SVG}</div>`;
    }
  }

  return {
    update(ev) {
      const shot = ev.shot;
      if (!shot.overlay) { if (key !== null) { el.style.display = 'none'; key = null; } return; }
      el.style.display = 'flex';
      if (key !== shot.id) { build(shot); key = shot.id; }
      const o = shot.overlay;
      if (o.type === 'time' && digits) {
        const f = ev.local / Math.max(shot.duration, 1e-6);
        const a = parseTime(o.from), b = parseTime(o.to);
        digits.textContent = formatTime(a + (b - a) * f);
      }
    },
  };
}
