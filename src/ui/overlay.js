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

// Layar MFD (satu gaya untuk semua adegan bidik): bingkai tebal, tombol di kiri-kanan, tengahnya tembus ke kamera pod
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const btn = (x, y) => `<rect x="${x}" y="${y}" width="27" height="20" rx="3" fill="#a9a69c" stroke="#0b0c0c" stroke-width="2.5"/><rect x="${x + 8}" y="${y + 8.5}" width="11" height="3" fill="#34332f"/>`;
const MFD_SVG = `
<svg class="mfd" viewBox="-70 0 540 285" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" font-family="Consolas, monospace" font-size="12.5" font-weight="bold">
  <g transform="rotate(1.6 200 150)">
  <path fill-rule="evenodd" fill="#17181a" d="M-400 -300H900V700H-400Z M26 -6H352Q364 -6 364 6V282Q364 294 352 294H26Q14 294 14 282V6Q14 -6 26 -6Z"/>
  <rect x="11" y="-9" width="356" height="306" rx="14" fill="none" stroke="#000" stroke-width="7"/>
  <rect x="-39" y="-60" width="444" height="420" rx="10" fill="none" stroke="#2f3234" stroke-width="3"/>
  ${range(6, (k) => btn(-24, 12 + k * 46) + btn(378, 12 + k * 46))}
  <g font-size="13" fill="#e8c25a"><rect x="-82" y="60" width="38" height="44" fill="#111"/><path d="M-82 60h38v7h-38zM-82 97h38v7h-38z" fill="#b8902c"/><text x="-80" y="80" font-size="10">FIRE</text><text x="-80" y="92" font-size="10">EXTGH</text><text x="-66" y="140" fill="#c9c6bc" font-size="11">A/A</text><text x="-66" y="186" fill="#c9c6bc" font-size="11">A/G</text></g>
  <circle cx="440" cy="60" r="15" fill="#5b5850"/><circle cx="440" cy="60" r="8" fill="#2b2a27"/><circle cx="440" cy="190" r="15" fill="#5b5850"/><circle cx="440" cy="190" r="8" fill="#2b2a27"/>
  <g stroke="#f2f4ec" fill="none" stroke-width="2.2">
    <path d="M190 118V139M190 161V182M150 150H178M202 150H230"/><path d="M98 118V182M282 118V182"/><path d="M172 66H208M172 236H208"/>
    <rect x="224" y="12" width="40" height="15" stroke-width="1.6"/><rect x="336" y="58" width="15" height="58" stroke-width="1.6"/><path d="M338 20l6-6 6 6-6 6z" stroke-width="1.6"/>
  </g>
  <g fill="#f2f4ec"><text x="30" y="24">OPR</text><text x="80" y="24">NAR</text><text x="128" y="24">WFOV</text><text x="184" y="24">TV</text><text x="229" y="24">RTCL</text>
  <text x="172" y="56">LTD/R</text>${['T', 'R', 'I', 'G'].map((c, k) => `<text x="340" y="${72 + k * 13}">${c}</text>`).join('')}${['Z', 'O', 'O', 'M'].map((c, k) => `<text x="24" y="${70 + k * 13}">${c}</text>`).join('')}
  <text x="24" y="198">G</text><text x="24" y="211">N</text>${['U', 'F', 'C'].map((c, k) => `<text x="340" y="${210 + k * 13}">${c}</text>`).join('')}
  <text class="mfd-el" x="74" y="152">41°</text><text class="mfd-az" x="176" y="42">1° R</text><text class="mfd-alt" x="34" y="262">522</text><text class="mfd-mach" x="34" y="277">M 0.82</text><text class="mfd-rng" x="292" y="277">960</text></g>
  </g>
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
    } else if (o.type === 'gwarn') {
      el.innerHTML = '<div class="hud-g"><span></span></div>';
      digits = el.querySelector('span');
    } else if (o.type === 'mfd') {
      el.innerHTML = `<div class="hud-mfd">${MFD_SVG}</div><div class="mfd-veil"></div>`;
    }
  }

  return {
    /** sight: { dist, height, miss } dari kamera bidik, supaya angka di layar ikut posisi jet. */
    update(ev, sight) {
      const shot = ev.shot;
      if (!shot.overlay) { if (key !== null) { el.style.display = 'none'; key = null; } return; }
      el.style.display = 'flex';
      if (key !== shot.id) { build(shot); key = shot.id; }
      const o = shot.overlay;
      // langkah: [detik lokal, teks, warna, berjalan?]
      if (o.steps && digits) {
        const st = o.steps.filter((k) => ev.local >= k[0]).pop() ?? o.steps[0];
        digits.textContent = st[3] ? formatTime(parseTime(st[1]) + ev.local - st[0]) : st[1];
        if (st[2]) digits.style.color = st[2];
      }
      if (o.type === 'mfd' && sight) {
        const t = shot.start + ev.local, put = (c, v) => { el.querySelector(c).textContent = v; };
        put('.mfd-rng', Math.round(sight.dist * 2.5 / 10) * 10);
        put('.mfd-el', `${Math.round(Math.asin(sight.height / sight.dist) * 180 / Math.PI)}°`);
        put('.mfd-az', `${Math.round(Math.abs(Math.atan(sight.miss / sight.dist)) * 180 / Math.PI)}° ${sight.miss < 0 ? 'L' : 'R'}`);
        put('.mfd-mach', `M ${(0.81 + (t % 1) * 0.02).toFixed(2)}`);
        put('.mfd-alt', Math.round(sight.height * 2));
        const blur = o.dim ?? 0;                                             // pilot hampir pingsan: buram dan gelap
        el.firstChild.style.filter = blur ? `blur(${(0.5 * blur).toFixed(2)}cqh)` : '';
        el.lastChild.style.background = blur ? `radial-gradient(ellipse at center, rgba(0,0,0,${0.32 * (blur - 1)}) ${34 - 14 * (blur - 1)}%, rgba(0,0,0,${0.86 + 0.1 * (blur - 1)}) ${88 - 26 * (blur - 1)}%)` : 'none';
        el.firstChild.style.transform = blur ? `scale(${1 + 0.12 * blur})` : '';
      }
    },
  };
}
