// Small solid pieces that fly and fall: splinters, straw, clay, foam, gravel, grass and snow. The graphics card moves every one.
import * as THREE from 'three';
import { airUniforms } from '../render/fog.js';

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 from, speed, look; attribute vec4 tint; uniform float now; uniform vec3 sun, sunColor, skyColor;
  varying vec3 color;
  mat3 about(vec3 a, float r) { float c = cos(r), s = sin(r), k = 1.0 - c; return mat3(
    c + a.x * a.x * k, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s,
    a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.z * a.y * k + a.x * s,
    a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k); }
  void main() {
    float t = now - from.w, life = speed.w;
    if (t < 0.0 || t > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    // the air stops light pieces sooner than heavy ones; then each lies where it fell
    float drag = tint.w, g = 9.8 / (1.0 + drag * 0.55), slowed = (1.0 - exp(-drag * t)) / drag;
    vec3 p = from.xyz + speed.xyz * slowed; p.y -= 0.5 * g * t * t / (1.0 + drag * t * 0.35);
    float fell = step(p.y, look.z);
    if (fell > 0.5) { // about when it came down, so that it does not slide on
      float u = (speed.y + sqrt(max(0.0, speed.y * speed.y + 2.0 * g * (from.y - look.z)))) / g; u = min(u, t);
      p.xz = from.xz + speed.xz * (1.0 - exp(-drag * u)) / drag; p.y = look.z;
    }
    float a = look.w * 6.283;
    mat3 way = fell > 0.5 ? about(vec3(0.0, 1.0, 0.0), a * 3.0) : about(normalize(vec3(sin(a), 0.4, cos(a))), t * (7.0 + look.w * 13.0) + a);
    float small = smoothstep(life, life - 0.4, t);
    p += way * (position * vec3(look.x, look.x * mix(0.28, 0.7, step(4.0, look.y)), look.x * look.y)) * small;
    vec3 n = way * normal;
    color = tint.rgb * (0.82 + 0.3 * fract(sin(dot(floor(position * 4.0), vec3(12.9, 78.2, 37.7))) * 43758.5)) * (skyColor * (0.6 + 0.4 * n.y) + sunColor * max(dot(n, sun), 0.0));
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

/** A flat broken piece with torn ends, one metre in size: as a long one a splinter or a straw, as a short one a shard. */
function chip() {
  const g = new THREE.BoxGeometry(1, 1, 1, 4, 1, 3).toNonIndexed(),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)],
      k = Math.round((x + 0.5) * 4),
      torn = [0.3, 0.02, 0.42, 0.12, 0.34][z > 0 ? k : (k * 2 + 1) % 5];
    p.setXYZ(
      i,
      x * (1 - 0.3 * Math.abs(z)) + 0.07 * Math.sin(z * 9),
      y * (0.75 + 0.25 * Math.cos(x * 7)),
      Math.abs(z) > 0.45 ? z * (1 - torn) : z,
    );
  }
  g.computeVertexNormals();
  return g;
}

export class Bits {
  constructor(world, many) {
    this.world = world;
    this.many = many;
    this.next = 0;
    this.now = 0;
    const g = new THREE.InstancedBufferGeometry(),
      one = chip(),
      { light, night } = world.look;
    g.setAttribute('position', one.attributes.position);
    g.setAttribute('normal', one.attributes.normal);
    this.parts = {};
    for (const k of ['from', 'speed', 'look', 'tint'])
      g.setAttribute(
        k,
        (this.parts[k] = new THREE.InstancedBufferAttribute(new Float32Array(many * 4), 4).setUsage(
          THREE.DynamicDrawUsage,
        )),
      );
    for (let i = 0; i < many; i++) this.parts.from.array[i * 4 + 3] = 1e6;
    g.instanceCount = many;
    const sun = new THREE.Color(...light.color).multiplyScalar(light.power / Math.PI),
      sky = new THREE.Color(...light.above).multiplyScalar(night ? 3.5 : 1.1);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        ...airUniforms(),
        now: { value: 0 },
        sun: { value: world.sky.sun.clone() },
        sunColor: { value: sun },
        skyColor: { value: sky },
      },
      side: THREE.DoubleSide,
      fog: true,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.dirty = [many, -1];
    world.scene.add(this.mesh);
  }
  /** p: place, v: speed, floor: height of the ground. size in metres, long: how much longer than wide, drag: how light it is. */
  add(p, v, floor, { size = 0.06, long = 1.5, color = [1, 1, 1], life = 2.5, drag = 0.5 }) {
    const i = this.next,
      { from, speed, look, tint } = this.parts,
      tone = 0.7 + Math.random() * 0.5;
    this.next = (i + 1) % this.many;
    from.array.set([p.x, p.y, p.z, this.now], i * 4);
    speed.array.set([v.x, v.y, v.z, life], i * 4);
    look.array.set([size * (0.5 + Math.random() * 0.9), long, floor + size * 0.2, Math.random()], i * 4);
    tint.array.set([color[0] * tone, color[1] * tone, color[2] * tone, drag], i * 4);
    this.dirty = [Math.min(this.dirty[0], i), Math.max(this.dirty[1], i)];
  }
  /** Something falls to pieces. at: its middle, reach: how large it was, v: where they go, floor: the ground. kind: see kinds.js. */
  burst(at, reach, v, floor, { color, many, size, long, up }, much = 1) {
    const any = (k) => (Math.random() - 0.5) * k;
    for (let n = Math.ceil(many * much * this.world.quality.smoke); n > 0; n--) {
      const k = 0.25 + Math.random() * 0.75;
      this.add(
        { x: at.x + any(reach), y: at.y + any(reach * 0.8), z: at.z + any(reach) },
        { x: v.x * k + any(7), y: Math.random() * up + 0.6, z: v.z * k + any(7) },
        floor,
        { size, long, color, life: 2 + Math.random() * 2.5, drag: long > 12 ? 1.8 : 0.5 },
      );
    }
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
