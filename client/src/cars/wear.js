// How a car looks after a while: dust and mud from beside the road, and scratches where it hit something.
import * as THREE from 'three';

/** For the shaders of one car. dirt: colour and how much. marks: scratches on the left, right, front and back. All 0 to 1. */
export const newWear = () => ({
  dirt: { value: new THREE.Vector4(0.4, 0.3, 0.2, 0) },
  marks: { value: new THREE.Vector4() },
});
const TOP = /* glsl */ `
  uniform vec4 dirt, marks; float mud1 = 0.0, bare1 = 0.0;
  float dot1(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float soft1(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(dot1(i), dot1(i + vec3(1, 0, 0)), f.x), mix(dot1(i + vec3(0, 1, 0)), dot1(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(dot1(i + vec3(0, 0, 1)), dot1(i + vec3(1, 0, 1)), f.x), mix(dot1(i + vec3(0, 1, 1)), dot1(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
// places on a car are given from -1 to 1 along its length; its sides are at about 0.45
const COLOR = /* glsl */ `
  if (dirt.a > 0.004) {
    float low = smoothstep(0.12, -0.36, vOwn.y), tail = smoothstep(-0.45, -1.0, vOwn.z);
    float n = soft1(vOwn * vec3(9.0, 14.0, 7.0)) * 0.6 + soft1(vOwn * 34.0) * 0.4, spots = smoothstep(0.7, 0.86, soft1(vOwn * 75.0));
    mud1 = clamp((low * 1.1 + tail * 0.55 + 0.1 + (n - 0.5) * 1.1) * dirt.a * 1.15 + spots * dirt.a * (low + tail) * 0.45, 0.0, 0.93);
    diffuseColor.rgb = mix(diffuseColor.rgb, dirt.rgb * (0.75 + 0.5 * n), mud1);
  }
  if (dot(marks, vec4(1.0)) > 0.01) {
    float hit = marks.x * smoothstep(0.3, 0.42, vOwn.x) + marks.y * smoothstep(0.3, 0.42, -vOwn.x) + marks.z * smoothstep(0.72, 0.92, vOwn.z) + marks.w * smoothstep(0.78, 0.95, -vOwn.z);
    // short strokes in patches: thin ones that hang a little, and a few wide scuffs
    float slant = vOwn.y + 0.05 * sin(vOwn.z * 7.0) + 0.03 * vOwn.z, where = soft1(vec3(vOwn.y * 7.0, vOwn.z * 4.0, vOwn.x * 4.0) + 5.0);
    float thin = soft1(vec3(slant * 210.0, vOwn.z * 9.0 + vOwn.x * 12.0, 3.0)), wide = soft1(vec3(slant * 60.0, vOwn.z * 6.0 + vOwn.x * 8.0, 9.0));
    float open1 = smoothstep(0.62, 0.38, where + (1.0 - min(hit, 1.0)) * 0.3) * smoothstep(0.14, -0.02, vOwn.y);
    bare1 = max(smoothstep(0.66, 0.8, thin), smoothstep(0.74, 0.84, wide) * 0.6) * open1 * min(hit * 1.4, 1.0) * 0.8;
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.06), vec3(0.46), step(0.35, dot1(floor(vec3(slant * 210.0, 1.0, 2.0))))), bare1);
  }`;

/** Adds it to a shader that already knows vOwn, the place on the car. */
export function wearing(shader, wear) {
  Object.assign(shader.uniforms, wear);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${TOP}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}`)
    .replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, max(mud1, bare1 * 0.7));',
    )
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - mud1;')
    .replace(
      '#include <lights_physical_fragment>',
      '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - max(mud1, bare1);\n#endif',
    );
}
