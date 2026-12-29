// What makes a picture look like a close-up of small things: a soft background, and dark corners where things touch.
import * as THREE from 'three';
import { pass } from './pass.js';

// textureLod: inside a branch or a loop the graphics card can not choose a level by itself
const DEEP = /* glsl */ `
  uniform highp sampler2D depth; uniform mat4 unproject; varying vec2 uv0;
  vec3 spot(vec2 uv) { vec4 v = unproject * vec4(uv * 2.0 - 1.0, textureLod(depth, uv, 0.0).r * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
  float jitter() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }`;
/** Colour, and in alpha how unsharp the point is: 0 near the car, 1 far away. */
const SPLIT = /* glsl */ `
  ${DEEP} uniform sampler2D map; uniform vec2 range;
  void main() {
    float far = -spot(uv0).z; vec3 c = min(texture2D(map, uv0).rgb, vec3(14.0));
    gl_FragColor = vec4(c, smoothstep(range.x, range.y, far));
  }`;
/** Gathers points on a disc. A sharp point never bleeds into the blur behind it. */
const BLUR = /* glsl */ `
  uniform sampler2D map; uniform vec2 px; uniform float size; varying vec2 uv0;
  void main() {
    vec4 mid = texture2D(map, uv0); float most = mid.a * size; vec3 sum = mid.rgb; float all = 1.0;
    if (most > 0.5) {
      float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      for (int i = 1; i < TAPS; i++) {
        float r = sqrt(float(i) / float(TAPS)), a = float(i) * 2.3999632 + turn;
        vec4 s = textureLod(map, uv0 + vec2(cos(a), sin(a)) * r * most * px, 0.0);
        float w = smoothstep(0.0, 0.25, s.a - mid.a * 0.35 + 0.1) * (1.0 + 0.25 * dot(s.rgb, vec3(0.33)));
        sum += s.rgb * w; all += w;
      }
    }
    gl_FragColor = vec4(sum / all, mid.a);
  }`;
const SHADE = /* glsl */ `
  ${DEEP} uniform float reach, height;
  void main() {
    // only whole pixels of the depth picture: between them a flat wall would get stripes
    vec2 size = vec2(textureSize(depth, 0)), px = 1.0 / size;
    #define SNAP(u) ((floor((u) * size) + 0.5) * px)
    vec2 mid = SNAP(uv0); vec3 p = spot(mid); if (-p.z > 220.0) { gl_FragColor = vec4(1.0); return; }
    // which way the surface faces, from the nearer neighbour on each axis so that edges stay clean
    vec3 r1 = spot(mid + vec2(px.x, 0.0)) - p, l1 = p - spot(mid - vec2(px.x, 0.0)), t1 = spot(mid + vec2(0.0, px.y)) - p, b1 = p - spot(mid - vec2(0.0, px.y));
    vec3 n = normalize(cross(abs(r1.z) < abs(l1.z) ? r1 : l1, abs(t1.z) < abs(b1.z) ? t1 : b1));
    float around = 0.0, wide = min(reach * height / -p.z, 0.22), turn = jitter() * 6.2831853;
    for (int i = 0; i < 12; i++) {
      float r = (float(i) + 0.5) / 12.0, a = float(i) * 2.3999632 + turn;
      vec3 to = spot(SNAP(uv0 + vec2(cos(a) * ASPECT, sin(a)) * r * wide)) - p; float d = length(to);
      around += max(dot(n, to) / (d + 0.001) - 0.12, 0.0) * smoothstep(reach * 1.6, reach * 0.4, d);
    }
    gl_FragColor = vec4(clamp(1.0 - around / 12.0 * 4.2, 0.0, 1.0));
  }`;

export class Closeup {
  constructor(quality) {
    const eye = { depth: null, unproject: new THREE.Matrix4() };
    this.split = pass(SPLIT, { ...eye, map: null, range: new THREE.Vector2(40, 200) });
    this.blur = pass(
      BLUR,
      { map: null, px: new THREE.Vector2(), size: 8 },
      { defines: { TAPS: quality.id === 'high' ? 28 : 18 } },
    );
    this.shade = pass(
      SHADE,
      { ...eye, unproject: new THREE.Matrix4(), reach: 3, height: 1 },
      { defines: { ASPECT: '0.5625' } },
    );
    this.on = false;
  }
  /** look: { from, to (metres where the background begins to blur and is fully soft), blur (share of the height) }. */
  show(look) {
    this.on = !!look;
    this.look = look;
    if (look) this.split.uniforms.range.value.set(look.from, look.to);
  }
  setSize(w, h) {
    this.free();
    const half = { type: THREE.HalfFloatType, depthBuffer: false },
      size = [Math.max(2, w >> 1), Math.max(2, h >> 1)];
    this.parts = [half, half, { depthBuffer: false }].map((o) => new THREE.WebGLRenderTarget(...size, o));
    this.shade.defines.ASPECT = (h / w).toFixed(4);
    this.shade.needsUpdate = true;
  }
  /** draw(material, target). Returns the two pictures. */
  render(draw, main, camera) {
    const [split, soft, dark] = this.parts;
    for (const m of [this.split, this.shade]) {
      m.uniforms.depth.value = main.depthTexture;
      m.uniforms.unproject.value.copy(camera.projectionMatrixInverse);
    }
    this.split.uniforms.map.value = main.texture;
    draw(this.split, split);
    this.blur.uniforms.map.value = split.texture;
    this.blur.uniforms.px.value.set(1 / split.width, 1 / split.height);
    this.blur.uniforms.size.value = split.height * (this.look.blur ?? 0.014);
    draw(this.blur, soft);
    this.shade.uniforms.height.value = camera.projectionMatrix.elements[5] / 2;
    draw(this.shade, dark);
    return { soft: soft.texture, dark: dark.texture };
  }
  free() {
    for (const t of this.parts ?? []) t.dispose();
  }
  dispose() {
    this.free();
    for (const m of [this.split, this.blur, this.shade]) m.dispose();
  }
}
