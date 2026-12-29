// Many copies of one shape, split into tiles so that copies behind the camera are skipped.
import * as THREE from 'three';

const TILE = 160;
/** list: [{ matrix, color? }]. small: too small to be missed in a reflection. Frees everything together with the world. */
export function many(world, geometry, material, list, { shadow = false, tile = TILE, small = false } = {}) {
  if (world.quality.id === 'low') tile *= 3; // a phone would rather draw more at once
  const tiles = new Map(),
    at = new THREE.Vector3();
  for (const one of list) {
    at.setFromMatrixPosition(one.matrix);
    const key = `${Math.floor(at.x / tile)},${Math.floor(at.z / tile)}`;
    (tiles.get(key) ?? tiles.set(key, []).get(key)).push(one);
  }
  for (const some of tiles.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, some.length);
    some.forEach((one, i) => {
      mesh.setMatrixAt(i, one.matrix);
      if (one.color) mesh.setColorAt(i, one.color);
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    world.add(mesh);
    if (small) world.unseen.push(mesh);
    world.onFree(() => mesh.dispose());
  }
  world.onFree(() => (geometry.dispose(), material.dispose()));
}
