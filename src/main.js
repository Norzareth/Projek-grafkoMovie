import './style.css';
import { blackoutAt, createBlackout } from './fx/blackout.js';
import { TARGET, PEOPLE } from './data/layout.js';
import * as THREE from 'three';
import { shots } from './data/shots.js';
import { Director } from './core/director.js';
import { CameraRig } from './core/cameraRig.js';
import { PostFX } from './core/postfx.js';
import { createLighting } from './world/lighting.js';
import { createWorld } from './world/world.js';
import { initUI } from './ui/ui.js';
import { initPanel } from './ui/panel.js';
import { initOverlay } from './ui/overlay.js';

// ---------- renderer / scene / camera ----------
const canvas = document.getElementById('c');
const stage = document.getElementById('stage');
const toastEl = document.getElementById('toast');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });   // MSAA ada di composer
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;   // diterapkan oleh OutputPass (post-processing)

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 2.39, 0.5, 12000);

const lighting = createLighting(scene, renderer);
const world = createWorld(scene, lighting);
const director = new Director(shots);
const rig = new CameraRig({ camera, dom: canvas, director, world });
const postfx = new PostFX(renderer, scene, camera, world.transparents);

lighting.setPreset(shots[0].lighting || 'golden', true);

// ---------- state ----------
let time = 0;
let playing = false;
let currentAspect = 2.39;
let lastShot = -1;

// DOF default saat kamera manual (orbit/fly/free): fokus ke jet
const MANUAL_DOF = { focus: 'jet', aperture: 0.0004, maxblur: 0.006 };

// ---------- util ----------
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.style.opacity = 1;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (toastEl.style.opacity = 0), 2500);
}

function resize() {
  const ui = document.getElementById('ui');
  const W = window.innerWidth;
  const H = window.innerHeight - ui.offsetHeight;
  const w = Math.min(W, H * currentAspect);
  const h = w / currentAspect;
  stage.style.width = `${w}px`;
  stage.style.height = `${h}px`;
  stage.style.left = `${(W - w) / 2}px`;
  stage.style.top = `${(H - h) / 2}px`;
  renderer.setSize(w, h, false);
  postfx.setSize(w, h);
  camera.aspect = currentAspect;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---------- pose recorder ----------
function recordPose() {
  if (rig.mode === 'directed') { toast('Pindah dulu ke fly (F) atau mode lain (C)'); return; }
  const e = director.evaluate(time);
  const shot = e.shot;
  if (shot.type !== 'lookat') {
    toast(`Shot "${shot.id}" bertipe ${shot.type}: ubah angka key-nya langsung di shots.js`);
    return;
  }
  const p = camera.position.clone();
  const t = rig.lastTargetWorld.clone();
  if (shot.space !== 'world') {
    const inv = world.jetFrame(shot.space, shot, time).matrix.clone().invert();
    p.applyMatrix4(inv); t.applyMatrix4(inv);
  }
  const f = (v) => `[${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)}]`;
  const line = `{ t: ${e.local.toFixed(2)}, pos: ${f(p)}, target: ${f(t)}, roll: 0, fov: ${camera.fov.toFixed(1)} },`;
  navigator.clipboard?.writeText(line);
  console.log(`[${shot.id}]`, line);
  toast(`Tersalin ke clipboard (shot "${shot.id}"): ${line}`);
}

// ---------- UI ----------
const ui = initUI({
  director, camera, toast, rig, lighting, world,
  getTime: () => time,
  setTime: (t) => { time = THREE.MathUtils.clamp(t, 0, director.total - 1e-3); },
  isPlaying: () => playing,
  setPlaying: (v) => { if (v && rig.mode === 'free') rig.setMode('directed'); playing = v; },
  toggleFree: () => {
    if (rig.mode === 'fly') rig.setMode('directed');
    else {
      rig.setMode('fly');
      toast('FLY CAM: click/drag mouse to look (Esc releases mouse), WASD move, R/V up/down, wheel speed, Shift boost, F exit');
    }
  },
  recordPose,
  nudgeFov: (d) => rig.nudgeFov(d),
});
const panel = initPanel({ rig, lighting, postfx, world });
const overlay = initOverlay(stage);
const NO_OVERLAY = { shot: {} };

toast('Memuat aset (jet, pilot, ruang rapat)...');
let blackout;
world.ready.then(() => {
  // close-up: kamera diletakkan di depan wajah orangnya (sedikit menyerong)
  for (const s of director.shots) {
    const i = 'NSEW'.indexOf(/^room-([NSEW])/.exec(s.id)?.[1] ?? '-');
    const head = world.assets.heads[i];
    if (!head) continue;
    const yaw = PEOPLE[i].yaw + 0.22;
    const front = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    s._tgt.points.forEach((p) => p.copy(head).y -= 0.08);
    s._pos.points.forEach((p, k) => p.copy(head).addScaledVector(front, 1.55 - 0.1 * k));
  }
  // insert tangan: kamera di samping dada pilot, menyorot stick
  const grip = world.assets.grip;
  for (const s of director.shots) {
    if (!s.id.startsWith('hand@') || !grip) continue;
    s._tgt.points.forEach((p) => p.copy(grip));
    s._pos.points.forEach((p) => p.set(grip.x - 0.5, grip.y + 0.3, grip.z + 0.3));
    s.dof.focus = s._pos.points[0].distanceTo(grip);
  }
  warmUp();
  toast('Aset selesai dimuat');
});

resize();

/** Gambar semua lokasi sekali saat loading (shader + tekstur masuk GPU), supaya tidak tersendat saat cut. */
function warmUp() {
  const saved = [];
  scene.traverse((o) => {
    saved.push([o, o.visible, o.frustumCulled]);
    if (!o.isLight) o.visible = true;
    o.frustumCulled = false;
  });
  world.updateJet(8, director.evaluate(8).shot);
  camera.position.copy(world.jet.position).add(new THREE.Vector3(12, 4, 20));
  camera.lookAt(world.jet.position);
  lighting.update(0, world.jet.position, camera);
  for (const radar of [true, false]) { world.setRadar(radar); postfx.render(0); }
  saved.forEach(([o, v, c]) => { o.visible = v; o.frustumCulled = c; });
  lastShot = -1;                                  // preset cahaya shot aktif dipasang ulang
}

// ---------- resolusi adaptif: turun bila FPS rendah, hanya berganti saat cut agar tidak terlihat ----------
const maxRatio = renderer.getPixelRatio();
let ratio = maxRatio, slow = 0, frames = 0;
function adaptQuality(dt, cut) {
  frames++; slow += dt;
  if (!cut || frames < 30) return;
  const fps = frames / slow;
  frames = 0; slow = 0;
  const next = THREE.MathUtils.clamp(fps < 40 ? ratio * 0.88 : fps > 56 ? ratio * 1.1 : ratio, maxRatio * 0.7, maxRatio);
  if (Math.abs(next - ratio) < 0.02) return;
  ratio = next;
  renderer.setPixelRatio(ratio);
  postfx.setPixelRatio(ratio);
  resize();
}

if (import.meta.env.DEV) window.__film = { postfx, lighting, world, renderer, scene, camera };   // untuk profiling

// ---------- loop ----------
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  try {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (rig.mode === 'free') playing = false;
    if (playing) {
      time += dt;
      if (time >= director.total) time = 0;
    }

    world.updateJet(time, director.evaluate(time).shot);
    world.updateCanopy(dt);
    const info = rig.update(dt, time);

    if (info.aspect !== currentAspect) { currentAspect = info.aspect; resize(); }

    // ganti shot -> ganti preset lighting (tema) + efek cut
    const cut = info.ev.index !== lastShot;
    if (cut) {
      lastShot = info.ev.index;
      if (rig.mode === 'directed') {
        if (lighting.auto) lighting.setPreset(info.ev.shot.lighting || 'golden', true);
        postfx.cut();
      }
    }

    // elemen khusus shot: garis rute (peta), ledakan, overlay HUD
    const directed = rig.mode === 'directed';
    const shot = info.ev.shot;
    world.route.visible = directed && shot.lighting === 'tactical' && !shot.overlay && !shot.diorama;
    world.diorama.object.visible = directed && !!shot.diorama;
    if (shot.diorama) world.diorama.update(shot.diorama.from + (shot.diorama.to - shot.diorama.from) * (info.ev.local / shot.duration));
    // kamera pod target: gambar langsung dari bawah jet ke sasaran
    const pod = directed && shot.overlay?.type === 'mfd';
    canvas.style.filter = pod ? 'grayscale(1) brightness(0.62) contrast(1.3)' : '';
    if (pod) {
      const near = THREE.MathUtils.clamp((TARGET[2] - world.jet.position.z) / 1400, 0.3, 1);   // makin dekat makin turun
      camera.position.set(TARGET[0] + 60 * near, TARGET[1] + 90 + 260 * near, TARGET[2] - 320 * near);
      camera.lookAt(TARGET[0], TARGET[1], TARGET[2]);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(75 / camera.position.distanceTo(new THREE.Vector3(...TARGET))));
      camera.updateProjectionMatrix();
    }
    world.grid.visible = world.route.visible;
    world.setRadar(world.route.visible);
    world.route.userData.update(time, camera);
    const dizzy = directed ? blackoutAt(time) : 0;
    const indoor = camera.position.x < -8000;
    world.canopyDust.update(time, directed && !!shot.dust);
    world.clouds.update(time, !indoor && !shot.diorama);
    world.setLocation(indoor, directed && !!shot.diorama);
    world.assets.animate(time, world.flight, indoor, dizzy);
    blackout ??= createBlackout(document.getElementById('overlay'));
    blackout(time, shot.overlay?.type === 'time' ? 0 : dizzy, camera, canvas, pod);
    world.downdraft(time, indoor || shot.lighting === 'tactical' || !!shot.diorama, camera);
    world.explosion.update(directed && shot.fx && shot.fx.type === 'explosion' ? info.ev.local - shot.fx.at : -1);
    overlay.update(directed ? info.ev : NO_OVERLAY);

    lighting.setShadowRange(rig.jetDistance < 60 ? 160 : 700);
    lighting.sun.shadow.autoUpdate = !indoor && !shot.diorama;
    lighting.update(dt, rig.focusPoint, camera);

    // depth of field: fokus ke jet (rack focus mengikuti jarak kamera ke jet)
    const cfg = rig.mode === 'directed' ? info.ev.shot.dof : MANUAL_DOF;
    let dof = null;
    if (cfg) dof = { focus: cfg.focus === 'jet' ? rig.jetDistance : cfg.focus, aperture: cfg.aperture, maxblur: cfg.maxblur };
    postfx.update(dt, time, { cur: lighting.cur, dof, speed: directed ? shot.speed : 0 });

    // layar HUD penuh menutup canvas, jadi adegan 3D tidak perlu digambar
    const covered = directed && (shot.overlay?.type === 'time' || shot.overlay?.type === 'gwarn');
    if (!covered) postfx.render(dt);
    if (playing) adaptQuality(dt, cut);
    ui.refresh();
    panel.sync();
  } catch (err) {
    console.error(err);
  }
}
frame();
