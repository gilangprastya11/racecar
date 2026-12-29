// One step that draws over a whole picture.
import * as THREE from 'three';

const VERT = `varying vec2 uv0; void main() { uv0 = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
export const whole = new THREE.BufferGeometry().setAttribute(
  'position',
  new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
);
/** uniforms: { name: value }. */
export const pass = (fragmentShader, uniforms, more = {}) =>
  new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    ...more,
  });
