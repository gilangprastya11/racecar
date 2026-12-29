// Adds pieces to the standard material of three.js: own textures, own colour, roughness and bumps, worked out in the world.
import * as THREE from 'three';
import { ground, NOISE } from '../ground-textures.js';

/**
 * look: {
 *   map: name of a ground texture, size: metres for one tile, tint,
 *   by: 'uv' | 'top' (seen from above) | 'sides' (from all sides, for boxes),
 *   color: GLSL that changes `c` (colour), `rough` and `glow1`; it can use `at1` (place), `up1` (which way it faces), `uv1` and `t1` (the detail texture),
 *   uniforms, bumpy, ...anything else goes to the material
 * }
 */
export function skin({
  map = null,
  size = 4,
  tint = [1, 1, 1],
  by = 'sides',
  color = '',
  uniforms = {},
  bumpy = 1,
  local = false,
  shader = null,
  ...more
} = {}) {
  const m = new THREE.MeshStandardMaterial(more),
    t = map ? ground(map) : null;
  const use = `${local ? 'position' : '(modelMatrix * INST * vec4(position, 1.0)).xyz'}`,
    way = `${local ? 'normal' : 'mat3(modelMatrix) * mat3(INST) * normal'}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, {
      skinTint: { value: new THREE.Vector3(...tint) },
      ...(t ? { skinMap: { value: t.color }, skinDetail: { value: t.detail } } : {}),
    });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        #ifdef USE_INSTANCING
          #define INST instanceMatrix
        #else
          #define INST mat4(1.0)
        #endif
        varying vec3 at1, up1; varying vec2 uv1;`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nat1 = ${use}; up1 = ${way}; uv1 = uv;`);
    const pick = {
      uv: 'uv1',
      top: 'at1.xz',
      sides:
        'abs(up1.y) > max(abs(up1.x), abs(up1.z)) ? at1.xz : abs(up1.x) > abs(up1.z) ? vec2(at1.z, at1.y) : vec2(at1.x, at1.y)',
    }[by];
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 at1, up1; varying vec2 uv1; uniform vec3 skinTint;
        ${t ? 'uniform sampler2D skinMap, skinDetail;' : ''}
        ${Object.entries(uniforms)
          .filter(([k]) => !k.startsWith('_'))
          .map(([k, u]) => `uniform ${kindOf(u.value)} ${k};`)
          .join(' ')}
        ${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 c = diffuseColor.rgb * skinTint, glow1 = vec3(0.0); float rough = roughness; vec2 bump1 = vec2(0.0);
        vec2 q1 = ${pick}; vec4 t1 = vec4(0.5, 0.5, 1.0, 1.0);
        ${t ? `{ vec2 m1 = q1 / ${size.toFixed(3)}; c *= texture2D(skinMap, m1).rgb; t1 = texture2D(skinDetail, m1); rough *= t1.b; bump1 = (t1.rg - 0.5) * ${(2 * bumpy).toFixed(2)}; }` : ''}
        ${color}
        diffuseColor.rgb = c;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, 0.04, 1.0);')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(q1), uy = dFdy(q1);
          vec3 a1 = cross(py, normal), b1 = cross(normal, px); vec3 T = a1 * ux.x + b1 * uy.x, B = a1 * ux.y + b1 * uy.y;
          float m = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); normal = normalize(normal + (T * bump1.x + B * bump1.y) * m); }`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glow1;');
    shader?.(s);
  };
  m.customProgramCacheKey = () => `${map}${size}${by}${color}${local}${bumpy}${Object.keys(uniforms)}`;
  return m;
}
const kindOf = (v) =>
  v?.isTexture
    ? 'sampler2D'
    : v?.isVector2
      ? 'vec2'
      : v?.isVector3 || v?.isColor
        ? 'vec3'
        : v?.isVector4
          ? 'vec4'
          : 'float';
