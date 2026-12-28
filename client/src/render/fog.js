// Air you can see: thicker near the ground, glowing around the sun. Replaces the plain fog of three.js in every material.
import * as THREE from 'three';

/** Shared by all materials: sun direction, glow colour, how fast it thins out upwards, its height, time, wind. */
export const air = new Float32Array(12);
export const AIR_GLSL = /* glsl */ `
  uniform float air[12];
  uniform vec3 fogColor;
  uniform float fogDensity;
  /** seen: from the eye to the point, in the world. */
  vec4 airAt(vec3 seen, float eyeY) {
    float far = length(seen);
    vec3 way = seen / max(far, 0.001);
    float b = air[6], rise = b * seen.y;
    float thick = exp(-b * max(eyeY - air[7], -20.0)) * (abs(rise) > 0.001 ? (1.0 - exp(-rise)) / rise : 1.0);
    float amount = 1.0 - exp(-fogDensity * far * thick);
    float glow = max(dot(way, vec3(air[0], air[1], air[2])), 0.0);
    vec3 color = fogColor + vec3(air[3], air[4], air[5]) * (pow(glow, 4.0) * 0.35 + pow(glow, 24.0));
    return vec4(color, clamp(amount, 0.0, 1.0));
  }`;

const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vSeen;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vSeen = mvPosition.xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vSeen;\n${AIR_GLSL}\n#endif`;
C.fog_fragment = `#ifdef USE_FOG
  vec4 mist = airAt((vec4(vSeen, 0.0) * viewMatrix).xyz, cameraPosition.y);
  #ifdef FOG_ADDS
    gl_FragColor.rgb *= 1.0 - mist.a;
  #else
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mist.rgb, mist.a);
  #endif
#endif`;
for (const name of ['basic', 'lambert', 'standard', 'physical', 'points', 'sprite'])
  THREE.ShaderLib[name].uniforms.air = { value: air };

/** For own ShaderMaterials: spread these into the uniforms and set fog: true. */
export const airUniforms = () => ({
  air: { value: air },
  fogColor: { value: new THREE.Color() },
  fogDensity: { value: 0 },
  fogNear: { value: 1 },
  fogFar: { value: 2 },
});

export function setAir(scene, { color, density, fall = 0.02, base = 0, sun, glow = [0, 0, 0] }) {
  scene.fog = new THREE.FogExp2(color, density);
  air.set([sun.x, sun.y, sun.z, ...glow, fall, base]);
}
