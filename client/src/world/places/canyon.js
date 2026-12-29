// Red Canyon: a desert road between walls of layered rock in low sun.
import { hills, smooth } from '../../../../shared/maths.js';
import { blocks, cornerBoards } from '../barriers.js';
import { makeGrass } from '../grass.js';
import { makePlants } from '../plants.js';
import { powerLine } from '../power-line.js';
import { makeProps } from '../props.js';
import { alongRoad, overLand } from '../scatter.js';
import { makeWeather } from '../weather.js';

export const look = {
  mist: { mist: 0.005, sun: [1.3, 0.8, 0.45], color: [0.03, 0.02, 0.015], fall: 0.04 },
  wind: [1.4, 0.5],
  sky: {
    gain: 0.55,
    tint: [1.05, 0.97, 0.9],
    heading: 0.75,
    sunUp: 0.33,
    sunColor: [1, 0.74, 0.42],
    horizon: [0.85, 0.52, 0.31],
    ground: [0.34, 0.15, 0.07],
    haze: 0.08,
  },
  air: { color: [0.62, 0.4, 0.27], density: 0.00085, fall: 0.012, base: 6, glow: [0.95, 0.5, 0.2] },
  light: { color: [1, 0.73, 0.46], power: 6, above: [0.34, 0.3, 0.3], below: [0.26, 0.12, 0.06], sky: 1.15 },
  road: {
    road: 'asphalt',
    side: 'sand',
    sideSize: 4,
    sideTint: [1.05, 0.66, 0.46],
    landTint: [1, 0.95, 0.9],
    roadTint: [0.95, 0.85, 0.78],
    lines: 2,
    flags: ['SAND'],
    ragged: 1.2,
  },
  land: {
    flat: 'sand',
    steep: 'strata',
    size: 7,
    steepSize: 26,
    flatTint: [1.0, 0.6, 0.4],
    flatTint2: [0.9, 0.5, 0.32],
    steepTint: [1.2, 0.72, 0.5],
    slopes: [0.7, 0.86],
    strata: true,
  },
  gantry: { back: '#e8a31a', front: '#1a0d06' },
  grade: {
    exposure: 0.84,
    saturation: 1.1,
    contrast: 0.4,
    black: 0.01,
    shafts: 0.4,
    shadows: [0.006, 0, 0.012],
    lights: [0.02, 0.006, -0.02],
  },
};
/** Walls that rise in steps: flat, cliff, flat, cliff. */
export function shape(p) {
  const open = 16 + 30 * (hills(p.x * 0.006, p.z * 0.006, 4, 3) + 0.55),
    crack = hills(p.x * 0.02, p.z * 0.02, 13, 4),
    way = p.d - open + crack * 34;
  const plan = 0.55 + 0.9 * (hills(p.x * 0.0032, p.z * 0.0032, 8, 3) + 0.5); // some places stay open
  const step = (from, high) => smooth(from, from + 11, way) * high;
  const wall = step(0, 24) + step(34, 30) + step(76, 34) + step(150, 40) * smooth(120, 260, p.d);
  const gone = smooth(0.62, 0.86, plan);
  return (
    p.base +
    hills(p.x * 0.03, p.z * 0.03, 2, 3) * 3.4 * smooth(2, 18, p.d) +
    wall * gone +
    smooth(700, 2600, p.d) * 90 * plan
  );
}
export async function build(world) {
  powerLine(world, { side: 1, out: 6, from: 60, to: 900, color: '#5a4836' });
  const k = world.quality.plants,
    low = { slope: 0.4 };
  blocks(world, { tint: [1.1, 1.0, 0.9], stripes: 'vec3(0.55, 0.3, 0.17)' });
  cornerBoards(world, { back: '#16110c', front: '#ffc21a' });
  makePlants(
    world,
    'quiver',
    [...overLand(world, 900 * k, { from: 7, ...low }), ...alongRoad(world, 150 * k, { from: 5, to: 40, ...low })].map(
      (p) => ({ ...p, tall: 5 + p.tone * 4 }),
    ),
  );
  makePlants(
    world,
    'aloe',
    [...overLand(world, 700 * k, { from: 6, ...low }), ...alongRoad(world, 200 * k, { from: 4, to: 36, ...low })].map(
      (p) => ({ ...p, tall: 2 + p.tone * 1.8 }),
    ),
  );
  makePlants(
    world,
    'shrub',
    [
      ...overLand(world, 5200 * k, { from: 5, ...low, dense: (p) => 0.35 + p.wild }),
      ...alongRoad(world, 800 * k, { from: 3, to: 34, ...low }),
    ].map((p) => ({ ...p, tall: 0.9 + p.tone * 1.5 })),
    {
      tint: [
        [0.42, 0.3, 0.13],
        [0.34, 0.34, 0.16],
      ],
      tintShare: 0.75,
      shadow: true,
    },
  );
  makeGrass(world, {
    colors: [
      [0.3, 0.17, 0.07],
      [0.62, 0.42, 0.2],
    ],
    many: 9000,
    tall: 0.42,
    bald: 0.5,
  });
  await makeProps(
    world,
    'boulder',
    [...alongRoad(world, 220, { from: 2.5, to: 40, slope: 0.7 }), ...overLand(world, 700, { from: 20, slope: 1 })].map(
      (p) => ({ ...p, size: 0.8 + p.tone ** 3 * 9 }),
    ),
    { tint: [1.35, 0.8, 0.56] },
  );
  await makeProps(
    world,
    'slab',
    alongRoad(world, 150, { from: 4, to: 46, slope: 0.7 }).map((p) => ({ ...p, size: 1.4 + p.tone ** 2 * 7 })),
    { tint: [1.3, 0.76, 0.52] },
  );
  await makeProps(
    world,
    'cliff',
    overLand(world, 2600, { from: 22, to: 170, slope: 9, dense: (p) => (p.slope > 0.9 ? 0.55 : 0) })
      .slice(0, 90)
      .map((p) => ({ ...p, size: 16 + p.tone * 22, high: 1.3 })),
    { tint: [1.35, 0.78, 0.52], sink: 0.3 },
  );
  makeWeather(world, 'dust', {
    many: 700,
    box: 40,
    fall: [3.6, -0.15, 1.2],
    size: 0.05,
    tremble: [0.6, 0.4, 0.6],
    colors: [
      [1.1, 0.7, 0.42],
      [1.4, 1, 0.66],
    ],
    alpha: 0.5,
  });
  makeWeather(world, 'dust', {
    many: 60,
    box: 70,
    fall: [6, 0, 2],
    size: 9,
    tremble: [2, 0.6, 2],
    colors: [
      [0.75, 0.45, 0.28],
      [0.85, 0.55, 0.36],
    ],
    alpha: 0.05,
  });
}
