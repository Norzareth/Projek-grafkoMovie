import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Color grading + vignette + film grain + chromatic aberration + fade (dip-in saat cut)
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    saturation: { value: 1 },
    contrast: { value: 1 },
    tint: { value: new THREE.Vector3(1, 1, 1) },
    vignette: { value: 0.4 },
    grain: { value: 0.03 },
    aberration: { value: 0.001 },
    fade: { value: 0 },
    speed: { value: 0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float time, saturation, contrast, vignette, grain, aberration, fade, speed;
    uniform vec3 tint;
    varying vec2 vUv;
    float rand(vec2 co) {                      // hash tanpa sin(): tidak memunculkan pola garis
      vec3 p = fract(vec3(co.xyx) * 0.1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    void main() {
      vec2 d = vUv - 0.5;
      vec2 off = d * aberration * length(d) * 2.0;
      vec3 c;
      c.r = texture2D(tDiffuse, vUv + off).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv - off).b;
      if (speed > 0.0) {                       // motion blur radial: tepi layar tersapu, tengah tetap tajam
        float k = speed * smoothstep(0.22, 0.62, length(d));
        vec3 s = c;
        for (int i = 1; i <= 5; i++) s += texture2D(tDiffuse, vUv - d * k * (float(i) + rand(gl_FragCoord.xy + time) - 0.5) / 5.0).rgb;
        c = s / 6.0;
      }
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, saturation);
      c = (c - 0.18) * contrast + 0.18;
      c *= tint;
      float v = 1.0 - smoothstep(0.25, 0.85, length(d) * 1.25);
      c *= mix(1.0, v, vignette);
      c += (rand(gl_FragCoord.xy + time * 7.0) - 0.5) * grain;
      c *= 1.0 - fade;
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};

export class PostFX {
  /** transparents: mesh transparan yang disembunyikan saat pass depth (agar DOF tidak salah fokus). */
  constructor(renderer, scene, camera, transparents = []) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.transparents = transparents;
    this.enabled = true;
    this.dofEnabled = true;
    this.bloomScale = 1;
    this.fade = 0;
    this.failed = false;

    const size = renderer.getSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(Math.max(size.x, 1), Math.max(size.y, 1), {
      type: THREE.HalfFloatType,
      samples: 2,
    });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));

    // Depth of field (rack focus)
    this.bokeh = new BokehPass(scene, camera, { focus: 100, aperture: 0.0005, maxblur: 0.008 });
    // 16 sampel spiral menggantikan 41 sampel bawaan: tampilan hampir sama, jauh lebih ringan
    const fs = this.bokeh.materialBokeh.fragmentShader;
    this.bokeh.materialBokeh.fragmentShader = `${fs.slice(0, fs.indexOf('void main'))}
      void main() {
        float viewZ = getViewZ(getDepth(vUv));
        vec2 blur = vec2(clamp((focus + viewZ) * aperture, -maxblur, maxblur));
        vec4 c = texture2D(tColor, vUv);
        if (abs(blur.x) > 0.0004) {
          for (int i = 1; i <= 16; i++) {
            float a = float(i) * 2.39996, r = sqrt(float(i) / 16.0);
            c += texture2D(tColor, vUv + vec2(cos(a), sin(a) * aspect) * r * 0.4 * blur);
          }
          c /= 17.0;
        }
        gl_FragColor = vec4(c.rgb, 1.0);
      }`;
    const orig = this.bokeh.render.bind(this.bokeh);
    this.bokeh.render = (...args) => {
      const vis = this.transparents.map((o) => o.visible);
      this.transparents.forEach((o) => { o.visible = false; });
      try { orig(...args); }
      finally { this.transparents.forEach((o, i) => { o.visible = vis[i]; }); }
    };
    this.composer.addPass(this.bokeh);

    // Bloom (silau matahari / afterburner)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.35, 0.6, 0.85);
    // langit HDR sangat terang: batasi supaya bloom hanya memberi kilau, bukan kabut putih di seluruh layar
    const hp = this.bloom.materialHighPassFilter;
    hp.fragmentShader = hp.fragmentShader.replace(/(vec4 texel = [^;]+;)/, '$1\n texel.rgb = min(texel.rgb, vec3(2.5));');
    this.composer.addPass(this.bloom);

    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);

    this.composer.addPass(new OutputPass());   // tone mapping + sRGB
  }

  setSize(w, h) { this.composer.setSize(w, h); this._half(); }
  setPixelRatio(r) { this.composer.setPixelRatio(r); this._half(); }
  /** Bloom dan peta kedalaman DOF cukup setengah resolusi: hasilnya tetap halus, biayanya jauh turun. */
  _half() {
    const t = this.composer.renderTarget1;
    this.bloom.setSize(t.width / 2, t.height / 2);
    this.bokeh._renderTargetDepth?.setSize(t.width >> 1, t.height >> 1);
  }

  /** Efek "cut": layar mulai gelap lalu terang kembali. */
  cut() { this.fade = 1; }

  /**
   * o.cur  : state lighting saat ini (saturation, contrast, tint, vignette, grain, bloom, ...)
   * o.dof  : { focus, aperture, maxblur } atau null
   */
  update(dt, time, o) {
    const g = this.grade.uniforms;
    const c = o.cur;
    g.time.value = (time * 13.37) % 1000;
    g.saturation.value = c.saturation;
    g.contrast.value = c.contrast;
    g.tint.value.set(c.tint[0], c.tint[1], c.tint[2]);
    g.vignette.value = c.vignette;
    g.grain.value = c.grain;
    g.aberration.value = c.aberration;
    this.fade = Math.max(0, this.fade - dt / 0.35);
    g.fade.value = this.fade;
    g.speed.value = o.speed || 0;

    this.bloom.strength = c.bloom * this.bloomScale;
    this.bloom.threshold = c.bloomThreshold;

    if (o.dof && this.dofEnabled) {
      const u = this.bokeh.uniforms;
      this.bokeh.enabled = true;
      u.focus.value = o.dof.focus;
      u.aperture.value = o.dof.aperture;
      u.maxblur.value = o.dof.maxblur;
      u.aspect.value = this.camera.aspect;
    } else {
      this.bokeh.enabled = false;
    }
  }

  render(dt) {
    if (!this.enabled || this.failed) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    try {
      this.composer.render(dt);
    } catch (err) {
      console.error('[postfx] gagal, beralih ke render biasa:', err);
      this.failed = true;
      this.renderer.render(this.scene, this.camera);
    }
  }
}
