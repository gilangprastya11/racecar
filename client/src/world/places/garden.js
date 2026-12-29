// Backyard Dash: toy cars on a muddy garden path after the rain, with low golden sun through giant grass.
import { hills, smooth } from '../../../../shared/maths.js';
import { makeGrass } from '../grass.js';
import { makePlants } from '../plants.js';
import { makeProps } from '../props.js';
import { alongRoad, overLand } from '../scatter.js';
import { makeArch } from '../toy/arch.js';
import { boostPads } from '../toy/boost-pads.js';
import { fallenLeaves, flowers, pebbles } from '../toy/flora.js';
import { plasticTrack } from '../toy/plastic-track.js';
import { leafy, things } from '../toy/things.js';
import { alphabetBlocks, ball, showLoop } from '../toy/toys.js';
import { brickHouse, pathEdge, patio, picketFence, seedSigns } from '../toy/yard.js';
import { makeWeather } from '../weather.js';

export const gate = makeArch;
const YARD = { x0: -285, x1: 285, z0: -222, z1: 236 },
  PATIO = { x: -10, z: 212, w: 330, d: 52, y: 1.2 };
export const look = {
  mist: { mist: 0.0046, sun: [1.35, 0.85, 0.42], color: [0.03, 0.035, 0.03], fall: 0.05 },
  close: { from: 60, to: 260, blur: 0.012, shade: 0.85 },
  mirror: true,
  wind: [0.7, 0.4],
  sky: {
    gain: 0.9,
    tint: [1.12, 1, 0.86],
    heading: 1.15,
    sunUp: 0.6,
    sunColor: [1, 0.72, 0.38],
    horizon: [0.62, 0.55, 0.36],
    ground: [0.09, 0.1, 0.04],
    haze: 0.05,
    disc: 0.0004,
  },
  air: { color: [0.5, 0.46, 0.3], density: 0.0011, fall: 0.012, base: 0, glow: [1.1, 0.66, 0.26] },
  light: { color: [1, 0.78, 0.5], power: 6.2, above: [0.42, 0.44, 0.4], below: [0.12, 0.13, 0.06], sky: 2.1 },
  road: {
    road: 'mud',
    roadSize: 15,
    side: 'soil',
    sideSize: 14,
    sideTint: [2.3, 1.95, 1.6],
    landTint: [0.95, 1, 0.8],
    roadTint: [2.5, 2.05, 1.6],
    lines: 0,
    flags: ['EARTH', 'DAMP'],
    ragged: 0.9,
    kerbs: [
      [0.62, 0.05, 0.04],
      [0.78, 0.78, 0.75],
    ],
  },
  land: {
    flat: 'lawn',
    steep: 'soil',
    size: 20,
    steepSize: 18,
    flatTint: [0.82, 1, 0.5],
    flatTint2: [0.6, 0.78, 0.4],
    steepTint: [1.1, 1, 0.9],
    slopes: [0.6, 0.8],
    far: 2600,
  },
  gantry: { wood: true, back: '#f4ead2', front: '#1d1d20', edge: '#f4ead2', post: [1.25, 1.05, 0.8] },
  grade: {
    exposure: 0.95,
    saturation: 1.12,
    contrast: 0.38,
    black: 0.01,
    shafts: 0.6,
    shadows: [0.002, 0.006, 0.002],
    lights: [0.02, 0.01, -0.02],
    low: { exposure: 1.05 },
  },
};
/** Soft bumps in the lawn, flat under the patio and outside the fence. */
export function shape(p) {
  const near = smooth(2, 26, p.d),
    out = Math.max(YARD.x0 - p.x, p.x - YARD.x1, YARD.z0 - p.z, p.z - 175, 0),
    base = Math.min(p.base, 2.2) * (1 - smooth(0, 60, out));
  return base + (hills(p.x * 0.026, p.z * 0.026, 17, 3) * 5.2 - 0.6) * near * (1 - smooth(0, 14, out)) + 0.35;
}
const inYard = (p, by = 6) =>
  p.x > YARD.x0 + by && p.x < YARD.x1 - by && p.z > YARD.z0 + by && p.z < PATIO.z - PATIO.d / 2 - 2;

export async function build(world) {
  const { track, land, quality, rand } = world,
    k = quality.plants,
    low = quality.id === 'low';
  plasticTrack(
    world,
    {
      rimA: [0.94, 0.21, 0.012],
      floorA: [0.94, 0.23, 0.014],
      leg: [0.94, 0.21, 0.012],
      thin: 0.08,
      print: 'floorC = mix(floorC, vec3(0.9), BAR(wide, half1 - 1.3, 0.13, aa) * 0.9);',
    },
    { where: (s) => track.deck(s), under: (x, z) => land.height(x, z) - 0.3 },
  );
  boostPads(world, { power: 1.2 });
  pathEdge(world, pebbles);
  picketFence(world, [
    [YARD.x0, YARD.z0, YARD.x1, YARD.z0],
    [YARD.x1, YARD.z0, YARD.x1, YARD.z1],
    [YARD.x0, YARD.z1, YARD.x0, YARD.z0],
  ]);
  brickHouse(world, { x: 0, z: YARD.z1 });
  patio(world, PATIO);

  // the lawn: tall near the path, a jungle for a toy car
  makeGrass(world, {
    colors: [
      [0.03, 0.062, 0.01],
      [0.105, 0.175, 0.026],
    ],
    many: low ? 8000 : 13000,
    reach: 92,
    tall: 4.6,
    bald: 0.16,
    from: 2.4,
    blade: { count: low ? 4 : 6, parts: low ? 3 : 5, wide: 0.034, lean: 0.55, room: 0.45 },
  });
  const near = (many, from, to, scale, more) =>
    alongRoad(world, many * k, { from, to })
      .filter((p) => inYard(p) && !track.deck(p.s))
      .map((p) => ({
        ...p,
        scale: scale * (0.75 + rand() * 0.5),
        roll: (rand() - 0.5) * 0.24,
        tip: (rand() - 0.5) * 0.2,
        ...more,
      }));
  const beds = (many, scale, seed, share = 0.3) =>
    overLand(world, many * k, {
      from: 5,
      slope: 0.9,
      dense: (p) => (hills(p.x * 0.022, p.z * 0.022, seed, 2) > 1 - share ? 1 : 0.05),
    })
      .filter((p) => inYard(p))
      .map((p) => ({ ...p, scale: scale * (0.75 + rand() * 0.5), roll: (rand() - 0.5) * 0.24 }));
  flowers(world, 'daisy', [...near(210, 2.6, 22, 1), ...beds(900, 1.1, 5)]);
  flowers(world, 'poppy', [...near(110, 3, 24, 1), ...beds(700, 1.15, 9)]);
  flowers(world, 'lavender', [...near(60, 4, 20, 1.05), ...beds(300, 1.2, 13)]);
  const leaves = [
    ...alongRoad(world, 900 * k, { from: 1.2, to: 24 }).map((p) => ({
      ...p,
      y: p.y + 0.12,
      scale: 1.2 + rand() * 1.1,
      tip: (rand() - 0.5) * 0.7,
      roll: (rand() - 0.5) * 0.7,
    })),
    // on the path, mostly at its sides
    ...Array.from({ length: Math.round(190 * k) }, () => {
      const s = rand() * track.length,
        lat = (rand() < 0.5 ? -1 : 1) * track.half * (1 - 0.55 * rand() ** 2),
        p = track.place(s, lat, 0.05);
      return {
        x: p.x,
        y: p.y,
        z: p.z,
        scale: 1 + rand() * 0.7,
        turn: rand() * 6.28,
        tip: (rand() - 0.5) * 0.12,
        tone: rand(),
      };
    }),
  ];
  fallenLeaves(world, leaves);
  pebbles(
    world,
    alongRoad(world, 520 * k, { from: 1.6, to: 16 })
      .filter((p) => !track.deck(p.s))
      .map((p) => ({ ...p, scale: 0.35 + rand() ** 2 * 1.9 })),
  );

  const put = (name, list, more) =>
      things(
        world,
        name,
        list.map((p) => ({ ...p, y: p.y ?? land.height(p.x, p.z) - (p.sink ?? 0.25) })),
        { tile: 230, small: true, ...more },
      ),
    wild = (many, from, to, scale) => near(many, from, to, scale).map((p) => ({ ...p, y: p.y - 0.3 }));
  await Promise.all([
    put('ferns', wild(40, 7, 34, 0.55), { change: leafy }),
    put('dandelion', wild(46, 3, 20, 0.95), { change: leafy }),
    put('gazania', wild(40, 6, 20, 0.95), { change: leafy }),
    put('nettle', wild(40, 5, 26, 1.5), { change: leafy }),
    put('weed', wild(44, 4, 17, 1), { change: leafy }),
    put('barkbits', near(26, 4, 20, 0.4), {}),
    put('gnome', [{ x: 83, z: -120, turn: 3.6, scale: 1 }], { whole: true }),
    put(
      'boots',
      [
        { x: 30, z: PATIO.z - 8, y: PATIO.y, turn: 2.8, kind: 0, scale: 1.05 },
        { x: 34.4, z: PATIO.z - 9, y: PATIO.y, turn: 3.1, kind: 1, scale: 1.05 },
      ],
      { tint: [6, 0.5, 0.4] },
    ),
    put('can', [{ x: -8, z: -90, turn: 0.7, scale: 1.55 }], { whole: true }),
    put('hose', [{ x: 128, z: -68, turn: 0.4, tip: -1.5, y: 1.4, scale: 1.1, kind: 1 }]),
    put('football', [{ x: 99, z: 58, scale: 1, kind: 1 }]),
    put('pot', [
      { x: 118, z: -96, scale: 1.5 },
      { x: 131, z: -90, scale: 1.1 },
      { x: -36, z: 137, scale: 1.2, tip: 1.45, y: 5, turn: 0.8 },
      { x: 96, z: PATIO.z - 14, y: PATIO.y, scale: 1.8 },
      { x: -104, z: PATIO.z - 14, y: PATIO.y, scale: 1.8 },
    ]),
    put('planter', [
      { x: 134, z: PATIO.z - 14, y: PATIO.y, scale: 1.3 },
      { x: -150, z: PATIO.z - 14, y: PATIO.y, scale: 1.3 },
    ]),
    put('trowel', [{ x: -118, z: -106, y: 6, turn: 0.5, tip: -1.25, scale: 1.2 }]),
    put('gloves', [{ x: -96, z: -102, turn: 1, scale: 1.1 }]),
    put('monobloc', [{ x: -70, z: PATIO.z - 2, y: PATIO.y, turn: 2.7, scale: 1 }], { whole: true }),
    put('picnic', [{ x: 34, z: 78, turn: 0.35, scale: 0.86 }], { whole: true }),
    put('sprinkler', [{ x: 158, z: 40, turn: 2, scale: 1.1 }], { whole: true }),
    put('bucket', [{ x: -176, z: 60, turn: 0.4, scale: 1.2 }], { whole: true }),
    put('baseball', [{ x: -14, z: -48, scale: 1 }]),
    makeProps(
      world,
      'mossrocks',
      near(60, 6, 40, 1).map((p) => ({ ...p, size: 5 + p.tone * 9, kind: p.kind })),
      { tint: [0.9, 0.9, 0.85] },
    ),
  ]);
  ball(world, { x: 6, y: land.height(6, -112) - 0.2, z: -112, r: 2.2, kind: 'tennis' });
  ball(world, { x: -100, y: land.height(-100, 71) - 0.3, z: 71, r: 6, kind: 'beach' });
  const block = (x, z, turn, y = 0) => ({ x, z, turn, y: land.height(x, z) - 0.25 + y });
  alphabetBlocks(
    world,
    [
      block(48, -108, 0.4),
      block(51.5, -107, 1.1),
      block(49.8, -107.6, 0.7, 2.7),
      block(-52, 60, 0.3),
      block(-49, 63, 1),
    ],
    2.8,
  );
  showLoop(world, { x: -28, y: land.height(-28, -32) + 0.1, z: -32, turn: 1.1, r: 10 });
  seedSigns(world, [
    { x: 14, z: -92, turn: 3.3, text: 'DAISY', color: '#2f6d8f', flower: '#ffffff' },
    { x: -78, z: -108, turn: 3.0, text: 'POPPY', color: '#a3271c', flower: '#e2431f' },
    { x: 82, z: 104, turn: 2.6, text: 'LAVENDER', color: '#57428f', flower: '#8b6ad0' },
  ]);
  // hedges and trees behind the fence
  const behind = [];
  for (let i = 0; i < 150; i++) {
    const side = Math.floor(rand() * 3),
      u = rand(),
      off = 12 + rand() * 90;
    behind.push(
      side === 0
        ? [YARD.x0 - off, YARD.z0 + u * 480]
        : side === 1
          ? [YARD.x1 + off, YARD.z0 + u * 480]
          : [YARD.x0 + u * 570, YARD.z0 - off],
    );
  }
  const tree = (list, tall) =>
    list.map(([x, z]) => ({
      x,
      z,
      y: 0,
      tall: tall * (0.7 + rand() * 0.6),
      turn: rand() * 6.28,
      kind: Math.floor(rand() * 8),
      tone: rand(),
    }));
  const green = [
    [0.09, 0.17, 0.035],
    [0.3, 0.36, 0.08],
  ];
  makePlants(world, 'bush', tree(behind.slice(0, 90), 58), { tint: green, tintShare: 0.7, through: 1.2 });
  makePlants(world, 'broad', tree(behind.slice(90), 170), { tint: green, tintShare: 0.55, through: 1.5 });
  makeWeather(world, 'dust', {
    many: 420,
    box: 70,
    fall: [0.5, 0.15, 0.3],
    size: 0.12,
    tremble: [1.6, 0.9, 1.6],
    colors: [
      [2.4, 1.9, 1],
      [1.4, 1.2, 0.7],
    ],
    alpha: 0.55,
  });
  makeWeather(world, 'leaves', {
    many: 46,
    box: 80,
    fall: [1.4, -1.9, 0.8],
    size: 1.5,
    tremble: [2, 0.4, 2],
    colors: [
      [0.62, 0.2, 0.02],
      [0.95, 0.5, 0.08],
    ],
    alpha: 1,
  });
}
