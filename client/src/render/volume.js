// Light in the air, worked out along every line of sight: sun between the trees, cones under lamps, headlights in mist.
import * as THREE from 'three';
import { beamUniforms, CONES, GLOWS } from './beams.js';
import { pass } from './pass.js';

const MARCH = /* glsl */ `
  uniform highp sampler2D depth; uniform mat4 unproject, toWorld; uniform vec3 eye, sun, sunLight, mistColor; uniform float time, mist, fall, base, coneMist; uniform vec2 drift;
  uniform vec4 coneAt[${CONES}], coneWay[${CONES}], coneColor[${CONES}], glowAt[${GLOWS}], glowColor[${GLOWS}];
  #ifdef SUN
    uniform highp sampler2DShadow sunMap; uniform mat4 toSun;
  #endif
  varying vec2 uv0;
  float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  /** How thick the mist is at a point: drifting banks, thinner higher up. */
  float thick(vec3 p) {
    vec3 q = p * vec3(0.06, 0.13, 0.06) + vec3(drift.x, 0.0, drift.y) * time * 0.06;
    float n = n3(q) * 0.65 + n3(q * 2.7 + 5.0) * 0.35;
    return (0.25 + 1.5 * smoothstep(0.25, 0.8, n)) * exp(-max(p.y - base, 0.0) * fall);
  }
  void main() {
    float z = texture2D(depth, uv0).r;
    vec4 v = unproject * vec4(uv0 * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vec3 there = v.xyz / v.w;
    float deep = length(there); vec3 way = normalize((toWorld * vec4(there / deep, 0.0)).xyz);
    float jump = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec3 sum = vec3(0.0);
    #ifdef SUN
    {
      float end = min(deep, REACH), last = 0.0; vec3 lit = vec3(0.0);
      float side = dot(way, sun), phase = 0.16 + 0.9 * pow(max(side, 0.0), 6.0) + 0.5 * pow(max(side, 0.0), 40.0);
      for (int i = 0; i < STEPS; i++) {
        float f = (float(i) + jump) / float(STEPS), t = end * f * f + 0.6; vec3 p = eye + way * t;
        vec3 s = (toSun * vec4(p, 1.0)).xyz; float open = texture(sunMap, vec3(s.xy, s.z - 0.0006));
        float inside = step(max(abs(s.x - 0.5), abs(s.y - 0.5)), 0.495); open = mix(1.0, open, inside);
        float dt = t - last; last = t; float m = thick(p);
        lit += (sunLight * phase * open + mistColor) * m * dt * exp(-t * 0.012);
      }
      sum += lit * mist;
    }
    #else
    {
      float end = min(deep, REACH), last = 0.0; vec3 lit = vec3(0.0);
      for (int i = 0; i < 6; i++) { float f = (float(i) + jump) / 6.0, t = end * f * f + 0.6; lit += mistColor * thick(eye + way * t) * (t - last) * exp(-t * 0.012); last = t; }
      sum += lit * mist;
    }
    #endif
    // cones: more samples where the lamp is near the line of sight
    for (int i = 0; i < ${CONES}; i++) {
      if (coneColor[i].r + coneColor[i].g + coneColor[i].b < 0.001) continue;
      vec3 to = coneAt[i].xyz - eye; float mid = dot(to, way); float off = max(length(to - way * mid), 0.12);
      float reach = coneAt[i].w; if (off > reach) continue;
      float a = max(mid - reach, 0.3), b = min(mid + reach, deep); if (b <= a) continue;
      float t0 = atan((a - mid) / off), t1 = atan((b - mid) / off), got = 0.0;
      for (int k = 0; k < 6; k++) {
        float t = off * tan(mix(t0, t1, (float(k) + jump) / 6.0)); vec3 p = eye + way * (mid + t); vec3 d = p - coneAt[i].xyz; float len = length(d);
        float edge = smoothstep(coneWay[i].w, mix(coneWay[i].w, 1.0, 0.55), dot(d / len, coneWay[i].xyz));
        got += edge * smoothstep(reach, reach * 0.25, len) * (0.35 + 0.65 * thick(p));
      }
      sum += coneColor[i].rgb * got / 6.0 * (t1 - t0) / off * coneMist;
    }
    // signs: the glow of a ball of light in even mist has an exact answer
    for (int i = 0; i < ${GLOWS}; i++) {
      vec3 to = glowAt[i].xyz - eye; float mid = dot(to, way); float off = sqrt(max(dot(to, to) - mid * mid, 0.0) + glowAt[i].w * glowAt[i].w);
      sum += glowColor[i].rgb * (atan((deep - mid) / off) + atan(mid / off)) / off * exp(-off * 0.22) * coneMist;
    }
    gl_FragColor = vec4(min(sum, vec3(20.0)), deep);
  }`;
/** Takes the grain out without letting light run over edges. */
const SOFTEN = /* glsl */ `
  uniform sampler2D map; uniform vec2 px; varying vec2 uv0;
  void main() {
    vec4 c = texture2D(map, uv0); vec3 sum = vec3(0.0); float all = 0.0;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
      vec4 s = texture2D(map, uv0 + vec2(x, y) * px); float w = 1.0 / (1.0 + abs(s.a - c.a) * 12.0 / (1.0 + c.a * 0.12)); sum += s.rgb * w; all += w; }
    gl_FragColor = vec4(sum / all, c.a);
  }`;

export class Volume {
  constructor(quality) {
    this.quality = quality;
    this.march = pass(
      MARCH,
      {
        depth: null,
        unproject: new THREE.Matrix4(),
        toWorld: new THREE.Matrix4(),
        eye: new THREE.Vector3(),
        sun: new THREE.Vector3(0, 1, 0),
        sunLight: new THREE.Vector3(),
        mistColor: new THREE.Vector3(),
        sunMap: null,
        toSun: new THREE.Matrix4(),
        time: 0,
        mist: 0,
        fall: 0.1,
        base: 0,
        coneMist: 0,
        drift: new THREE.Vector2(1, 0.3),
      },
      { defines: { STEPS: quality.id === 'high' ? 20 : 13, REACH: '95.0' } },
    );
    this.soften = pass(SOFTEN, { map: null, px: new THREE.Vector2() });
    this.on = false;
  }
  /** look: { mist, sun, color, fall, cones } of the arena. */
  show(world) {
    const look = world?.look.mist;
    this.on = !!look;
    this.world = world;
    if (!look) return;
    const u = this.march.uniforms;
    u.mist.value = look.mist ?? 0.004;
    u.coneMist.value = look.cones ?? 0;
    u.fall.value = look.fall ?? 0.12;
    u.mistColor.value.set(...(look.color ?? [0, 0, 0]));
    u.sunLight.value.set(...(look.sun ?? [0, 0, 0]));
    u.drift.value.set(...(world.look.wind ?? [1, 0.3]));
    Object.assign(u, beamUniforms());
    this.sunny = !!look.sun && world.sun.castShadow;
    if (this.sunny) this.march.defines.SUN = 1;
    else delete this.march.defines.SUN;
    this.march.needsUpdate = true;
  }
  setSize(w, h) {
    this.free();
    const k = this.quality.id === 'high' ? 2 : 3,
      size = [Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))],
      o = {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
      };
    this.raw = new THREE.WebGLRenderTarget(...size, o);
    this.out = new THREE.WebGLRenderTarget(...size, o);
    this.soften.uniforms.px.value.set(1 / size[0], 1 / size[1]);
  }
  /** draw(material, target) draws over the whole target. */
  render(draw, depth, camera) {
    const u = this.march.uniforms,
      { world } = this;
    u.depth.value = depth;
    u.unproject.value.copy(camera.projectionMatrixInverse);
    u.toWorld.value.copy(camera.matrixWorld);
    u.eye.value.copy(camera.position);
    u.base.value = world.ground;
    u.time.value = world.time.value % 5000;
    if (this.sunny) {
      u.sun.value.copy(world.sky.sun);
      u.sunMap.value = world.sun.shadow.map?.depthTexture ?? null;
      u.toSun.value.copy(world.sun.shadow.matrix);
    }
    draw(this.march, this.raw);
    this.soften.uniforms.map.value = this.raw.texture;
    draw(this.soften, this.out);
    return this.out.texture;
  }
  free() {
    this.raw?.dispose();
    this.out?.dispose();
  }
  dispose() {
    this.free();
    this.march.dispose();
    this.soften.dispose();
  }
}
