// The sea: moving waves, lighter over shallow ground, white where it meets the rocks.
import * as THREE from 'three';
import { NOISE } from './ground-textures.js';

export function makeSea(
  world,
  { level = 0, deep = [0.004, 0.045, 0.085], shallow = [0.02, 0.26, 0.27], far = 4600 } = {},
) {
  const { land } = world,
    g = new THREE.PlaneGeometry(far * 2, far * 2, 1, 1)
      .rotateX(-Math.PI / 2)
      .translate(land.middle[0], level, land.middle[1]);
  const data = new Float32Array(land.top);
  const map = new THREE.DataTexture(data, land.nx, land.nz, THREE.RedFormat, THREE.FloatType);
  map.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.12, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      time: world.time,
      land: { value: map },
      grid: { value: new THREE.Vector4(land.x0, land.z0, land.cell, level) },
      size: { value: new THREE.Vector2(land.nx, land.nz) },
      deep: { value: new THREE.Vector3(...deep) },
      shallow: { value: new THREE.Vector3(...shallow) },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAt; uniform float time; uniform sampler2D land; uniform vec4 grid; uniform vec2 size; uniform vec3 deep, shallow;
        ${NOISE}
        float bed(vec2 p) { vec2 g = (p - grid.xy) / grid.z; if (g.x < 0.0 || g.y < 0.0 || g.x > size.x - 2.0 || g.y > size.y - 2.0) return -30.0;
          ivec2 i = ivec2(floor(g)); vec2 f = fract(g);
          return mix(mix(texelFetch(land, i, 0).r, texelFetch(land, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(land, i + ivec2(0, 1), 0).r, texelFetch(land, i + ivec2(1, 1), 0).r, f.x), f.y) - grid.w; }
        float swell(vec2 p) { float h = 0.0, a = 0.5; vec2 d = vec2(0.8, 0.6);
          for (int i = 0; i < 5; i++) { h += a * (soft(p + d * time * 0.9) * 2.0 - 1.0); p = mat2(0.8, -0.6, 0.6, 0.8) * p * 1.9; a *= 0.52; } return h; }`,
      )
      .replace(
        '#include <color_fragment>',
        `vec2 sp = vAt.xz; float farS = length(vViewPosition); float calm = 1.0 / (1.0 + farS * 0.0011);
        float depth = -bed(sp + (soft(sp * 0.2) - 0.5) * 5.0); float near2 = exp(-max(depth, 0.0) * 0.16);
        float e = 0.35 + farS * 0.002; vec2 wp = sp * 0.12;
        float h0 = swell(wp), hx = swell(wp + vec2(e * 0.12, 0.0)), hz = swell(wp + vec2(0.0, e * 0.12));
        vec3 seaN = normalize(vec3((h0 - hx) / e * 1.5 * calm, 1.0, (h0 - hz) / e * 1.5 * calm));
        float wash = sin(depth * 1.3 + time * 1.1 + soft(sp * 0.08) * 6.0) * 0.5 + 0.5;
        float foam = smoothstep(3.6, 0.0, depth) * (0.45 + 0.55 * wash) * smoothstep(0.28, 0.62, hills(sp * 0.55 + time * 0.12) + smoothstep(2.0, 0.0, depth) * 0.45);
        foam = max(foam, smoothstep(0.32, 0.5, h0) * smoothstep(0.5, 0.72, soft(sp * 1.1)) * 0.5 * calm);
        diffuseColor.rgb = mix(deep, shallow, near2) * (0.9 + 0.3 * h0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.9), foam);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = mix(0.1 + min(farS * 0.00016, 0.22), 0.9, foam);',
      )
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(seaN, 0.0)).xyz);');
  };
  const mesh = new THREE.Mesh(g, m);
  world.add(mesh);
  world.onFree(() => (g.dispose(), m.dispose(), map.dispose()));
}
