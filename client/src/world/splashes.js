// Drops that hit the road: small spouts of water round the camera, brighter under the lamps.
import * as THREE from 'three';
import { beamUniforms, CONE_GLSL } from '../render/beams.js';
import { airUniforms } from '../render/fog.js';

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 seed; uniform float time, box, floor1; varying vec2 u; varying float age, lit;
  ${CONE_GLSL}
  float h(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  void main() {
    float t = time * 3.6 + seed.z * 7.0, turn = floor(t); age = fract(t);
    vec2 p = vec2(h(seed.x * 13.0 + turn * 0.731), h(seed.y * 17.0 + turn * 0.377)) * box;
    p = mod(p - cameraPosition.xz + box * 0.5, box) - box * 0.5 + cameraPosition.xz; // stays in its place on the road
    vec3 w = vec3(p.x, floor1, p.y), side = normalize(vec3(w.z - cameraPosition.z, 0.0, cameraPosition.x - w.x));
    float size = 0.05 + 0.07 * seed.w; u = position.xy + vec2(0.0, 0.5);
    w += side * position.x * size * (1.0 + 1.6 * age) + vec3(0.0, u.y * size * 1.5, 0.0);
    lit = 0.35 + 1.3 * dot(coneLight(w), vec3(0.33)); lit *= smoothstep(box * 0.5, box * 0.3, length(p - cameraPosition.xz));
    vec4 mvPosition = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */ `
  varying vec2 u; varying float age, lit;
  void main() {
    // a short spout and four drops thrown outwards, each on its own arc
    float spout = smoothstep(0.07, 0.0, abs(u.x)) * smoothstep(0.75 * sin(age * 3.14159), 0.0, u.y) * 0.7, drops = 0.0;
    for (int i = 0; i < 4; i++) {
      float k = float(i) - 1.5, way = k * 0.29;
      vec2 d = u - vec2(way * age, (1.5 + 0.5 * sin(k * 5.0)) * age * (1.15 - age));
      drops += smoothstep(0.075, 0.02, length(d));
    }
    float a = (spout + drops) * (1.0 - age) * lit; if (a < 0.02) discard;
    gl_FragColor = vec4(vec3(0.62, 0.68, 0.85) * a * 0.6, a * 0.5);
  }`;

export function makeSplashes(world, { many = 2200, box = 30 } = {}) {
  const n = Math.round(many * world.quality.rain),
    g = new THREE.InstancedBufferGeometry(),
    quad = new THREE.PlaneGeometry(1, 1);
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute(
    'seed',
    new THREE.InstancedBufferAttribute(
      Float32Array.from({ length: n * 4 }, () => Math.random()),
      4,
    ),
  );
  g.instanceCount = n;
  const uniforms = {
    ...airUniforms(),
    ...beamUniforms(),
    time: world.time,
    box: { value: box },
    floor1: { value: 0.02 },
  };
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 19;
  world.add(mesh);
  world.unseen.push(mesh);
  world.onUpdate(() => (uniforms.floor1.value = world.ground + 0.02));
  world.onFree(() => (g.dispose(), m.dispose()));
}
