// Grass around the camera. The same few thousand tufts move along with you.
import * as THREE from 'three';
import { airUniforms } from '../render/fog.js';

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 seed; uniform sampler2D land; uniform vec4 grid; uniform vec2 size, wind; uniform float reach, time, tall, bald, begin; uniform vec3 sun;
  varying vec3 tone; varying float up1;
  vec2 cellAt(ivec2 p) { return texelFetch(land, clamp(p, ivec2(0), ivec2(size) - 1), 0).rg; }
  float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec2 at = seed.xy * reach * 2.0; at += floor((cameraPosition.xz - at) / (reach * 2.0) + 0.5) * reach * 2.0;
    vec2 g = (at - grid.xy) / grid.z; ivec2 i = ivec2(floor(g)); vec2 f = fract(g);
    vec2 a = cellAt(i), b = cellAt(i + ivec2(1, 0)), c = cellAt(i + ivec2(0, 1)), d = cellAt(i + ivec2(1, 1));
    vec2 hd = mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    float steep = max(abs(b.x - a.x), abs(c.x - a.x)) / grid.z;
    float far = length(at - cameraPosition.xz) / reach;
    float patchy = n1(at * 0.09), size1 = tall * (0.55 + 0.75 * seed.z) * (0.6 + 0.8 * patchy);
    size1 *= smoothstep(1.0, 0.75, far) * smoothstep(begin, begin + 1.5, hd.y) * (1.0 - smoothstep(0.55, 0.9, steep)) * step(bald, patchy + seed.w * 0.25);
    float ca = cos(seed.w * 40.0), sa = sin(seed.w * 40.0);
    vec3 p = position; p.xz = mat2(ca, -sa, sa, ca) * p.xz;
    float bend = (sin(time * 2.1 + at.x * 0.35 + at.y * 0.22) * 0.5 + 0.7) * p.y * p.y * 0.4;
    vec3 w = vec3(at.x, hd.x - 0.04, at.y) + p * vec3(size1 * 1.1, size1, size1 * 1.1) + vec3(wind.x, 0.0, wind.y) * bend * size1;
    tone = vec3(patchy, seed.z, 0.0); up1 = position.y;
    vec4 mvPosition = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mvPosition;
    if (size1 < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform vec3 colA, colB, sunColor, above, sun; varying vec3 tone; varying float up1;
  void main() {
    vec3 c = mix(colA, colB, clamp(tone.x * 0.8 + tone.y * 0.4, 0.0, 1.0)) * (0.35 + 0.85 * up1);
    vec3 v = normalize((vec4(vSeen, 0.0) * viewMatrix).xyz); float back = pow(max(dot(v, sun), 0.0), 4.0) * up1;
    gl_FragColor = vec4(c * (sunColor * 0.3183 * (0.75 + back * 1.6) + above), 1.0);
    #include <fog_fragment>
  }`;

/** Blades seen from close by: several pieces long, bent over and pointed. */
function wideBlades(rand, { count = 5, parts = 4, wide = 0.05, lean = 0.5, room = 0.4 }) {
  const pos = [];
  for (let i = 0; i < count; i++) {
    const a = rand() * 6.283,
      r = rand() * room,
      way = rand() * 6.283,
      high = 0.6 + rand() * 0.4,
      bend = lean * (0.4 + rand() * 0.9);
    const at = (u, side) => {
      const w = wide * side * (1 - u ** 2.2),
        out = bend * u * u;
      return [
        Math.cos(a) * r + Math.cos(way) * out - Math.sin(way) * w,
        high * (u - 0.22 * bend * u * u),
        Math.sin(a) * r + Math.sin(way) * out + Math.cos(way) * w,
      ];
    };
    for (let k = 0; k < parts; k++) {
      const u = k / parts,
        v = (k + 1) / parts;
      pos.push(...at(u, -1), ...at(u, 1), ...at(v, -1));
      if (k < parts - 1) pos.push(...at(v, -1), ...at(u, 1), ...at(v, 1));
    }
  }
  return pos;
}

/** colors: [dark, light]. bald: 0 (everywhere) to 1 (nowhere). */
export function makeGrass(
  world,
  { colors, many = 16000, reach = 62, tall = 0.5, bald = 0.1, blade = null, from = 0.7 },
) {
  const { land, quality, rand } = world,
    n = Math.round(many * quality.plants),
    pos = [],
    blades = quality.id === 'low' ? 5 : 8;
  if (blade) pos.push(...wideBlades(rand, blade));
  else
    for (let i = 0; i < blades; i++) {
      const a = rand() * 6.283,
        r = 0.1 + rand() * 0.25,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        t = rand() * 6.283,
        w = 0.045,
        lean = 0.18 + rand() * 0.3,
        h = 0.65 + rand() * 0.35;
      pos.push(
        x - Math.cos(t) * w,
        0,
        z - Math.sin(t) * w,
        x + Math.cos(t) * w,
        0,
        z + Math.sin(t) * w,
        x + Math.cos(a) * lean,
        h,
        z + Math.sin(a) * lean,
      );
    }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'seed',
    new THREE.InstancedBufferAttribute(
      Float32Array.from({ length: n * 4 }, () => rand()),
      4,
    ),
  );
  g.instanceCount = n;
  const data = new Float32Array(land.nx * land.nz * 2);
  for (let i = 0; i < land.top.length; i++) {
    data[i * 2] = land.top[i];
    data[i * 2 + 1] = land.dist[i];
  }
  const map = new THREE.DataTexture(data, land.nx, land.nz, THREE.RGFormat, THREE.FloatType);
  map.needsUpdate = true;
  const l = world.look.light,
    v3 = (c) => new THREE.Vector3(...c);
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    fog: true,
    uniforms: {
      ...airUniforms(),
      land: { value: map },
      grid: { value: new THREE.Vector4(land.x0, land.z0, land.cell, 0) },
      size: { value: new THREE.Vector2(land.nx, land.nz) },
      wind: { value: new THREE.Vector2(...(world.look.wind ?? [1, 0.4])) },
      reach: { value: reach },
      time: world.time,
      tall: { value: tall },
      bald: { value: bald },
      begin: { value: from },
      sun: { value: world.sky.sun },
      sunColor: { value: v3(l.color).multiplyScalar(l.power) },
      above: { value: v3(l.above) },
      colA: { value: v3(colors[0]) },
      colB: { value: v3(colors[1]) },
    },
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  world.add(mesh);
  world.unseen.push(mesh);
  world.onFree(() => (g.dispose(), m.dispose(), map.dispose()));
}
