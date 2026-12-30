// Paper from cannons on both sides of the road, for the winner. The graphics card moves every piece.
import * as THREE from 'three';
import { clamp } from '../../../shared/maths.js';
import { airUniforms } from '../render/fog.js';

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 from, speed, look; attribute vec3 tint; uniform float now, drag; uniform vec3 sun;
  varying vec3 color;
  mat3 about(vec3 a, float r) { float c = cos(r), s = sin(r), k = 1.0 - c; return mat3(
    c + a.x * a.x * k, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s,
    a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.z * a.y * k + a.x * s,
    a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k); }
  void main() {
    float t = now - from.w, life = speed.w;
    if (t < 0.0 || t > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    // thrown out fast, stopped by the air, then it sinks and swings from side to side
    float a = look.z * 6.283, out1 = (1.0 - exp(-drag * t)) / drag, sink = 1.15 + look.z * 0.7;
    vec3 p = from.xyz + speed.xyz * out1;
    p.y -= sink * (t - (1.0 - exp(-1.6 * t)) / 1.6);
    float free = smoothstep(0.3, 1.2, t);
    p.xz += vec2(sin(t * look.w * 0.45 + a), cos(t * look.w * 0.38 + a * 2.0)) * 0.22 * free;
    p.y = max(p.y, look.y);
    float still = step(p.y, look.y + 0.001);
    mat3 turn1 = still > 0.5 ? about(vec3(0.0, 1.0, 0.0), a) * about(vec3(1.0, 0.0, 0.0), 1.5708) : about(normalize(vec3(sin(a), 0.35, cos(a))), t * look.w + a);
    vec3 n = turn1 * vec3(0.0, 0.0, 1.0);
    p += turn1 * (position * vec3(look.x, look.x * 0.62, 1.0));
    float lit = abs(dot(n, sun)), top = 0.5 + 0.5 * abs(n.y);
    color = tint * (0.32 + 0.38 * top + 0.75 * lit) * smoothstep(0.0, 0.05, t);
    vec4 mvPosition = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  varying vec3 color;
  void main() { gl_FragColor = vec4(color, 1.0);
    #include <fog_fragment>
  }`;
const COLORS = ['#ffc400', '#ffc400', '#f4f2ec', '#f4f2ec', '#e2452f', '#2f86e2'].map((c) => new THREE.Color(c)),
  GAP = 20, // metres between two pairs of cannons
  PAIRS = 6,
  LEAD = 60, // they go off this far ahead of the car
  DRAG = 2.4; // how soon the air stops the paper

export class Confetti {
  /** s: where on the road the car is. much: 0 to 1, fewer pieces on slow devices. */
  constructor(world, s, much = 1) {
    this.world = world;
    this.each = Math.round(190 * much);
    this.now = 0;
    this.fired = 0;
    this.s = s;
    const many = this.each * PAIRS * 2,
      g = new THREE.InstancedBufferGeometry(),
      quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    this.parts = {};
    for (const [k, n] of [
      ['from', 4],
      ['speed', 4],
      ['look', 4],
      ['tint', 3],
    ])
      g.setAttribute(k, (this.parts[k] = new THREE.InstancedBufferAttribute(new Float32Array(many * n), n)));
    for (let i = 0; i < many; i++) this.parts.from.array[i * 4 + 3] = 1e6; // not yet
    g.instanceCount = many;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        ...airUniforms(),
        now: { value: 0 },
        drag: { value: DRAG },
        sun: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
      },
      side: THREE.DoubleSide,
      fog: true,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    world.scene.add(this.mesh);
  }
  /** far: metres the car has gone since. */
  update(dt, far) {
    this.now += dt;
    this.material.uniforms.now.value = this.now;
    while (this.fired < PAIRS && far > this.fired * GAP + 14 - LEAD) this._fire(this.fired++);
  }
  _fire(n) {
    const { track } = this.world,
      s = this.s + 14 + n * GAP,
      { from, speed, look, tint } = this.parts,
      any = (a, b) => a + Math.random() * (b - a);
    for (let j = 0; j < this.each * 2; j++) {
      const i = n * this.each * 2 + j,
        side = j % 2 ? 1 : -1,
        lat = side * (track.edge - 0.3),
        p = track.place(s, lat),
        ground = track.height(s, lat),
        inward = any(0.12, 1.25) * track.edge * DRAG, // from near the cannon to beyond the middle of the road
        upward = any(2.2, 7) * clamp(track.edge / 7, 0.6, 1.1) * DRAG,
        along = any(-3.5, 3.5) * DRAG;
      const cos = Math.cos(p.yaw),
        sin = Math.sin(p.yaw);
      from.array.set([p.x, ground + 0.8, p.z, this.now + any(0, 0.12)], i * 4);
      speed.array.set(
        [-side * cos * inward + sin * along, upward, side * sin * inward + cos * along, any(5, 8.5)],
        i * 4,
      );
      look.array.set([any(0.09, 0.16), ground + 0.02, Math.random(), any(5, 13)], i * 4);
      COLORS[Math.floor(Math.random() * COLORS.length)].toArray(tint.array, i * 3);
    }
    for (const a of Object.values(this.parts)) a.needsUpdate = true;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
