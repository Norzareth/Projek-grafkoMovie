import * as THREE from 'three';

// langit per tema: foto 360° (equirectangular) yang dipasang di bagian dalam bola
const loader = new THREE.TextureLoader();
const SKIES = Object.fromEntries(await Promise.all(['golden', 'noon', 'dusk', 'awan'].map(async (n) => {
  const t = await loader.loadAsync(`${import.meta.env.BASE_URL}textures/sky_${n}.jpg`);
  t.colorSpace = THREE.SRGBColorSpace;
  return [n, t];
})));

const D2R = Math.PI / 180;

// ------------------------------------------------------------------
//  PRESET LIGHTING (tema: terbang rendah di gurun / ngarai saat golden hour)
//   golden   : matahari rendah hangat, bayangan panjang di dinding ngarai (tema utama)
//   noon     : siang terang
//   dusk     : senja kemerahan
//   cockpit  : di dalam kokpit yang redup (insert tangan)
//   tactical : layar peta/HUD (dingin, hampir monokrom)
// ------------------------------------------------------------------
const NUM_KEYS = [
  'sunElev', 'sunAzim', 'sunInt', 'ambInt', 'hemiInt', 'fogNear', 'fogFar', 'exposure', 'jetGlow',
];
const COL_KEYS = ['sunColor', 'ambColor', 'hemiSky', 'hemiGround', 'fogColor', 'bg'];

export const PRESETS = {
  golden: {
    sky: 'golden', sunElev: 14, sunAzim: 270, sunColor: 0xffe2b0, sunInt: 7.2,
    ambColor: 0xffe6bd, ambInt: 1.3, hemiSky: 0xc6d2da, hemiGround: 0xa58460, hemiInt: 3,
    fogColor: 0xbea772, bg: 0xbea772, fogNear: 700, fogFar: 6000, exposure: 0.44,
    jetGlow: 40,
  },
  noon: {
    sky: 'noon', sunElev: 55, sunAzim: 200, sunColor: 0xfff3dc, sunInt: 6,
    ambColor: 0xdfeaff, ambInt: 0.83, hemiSky: 0xbcd7ff, hemiGround: 0xb98b62, hemiInt: 3,
    fogColor: 0xaab4bb, bg: 0xaab4bb, fogNear: 1000, fogFar: 7500, exposure: 0.46,
    jetGlow: 40,
  },
  dusk: {
    sky: 'dusk', sunElev: 14, sunAzim: 270, sunColor: 0xffdda4, sunInt: 7.5,
    ambColor: 0xdcd1b5, ambInt: 1.5, hemiSky: 0xbcc6cc, hemiGround: 0x857257, hemiInt: 3.2,
    fogColor: 0xb0b191, bg: 0xb0b191, fogNear: 500, fogFar: 5000, exposure: 0.5,
    jetGlow: 40,
  },
  indoor: {
    sky: false, sunElev: 58, sunAzim: 215, sunColor: 0xfff1d8, sunInt: 3,
    ambColor: 0xffeed9, ambInt: 1.6, hemiSky: 0xe1e6ec, hemiGround: 0x6c5a47, hemiInt: 1.2,
    fogColor: 0x15171a, bg: 0xb9b48c, fogNear: 20000, fogFar: 40000, exposure: 0.62,
    jetGlow: 0,
  },
  tactical: {
    sky: false, sunElev: 40, sunAzim: 200, sunColor: 0xd5e2e6, sunInt: 3.2,
    ambColor: 0x8fa0a6, ambInt: 0.22, hemiSky: 0x8fa0a6, hemiGround: 0x111516, hemiInt: 0.2,
    fogColor: 0x0b1215, bg: 0x0b1215, fogNear: 1500, fogFar: 9000, exposure: 1.05,
    jetGlow: 0,
  },
  radar: {
    sky: false, sunElev: 40, sunAzim: 200, sunColor: 0xd5e2e6, sunInt: 3.2,
    ambColor: 0x8fa0a6, ambInt: 0.3, hemiSky: 0x8fa0a6, hemiGround: 0x111516, hemiInt: 0.35,
    fogColor: 0x10191c, bg: 0x0b1215, fogNear: 300, fogFar: 2600, exposure: 1.05,
    jetGlow: 0,
  },
};

// insert tangan: langit dan matahari sama dengan golden, tetapi cahaya dasarnya redup sehingga highlight pada tuas menonjol
// di antara awan (0:35 - 0:42): cahaya putih lembut dan kabut udara yang lebih tebal
PRESETS.awan = { ...PRESETS.golden, sky: 'awan', sunInt: 6, ambInt: 1.1, hemiInt: 2.8, fogColor: 0xc4bd9c, bg: 0xc4bd9c, fogNear: 400, fogFar: 5200, env: 'golden' };
PRESETS.cockpit = { ...PRESETS.golden, sunInt: 3, ambInt: 0.25, hemiInt: 0.5, exposure: 0.36, env: 'golden' };

const BLACK = new THREE.Color(0x000000);
const GREY = new THREE.Color(0x777777);

export function createLighting(scene, renderer) {
  // ---------- environment: fog + background ----------
  const fog = new THREE.Fog(0xe3c7a0, 800, 6500);
  scene.fog = fog;
  scene.background = new THREE.Color(0xe3c7a0);

  // ---------- AMBIENT + DIFFUSE + SPECULAR ----------
  //  AmbientLight / HemisphereLight : komponen ambient (cahaya dasar dari langit & tanah)
  //  DirectionalLight (matahari)    : komponen diffuse (Lambert) + specular (highlight Phong)
  const ambient = new THREE.AmbientLight(0xffffff, 0.9);
  const hemi = new THREE.HemisphereLight(0x9fc2ff, 0xa66a3e, 1.6);
  const sun = new THREE.DirectionalLight(0xffffff, 4);
  scene.add(ambient, hemi, sun, sun.target);

  // ---------- SHADOW ----------
  const SHADOW_R = 700;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -SHADOW_R, right: SHADOW_R, top: SHADOW_R, bottom: -SHADOW_R, near: 10, far: 4800 });
  sun.shadow.camera.updateProjectionMatrix();

  // ---------- ENVIRONMENT: bola langit bertekstur ----------
  // warna 2: gambar langit disimpan setengah terang supaya bagian dekat matahari tidak terpotong
  const skyMat = new THREE.MeshBasicMaterial({ map: SKIES.golden, color: new THREE.Color(2, 2, 2), side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 32), skyMat);
  sky.renderOrder = -1;
  scene.add(sky);

  // peta lingkungan (cube) dari langit untuk pantulan pada kaca, badan jet, dan air
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(sky.geometry, skyMat);
  envScene.add(envSky);
  const cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(1, 20000, cubeRT);

  // ---------- state ----------
  const cur = {};
  const tgtCol = {};
  let target = PRESETS.golden;
  const setTargetCols = (p) => COL_KEYS.forEach((k) => { tgtCol[k] = new THREE.Color(p[k]); });
  NUM_KEYS.forEach((k) => { cur[k] = PRESETS.golden[k]; });
  COL_KEYS.forEach((k) => { cur[k] = new THREE.Color(PRESETS.golden[k]); });
  setTargetCols(target);

  const user = { amb: 1, sun: 1, spec: 1, shine: 1, env: true, envScale: 1, exposure: 1, shadows: true };
  let view = 'full';
  let envTimer = 0;
  let shadowR = 0;
  scene.environment = cubeRT.texture;          // pantulan langit untuk material PBR (jet, pilot)
  scene.environmentIntensity = 0.55;
  let envReady = false, envFor = null;
  const dir = new THREE.Vector3();
  const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3();

  // ---------- registry material (untuk kontrol specular / view / pantulan) ----------
  const reg = [];
  function register(material, { reflect = 0 } = {}) {
    const entry = {
      m: material, color: material.color.clone(), spec: material.specular.clone(),
      shine: material.shininess, reflect,
    };
    reg.push(entry);
    if (reflect > 0) {
      material.envMap = cubeRT.texture;
      material.combine = THREE.MixOperation;
    }
    applyMaterials();
    return entry;
  }

  function applyMaterials() {
    const specScale = (view === 'full' || view === 'specular') ? user.spec : 0;
    for (const r of reg) {
      r.m.color.copy(view === 'specular' ? BLACK : r.color);          // 'specular only' = diffuse dimatikan
      r.m.specular.copy(r.spec).multiplyScalar(specScale);
      r.m.shininess = Math.max(1, r.shine * user.shine);
      r.m.reflectivity = user.env ? r.reflect * user.envScale : 0;
    }
  }

  let sunElevOverride = null, sunAzimOverride = null;
  function syncSky() {
    dir.setFromSphericalCoords(1, Math.PI / 2 - (sunElevOverride ?? cur.sunElev) * D2R, (sunAzimOverride ?? cur.sunAzim) * D2R);
    if (target.sky) skyMat.map = SKIES[target.sky];
  }

  function rebuildEnv() {
    try {
      envSky.visible = !!target.sky;
      envScene.background = target.sky ? null : cur.bg.clone();
      cubeCam.update(renderer, envScene);
      cubeRT.texture.needsPMREMUpdate = true;
    } catch (err) {
      console.warn('[lighting] env map gagal dibuat:', err);
    }
  }

  const api = {
    ambient, hemi, sun, sky, cur, user, auto: true, presetName: 'golden', glow: null,
    get view() { return view; },
    PRESET_NAMES: Object.keys(PRESETS),
    VIEWS: ['full', 'ambient', 'diffuse', 'specular'],

    register,
    applyMaterials,

    setView(v) { view = v; applyMaterials(); },

    setPreset(name, instant = false) {
      if (!PRESETS[name]) return;
      const same = instant && envReady && name === api.presetName && envTimer <= 0;
      api.presetName = name;
      target = PRESETS[name];
      setTargetCols(target);
      if (instant) {
        NUM_KEYS.forEach((k) => { cur[k] = target[k]; });
        COL_KEYS.forEach((k) => cur[k].copy(tgtCol[k]));
        syncSky();
        // peta pantulan hanya dibuat ulang bila langitnya memang berganti
        const env = target.env ?? name;
        if (!same && target.sky && envFor !== env) { rebuildEnv(); envFor = env; envReady = true; }
      } else {
        envTimer = 1.6; envFor = name;
      }
    },

    setShadowQuality(size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    },

    /** Lampu afterburner (PointLight) di ekor jet. */
    addJetLights(jet) {
      const glow = new THREE.PointLight(0xff8a3a, 150, 150, 2);
      glow.position.set(0, 0, -7.5);
      jet.add(glow);
      api.glow = glow;
    },

    /** Tinggi dan arah matahari khusus untuk satu shot (null = ikut preset), supaya bayangan jet jatuh di dalam bingkai. */
    setSunAngle(elev, azim) { sunElevOverride = elev ?? null; sunAzimOverride = azim ?? null; },

    /** Jangkauan shadow map: sempit untuk shot dekat (bayangan tajam), lebar untuk wide shot. */
    setShadowRange(r) {
      if (r === shadowR) return;
      shadowR = r;
      Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r });
      // ruang rapat (r kecil): rentang kedalaman dipersempit supaya bayangan menempel di kaki kursi
      const small = r < 20;
      Object.assign(sun.shadow.camera, small ? { near: 2185, far: 2215 } : { near: 10, far: 4800 });
      sun.shadow.camera.updateProjectionMatrix();
      // bias dalam satuan dunia: kalau terlalu besar, bayangan tangan, kokpit, dan sayap pada badan jet ikut hilang
      sun.shadow.bias = -(small ? 0.012 : r / 1000) / (sun.shadow.camera.far - sun.shadow.camera.near);
      sun.shadow.normalBias = small ? 0.015 : r / 800;
    },

    update(dt, focus, camera) {
      const k = 1 - Math.exp(-dt * 2.5);
      for (const key of NUM_KEYS) cur[key] += (target[key] - cur[key]) * k;
      for (const key of COL_KEYS) cur[key].lerp(tgtCol[key], k);

      const vAmb = (view === 'full' || view === 'ambient') ? 1 : 0;
      const vSun = (view === 'full' || view === 'diffuse' || view === 'specular') ? 1 : 0;

      ambient.color.copy(cur.ambColor);
      ambient.intensity = cur.ambInt * user.amb * vAmb;
      hemi.color.copy(cur.hemiSky);
      hemi.groundColor.copy(cur.hemiGround);
      hemi.intensity = cur.hemiInt * user.amb * vAmb;
      sun.color.copy(cur.sunColor);
      sun.intensity = cur.sunInt * user.sun * vSun;
      sun.castShadow = user.shadows;

      // arah matahari + shadow frustum mengikuti titik fokus
      syncSky();
      // titik fokus digeser per satu texel penuh pada bidang shadow map (sumbu _u dan _v), supaya tepi bayangan tidak berkedip saat jet bergerak
      const texel = 2 * shadowR / sun.shadow.mapSize.x;
      _u.set(0, 1, 0).cross(dir).normalize();
      _v.crossVectors(dir, _u);
      _f.copy(focus);
      for (const axis of [_u, _v]) { const d = focus.dot(axis); _f.addScaledVector(axis, Math.round(d / texel) * texel - d); }
      sun.position.copy(_f).addScaledVector(dir, 2200);
      sun.target.position.copy(_f);

      // environment: sky, background, fog
      const env = user.env;
      sky.visible = !!target.sky && env;
      sky.position.copy(camera.position);
      scene.background.copy(env ? cur.bg : GREY);
      fog.color.copy(env ? cur.fogColor : GREY);
      fog.near = env ? cur.fogNear : 1e6;
      fog.far = env ? cur.fogFar : 2e6;

      // cahaya dari peta langit ikut menerangi semua material: dibuat kecil dan dihitung sebagai ambient, supaya matahari (diffuse + specular) yang menonjol
      scene.environmentIntensity = env && target.sky ? 0.55 * user.envScale * user.amb * vAmb : 0;
      renderer.toneMappingExposure = cur.exposure * user.exposure;
      if (api.glow) api.glow.intensity = cur.jetGlow;

      if (envTimer > 0) {
        envTimer -= dt;
        if (envTimer <= 0) rebuildEnv();
      }
    },
  };

  api.setShadowRange(SHADOW_R);
  syncSky();
  rebuildEnv();
  return api;
}
