// Everything that happens to the picture after the world is drawn: glow, light shafts, speed blur, drops on the lens, colours.
import * as THREE from 'three';
import { Closeup } from './closeup.js';
import { pass, whole } from './pass.js';
import { Volume } from './volume.js';

const DOWN = /* glsl */ `
  uniform sampler2D map; uniform vec2 px; uniform float first; varying vec2 uv0;
  vec3 pick(vec2 o) { vec3 c = texture2D(map, uv0 + o * px).rgb;
    if (first > 0.5) { c = min(c, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); float soft = clamp(l - 0.55, 0.0, 0.8); c *= max(soft * soft / 1.6, l - 0.95) / max(l, 0.001); c /= 1.0 + l * 0.06; }
    return c; }
  void main() {
    vec3 c = pick(vec2(0.0)) * 0.25 + (pick(vec2(-1, -1)) + pick(vec2(1, -1)) + pick(vec2(-1, 1)) + pick(vec2(1, 1))) * 0.125
      + (pick(vec2(-2, 0)) + pick(vec2(2, 0)) + pick(vec2(0, -2)) + pick(vec2(0, 2))) * 0.0625;
    gl_FragColor = vec4(c, 1.0);
  }`;
const UP = /* glsl */ `
  uniform sampler2D map, more; uniform vec2 px; uniform float mixing; varying vec2 uv0;
  void main() {
    vec3 c = texture2D(map, uv0).rgb * 4.0;
    c += (texture2D(map, uv0 + vec2(px.x, 0)).rgb + texture2D(map, uv0 - vec2(px.x, 0)).rgb + texture2D(map, uv0 + vec2(0, px.y)).rgb + texture2D(map, uv0 - vec2(0, px.y)).rgb) * 2.0;
    c += texture2D(map, uv0 + px).rgb + texture2D(map, uv0 - px).rgb + texture2D(map, uv0 + vec2(px.x, -px.y)).rgb + texture2D(map, uv0 - vec2(px.x, -px.y)).rgb;
    gl_FragColor = vec4(texture2D(more, uv0).rgb + c / 16.0 * mixing, 1.0);
  }`;
const SHAFTS = /* glsl */ `
  uniform sampler2D map; uniform vec2 sun; uniform float power; varying vec2 uv0;
  void main() {
    vec2 step1 = (sun - uv0) / 26.0; vec2 p = uv0; vec3 sum = vec3(0.0); float fade = 1.0;
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5);
    p += step1 * jitter;
    for (int i = 0; i < 26; i++) { sum += texture2D(map, p).rgb * fade; fade *= 0.945; p += step1; }
    gl_FragColor = vec4(sum / 26.0 * power, 1.0);
  }`;
const FINAL = /* glsl */ `
  uniform sampler2D map, glow, shafts, drops;
  #ifdef CLOSE
    uniform sampler2D soft1, dark1; uniform vec2 closeSize; uniform float shade;
  #endif
  #ifdef VOLUME
    uniform sampler2D air1; uniform highp sampler2D depth; uniform mat4 unproject; uniform vec2 airSize;
  #endif
  uniform float glowPower, shaftPower, wet, exposure, speed, time, aspect, fade, saturation, contrast, grain, vignette, black;
  uniform vec3 shadows, lights;
  uniform vec2 centre;
  varying vec2 uv0;
  vec3 film(vec3 x) { // bright colours roll off gently and keep their hue
    const mat3 a = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 b = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    vec3 v = a * x; v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
    return clamp(b * v, 0.0, 1.0);
  }
  #ifdef VOLUME
    // the light in the air is a smaller picture: take the points that are as far away as this one
    vec3 inAir(vec2 uv) {
      vec4 v = unproject * vec4(uv * 2.0 - 1.0, texture2D(depth, uv).r * 2.0 - 1.0, 1.0); float deep = length(v.xyz / v.w);
      vec2 p = uv * airSize - 0.5, f = fract(p), at = (floor(p) + 0.5) / airSize; vec3 sum = vec3(0.0); float all = 0.0;
      for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1); vec4 s = texture2D(air1, at + o / airSize); vec2 k = mix(1.0 - f, f, o);
        float w = (k.x * k.y + 0.001) / (0.02 + abs(s.a - deep) / (1.0 + deep * 0.1)); sum += s.rgb * w; all += w; }
      return sum / all;
    }
  #endif
  float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
  void main() {
    vec2 uv = uv0;
    float seen = 0.0;
    #ifdef DROPS
      vec4 d = texture2D(drops, uv); // the slope of the water in red and green, how much of it in alpha
      vec2 bend = (d.rg - 0.5) * 2.0;
      seen = d.a * wet;
      uv -= bend * seen * 0.075;
    #endif
    vec2 out1 = (uv - centre) * vec2(1.0, 0.8);
    float edge = smoothstep(0.12, 0.75, length(out1 * vec2(aspect * 0.62, 1.0)));
    vec3 c;
    float blur = speed * edge;
    if (blur > 0.02) {
      c = vec3(0.0);
      float j = rnd(gl_FragCoord.xy) / 7.0;
      for (int i = 0; i < 7; i++) c += texture2D(map, uv - out1 * blur * 0.085 * (float(i) / 7.0 + j)).rgb;
      c /= 7.0;
    } else c = texture2D(map, uv).rgb;
    #ifdef CLOSE
      vec4 far1 = texture2D(soft1, uv); c = mix(c, far1.rgb, smoothstep(0.04, 0.3, far1.a));
      vec2 h1 = 1.0 / closeSize; // four points take the grain out
      float dark = (texture2D(dark1, uv + h1 * vec2(-1.5, -0.5)).r + texture2D(dark1, uv + h1 * vec2(0.5, -1.5)).r + texture2D(dark1, uv + h1 * vec2(1.5, 0.5)).r + texture2D(dark1, uv + h1 * vec2(-0.5, 1.5)).r) * 0.25;
      c *= mix(1.0, dark, shade * (1.0 - far1.a));
    #endif
    c += texture2D(glow, uv).rgb * glowPower;
    #ifdef VOLUME
      c += inAir(uv);
    #endif
    #ifdef SHAFTS
      c += texture2D(shafts, uv).rgb * shaftPower;
    #endif
    c *= exposure * (1.0 + seen * 0.12);
    float r = length((uv0 - 0.5) * vec2(aspect * 0.75, 1.0));
    c *= 1.0 - vignette * smoothstep(0.32, 1.0, r);
    c = film(c * 1.55);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, saturation);
    c = mix(c, c * c * (3.0 - 2.0 * c), contrast);
    c = max(c - black, 0.0) / (1.0 - black);
    c += shadows * (1.0 - l) * (1.0 - l) + lights * l * l;
    c = pow(max(c, 0.0), vec3(1.0 / 2.2));
    c += (rnd(gl_FragCoord.xy * 0.7) - 0.5) * grain;
    gl_FragColor = vec4(c * fade, 1.0);
  }`;

export class Screen {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.quality = quality;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(whole);
    this.quad.frustumCulled = false;
    this.levels = quality.id === 'low' ? 4 : 6;
    this.down = pass(DOWN, { map: null, px: new THREE.Vector2(), first: 0 });
    this.up = pass(UP, { map: null, more: null, px: new THREE.Vector2(), mixing: 0.8 });
    this.beam = pass(SHAFTS, { map: null, sun: new THREE.Vector2(), power: 1 });
    this.final = pass(
      FINAL,
      {
        map: null,
        glow: null,
        shafts: null,
        drops: null,
        glowPower: 0.5,
        shaftPower: 0,
        wet: 0,
        exposure: 1,
        speed: 0,
        time: 0,
        aspect: 1,
        fade: 1,
        saturation: 1,
        contrast: 0.3,
        grain: 0.025,
        vignette: 0.35,
        black: 0,
        soft1: null,
        dark1: null,
        closeSize: new THREE.Vector2(1, 1),
        shade: 0.8,
        air1: null,
        depth: null,
        unproject: new THREE.Matrix4(),
        airSize: new THREE.Vector2(1, 1),
        shadows: new THREE.Vector3(),
        lights: new THREE.Vector3(),
        centre: new THREE.Vector2(0.5, 0.5),
      },
      { defines: quality.shafts ? { SHAFTS: 1 } : {} },
    );
    this.look = this.final.uniforms;
    this.volume = quality.volume ? new Volume(quality) : null;
    this.closeup = quality.volume ? new Closeup(quality) : null;
    this.sun = null; // direction of the sun, for shafts
  }
  setSize(w, h) {
    this.free();
    this.w = w;
    this.h = h;
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.quality.samples });
    if (this.volume) {
      this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      this.volume.setSize(w, h);
      this.closeup.setSize(w, h);
    }
    this.steps = [];
    for (let i = 0, a = w >> 1, b = h >> 1; i < this.levels; i++, a >>= 1, b >>= 1)
      this.steps.push([
        new THREE.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), half),
        new THREE.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), half),
      ]);
    if (this.quality.shafts) this.rays = new THREE.WebGLRenderTarget(w >> 2, h >> 2, half);
    this.look.aspect.value = w / h;
  }
  /** The world that is about to be shown, or null. */
  show(world) {
    this.volume?.show(world);
    this._define('VOLUME', !!this.volume?.on);
    this.closeup?.show(world?.look.close);
    this._define('CLOSE', !!this.closeup?.on);
    this.look.shade.value = world?.look.close?.shade ?? 0.8;
  }
  setDrops(texture) {
    this.look.drops.value = texture;
    this._define('DROPS', !!texture);
  }
  _define(name, on) {
    if (on === !!this.final.defines[name]) return;
    if (on) this.final.defines[name] = 1;
    else delete this.final.defines[name];
    this.final.needsUpdate = true;
  }
  _draw(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quad, this.camera);
  }
  render(scene, camera) {
    const r = this.renderer,
      { steps, down, up } = this;
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    const auto = r.autoClear;
    r.autoClear = false;
    let from = this.main.texture,
      fw = this.w,
      fh = this.h;
    steps.forEach(([a], i) => {
      down.uniforms.map.value = from;
      down.uniforms.px.value.set(1 / fw, 1 / fh);
      down.uniforms.first.value = i ? 0 : 1;
      this._draw(down, a);
      from = a.texture;
      fw = a.width;
      fh = a.height;
    });
    for (let i = steps.length - 2; i >= 0; i--) {
      const small = i === steps.length - 2 ? steps[i + 1][0] : steps[i + 1][1];
      up.uniforms.map.value = small.texture;
      up.uniforms.more.value = steps[i][0].texture;
      up.uniforms.px.value.set(1 / small.width, 1 / small.height);
      this._draw(up, steps[i][1]);
    }
    if (this.volume?.on) {
      const u = this.look;
      u.air1.value = this.volume.render((m, t) => this._draw(m, t), this.main.depthTexture, camera);
      u.airSize.value.set(this.volume.out.width, this.volume.out.height);
      u.depth.value = this.main.depthTexture;
      u.unproject.value.copy(camera.projectionMatrixInverse);
    }
    if (this.closeup?.on) {
      const { soft, dark } = this.closeup.render((m, t) => this._draw(m, t), this.main, camera);
      this.look.soft1.value = soft;
      this.look.dark1.value = dark;
      this.look.closeSize.value.set(this.w / 2, this.h / 2);
    }
    this.look.map.value = this.main.texture;
    this.look.glow.value = steps[0][1].texture;
    if (this.rays) {
      const p = this.sun ? this._sunAt(camera) : null;
      this.look.shaftPower.value = p ? p.z : 0;
      if (p) {
        this.beam.uniforms.map.value = steps[1][0].texture;
        this.beam.uniforms.sun.value.set(p.x, p.y);
        this._draw(this.beam, this.rays);
      }
      this.look.shafts.value = this.rays.texture;
    }
    this._draw(this.final, null);
    r.autoClear = auto;
  }
  _sunAt(camera) {
    const p = new THREE.Vector3().copy(camera.position).addScaledVector(this.sun, 1000).project(camera);
    if (p.z > 1) return null;
    const out = Math.max(Math.abs(p.x), Math.abs(p.y)),
      power = 1 - THREE.MathUtils.smoothstep(out, 0.9, 1.5);
    return power > 0 ? new THREE.Vector3(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, power * (this.shaft ?? 1)) : null;
  }
  free() {
    this.main?.depthTexture?.dispose();
    this.main?.dispose();
    this.rays?.dispose();
    for (const s of this.steps ?? []) for (const t of s) t.dispose();
  }
  dispose() {
    this.free();
    this.volume?.dispose();
    this.closeup?.dispose();
    for (const m of [this.down, this.up, this.beam, this.final]) m.dispose();
  }
}
