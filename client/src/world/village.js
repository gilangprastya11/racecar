// White houses on the slopes, stacked like steps, with blue doors and flat or tiled roofs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { overLand } from './scatter.js';

const colored = (g, c) => {
  g = g.toNonIndexed();
  const n = g.attributes.position.count,
    k = new THREE.Color(c);
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => k.toArray()).flat(), 3));
  g.deleteAttribute('uv');
  return g;
};
const box = (w, h, d, x, y, z, c) => colored(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), c);

function house(rand, night) {
  const parts = [],
    wall = night ? '#6a4a33' : ['#f7f3ea', '#f4ead8', '#f3d9c0', '#fbf8f2'][Math.floor(rand() * 4)],
    trim = night ? '#3a261a' : ['#1c5fa8', '#2a7f8f', '#7a3b22', '#1c5fa8'][Math.floor(rand() * 4)];
  const block = (w, h, d, x, y, z) => {
    parts.push(box(w, h, d, x, y, z, wall));
    for (const s of [1, -1])
      for (let i = 0; i < Math.floor(w / 2.6); i++)
        for (let f = 0; f < Math.floor(h / 2.8); f++) {
          const wx = x - w / 2 + 1.5 + i * 2.6,
            door = f === 0 && i === 1;
          parts.push(
            box(
              door ? 1.15 : 0.95,
              door ? 2.2 : 1.35,
              0.1,
              wx,
              y + f * 2.9 + (door ? 0 : 1.05),
              z + s * (d / 2),
              door ? trim : '#1d2730',
            ),
          );
          if (!door)
            for (const e of [-1, 1])
              parts.push(box(0.48, 1.45, 0.08, wx + e * 0.75, y + f * 2.9 + 1, z + s * (d / 2 + 0.05), trim));
          if (!door) parts.push(box(1.2, 0.1, 0.24, wx, y + f * 2.9 + 0.95, z + s * (d / 2 + 0.05), wall));
        }
  };
  const w = 7 + rand() * 4,
    d = 6 + rand() * 3,
    h = 3 + Math.floor(rand() * 2) * 2.9;
  block(w, h + 3, d, 0, -3, 0);
  if (rand() < 0.6) {
    // a low roof of tiles
    const roof = new THREE.CylinderGeometry(0.1, Math.SQRT1_2 * 1.12, 1, 4, 1)
      .rotateY(Math.PI / 4)
      .scale(w, 1.7, d)
      .translate(0, h + 0.8, 0);
    parts.push(colored(roof, night ? '#dfe8f5' : '#b5573a'));
  } else {
    parts.push(
      box(w + 0.3, 0.5, 0.25, 0, h, d / 2, wall),
      box(w + 0.3, 0.5, 0.25, 0, h, -d / 2, wall),
      box(0.25, 0.5, d, w / 2, h, 0, wall),
      box(0.25, 0.5, d, -w / 2, h, 0, wall),
    );
    block(w * 0.5, 2.7, d * 0.6, -w * 0.2, h, 0);
  }
  if (rand() < 0.7) block(w * 0.6, 2.9, d * 0.7, w * 0.72, -0.2, d * 0.12);
  parts.push(box(0.7, 1.2, 0.7, w * 0.28, h + 0.6, -d * 0.2, wall));
  return mergeGeometries(parts);
}

export function makeVillage(world, { kinds = 6, many = 60 } = {}) {
  const { rand } = world,
    shapes = Array.from({ length: kinds }, () => house(rand, false)),
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  // a few villages rather than houses everywhere
  const centres = overLand(world, 900, { from: 42, to: 170, slope: 0.45, dense: (p) => (p.y > 14 ? 1 : 0) }).slice(
      0,
      7,
    ),
    spots = [];
  for (const c of centres)
    for (let i = 0; i < 40 && spots.length < many; i++) {
      const a = rand() * 6.283,
        r = 6 + rand() * 46,
        x = c.x + Math.cos(a) * r,
        z = c.z + Math.sin(a) * r;
      if (
        world.land.near(x, z).d < 16 ||
        world.land.slope(x, z) > 0.75 ||
        world.land.height(x, z) < 8 ||
        spots.some((s) => Math.hypot(s.x - x, s.z - z) < 13)
      )
        continue;
      const h = world.land.height;
      spots.push({
        x,
        z,
        y: h.call(world.land, x, z),
        turn:
          Math.atan2(
            world.land.height(x + 4, z) - world.land.height(x - 4, z),
            world.land.height(x, z + 4) - world.land.height(x, z - 4),
          ) +
          (rand() - 0.5) * 0.4,
      });
    }
  shapes.forEach((g, k) => {
    const mine = spots.filter((_, i) => i % kinds === k);
    if (!mine.length) return;
    const mesh = new THREE.InstancedMesh(g, m, mine.length);
    mine.forEach((s, i) =>
      mesh.setMatrixAt(i, new THREE.Matrix4().makeRotationY(s.turn).setPosition(s.x, s.y + 0.3, s.z)),
    );
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    world.add(mesh);
    world.onFree(() => (g.dispose(), mesh.dispose()));
  });
  world.onFree(() => m.dispose());
}
