// Rocks and other real 3D models, many copies at once.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ROOT } from '../app/root.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
  files = new Map(),
  TILE = 260;
export function loadProp(name) {
  if (!files.has(name)) {
    const wait = loader.loadAsync(`${ROOT}assets/props/${name}.glb`).then((f) => {
      f.scene.updateMatrixWorld(true);
      const parts = [];
      f.scene.traverse((o) => o.isMesh && parts.push(o));
      return parts;
    });
    wait.catch(() => files.delete(name));
    files.set(name, wait);
  }
  return files.get(name);
}

/** list: [{ x, y, z, size (the longest side in metres), turn, tilt?, kind? }]. look: { tint, white }. Models with several rocks: kind picks one. */
export async function makeProps(world, name, list, look = {}) {
  const parts = await loadProp(name),
    several = parts.length > 1 && !look.whole;
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler();
  parts.forEach((part, k) => {
    const mine = several ? list.filter((p) => (p.kind ?? 0) % parts.length === k) : list;
    if (!mine.length) return;
    // move the model onto the ground and scale it to one metre
    const box = new THREE.Box3().setFromObject(part),
      size = box.getSize(new THREE.Vector3()),
      mid = box.getCenter(new THREE.Vector3()),
      norm = new THREE.Matrix4()
        .makeScale(...Array(3).fill(1 / Math.max(size.x, size.y, size.z)))
        .multiply(new THREE.Matrix4().makeTranslation(-mid.x, -box.min.y - size.y * (look.sink ?? 0.12), -mid.z))
        .multiply(part.matrixWorld);
    const material = part.material.clone();
    if (look.tint) material.color.setRGB(...look.tint);
    if (look.white)
      material.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vUpW;')
          .replace(
            '#include <beginnormal_vertex>',
            '#include <beginnormal_vertex>\nvUpW = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;',
          );
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vUpW;')
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>\nfloat snow1 = smoothstep(0.15, 0.6, normalize(vUpW).y + (diffuseColor.g - 0.2) * 0.6) * ${look.white.toFixed(2)};\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.86, 0.95), snow1);`,
          );
      };
    const tiles = new Map();
    for (const p of mine) {
      const key = `${Math.floor(p.x / TILE)},${Math.floor(p.z / TILE)}`;
      (tiles.get(key) ?? tiles.set(key, []).get(key)).push(p);
    }
    for (const some of tiles.values()) {
      const mesh = new THREE.InstancedMesh(part.geometry, material, some.length);
      some.forEach((p, i) => {
        q.setFromEuler(e.set(p.tilt ?? 0, p.turn ?? 0, (p.tilt ?? 0) * 0.6, 'YXZ'));
        mesh.setMatrixAt(
          i,
          m4
            .compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.size, p.size * (p.high ?? 1), p.size))
            .multiply(norm),
        );
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = mesh.receiveShadow = true;
      world.add(mesh);
      world.onFree(() => mesh.dispose());
    }
    world.onFree(() => material.dispose());
  });
}
