// Picks places for plants and rocks: never on the road, never on walls.
import { hills } from '../../../shared/maths.js';

/** Not where people stand. */
const free = (world, list) => list.filter((p) => !world.kept.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < k.r));

/** Random places all over the land. dense: how full (0 to 1) at { x, z, d, slope }. */
export function overLand(world, many, { from = 8, to = 1e9, slope = 0.8, dense = () => 1, reach = 0 } = {}) {
  const { land, rand } = world,
    out = [],
    w = (land.nx - 1) * land.cell + reach * 2,
    h = (land.nz - 1) * land.cell + reach * 2;
  for (let i = 0; i < many; i++) {
    const x = land.x0 - reach + rand() * w,
      z = land.z0 - reach + rand() * h,
      d = land.away(x, z);
    if (d < from || d > to) continue;
    const s = land.slope(x, z);
    if (
      s > slope ||
      rand() > dense({ x, z, d, slope: s, y: land.height(x, z), wild: hills(x * 0.012, z * 0.012, 5, 3) })
    )
      continue;
    out.push({ x, z, y: land.height(x, z), d, turn: rand() * 6.283, kind: Math.floor(rand() * 8), tone: rand() });
  }
  return free(world, out);
}
/** Random places along the road, close to it, where you look most. */
export function alongRoad(world, many, { from = 4, to = 30, slope = 0.9, side = 0, dense = () => 1 } = {}) {
  const { track, land, rand } = world,
    out = [];
  for (let i = 0; i < many; i++) {
    const s = rand() * track.length,
      k = side || (rand() < 0.5 ? -1 : 1),
      p = track.place(s, k * (track.edge + from + rand() ** 1.7 * (to - from))),
      d = land.away(p.x, p.z);
    if (d < from - 2.5 || land.near(p.x, p.z).d < from - 1) continue;
    const g = land.slope(p.x, p.z);
    if (g > slope || rand() > dense({ x: p.x, z: p.z, d, side: k, s, slope: g, y: land.height(p.x, p.z) })) continue;
    out.push({
      x: p.x,
      z: p.z,
      y: land.height(p.x, p.z),
      d,
      s,
      side: k,
      turn: rand() * 6.283,
      kind: Math.floor(rand() * 8),
      tone: rand(),
    });
  }
  return free(world, out);
}
