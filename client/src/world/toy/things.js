// Real 3D models from a house and a garden, at toy scale: one metre of the real thing is SCALE metres here.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ROOT } from '../../app/root.js';

export const SCALE = 32;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
  files = new Map();

/** Every kind in the file, standing on the ground in the middle: [{ meshes, size }]. */
function load(name) {
  if (!files.has(name)) {
    const wait = loader.loadAsync(`${ROOT}assets/things/${name}.glb`).then((f) => {
      f.scene.updateMatrixWorld(true);
      return f.scene;
    });
    wait.catch(() => files.delete(name));
    files.set(name, wait);
  }
  return files.get(name);
}
const meshesIn = (o) => {
  const all = [];
  o.traverse((k) => k.isMesh && all.push(k));
  return all;
};
/** The kinds of a model: its top nodes, or the whole model as one. */
function kindsOf(scene, whole) {
  const tops = scene.children.filter((o) => meshesIn(o).length),
    groups = whole || tops.length < 2 ? [scene] : tops;
  return groups.map((o) => {
    const box = new THREE.Box3().setFromObject(o),
      mid = box.getCenter(new THREE.Vector3());
    const home = new THREE.Matrix4()
      .makeScale(SCALE, SCALE, SCALE)
      .multiply(new THREE.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z));
    return { meshes: meshesIn(o), home, size: box.getSize(new THREE.Vector3()).multiplyScalar(SCALE) };
  });
}
const one = new THREE.Vector3(1, 1, 1);
/** For leaves, as look.change: the sun shines through them, and they are never black from below. */
export const leafy = (m) => {
  m.side = THREE.DoubleSide;
  m.color.multiplyScalar(1.7);
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        { float back = max(-dot(normal, directionalLights[0].direction), 0.0) * 0.26 + 0.05; reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * back; }
      #endif`,
    );
  };
  m.customProgramCacheKey = () => 'leafy';
};

/**
 * list: [{ x, y = 0, z, turn, tip (forwards), roll (sideways), scale = 1, kind = 0 }].
 * look: { whole: the file is one thing, tint, rough, shadow = true, change(material), tile, small: not in reflections }. Returns the size of each kind.
 */
export async function things(world, name, list, look = {}) {
  const kinds = kindsOf(await load(name), look.whole),
    materials = new Map();
  const skin = (m) => {
    if (!materials.has(m)) {
      const c = m.clone();
      if (look.tint) c.color.multiply(new THREE.Color(...look.tint));
      if (look.rough) c.roughness *= look.rough;
      look.change?.(c);
      materials.set(m, c);
      world.onFree(() => c.dispose());
    }
    return materials.get(m);
  };
  const tile = look.tile ?? 1e4;
  kinds.forEach((kind, k) => {
    const groups = new Map();
    for (const p of list) {
      if ((p.kind ?? 0) % kinds.length !== k) continue;
      const key = `${Math.floor(p.x / tile)},${Math.floor(p.z / tile)}`;
      (groups.get(key) ?? groups.set(key, []).get(key)).push(p);
    }
    for (const some of groups.values())
      for (const part of kind.meshes) {
        const mesh = new THREE.InstancedMesh(part.geometry, skin(part.material), some.length),
          inside = kind.home.clone().multiply(part.matrixWorld);
        some.forEach((p, i) => {
          const at = new THREE.Vector3(p.x, p.y ?? 0, p.z),
            turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.tip ?? 0, p.turn ?? 0, p.roll ?? 0, 'YXZ'));
          mesh.setMatrixAt(
            i,
            new THREE.Matrix4().compose(at, turn, one.clone().multiplyScalar(p.scale ?? 1)).multiply(inside),
          );
        });
        mesh.computeBoundingSphere();
        mesh.castShadow = look.shadow !== false;
        mesh.receiveShadow = true;
        mesh.name = name;
        if (look.small) world.unseen.push(mesh);
        world.add(mesh);
        world.onFree(() => mesh.dispose());
      }
  });
  return kinds.map((k) => k.size);
}
/** A shape of our own, standing in the world. */
export function solid(world, geometry, material, { at = [0, 0, 0], turn = 0, shadow = true, name = '' } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...at);
  m.rotation.y = turn;
  m.castShadow = shadow;
  m.receiveShadow = true;
  m.name = name;
  world.add(m);
  world.onFree(() => (geometry.dispose(), material.dispose()));
  return m;
}
