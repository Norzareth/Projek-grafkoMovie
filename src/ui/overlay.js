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

const MFD_SVG = `
<svg viewBox="0 0 400 300" width="62%" height="82%" xmlns="http://www.w3.org/2000/svg">
  <rect x="2" y="2" width="396" height="296" rx="14" fill="none" stroke="#222" stroke-width="10"/>
  <g stroke="#bbb" fill="none" stroke-width="2">
    <circle cx="200" cy="150" r="78"/><circle cx="200" cy="150" r="44"/><circle cx="200" cy="150" r="10"/>
    <line x1="200" y1="40" x2="200" y2="110"/><line x1="200" y1="190" x2="200" y2="260"/>
    <line x1="90" y1="150" x2="160" y2="150"/><line x1="240" y1="150" x2="310" y2="150"/>
  </g>
  <g fill="#777"><rect x="-6" y="40" width="10" height="26"/><rect x="-6" y="96" width="10" height="26"/><rect x="-6" y="152" width="10" height="26"/><rect x="-6" y="208" width="10" height="26"/>
  <rect x="396" y="40" width="10" height="26"/><rect x="396" y="96" width="10" height="26"/><rect x="396" y="152" width="10" height="26"/><rect x="396" y="208" width="10" height="26"/></g>
  <text x="14" y="26" fill="#aaa" font-family="monospace" font-size="13">TGT   LTD/R   522  M0.82</text>
</svg>`;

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
      el.innerHTML = `<div class="hud-time"><div class="hud-label">TIME ON TARGET</div><div class="hud-digits"></div></div>`;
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
