import * as THREE from 'three';

// Langit berawan untuk shot kokpit di atas awan (0:35 - 0:42): awan putih krem dengan celah langit biru,
// mengelilingi jet ke segala arah sehingga daratan tidak perlu digambar. Hanya tampil di rentang itu.
const vertexShader = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
  gl_Position.z = gl_Position.w * 0.99999;      // selalu paling belakang
}`;
const fragmentShader = /* glsl */`
uniform float time;
uniform vec3 sunDir;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p, int n) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { if (i >= n) break; s += a * noise(p); a *= 0.5; p = p * 2.03 + 7.1; }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 p = d * vec3(4.2, 6.5, 4.2) + vec3(0.0, 0.0, time * 0.07);
  p += 0.55 * vec3(noise(p * 1.3 + 3.0), noise(p * 1.3 + 9.0), 0.0);       // tepi awan bergulung
  float n = fbm(p, 5);
  float cover = smoothstep(0.43, 0.6, n + 0.1 * smoothstep(0.1, -0.35, d.y));  // makin ke bawah makin rapat
  float lit = clamp((n - fbm(p + sunDir * 0.35, 3)) * 2.6 + 0.62, 0.0, 1.0);   // sisi yang menghadap matahari lebih terang
  vec3 sky = mix(vec3(0.42, 0.56, 0.62), vec3(0.17, 0.31, 0.42), smoothstep(-0.1, 0.6, d.y));
  vec3 cloud = mix(vec3(0.42, 0.45, 0.46), vec3(1.75, 1.66, 1.42), lit);
  gl_FragColor = vec4(mix(sky, cloud, cover), 1.0);
}`;

export function createClouds(scene, from, to) {
  const uniforms = { time: { value: 0 }, sunDir: { value: new THREE.Vector3(-0.3, 0.8, -0.5).normalize() } };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1000, 32, 20),
    new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: THREE.BackSide, depthWrite: false }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = 1;
  dome.visible = false;
  scene.add(dome);
  return { object: dome, update(time, on) { dome.visible = on && time >= from && time < to; uniforms.time.value = time - from; } };
}
