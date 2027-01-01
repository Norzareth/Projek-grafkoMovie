import * as THREE from 'three';

// ---------- noise ----------
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// noise punggungan: garis tajam seperti punggung bukit yang tererosi (0..1)
function ridged(x, y, oct = 4) {
  let amp = 0.55, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(2 * vnoise(x * f, y * f) - 1);
    sum += n * n * amp; norm += amp; amp *= 0.5; f *= 2.07;
  }
  return sum / norm;
}

// Radar 3D: potongan pegunungan tersendiri (jauh dari dunia utama) dengan lintasan jet, rute, dan target.
//  map   : lembah dilihat dari atas (0:02)
//  gate  : jet melewati gerbang di mulut lembah V, gerbang menyala hijau = timer mulai (0:42)
//  cross : jet memotong lembah menuju gunung (1:05)
//  wall  : dinding gunung di tepi dataran, jet mendekat (1:11) lalu memanjatnya (1:20)
//  bowl  : kawah target berbentuk V yang dibelah (1:26, 1:40)
export const DIORAMA = [9000, 0, 0];
const { smoothstep: sm, clamp, degToRad: rad } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const mapCenter = (x) => 44 - 0.00075 * (x - 60) ** 2;                      // lembah melengkung landai
const HEIGHT = {
  map(x, z) {
    const d = Math.abs(z - mapCenter(x)) + (ridged(x * 0.02, z * 0.02, 2) - 0.5) * 34;
    return sm(d, 34, 160) * (26 + 78 * ridged(x * 0.012 + 3, z * 0.012, 6)) + sm(d, 30, 60) * (9 * ridged(x * 0.045, z * 0.045, 3) + 3 * ridged(x * 0.13, z * 0.13, 2));
  },
  gate(x, z) {
    const D = Math.max(0, -z), c = 0.24 * D + 14 * Math.sin(D * 0.012), d = x - c, warp = (ridged(D * 0.011 + 2, x * 0.004, 3) - 0.5) * 46;
    const a = Math.max(0, Math.abs(d) - 10 + warp * sm(Math.abs(d), 20, 120));
    const rib = ridged(D * 0.016 + a * 0.007 + (d < 0 ? 4 : 9), a * 0.0045, 4);              // punggung kecil menuruni lereng
    const slope = (d < 0 ? 250 : 270) * Math.tanh(a / (d < 0 ? 330 : 235)) * (0.72 + 0.46 * rib);
    const far = sm(D, 640, 860) * (118 + 96 * ridged(x * 0.005 + 1, D * 0.006, 4));          // bukit penutup di ujung lembah
    return Math.max(slope * (0.4 + 0.6 * sm(D, 20, 330)), far);
  },
  cross(x, z) {
    const rock = ridged(x * 0.012 + 6, z * 0.013 + 2, 6), fine = ridged(x * 0.05, z * 0.05, 3);
    const front = Math.exp(-(((z - 185 - 0.12 * x - 22 * Math.sin(x * 0.02)) / 66) ** 2)) * (1 - 0.75 * sm(x, 60, 260)) * (34 + 78 * rock);
    const line = 95 - 0.12 * x + 60 * Math.exp(-(((x + 30) / 90) ** 2));                     // kaki gunung belakang
    const back = sm(-z, line - 50, line + 170) * (70 + 190 * rock) * (0.72 + 0.5 * sm(x, -20, 220));
    return Math.max(front, back) + sm(Math.max(front, back), 4, 40) * 11 * fine;
  },
  wall(x, z) {
    const peak = 46 * Math.exp(-(((x + 54) / 48) ** 2) - (((z + 172) / 46) ** 2));           // puncak yang dilewati jet
    const crest = 150 + 95 * ridged(x * 0.0062 + 2.2, 1.5, 3);
    const wx = x + 30 * (ridged(z * 0.017 + 4, x * 0.006, 2) - 0.5);
    const spur = ridged(x * 0.0068 + 0.35, 1.5, 4), front = 34 - 74 * spur;                  // kaki tebing maju-mundur
    const up = Math.pow(sm(-z, -front, 178 - front), 0.82), down = 1 - 0.62 * sm(-z, 200, 330);
    const rock = 0.5 * ridged(wx * 0.02, z * 0.019 + 5, 6) + 0.5 * ridged(wx * 0.009 + 3, z * 0.012, 5);
    return up * down * (crest * (0.6 + 0.62 * rock) + peak) + up * (11 * ridged(x * 0.07, z * 0.06, 3) + 5 * ridged(x * 0.17, z * 0.15, 2));
  },
  bowl(x, z) {
    const r = Math.hypot(x * 0.92, z * 1.25), a = Math.atan2(z - 6, x);
    const g = ridged(a * 7.5 + 4, r * 0.006, 4);                            // alur tegak menuruni dinding
    const wall = 235 * Math.pow(sm(r, 14, 300), 0.8);
    return wall * (0.8 + 0.34 * g) * (1 - 0.8 * sm(r, 300, 520)) + sm(r, 24, 90) * 14 * ridged(x * 0.05, z * 0.05, 3);
  },
};
// ukuran potongan: lebar, dalam, geser z, jumlah kotak
const SIZE = { map: [1100, 760, -40, 300, 210], gate: [1000, 1000, -440, 250, 250], cross: [1100, 760, -60, 300, 210], wall: [1100, 520, -110, 380, 190], bowl: [1000, 330, -165, 330, 120] };
const SHEET = { map: 1, gate: 0.72, cross: 1.1, wall: 1.3, bowl: 1.1 };            // terang dasar batu

/** Rute yang mengikuti permukaan: ambil tinggi batu di sepanjang jalur, beri jarak aman, lalu haluskan. */
function drape(f, track, base, clear) {
  const flat = new THREE.CatmullRomCurve3(track.map(([x, z]) => V(x, 0, z)), false, 'centripetal').getSpacedPoints(160);
  const raw = flat.map((p) => Math.max(base, f(p.x, p.z) + clear)), W = 7;
  let y = raw.map((_, i) => Math.max(...raw.slice(Math.max(0, i - W), i + W + 1)));          // selubung atas: tidak pernah menembus batu
  for (let k = 0; k < 3; k++) y = y.map((_, i) => { let s = 0, n = 0; for (let j = -4; j <= 4; j++) if (y[i + j] !== undefined) { s += y[i + j]; n++; } return s / n; });
  return flat.filter((_, i) => i % 4 === 0).map((p, i) => p.setY(y[i * 4]));
}

function buildTerrain(name, lighting) {
  const [w, d, oz, nx, nz] = SIZE[name], f = HEIGHT[name];
  const geo = new THREE.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2).translate(0, 0, oz);
  const p = geo.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = f(x, z);
    p.setY(i, y);
    const c = SHEET[name] * (0.1 + 0.11 * ridged(x * 0.03 + 8, z * 0.03 + y * 0.02, 3));     // warna batu (ObjectColor)
    col.push(c * 0.86, c, c * 1.03);
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // Phong: warna = ambient + diffuse (L.N) + specular (R.V), dihitung dari AmbientLight dan DirectionalLight
  const mat = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x2a3234, shininess: 14, side: THREE.DoubleSide, fog: false });
  lighting.register(mat);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, mat));
  if (name === 'bowl') {                                                    // sisi depan yang dibelah: bidang gelap polos
    const s = new THREE.Shape();
    s.moveTo(-w / 2, -260);
    for (let i = 0; i <= nx; i++) { const x = -w / 2 + (w * i) / nx; s.lineTo(x, f(x, 0)); }
    s.lineTo(w / 2, -260);
    group.add(new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.022, 0.026, 0.027), side: THREE.DoubleSide, fog: false })));
    const lines = [];
    for (let y = -240; y < 230; y += 22) {                                  // garis bantu tipis di bidang belahan
      let from = null;
      for (let x = -w / 2; x <= w / 2; x += 4) {
        const inside = y < f(x, 0) - 2;
        if (inside && from === null) from = x;
        if ((!inside || x + 4 > w / 2) && from !== null) { lines.push(V(from, y, 0.6), V(x, y, 0.6)); from = null; }
      }
    }
    group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), new THREE.LineBasicMaterial({ color: 0x7d9396, transparent: true, opacity: 0.16, fog: false })));
  }
  return group;
}

function tag() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.font = 'bold 50px monospace';
  g.fillText('F-18', 6, 50); g.fillText('SINGLE', 6, 106);
  return new THREE.CanvasTexture(c);
}

/** Siluet F-18 sederhana (hidung +Z, panjang 2): badan, sayap, ekor datar, dua sirip tegak. */
function jetGeometry() {
  const v = [], tri = (...q) => q.forEach((p) => v.push(...p)), quad = (a, b, c, d) => tri(a, b, c, a, c, d);
  const rings = [[1, 0, 0, 0], [0.6, 0.06, 0.07, 0.01], [0.35, 0.08, 0.12, 0.03], [0, 0.14, 0.1, 0], [-0.8, 0.14, 0.08, 0], [-1, 0.09, 0.05, 0]]
    .map(([z, w, h, y]) => Array.from({ length: 6 }, (_, i) => [w * Math.cos(i * Math.PI / 3), y + h * Math.sin(i * Math.PI / 3), z]));
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < 6; i++) quad(rings[r][i], rings[r][(i + 1) % 6], rings[r + 1][(i + 1) % 6], rings[r + 1][i]);
  for (const s of [-1, 1]) {
    tri([s * 0.05, 0.02, 0.6], [s * 0.3, 0, 0.1], [s * 0.1, 0, 0.1]);
    quad([s * 0.12, 0, 0.2], [s * 0.78, 0, -0.22], [s * 0.78, 0, -0.42], [s * 0.12, 0, -0.42]);
    quad([s * 0.12, 0, -0.62], [s * 0.45, 0, -0.9], [s * 0.45, 0, -1.04], [s * 0.12, 0, -0.95]);
    quad([s * 0.13, 0.06, -0.4], [s * 0.26, 0.42, -0.74], [s * 0.26, 0.42, -0.9], [s * 0.13, 0.06, -0.8]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals(); g.computeBoundingBox();
  return g;
}

export function createDiorama(scene, lighting) {
  const group = new THREE.Group();
  group.position.set(...DIORAMA);
  group.visible = false;
  scene.add(group);

  // langit radar: kehijauan pucat di cakrawala, gelap ke bawah
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  [[0, '#9fb3ab'], [0.36, '#8ba29c'], [0.47, '#9db3a9'], [0.51, '#41535a'], [0.56, '#141c20'], [1, '#0b1013']].forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const skyMap = new THREE.CanvasTexture(c);
  skyMap.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2600, 24, 16), new THREE.MeshBasicMaterial({ map: skyMap, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  group.add(sky);
  const floorMat = new THREE.MeshPhongMaterial({ color: new THREE.Color(0.1, 0.115, 0.12), specular: 0x101314, shininess: 10, fog: false });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2).translate(0, 0.8, 0), floorMat);
  group.add(floor);

  const flat = (color, extra) => ({ color, transparent: true, fog: false, side: THREE.DoubleSide, ...extra });
  const top = (color, extra) => flat(color, { depthTest: false, ...extra });
  const CYAN = new THREE.Color(0x00dcf5), GREEN = new THREE.Color(0x35ff4a), WHITE = new THREE.Color(0xd8f0f0);
  const cyan = new THREE.MeshBasicMaterial(flat(CYAN)), white = new THREE.MeshBasicMaterial(flat(0xe4f0f0));
  const orange = new THREE.LineBasicMaterial({ color: 0xff5a22, transparent: true, fog: false });
  const label = new THREE.SpriteMaterial({ color: 0x22e0f5, map: tag(), depthTest: false, transparent: true, fog: false });
  const jetGeo = jetGeometry();
  const line = (pts, mat) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);

  // r: tebal garis; dash: panjang garis putus; roll(u): kemiringan jet; size: panjang jet
  const ROUTES = {
    map: { r: 0.85, dash: 9, size: 9, pts: drape(HEIGHT.map, Array.from({ length: 13 }, (_, i) => [-430 + i * 70, mapCenter(-430 + i * 70)]), 26, 8) },
    gate: { r: 0.34, dash: 9, size: 10, roll: (u) => 8 + 62 * sm(u, 0.3, 0.42), pts: [V(-150, 116, -40), V(-95, 101, -72), V(-46, 93, -100), V(-22, 88, -136), V(-5, 86, -180), V(24, 86, -232), V(78, 88, -298), V(140, 92, -365), V(188, 92, -440), V(210, 92, -520)] },
    cross: { r: 0.8, dash: 7, size: 8, pts: drape(HEIGHT.cross, [[-420, 120], [-270, 60], [-120, -20], [40, -105], [130, -160], [185, -250], [230, -360]], 48, 9) },
    wall: { r: 1.0, dash: 9, size: 13, pts: drape(HEIGHT.wall, [[330, 560], [200, 380], [120, 265], [48, 160], [14, 92], [4, 30], [-12, -60], [-27, -140], [-40, -215], [-56, -300], [-76, -365]], 9, 8) },
    bowl: { r: 1.3, dash: 9, size: 9, pts: [V(520, 60, -60), V(440, 150, -56), V(380, 232, -52), V(330, 262, -46), V(262, 258, -42), V(205, 196, -34), V(128, 100, -26), V(62, 42, -16), V(8, 28, -8), V(-52, 48, -10), V(-112, 104, -18), V(-186, 196, -28), V(-250, 268, -36)] },
  };
  // pantulan lembut di layar radar (kanan bawah), menempel di depan kamera
  const gc = document.createElement('canvas'); gc.width = gc.height = 64;
  const g2 = gc.getContext('2d'), rg = g2.createRadialGradient(48, 50, 2, 48, 50, 28);
  rg.addColorStop(0, 'rgba(150,152,118,.26)'); rg.addColorStop(0.5, 'rgba(120,124,98,.15)'); rg.addColorStop(1, 'rgba(90,96,80,0)');
  g2.fillStyle = rg; g2.fillRect(0, 0, 64, 64);
  const glare = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).translate(0.1, -0.3, 0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthTest: false, depthWrite: false, fog: false }));
  glare.renderOrder = 4; glare.frustumCulled = false;
  group.add(glare);

  const parts = {};
  for (const name of Object.keys(ROUTES)) {
    const root = buildTerrain(name, lighting), { pts, r, dash, size, roll } = ROUTES[name];
    const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    path.arcLengthDivisions = 800;
    group.add(root);
    const N = 600, SIDES = 5, STEP = Math.max(2, Math.round(dash / (path.getLength() / N)));
    // garis cyan (sudah dilewati) dan putih putus-putus (rute di depan): satu jalur yang sama, tertutup bila di balik gunung
    const trail = new THREE.Mesh(new THREE.TubeGeometry(path, N, r, SIDES), cyan);
    const dashGeo = new THREE.TubeGeometry(path, N, r * 0.62, SIDES), all = dashGeo.index.array, keep = [];
    for (let i = 0; i < N; i++) if (i % (2 * STEP) < STEP) for (let k = 0; k < SIDES * 6; k++) keep.push(all[i * SIDES * 6 + k]);
    dashGeo.setIndex(keep);
    const route = new THREE.Mesh(dashGeo, white);
    const jet = new THREE.Mesh(jetGeo, new THREE.MeshBasicMaterial(top(CYAN)));
    const text = new THREE.Sprite(label);
    [route, trail, jet, text].forEach((o, i) => { o.renderOrder = 6 + i; o.frustumCulled = false; root.add(o); });
    const f = HEIGHT[name], [w, d, oz] = SIZE[name];
    /** Menaruh jet di posisi u (0..1) pada rute, menghadap arah terbang. */
    const place = (u, k) => {
      jet.position.copy(path.getPointAt(u));
      jet.lookAt(jet.position.clone().add(group.position).add(path.getTangentAt(u)));
      jet.rotateZ(rad(roll ? roll(u) : 0));
      jet.scale.setScalar(size * 0.5 * k);
      jet.updateMatrixWorld(true);
    };

    // tanda kecil di permukaan
    const marks = [];
    for (let i = 0; i < 46; i++) {
      const x = ((i * 97.3) % 1 + ((i * 0.618) % 1) - 0.5) * w * 0.8, z = oz + (((i * 0.377) % 1) - 0.5) * d * 0.8, y = f(x, z) + 3;
      marks.push(V(x - 1.6, y, z), V(x + 1.6, y, z), V(x, y - 1.6, z), V(x, y + 1.6, z));
    }
    root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(marks), new THREE.LineBasicMaterial({ color: 0xaebfc0, transparent: true, opacity: 0.4, fog: false })));

    // batas wilayah lawan: garis jingga menempel di permukaan
    const border = (q) => root.add(line(new THREE.CatmullRomCurve3(q.map(([x, z]) => V(x, 0, z))).getSpacedPoints(90).map((p) => p.setY(f(p.x, p.z) + 3)), orange));
    let gate = null;
    if (name === 'map') { border([[250, -150], [310, -132], [345, -150], [372, -120], [410, -128], [450, -90]]); border([[330, 60], [380, 82], [420, 70], [470, 96]]); }
    if (name === 'cross') { border([[-250, 12], [-330, 40], [-420, 70], [-500, 60]]); border([[-250, 96], [-300, 110], [-380, 150], [-420, 220]]); border([[-258, 100], [-215, 112], [-180, 116]]); }
    if (name === 'gate') {
      border([[40, -560], [92, -610], [138, -640], [165, -640], [205, -600], [250, -560]]);
      for (const y of [146, 130]) root.add(line([V(-40 + (146 - y) * 6, y, -640), V(300, y - 4, -600)], orange));
      const red = [];
      for (const [x, z] of [[-150, -560], [-20, -760], [90, -820], [215, -790], [330, -560]]) {        // tanda silang di punggungan
        let bx = x, bz = z; for (let i = -6; i <= 6; i++) if (f(x + i * 9, z) > f(bx, bz)) bx = x + i * 9;
        const y = f(bx, bz) + 5; red.push(V(bx - 6, y, bz), V(bx + 6, y, bz), V(bx, y - 6, bz), V(bx, y + 6, bz));
      }
      root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(red), new THREE.LineBasicMaterial({ color: 0xff4a22, fog: false, depthTest: false, transparent: true })));
    }
    if (name === 'map' || name === 'gate') {
      // Gerbang pemicu timer. COLLISION: bounding box jet (Box3) diuji terhadap bounding box gerbang.
      const [at, W, H, L, yaw, th] = name === 'gate' ? [0.365, 40, 46, 30, 0.12, 0.28] : [0.7, 26, 34, 26, 0.45, 1.3];
      const mat = new THREE.MeshBasicMaterial(top(WHITE)), frame = new THREE.Group();
      for (const s of [-1, 1]) {
        frame.add(new THREE.Mesh(new THREE.PlaneGeometry(W + th, th).translate(0, s * H / 2, 0), mat));
        frame.add(new THREE.Mesh(new THREE.PlaneGeometry(th, H).translate(s * W / 2, 0, 0), mat));
      }
      frame.children.forEach((m) => { m.renderOrder = 7; });
      const volume = new THREE.Mesh(new THREE.BoxGeometry(W, H, L), mat);
      volume.visible = false;
      frame.add(volume);
      frame.position.copy(path.getPointAt(at)); frame.rotation.y = yaw;
      root.add(frame);
      group.updateMatrixWorld(true);
      const gateBB = new THREE.Box3().setFromObject(volume), jetBB = new THREE.Box3();
      const test = (u) => { place(u, 1); jetBB.copy(jetGeo.boundingBox).applyMatrix4(jet.matrixWorld); return [gateBB.intersectsBox(jetBB), gateBB.containsBox(jetBB)]; };
      let touch = 2, inside = 2;                                            // u pertama: jet menyentuh / seluruhnya di dalam gerbang
      for (let u = 0.002; u < 1 && inside > 1; u += 0.002) { const [a, b] = test(u); if (a && touch > 1) touch = u; if (b) inside = u; }
      gate = { mat, touch, inside };
    }
    if (name === 'bowl') {                                                  // target: lingkaran di dasar kawah + garis bidik
      const target = new THREE.Group();
      [4, 10, 17, 24].forEach((rr) => target.add(new THREE.Mesh(new THREE.RingGeometry(rr - 1.1, rr, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(top(0xffffff)))));
      target.position.set(10, 14, -8); target.rotation.x = 0.35;
      target.children.forEach((m) => { m.renderOrder = 7; });
      root.add(target);
      const aim = line([V(12, 16, -8), V(196, 186, -34)], new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 5, gapSize: 4, transparent: true, opacity: 0.8, fog: false, depthTest: false }));
      aim.computeLineDistances(); aim.renderOrder = 6; root.add(aim);
    }
    let shadow = null;
    if (name === 'wall') {                                                  // bayangan jet di dataran
      shadow = new THREE.Mesh(jetGeo, new THREE.MeshBasicMaterial(flat(0x020405, { opacity: 0.75, depthWrite: false })));
      shadow.renderOrder = 5; root.add(shadow);
    }
    root.visible = false;
    parts[name] = { root, path, trail, route, jet, text, N, SIDES, STEP, place, gate, shadow, f };
  }

  return {
    object: group,
    /** name: pemandangan; f = 0..1 posisi jet di sepanjang lintasan. */
    update(name, f, camera) {
      for (const k in parts) parts[k].root.visible = k === name;
      floor.visible = name !== 'bowl';
      floorMat.color.setRGB(0.1, 0.115, 0.12).multiplyScalar(name === 'wall' && camera.position.y < 150 ? 1.4 : 0.5);
      const { path, trail, route, jet, text, N, SIDES, STEP, place, gate, shadow, f: ground } = parts[name];
      const u = clamp(f, 0.001, 0.999), k = camera.position.distanceTo(path.getPointAt(u).add(group.position)) / 420;
      place(u, name === 'gate' || name === 'wall' ? 1 : Math.max(1, 1.5 * k));
      trail.geometry.setDrawRange(0, Math.round(u * N) * SIDES * 6);        // garis cyan: yang sudah dilewati
      const from = Math.ceil(u * N / (2 * STEP)) * STEP * SIDES * 6;        // garis putih: mulai dari potongan pertama di depan jet
      route.geometry.setDrawRange(from, Infinity);
      if (gate) {
        gate.mat.color.copy(u >= gate.inside ? GREEN : WHITE);              // jet di dalam gerbang: timer mulai
        jet.material.color.copy(u >= gate.touch ? GREEN : CYAN);
      }
      if (shadow) {
        shadow.position.set(jet.position.x - 3, ground(jet.position.x, jet.position.z) + 0.6, jet.position.z + 2);
        shadow.quaternion.copy(jet.quaternion); shadow.scale.copy(jet.scale); shadow.scale.y = 0.01;
        shadow.visible = jet.position.y < 30;
      }
      const h = Math.tan(rad(camera.fov / 2)) * 10;
      glare.quaternion.copy(camera.quaternion);
      glare.position.copy(camera.position).sub(group.position).add(V(0, 0, -10).applyQuaternion(camera.quaternion));
      glare.scale.set(h * camera.aspect, h, 1);
      text.position.copy(jet.position).add(V(16 * k, 13 * k, 0));
      text.scale.set(22 * k, 11 * k, 1);
    },
  };
}
