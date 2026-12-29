// Light under the lamps for phones: simple see-through cones in place of the real light in the air.
import * as THREE from 'three';
import { airUniforms } from '../../render/fog.js';

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  varying float down, edge;
  void main() {
    down = 1.0 - uv.y; vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); edge = abs(dot(n, normalize(mvPosition.xyz)));
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */ `
  uniform vec3 light; varying float down, edge;
  void main() { gl_FragColor = vec4(light * edge * edge * pow(max(1.0 - down, 0.0), 1.6), 1.0); }`;

/** matrices: where the lamps stand. at: the lamp seen from its foot. */
export function plainCones(world, matrices, at, color) {
  const g = new THREE.CylinderGeometry(0.15, 5.2, 8.6, 20, 1, true).translate(at.x, at.y - 4.3, at.z),
    m = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { ...airUniforms(), light: { value: new THREE.Vector3(...color).multiplyScalar(0.32) } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: true,
    }),
    mesh = new THREE.InstancedMesh(g, m, matrices.length);
  matrices.forEach((k, i) => mesh.setMatrixAt(i, k));
  mesh.frustumCulled = false;
  mesh.renderOrder = 18;
  world.add(mesh);
  world.unseen.push(mesh);
  world.onFree(() => (g.dispose(), m.dispose(), mesh.dispose()));
}
