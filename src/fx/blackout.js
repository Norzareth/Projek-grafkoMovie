import * as THREE from 'three';

// G-LOC: pandangan menggelap dan menyempit, lalu pulih. Juga kamera miring pelan seperti bingung.
const sm = THREE.MathUtils.smoothstep;
export function blackoutAt(t) {
  if (t >= 107.5 && t < 112.82) return t > 110.98 && t < 112.07 ? 0.3 : 0.35 * sm(t, 107.5, 110) + 0.35 * sm(t, 110, 112.8);   // wajah pilot (1:51) tetap terlihat
  if (t >= 114.32 && t < 116) return 0.5 * (1 - sm(t, 114.32, 116));     // 1:53 (ledakan) tetap jelas
  return 0;
}

export function createBlackout(overlay) {
  const veil = document.createElement('div');
  veil.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
  overlay.parentNode.insertBefore(veil, overlay.nextSibling);
  return (t, k, camera, canvas, targeting) => {
    if (targeting) {                                   // layar bidik: goyang ringan + sedikit blur
      overlay.style.transform = `translate(${(Math.sin(t * 23) * 3 + Math.sin(t * 9.7) * 2).toFixed(1)}px, ${(Math.sin(t * 19) * 2.5).toFixed(1)}px)`;
      veil.style.background = 'none';
      camera.rotateX(Math.sin(t * 17) * 0.0025);
      camera.rotateY(Math.sin(t * 13) * 0.0025);
      canvas.style.filter += ' blur(0.7px)';
      return;
    }
    const inner = Math.round(65 - 62 * k);
    veil.style.background = k > 0.01
      ? `radial-gradient(ellipse at center, rgba(0,0,0,${k * k * 0.85}) ${inner}%, rgba(0,0,0,${Math.min(1, k * 1.3)}) ${inner + 40}%)`
      : 'none';
    overlay.style.transform = k > 0.01 ? `rotate(${Math.sin(t * 2.1) * 6 * k}deg) scale(${1 + 0.05 * k})` : '';
    if (k <= 0.01) return;
    camera.rotateZ(Math.sin(t * 2.1) * 0.11 * k);
    camera.rotateX(Math.sin(t * 1.3 + 1) * 0.025 * k);
    canvas.style.filter += ` saturate(${1 - 0.7 * k})`;
  };
}
