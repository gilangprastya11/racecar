// Smoke, spray, dust and sparks. The graphics card moves them; we only say where each one starts.
import * as THREE from 'three';
import { airUniforms } from '../render/fog.js';

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 from, speed, look, tint; uniform float now;
  varying vec2 u; varying vec4 color; varying float seed, age, above;
  void main() {
    above = 1.0; float t = now - from.w, life = speed.w; age = t / life; seed = look.w; u = position.xy;
    if (t < 0.0 || age > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float drag = look.z; vec3 p = from.xyz + speed.xyz * (1.0 - exp(-drag * t)) / drag;
    #ifdef SPARK
      p.y -= 4.9 * t * t; p.y = max(p.y, from.y - 0.35); vec3 way = speed.xyz * exp(-drag * t) - vec3(0.0, 9.8 * t, 0.0);
      vec3 eye = normalize(p - cameraPosition), side = normalize(cross(way, eye)); p += side * position.x * look.x + way * position.y * 0.034; color = vec4(tint.rgb * (1.0 - age * age), tint.a);
      vec4 mvPosition = viewMatrix * vec4(p, 1.0);
    #else
      p.y += tint.a * 0.0 + look.y * 0.22 * t; float size = mix(look.x, look.y, 1.0 - exp(-t * 2.6)); vec4 mvPosition = viewMatrix * vec4(p, 1.0);
      float a = seed * 6.283 + t * (seed - 0.5) * 1.6; vec2 off = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy * size; mvPosition.xy += off;
      above = p.y - from.y + dot(vec3(viewMatrix[1].x, viewMatrix[1].y, 0.0), vec3(off, 0.0)); // height over the road, so that smoke does not end in a line there
      color = vec4(tint.rgb, tint.a * smoothstep(0.0, 0.05, age) * (1.0 - age) * (1.0 - age) * smoothstep(0.4, 2.2, -mvPosition.z));
    #endif
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  varying vec2 u; varying vec4 color; varying float seed, age, above;
  float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    #ifdef SPARK
      gl_FragColor = vec4(color.rgb * (1.0 - abs(u.x) * 2.0), 1.0);
    #else
      float r = length(u) * 2.0; vec2 q = u * 3.2 + seed * 50.0; float n = n1(q) * 0.6 + n1(q * 2.3) * 0.4;
      float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9 * (0.4 + age)) * color.a * smoothstep(-0.12, 0.4, above); if (a < 0.004) discard;
      gl_FragColor = vec4(color.rgb * (0.78 + 0.4 * n + u.y * 0.25), a);
    #endif
    #include <fog_fragment>
  }`;

export class Puffs {
  constructor(world, many, spark = false) {
    this.many = many;
    this.next = 0;
    this.now = 0;
    const g = new THREE.InstancedBufferGeometry(),
      quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    this.parts = {};
    for (const k of ['from', 'speed', 'look', 'tint']) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(many * 4), 4).setUsage(THREE.DynamicDrawUsage);
      if (k === 'from') for (let i = 0; i < many; i++) a.array[i * 4 + 3] = -1e4;
      g.setAttribute(k, (this.parts[k] = a));
    }
    g.instanceCount = many;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { ...airUniforms(), now: { value: 0 } },
      defines: spark ? { SPARK: 1, FOG_ADDS: 1 } : {},
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
      blending: spark ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 15;
    this.dirty = [many, -1];
    world.scene.add(this.mesh);
  }
  /** p: place. v: speed. size: [first, last]. drag: how soon it stops. */
  add(p, v, { life = 1, size = [0.3, 2], drag = 2, color = [1, 1, 1], alpha = 0.4 }) {
    const i = this.next,
      { from, speed, look, tint } = this.parts;
    this.next = (i + 1) % this.many;
    from.array.set([p.x, p.y, p.z, this.now], i * 4);
    speed.array.set([v.x, v.y, v.z, life], i * 4);
    look.array.set([size[0], size[1], drag, Math.random()], i * 4);
    tint.array.set([...color, alpha], i * 4);
    this.dirty = [Math.min(this.dirty[0], i), Math.max(this.dirty[1], i)];
  }
  update(dt) {
    this.now += dt;
    this.material.uniforms.now.value = this.now;
    const [a, b] = this.dirty;
    if (b < 0) return;
    for (const k of Object.values(this.parts)) {
      k.clearUpdateRanges();
      k.addUpdateRange(a * 4, (b - a + 1) * 4);
      k.needsUpdate = true;
    }
    this.dirty = [this.many, -1];
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
