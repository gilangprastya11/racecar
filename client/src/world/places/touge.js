// Maple Pass: a mountain road in autumn, with the sun going down.
import { hills, smooth } from '../../../../shared/maths.js';
import { cornerBoards, guardRail } from '../barriers.js';
import { makeGrass } from '../grass.js';
import { makePlants } from '../plants.js';
import { powerLine } from '../power-line.js';
import { makeProps } from '../props.js';
import { alongRoad, overLand } from '../scatter.js';
import { makeWeather } from '../weather.js';

export const look = {
  mist: { mist: 0.006, sun: [1.5, 0.78, 0.36], color: [0.05, 0.04, 0.05], fall: 0.05 },
  mirror: true,
  wind: [0.9, 0.5],
  sky: {
    gain: 0.5,
    tint: [1.12, 0.95, 0.82],
    heading: 0.35,
    sunUp: 0.2,
    sunColor: [1, 0.6, 0.28],
    horizon: [0.86, 0.46, 0.24],
    ground: [0.16, 0.1, 0.06],
    haze: 0.1,
    disc: 0.00025,
  },
  air: { color: [0.5, 0.36, 0.3], density: 0.0013, fall: 0.011, base: -10, glow: [1.1, 0.55, 0.2] },
  light: { color: [1, 0.62, 0.34], power: 5.2, above: [0.3, 0.27, 0.3], below: [0.13, 0.08, 0.05], sky: 1.25 },
  road: {
    road: 'tarmac',
    side: 'leaves',
    sideSize: 3.4,
    sideTint: [1.7, 1.0, 0.6],
    landTint: [0.9, 0.85, 0.75],
    roadTint: [0.72, 0.72, 0.76],
    lines: 2,
    flags: ['LEAVES', 'DAMP'],
    ragged: 0.5,
  },
  land: {
    flat: 'leaves',
    steep: 'rock',
    size: 5,
    steepSize: 14,
    flatTint: [2.1, 0.98, 0.42],
    flatTint2: [1.3, 0.95, 0.4],
    steepTint: [0.72, 0.68, 0.62],
    slopes: [0.66, 0.84],
  },
  gantry: { back: '#7b1410', front: '#fff3dc' },
  grade: {
    exposure: 0.92,
    saturation: 1.12,
    contrast: 0.4,
    black: 0.012,
    shafts: 0.55,
    shadows: [0.004, 0.002, 0.014],
    lights: [0.02, 0.008, -0.02],
  },
};
/** Ridges round the valley; the road itself lies on their slopes. */
export function shape(p) {
  const near = smooth(4, 90, p.d),
    far = smooth(120, 1100, p.d);
  const fold = 1 - Math.abs(hills(p.x * 0.0014, p.z * 0.0014, 31, 4)) * 2,
    bumps = hills(p.x * 0.013, p.z * 0.013, 11, 4);
  return (
    p.base + bumps * 26 * near + (p.side > 0 ? 1 : -0.4) * 5 * smooth(0, 14, p.d) * (1 - far) + far * (90 + fold * 330)
  );
}
const RED = [
    [0.46, 0.05, 0.012],
    [0.78, 0.3, 0.02],
  ],
  GOLD = [
    [0.62, 0.22, 0.015],
    [0.72, 0.46, 0.05],
  ],
  GREEN = [
    [0.1, 0.17, 0.05],
    [0.4, 0.34, 0.07],
  ];

export async function build(world) {
  powerLine(world, { side: -1, from: 120, to: 1500 });
  const k = world.quality.plants;
  guardRail(world, { color: '#d9d4c8' });
  cornerBoards(world, { back: '#c4161c', front: '#ffffff' });
  const woods = (a, b, tall, more) => (many, near) =>
    [
      ...overLand(world, many * k, { from: 11, slope: 0.85, dense: (p) => 0.45 + p.wild * 0.8, reach: 60 }),
      ...alongRoad(world, near * k, { from: 7, to: 34, slope: 1 }),
    ]
      .filter((p) => p.tone >= a && p.tone < b)
      .map((p) => ({ ...p, tall: tall * (0.7 + world.rand() * 0.6), tone: world.rand(), ...more }));
  makePlants(world, 'broad', woods(0, 0.4, 15)(4200, 620), { tint: RED, tintShare: 0.92, through: 1.5 });
  makePlants(world, 'broad', woods(0.4, 0.72, 16)(4200, 620), { tint: GOLD, tintShare: 0.92, through: 1.5 });
  makePlants(world, 'slim', woods(0, 0.5, 10)(1600, 420), { tint: GOLD, tintShare: 0.85, through: 1.4 });
  makePlants(world, 'fir', woods(0.5, 1, 17)(4600, 380), { tint: GREEN, tintShare: 0.35 });
  makePlants(
    world,
    'fern',
    alongRoad(world, 1500 * k, { from: 2.2, to: 14 }).map((p) => ({ ...p, tall: 1 + p.tone * 0.7 })),
    { tint: GREEN, tintShare: 0.3, shadow: false },
  );
  makePlants(
    world,
    'shrub',
    alongRoad(world, 900 * k, { from: 3.4, to: 20 }).map((p) => ({ ...p, tall: 2.2 + p.tone * 1.6 })),
    { tint: RED, tintShare: 0.7, through: 1.3 },
  );
  makeGrass(world, {
    colors: [
      [0.1, 0.09, 0.025],
      [0.34, 0.24, 0.07],
    ],
    many: 15000,
    tall: 0.42,
    bald: 0.25,
  });
  await makeProps(
    world,
    'mossrocks',
    alongRoad(world, 260, { from: 3, to: 26, slope: 1.3 }).map((p) => ({ ...p, size: 1.2 + p.tone * 3.2 })),
  );
  await makeProps(
    world,
    'cliff',
    overLand(world, 900, { from: 18, to: 130, slope: 3, dense: (p) => (p.slope > 0.62 ? 0.6 : 0.02) })
      .slice(0, 60)
      .map((p) => ({ ...p, size: 15 + p.tone * 18 })),
    { tint: [0.85, 0.82, 0.78], sink: 0.25 },
  );
  makeWeather(world, 'leaves', {
    many: 420,
    box: 30,
    fall: [1.6, -1.1, 0.9],
    size: 0.11,
    tremble: [0.7, 0.25, 0.7],
    colors: [
      [0.62, 0.1, 0.02],
      [0.95, 0.5, 0.08],
    ],
    alpha: 1,
  });
}
