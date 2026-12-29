// Rain, snow, leaves and dust in the air round the camera.
import * as THREE from 'three';
import { beamUniforms, CONE_GLSL } from '../render/beams.js';
import { airUniforms } from '../render/fog.js';

const VERT = /* glsl */ `
  #ifdef STREAK
    ${CONE_GLSL}
    varying vec3 lamps;
  #endif
  #include <fog_pars_vertex>
  attribute vec4 seed; uniform vec3 box, drift, going, tremble; uniform float time, size, streak;
  varying vec2 u; varying float r1, near1;
  void main() {
    vec3 p = seed.xyz * box + drift * (0.75 + 0.5 * seed.w) + sin(time * vec3(1.1, 0.7, 0.9) * (0.6 + seed.w) + seed.yzx * 40.0) * tremble;
    p = mod(p - cameraPosition + box * 0.5, box) - box * 0.5; vec3 w = p + cameraPosition;
    vec3 eye = normalize(p); u = position.xy; r1 = seed.w;
    float far = length(p); near1 = smoothstep(0.5, 2.0, far) * smoothstep(box.x * 0.5, box.x * 0.3, far);
    #ifdef STREAK
      vec3 way = going * streak; vec3 side = normalize(cross(way, eye)); w += side * position.x * size * (1.0 + far * 0.05) + way * position.y; lamps = coneLight(w);
    #else
      float a = seed.x * 40.0 + time * (seed.y - 0.5) * SPIN; vec3 right = normalize(cross(eye, vec3(0.0, 1.0, 0.0))), up = cross(right, eye);
      vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy; q.x *= mix(1.0, cos(time * 3.0 * (seed.z + 0.3) + seed.x * 30.0), FLUTTER);
      w += (right * q.x + up * q.y) * size * (0.6 + 0.8 * seed.z) + going * streak * position.y;
    #endif
    vec4 mvPosition = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */ `
  #ifdef STREAK
    varying vec3 lamps;
  #endif
  #include <fog_pars_fragment>
  uniform vec3 colA, colB; uniform float alpha; varying vec2 u; varying float r1, near1;
  void main() {
    float a = near1 * alpha; vec3 c = mix(colA, colB, r1);
    #ifdef STREAK
      a *= (1.0 - abs(u.x) * 2.0) * smoothstep(0.5, 0.1, abs(u.y)); c += lamps * 0.3; a *= 1.0 + dot(lamps, vec3(0.2));
    #elif defined(LEAF)
      vec2 q = u * vec2(1.0, 1.7); float leaf = 1.0 - smoothstep(0.3, 0.36, length(q) + abs(u.x) * 0.25); a *= leaf; c *= 0.7 + 0.6 * smoothstep(0.0, 0.05, abs(u.y));
    #else
      a *= smoothstep(0.5, SOFT, length(u));
    #endif
    if (a < 0.01) discard; gl_FragColor = vec4(c, a);
    #include <fog_fragment>
  }`;

/** kind: rain, snow, leaves or dust. fall: metres per second. */
export function makeWeather(
  world,
  kind,
  { many, box = 36, fall, size, streak = 0, tremble = [0, 0, 0], colors, alpha = 0.5, add = false },
) {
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
  const v3 = (c) => new THREE.Vector3(...c),
    u = {
      ...airUniforms(),
      ...(kind === 'rain' ? beamUniforms() : {}),
      box: { value: new THREE.Vector3(box, box * 0.6, box) },
      drift: { value: new THREE.Vector3() },
      going: { value: new THREE.Vector3(0, -1, 0) },
      tremble: { value: v3(tremble) },
      time: world.time,
      size: { value: size },
      streak: { value: streak },
      colA: { value: v3(colors[0]) },
      colB: { value: v3(colors[1]) },
      alpha: { value: alpha },
    };
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: u,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    defines: {
      ...(kind === 'rain' ? { STREAK: 1 } : {}),
      ...(kind === 'leaves' ? { LEAF: 1 } : {}),
      FLUTTER: kind === 'leaves' ? '1.0' : '0.0',
      SPIN: kind === 'leaves' ? '6.0' : '1.0',
      SOFT: kind === 'dust' ? '0.0' : '0.2',
    },
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  world.add(mesh);
  world.unseen.push(mesh);
  const last = new THREE.Vector3(NaN),
    speed = new THREE.Vector3(),
    way = v3(fall);
  world.onUpdate((dt, camera) => {
    if (dt <= 0) return;
    const at = camera.position;
    const jump = Number.isNaN(last.x) || last.distanceTo(at) > 12;
    if (!jump) speed.lerp(at.clone().sub(last).divideScalar(dt), Math.min(1, dt * 12));
    last.copy(at);
    u.drift.value.addScaledVector(way, dt);
    // keep the numbers small; the step is a whole number of boxes for the slowest and fastest alike
    for (const k of ['x', 'y', 'z']) if (Math.abs(u.drift.value[k]) > 4000 * u.box.value[k]) u.drift.value[k] = 0;
    u.going.value.copy(way).sub(speed);
  });
  world.onFree(() => (g.dispose(), m.dispose()));
  return mesh;
}
