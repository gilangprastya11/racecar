// Striped pads that push the car: arrows of light that run along the way.
import * as THREE from 'three';
import { BOOST } from '../../../../shared/track.js';

const FRAG = /* glsl */ `
  varying vec2 u; uniform float time, power; uniform vec3 tint;
  void main() {
    float v = u.y * 4.0 + abs(u.x - 0.5) * 2.2 - time * 2.4, a = fwidth(v);
    float bar = smoothstep(0.28 - a, 0.28 + a, abs(fract(v) - 0.5));
    vec2 e = min(u, 1.0 - u) * vec2(${BOOST.wide.toFixed(1)}, ${BOOST.long.toFixed(1)}); float rim = smoothstep(0.16, 0.1, min(e.x, e.y));
    vec3 c = mix(tint * 0.1, tint * power, max(1.0 - bar, rim)); c += vec3(0.7, 0.9, 1.0) * power * 0.12 * (1.0 - bar);
    gl_FragColor = vec4(c, 1.0);
  }`;

export function boostPads(world, { tint = [0.02, 0.62, 1], power = 2.4 } = {}) {
  const { track } = world;
  const material = new THREE.ShaderMaterial({
    vertexShader:
      'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: FRAG,
    uniforms: { time: world.time, tint: { value: new THREE.Vector3(...tint) }, power: { value: power } },
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const [mid, lat] of track.arena.boosts ?? []) {
    const pos = [],
      uv = [],
      index = [],
      n = 6;
    for (let i = 0; i <= n; i++)
      for (let k = 0; k <= 4; k++) {
        const p = track.place(mid + (i / n - 0.5) * BOOST.long, lat + (k / 4 - 0.5) * BOOST.wide, 0.03);
        pos.push(p.x, p.y, p.z);
        uv.push(k / 4, i / n);
        if (i < n && k < 4)
          index.push(i * 5 + k, i * 5 + k + 5, i * 5 + k + 1, i * 5 + k + 1, i * 5 + k + 5, i * 5 + k + 6);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    const m = new THREE.Mesh(g, material);
    m.renderOrder = 1;
    world.add(m);
    world.onFree(() => g.dispose());
  }
  world.onFree(() => material.dispose());
}
