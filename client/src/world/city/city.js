// A city at night: where every house stands and which signs it carries.
import * as THREE from 'three';
import { makeSigns } from '../signs.js';
import { makeFacades } from './facades.js';
import { towers } from './towers.js';

export function makeCity(world) {
  const { track, land, rand } = world,
    taken = [],
    list = [],
    fronts = [],
    signs = [];
  const free = (x, z, r) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > (t.r + r) * 0.86);
  const clear = (x, z, w, d, yaw, gap) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ])
      if (land.near(x + (c * a * w + s * b * d) / 2, z + (-s * a * w + c * b * d) / 2).d < gap) return false;
    return true;
  };
  const tower = (x, z, w, d, h, yaw, street) => {
    const seed = rand(),
      style = rand(),
      tone = rand();
    list.push({ x, z, w, d, h, yaw, style, tone, seed, street });
    if (h > 34)
      list.push({ x, z, y: h, w: w * 0.72, d: d * 0.72, h: h * (0.12 + rand() * 0.3), yaw, style, tone, seed });
    else
      for (let k = 0; k < 2; k++)
        list.push({
          x: x + (rand() - 0.5) * w * 0.5,
          z: z + (rand() - 0.5) * d * 0.5,
          y: h,
          w: 2 + rand() * 3,
          d: 2 + rand() * 2,
          h: 1.5 + rand() * 2,
          yaw,
          style: 0.99,
          tone,
          seed: 0.05,
        });
  };
  const put = (kind, pick, x, y, z, w, h, yaw) =>
    signs.push({
      kind,
      pick,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
        new THREE.Vector3(w, h, 1),
      ),
    });
  // the street front
  for (const side of [1, -1])
    for (let s = 6; s < track.length - 4;) {
      const w = 13 + rand() * 15,
        d = 14 + rand() * 12,
        h = rand() < 0.25 ? 40 + rand() * 60 : 12 + rand() * 26,
        front = track.edge + 6.5,
        p = track.place(s + w / 2, side * (front + d / 2)),
        yaw = p.yaw;
      s += w + (rand() < 0.2 ? 6 : 0.8);
      if (!clear(p.x, p.z, d, w, yaw, 5.6) || !free(p.x, p.z, Math.max(w, d) / 2)) continue;
      tower(p.x, p.z, d, w, h, yaw, true);
      fronts.push({ ...list.findLast((b) => b.street), side, wide: w, deep: d });
      taken.push({ x: p.x, z: p.z, r: Math.max(w, d) / 2 });
      // signs: blades that stick out over the pavement, boards flat on the wall
      const at = (along, out, y) => {
        const q = track.place(s - w / 2 - 0.8 + along, side * (front - out));
        return [q.x, y, q.z];
      };
      if (rand() < 0.75)
        put('up', Math.floor(rand() * 16), ...at((rand() - 0.5) * w * 0.8, 1.15, 7.5 + rand() * 7), 1.9, 7.6, yaw);
      if (rand() < 0.35)
        put('up', Math.floor(rand() * 16), ...at((rand() - 0.5) * w * 0.8, 0.95, 7 + rand() * 4), 1.5, 6, yaw);
      if (rand() < 0.7)
        put(
          'flat',
          Math.floor(rand() * 16),
          ...at(0, 0.18, 5.9 + rand() * 0.8),
          Math.min(w * 0.8, 9),
          Math.min(w * 0.8, 9) / 4,
          yaw + Math.PI / 2,
        );
      if (rand() < 0.16 && h > 20)
        put('screen', Math.floor(rand() * 16), ...at(0, 0.25, 14.5), Math.min(w * 0.85, 14), 8, yaw + Math.PI / 2);
    }
  // everything behind it
  const gap = 34;
  for (let x = land.x0 - 260; x < land.x0 + land.nx * land.cell + 260; x += gap)
    for (let z = land.z0 - 260; z < land.z0 + land.nz * land.cell + 260; z += gap) {
      const px = x + rand() * 8,
        pz = z + rand() * 8,
        w = 18 + rand() * 12,
        d = 18 + rand() * 12;
      if (!clear(px, pz, w, d, 0, 24) || !free(px, pz, Math.max(w, d) / 2) || rand() < 0.12) continue;
      tower(px, pz, w, d, 26 + rand() ** 2.2 * 150, 0, false);
    }
  towers(world, list);
  makeSigns(world, signs);
  makeFacades(world, fronts);
}
