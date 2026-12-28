// Wooden houses in the snow with light behind the windows and smoke-free chimneys.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { alongRoad } from './scatter.js';

const parts = { wood: [], snow: [], stone: [], light: [] };
function shapes() {
  const p = structuredClone(parts),
    box = (to, w, h, d, x, y, z, turn = 0) =>
      p[to].push(new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, y, z));
  box('stone', 9.4, 3.6, 7.4, 0, 0, 0);
  box('wood', 9, 3.2, 7, 0, 3.3, 0);
  // logs
  for (let i = 0; i < 9; i++) for (const s of [1, -1]) box('wood', 9.5, 0.2, 0.12, 0, 1.95 + i * 0.36, s * 3.52);
  const gable = new THREE.Shape(
    [
      [-4.5, 0],
      [4.5, 0],
      [0, 2.9],
    ].map((q) => new THREE.Vector2(...q)),
  );
  p.wood.push(new THREE.ExtrudeGeometry(gable, { depth: 7, bevelEnabled: false }).translate(0, 4.85, -3.5));
  const len = 6.4,
    a = Math.atan2(2.9, 4.5);
  for (const s of [1, -1]) {
    box('wood', len, 0.16, 9, s * 2.62, 6.28, 0, -s * a);
    box('snow', len + 0.15, 0.5, 9.2, s * 2.62, 6.62, 0, -s * a);
  }
  box('stone', 1, 2.6, 1, 2.2, 7.6, -1.6);
  box('snow', 1.15, 0.25, 1.15, 2.2, 9, -1.6);
  box('wood', 9.4, 0.14, 1.5, 0, 1.85, 4.2);
  for (let i = 0; i < 12; i++) box('wood', 0.08, 0.9, 0.08, -4.5 + i * 0.82, 2.35, 4.9);
  box('wood', 9.4, 0.1, 0.12, 0, 2.82, 4.9);
  for (const s of [1, -1]) {
    for (const x of [-3, 0, 3]) box('light', 1.15, 1.25, 0.08, x, 3.45, s * 3.6);
    box('light', 1.3, 1.1, 0.08, 0, 5.7, s * 3.53);
    for (const x of [-3, 0, 3]) {
      box('wood', 0.07, 1.25, 0.12, x, 3.45, s * 3.62);
      box('wood', 1.15, 0.07, 0.12, x, 3.45, s * 3.62);
      for (const e of [-1, 1]) box('wood', 0.34, 1.35, 0.1, x + e * 0.78, 3.45, s * 3.6);
    }
  }
  for (const s of [1, -1]) box('light', 0.08, 1.2, 1.6, s * 4.52, 3.45, 0);
  return Object.fromEntries(
    Object.entries(p).map(([k, g]) => [k, mergeGeometries(g.map((o) => (o.index ? o.toNonIndexed() : o)))]),
  );
}

export function makeChalets(world, many = 26) {
  const spots = [];
  for (const p of alongRoad(world, 700, { from: 17, to: 70, slope: 0.42 }))
    if (spots.length < many && spots.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 24)) spots.push(p);
  const looks = {
    wood: new THREE.MeshStandardMaterial({ color: '#4a2a18', roughness: 0.85 }),
    snow: new THREE.MeshStandardMaterial({ color: '#dbe6f5', roughness: 0.8 }),
    stone: new THREE.MeshStandardMaterial({ color: '#5d5c5e', roughness: 0.95 }),
    light: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.55, 0.5) }),
  };
  for (const [k, g] of Object.entries(shapes())) {
    const mesh = new THREE.InstancedMesh(g, looks[k], spots.length);
    spots.forEach((p, i) =>
      mesh.setMatrixAt(
        i,
        new THREE.Matrix4()
          .makeRotationY(world.track.at(p.s).yaw + (p.side > 0 ? -1 : 1) * 1.57)
          .setPosition(p.x, p.y + 0.4, p.z),
      ),
    );
    mesh.computeBoundingSphere();
    mesh.castShadow = k !== 'light';
    mesh.receiveShadow = true;
    world.add(mesh);
    world.onFree(() => (g.dispose(), looks[k].dispose(), mesh.dispose()));
  }
}
