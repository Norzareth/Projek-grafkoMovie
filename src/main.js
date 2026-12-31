import './style.css';
import { blackoutAt, createBlackout } from './fx/blackout.js';
import { TARGET, PEOPLE } from './data/layout.js';
import { HIT } from './fx/bombs.js';
import * as THREE from 'three';
import { shots } from './data/shots.js';
import { Director } from './core/director.js';
import { CameraRig, INDOOR_X } from './core/cameraRig.js';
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
let lastShot = -1, lastMode = 'directed';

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
    if (s.side) s._tgt.points.forEach((p) => p.addScaledVector(new THREE.Vector3(front.z, 0, -front.x), s.side));   // orang di sepertiga layar
  }
  // insert tangan: kamera di samping dada pilot, menyorot stick
  const grip = world.assets.grip;
  for (const s of director.shots) {
    if (!/^hand(-near)?@/.test(s.id) || !grip) continue;
    const near = s.id.startsWith('hand-near');
    s._tgt.points.forEach((p) => p.copy(grip));
    s._pos.points.forEach((p) => near ? p.set(grip.x + 0.3, grip.y + 0.16, grip.z + 0.24) : p.set(grip.x - 0.42, grip.y + 0.3, grip.z + 0.1));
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
  postfx.render(0);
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
const _target = new THREE.Vector3(), _right = new THREE.Vector3();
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
    const cut = info.ev.index !== lastShot || rig.mode !== lastMode;
    if (cut) {
      lastShot = info.ev.index;
      lastMode = rig.mode;
      if (rig.mode === 'directed') {
        if (lighting.auto) lighting.setPreset(info.ev.shot.lighting || 'golden', true);
        postfx.cut();
      }
    }

    // elemen khusus shot: garis rute (peta), ledakan, overlay HUD
    // kamera manual (orbit/fly/free) melihat dunia apa adanya: tanpa radar, HUD, atau trik khusus shot
    const directed = rig.mode === 'directed';
    const shot = directed ? info.ev.shot : NO_OVERLAY.shot;
    world.diorama.object.visible = !!shot.diorama;
    if (shot.diorama) world.diorama.update(shot.diorama.scene, shot.diorama.from + (shot.diorama.to - shot.diorama.from) * (info.ev.local / shot.duration), camera);
    // Layar bidik = kamera di jet (eye) yang melihat ke target (look-at). FOV tetap selama satu lintasan, jadi target
    // membesar saat jet mendekat dan mengecil saat menjauh, murni karena proyeksi perspektif.
    const pod = shot.overlay?.type === 'mfd';
    canvas.style.filter = pod ? 'grayscale(1) brightness(0.62) contrast(1.3)' : '';
    let sight = null;
    if (pod) {
      const eye = world.flight(time).pos, away = time > 100;                 // away: jet sudah menanjak pergi (lensa dizoom)
      const dist = eye.distanceTo(_target.set(...TARGET));
      const miss = away ? 0.1 * Math.max(0, dist - 1000) : -0.26 * Math.max(0, dist - 270);   // makin jauh, target makin lepas dari tengah crosshair
      camera.position.copy(eye);
      camera.up.set(0, 1, 0);
      _right.subVectors(_target, eye).cross(camera.up).normalize();          // sumbu U kamera: tegak lurus arah pandang N dan up V
      _target.addScaledVector(_right, -miss);
      camera.lookAt(_target);
      camera.fov = away ? 14.4 : 52;
      camera.updateProjectionMatrix();
      sight = { dist, height: eye.y - TARGET[1], miss };
    }
    const dizzy = directed ? blackoutAt(time) : 0;
    const indoor = camera.position.x < INDOOR_X;
    // tema cahaya kamera manual mengikuti tempatnya, bukan potongan shot
    if (!directed && lighting.auto && indoor !== (lighting.presetName === 'indoor')) lighting.setPreset(indoor ? 'indoor' : 'golden', true);
    if (!directed && ['radar', 'tactical'].includes(lighting.presetName)) lighting.setPreset('golden', true);
    world.canopyDust.update(time, !!shot.dust);
    world.clouds.update(time, directed && !indoor && !shot.diorama);         // kubah awan menutup daratan, jadi khusus shot film
    world.setLocation(indoor, !!shot.diorama);
    if (pod) world.jet.visible = false;             // kamera berada di dalam jet
    world.assets.animate(time, world.flight, indoor, dizzy);
    world.assets.setGlassVisible(!shot.id?.startsWith('hand'));
    blackout ??= createBlackout(document.getElementById('overlay'));
    blackout(time, shot.overlay?.type === 'time' ? 0 : dizzy, camera, canvas, pod);
    world.downdraft(time, indoor || shot.lighting === 'tactical' || !!shot.diorama, camera);
    world.vapor.update(time, !indoor && !shot.diorama && !shot.overlay);
    world.explosion.update(indoor ? -1 : time - HIT);
    overlay.update(directed ? info.ev : NO_OVERLAY, sight);

    lighting.setShadowRange(shot.shadowRange || (rig.jetDistance < 60 ? 160 : 700));
    lighting.setSunAngle(shot.sunElev, shot.sunAzim);
    lighting.sun.shadow.autoUpdate = !indoor && !shot.diorama;
    lighting.update(dt, rig.focusPoint, camera);

    // depth of field: fokus ke jet (rack focus mengikuti jarak kamera ke jet)
    const cfg = directed ? shot.dof : MANUAL_DOF;
    let dof = null;
    if (cfg) dof = { focus: cfg.focus === 'jet' ? rig.jetDistance : cfg.focus, aperture: cfg.aperture, maxblur: cfg.maxblur };
    postfx.update(dt, time, { cur: lighting.cur, dof, speed: shot.speed ?? 0 });

    // layar HUD penuh menutup canvas, jadi adegan 3D tidak perlu digambar
    const covered = shot.overlay?.type === 'time' || shot.overlay?.type === 'gwarn';
    if (!covered) postfx.render(dt);
    if (playing) adaptQuality(dt, cut);
    ui.refresh();
    panel.sync();
  } catch (err) {
    console.error(err);
  }
}
frame();
