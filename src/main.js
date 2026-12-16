import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { shots } from './data/shots.js';
import { Director } from './core/director.js';
import { createWorld } from './world/world.js';
import { initUI } from './ui/ui.js';

// ---------- renderer / scene / camera ----------
const canvas = document.getElementById('c');
const stage = document.getElementById('stage');
const toastEl = document.getElementById('toast');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 2.39, 0.5, 12000);
const world = createWorld(scene);
const director = new Director(shots);

const controls = new OrbitControls(camera, canvas);
controls.enabled = false;
controls.zoomSpeed = 1.5;
controls.panSpeed = 1.5;

// ---------- state ----------
let time = 0;
let playing = false;
let free = false;
let currentAspect = 2.39;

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
  camera.aspect = currentAspect;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

/** Pose dari director -> koordinat dunia. */
function worldPose(e) {
  const pos = e.pos.clone();
  const tgt = e.target.clone();
  if (e.shot.space === 'jet') {
    pos.applyMatrix4(world.jet.matrixWorld);
    tgt.applyMatrix4(world.jet.matrixWorld);
  }
  return { pos, tgt };
}

// handheld shake berbasis sinus bertumpuk
function wob(t, f, p) {
  return Math.sin(t * f + p) + 0.5 * Math.sin(t * f * 2.31 + p * 1.7) + 0.25 * Math.sin(t * f * 4.7 + p * 0.3);
}

function applyDirectedCamera() {
  const e = director.evaluate(time);
  if (e.shot.aspect !== currentAspect) {
    currentAspect = e.shot.aspect;
    resize();
  }
  const { pos, tgt } = worldPose(e);
  camera.position.copy(pos);
  camera.up.set(0, 1, 0);
  camera.lookAt(tgt);
  camera.rotateZ(THREE.MathUtils.degToRad(e.roll));

  const amp = e.shot.shake || 0;
  if (amp > 0) {
    camera.rotateX(wob(time, 1.9, 0.0) * amp * 0.004);
    camera.rotateY(wob(time, 1.5, 2.1) * amp * 0.004);
    camera.rotateZ(wob(time, 1.1, 4.3) * amp * 0.003);
  }
  if (Math.abs(camera.fov - e.fov) > 1e-4) {
    camera.fov = e.fov;
    camera.updateProjectionMatrix();
  }
}

// ---------- free cam + pose recorder ----------
function enterFree() {
  const e = director.evaluate(time);
  controls.target.copy(worldPose(e).tgt);
  controls.enabled = true;
  controls.update();
  free = true;
  playing = false;
  toast('FREE CAM: drag=orbit, kanan=pan, wheel=zoom, [ ] = FOV, P = rekam pose');
}
function exitFree() {
  controls.enabled = false;
  free = false;
}
function toggleFree() { free ? exitFree() : enterFree(); }

function recordPose() {
  if (!free) { toast('Aktifkan Free cam dulu (F)'); return; }
  const e = director.evaluate(time);
  const p = camera.position.clone();
  const t = controls.target.clone();
  if (e.shot.space === 'jet') {
    world.jet.worldToLocal(p);
    world.jet.worldToLocal(t);
  }
  const f = (v) => `[${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)}]`;
  const line = `{ t: ${e.local.toFixed(2)}, pos: ${f(p)}, target: ${f(t)}, roll: 0, fov: ${camera.fov.toFixed(1)} },`;
  navigator.clipboard?.writeText(line);
  console.log(`[${e.shot.id}]`, line);
  toast(`Tersalin ke clipboard (shot "${e.shot.id}"): ${line}`);
}

function nudgeFov(d) {
  if (!free) return;
  camera.fov = THREE.MathUtils.clamp(camera.fov + d, 8, 100);
  camera.updateProjectionMatrix();
}

// ---------- UI ----------
const ui = initUI({
  director,
  camera,
  toast,
  getTime: () => time,
  setTime: (t) => { time = THREE.MathUtils.clamp(t, 0, director.total - 1e-3); },
  isPlaying: () => playing,
  setPlaying: (v) => { if (free && v) exitFree(); playing = v; },
  isFree: () => free,
  toggleFree,
  recordPose,
  nudgeFov,
});

resize();

// ---------- loop ----------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (playing && !free) {
    time += dt;
    if (time >= director.total) time = 0;
  }
  world.updateJet(time);
  if (free) controls.update();
  else applyDirectedCamera();

  renderer.render(scene, camera);
  ui.refresh();
  requestAnimationFrame(frame);
}
frame();
