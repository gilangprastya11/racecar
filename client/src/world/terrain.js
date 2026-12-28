// Draws the land: a fine grid near the road and wide rings to the horizon.
import * as THREE from 'three';
import { ground, NOISE } from './ground-textures.js';

const TILE = 24; // cells in one piece

function gridPieces(land) {
  const out = [],
    { nx, nz, cell, x0, z0, h } = land,
    normal = (i, j) => {
      const at = (a, b) => h[Math.min(nz - 1, Math.max(0, b)) * nx + Math.min(nx - 1, Math.max(0, a))];
      const x = at(i - 1, j) - at(i + 1, j),
        z = at(i, j - 1) - at(i, j + 1),
        l = Math.hypot(x, 2 * cell, z);
      return [x / l, (2 * cell) / l, z / l];
    };
  for (let b = 0; b < nz - 1; b += TILE)
    for (let a = 0; a < nx - 1; a += TILE) {
      const w = Math.min(TILE, nx - 1 - a),
        d = Math.min(TILE, nz - 1 - b),
        pos = [],
        nor = [],
        index = [];
      for (let j = 0; j <= d; j++)
        for (let i = 0; i <= w; i++) {
          pos.push(x0 + (a + i) * cell, h[(b + j) * nx + a + i], z0 + (b + j) * cell);
          nor.push(...normal(a + i, b + j));
        }
      for (let j = 0; j < d; j++)
        for (let i = 0; i < w; i++) {
          const p = j * (w + 1) + i,
            q = p + w + 1;
          index.push(p, q, p + 1, p + 1, q, q + 1);
        }
      out.push(geometry(pos, nor, index));
    }
  return out;
}
const geometry = (pos, nor, index) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index);
  if (!nor) g.computeVertexNormals();
  return g;
};
/** Rings outside the grid. Its inner edge goes under the grid. */
function rings(land, far, round) {
  const pos = [],
    index = [],
    { x0, z0, nx, nz, cell } = land,
    ex = ((nx - 1) * cell) / 2,
    ez = ((nz - 1) * cell) / 2,
    [mx, mz] = land.middle,
    n = 46;
  for (let r = 0; r <= n; r++)
    for (let a = 0; a <= round; a++) {
      const t = (a / round) * Math.PI * 2,
        c = Math.cos(t),
        s = Math.sin(t),
        rim = Math.min(ex / Math.max(Math.abs(c), 1e-6), ez / Math.max(Math.abs(s), 1e-6)) - 14;
      const d = rim + (far - rim) * (r / n) ** 2.4,
        x = mx + c * d,
        z = mz + s * d;
      const p = land.near(x, z);
      pos.push(x, land.shape(p) - (r === 0 ? 3 : 0), z);
    }
  for (let r = 0; r < n; r++)
    for (let a = 0; a < round; a++) {
      const p = r * (round + 1) + a,
        q = p + round + 1;
      index.push(p, p + 1, q, p + 1, q + 1, q);
    }
  void [x0, z0];
  return geometry(pos, null, index);
}

/** look: { flat, steep, high?, flatTint, steepTint, size, steepSize, snow: [from, to]?, strata } */
export function makeTerrain(land, look, { far = 3800, simple = false } = {}) {
  const flat = ground(look.flat),
    steep = ground(look.steep),
    v3 = (c) => new THREE.Vector3(...(c ?? [1, 1, 1]));
  const material = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.95 });
  const own = {
    flatMap: { value: flat.color },
    flatDetail: { value: flat.detail },
    steepMap: { value: steep.color },
    steepDetail: { value: steep.detail },
    flatTint: { value: v3(look.flatTint) },
    flatTint2: { value: v3(look.flatTint2 ?? look.flatTint) },
    steepTint: { value: v3(look.steepTint) },
    sizes: { value: new THREE.Vector2(look.size ?? 6, look.steepSize ?? 16) },
    slopes: { value: new THREE.Vector2(...(look.slopes ?? [0.62, 0.82])) },
    snow: { value: new THREE.Vector3(...(look.snow ?? [1e5, 1e5 + 1, 1])) },
  };
  material.defines = { ...material.defines, ...(simple ? { SIMPLE: 1 } : {}), ...(look.strata ? { STRATA: 1 } : {}) };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vUp = normal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAt; varying vec3 vUp;
        uniform sampler2D flatMap, flatDetail, steepMap, steepDetail; uniform vec3 flatTint, flatTint2, steepTint, snow; uniform vec2 sizes, slopes;
        ${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `vec3 up = normalize(vUp); float patchy = hills(vAt.xz * 0.013), fine = hills(vAt.xz * 0.11);
        float cliff = 1.0 - smoothstep(slopes.x, slopes.y, up.y + (fine - 0.47) * 0.35);
        vec2 fu = vAt.xz / sizes.x;
        vec3 f1 = texture2D(flatMap, fu).rgb, f2 = texture2D(flatMap, fu * 0.137 + 0.3).rgb;
        vec3 flatC = mix(f1, f2, 0.45) * mix(flatTint, flatTint2, smoothstep(0.3, 0.65, patchy)) * (0.75 + 0.5 * fine);
        vec3 w = pow(abs(up), vec3(3.0)); w.y *= 0.25; w /= w.x + w.y + w.z;
        vec2 ux = vAt.zy / sizes.y, uz = vAt.xy / sizes.y, uy = vAt.xz / sizes.y;
        #define TRI(t) (texture2D(t, ux) * w.x + texture2D(t, uz) * w.z + texture2D(t, uy) * w.y)
        vec3 rockC = TRI(steepMap).rgb;
        rockC = mix(rockC, texture2D(steepMap, (w.x > w.z ? ux : uz) * 0.21).rgb, 0.4) * steepTint * (0.7 + 0.65 * fine);
        #ifdef STRATA
          float layer = vAt.y * 0.16 + hills(vAt.xz * 0.01) * 2.2; float bandA = soft(vec2(layer * 2.0, 3.0)), bandB = soft(vec2(layer * 7.0, 9.0));
          rockC *= mix(vec3(0.72, 0.58, 0.5), vec3(1.28, 1.12, 0.95), bandA) * (0.8 + 0.4 * bandB);
        #endif
        float white = smoothstep(snow.x, snow.y, vAt.y + (fine - 0.47) * 60.0) * smoothstep(snow.z - 0.18, snow.z, up.y + (fine - 0.47) * 0.3);
        vec3 landC = mix(flatC, rockC, cliff); landC = mix(landC, vec3(0.8, 0.86, 0.96) * (0.86 + 0.25 * fine), white);
        diffuseColor.rgb = landC;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.95 - white * 0.25;')
      .replace(
        '#include <normal_fragment_maps>',
        `#ifndef SIMPLE
          vec2 nf = texture2D(flatDetail, fu).rg - 0.5; vec3 nw = vec3(nf.x, 0.0, -nf.y) * (1.0 - cliff) * (1.0 - white * 0.6);
          vec2 nx = texture2D(steepDetail, ux).rg - 0.5, nz = texture2D(steepDetail, uz).rg - 0.5;
          nw += (vec3(0.0, nx.y, nx.x) * w.x + vec3(nz.x, nz.y, 0.0) * w.z) * cliff * 2.4;
          normal = normalize(normal + (viewMatrix * vec4(nw * 1.5, 0.0)).xyz);
        #endif`,
      );
  };
  material.customProgramCacheKey = () => `land${JSON.stringify(material.defines)}`;
  const group = new THREE.Group();
  for (const g of [...gridPieces(land), rings(land, far, simple ? 120 : 260)]) {
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    group.add(m);
  }
  group.userData.free = () => {
    for (const m of group.children) m.geometry.dispose();
    material.dispose();
  };
  return group;
}
