// Striped parasols with towels below them, in small groups on flat ground near the coast road.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { alongRoad } from './scatter.js';

const COLORS = [
  ['#e8462f', '#fbf6ea'],
  ['#2a7fc4', '#fbf6ea'],
  ['#f2b01e', '#fbf6ea'],
  ['#23a08a', '#fbf6ea'],
];
const painted = (g, pick) => {
  const p = (g = g.index ? g.toNonIndexed() : g).attributes.position,
    col = new Float32Array(p.count * 3),
    c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const mid = [0, 1, 2].map((k) => (p.getComponent(i, k) + p.getComponent(i + 1, k) + p.getComponent(i + 2, k)) / 3);
    c.set(pick(mid));
    for (let k = 0; k < 3; k++) col.set(c.toArray(), (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
};
/** The cloth hangs a little between its eight ribs. */
function parasol([a, b]) {
  const top = new THREE.SphereGeometry(1.55, 32, 6, 0, Math.PI * 2, 0, 1.02),
    p = top.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      out = Math.hypot(x, z) / 1.32,
      rib = Math.abs(Math.sin(Math.atan2(z, x) * 4));
    p.setXYZ(i, x, (p.getY(i) - 1.55) * 0.62 + 2.35 - rib * out * 0.1, z);
  }
  top.computeVertexNormals();
  const towel = new THREE.BoxGeometry(0.85, 0.03, 1.8, 1, 1, 9);
  return mergeGeometries([
    painted(top, ([x, , z]) => (Math.floor((Math.atan2(z, x) / Math.PI) * 4 + 8) % 2 ? a : b)),
    painted(new THREE.CylinderGeometry(0.025, 0.025, 2.5, 8).translate(0, 1.15, 0), () => '#e9e4d8'),
    painted(new THREE.SphereGeometry(0.05, 10, 8).translate(0, 2.42, 0), () => a),
    painted(towel.translate(0.85, 0.05, 0.3), ([, , z]) => (Math.floor(z * 5 + 20) % 2 ? a : b)),
  ]);
}
export function makeParasols(world, many) {
  const centres = alongRoad(world, many * 14, { from: 7, to: 26, slope: 0.16, dense: (p) => (p.y > 4 ? 1 : 0) }).slice(
      0,
      many,
    ),
    spots = centres.flatMap((c) =>
      Array.from({ length: 2 + Math.floor(world.rand() * 3) }, (_, i) => {
        const a = c.turn + i * 1.9,
          r = i ? 3.2 + world.rand() * 1.6 : 0,
          x = c.x + Math.cos(a) * r,
          z = c.z + Math.sin(a) * r;
        return {
          x,
          z,
          y: world.land.height(x, z),
          turn: world.rand() * 6.28,
          kind: Math.floor(world.rand() * COLORS.length),
        };
      }),
    );
  const free = spots.filter((p) => world.land.near(p.x, p.z).d > 4);
  world.kept.push(...free.map((p) => ({ kind: 'parasol', s: 0, x: p.x, z: p.z, r: 2.4 })));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  COLORS.forEach((colors, k) => {
    const mine = free.filter((p) => p.kind === k);
    if (!mine.length) return;
    const g = parasol(colors),
      mesh = new THREE.InstancedMesh(g, m, mine.length);
    mine.forEach((p, i) =>
      mesh.setMatrixAt(
        i,
        new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.1, p.turn, 0.07)).setPosition(p.x, p.y - 0.05, p.z),
      ),
    );
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    world.add(mesh);
    world.onFree(() => (g.dispose(), mesh.dispose()));
  });
  world.onFree(() => m.dispose());
}
