// Pocket 4WD Cup: a white plastic circuit with three lanes and a bridge, on the floor of a toy workshop at night.
import { makeArch } from '../toy/arch.js';
import { boostPads } from '../toy/boost-pads.js';
import { plasticTrack } from '../toy/plastic-track.js';
import { floorShade, makeFloor, makeRoom, viewOutside } from '../toy/room.js';
import { things } from '../toy/things.js';
import { ball, bookPile, crayons, showLoop } from '../toy/toys.js';
import { duskPicture, hangingLamps, neonSign, posters } from '../toy/workshop.js';
import { makeWeather } from '../weather.js';

export const room = true;
export const gate = makeArch;
const SIZE = { w: 344, d: 284, h: 100 };
const LAMPS = [
  { x: -30, z: -84 },
  { x: -22, z: 34 },
  { x: 112, z: -58 },
  { x: 66, z: 84 },
  { x: -112, z: 52 },
];
export const look = {
  night: true,
  mist: { mist: 0.0026, color: [0.03, 0.035, 0.05], fall: 0.001, cones: 0.3 },
  close: { from: 60, to: 250, blur: 0.011, shade: 0.8 },
  mirror: 'flat',
  wind: [0.1, 0.05],
  sky: {
    gain: 0.55,
    tint: [0.9, 0.95, 1.1],
    heading: 0.8,
    sunUp: 1.12,
    sunColor: [0, 0, 0],
    horizon: [0.16, 0.14, 0.16],
    ground: [0.07, 0.055, 0.045],
    haze: 0.02,
    disc: 0,
  },
  air: { color: [0.06, 0.06, 0.085], density: 0.0003, fall: 0.001, base: 0, glow: [0, 0, 0] },
  light: {
    color: [0.72, 0.82, 1],
    power: 1.5,
    above: [0.5, 0.5, 0.58],
    below: [0.26, 0.2, 0.16],
    sky: 1.5,
    room: [0, 20, 0, 218],
  },
  gantry: {
    back: '#12315f',
    front: '#ffffff',
    edge: '#d5251c',
    post: [0.75, 0.03, 0.025],
    glow: 0.3,
    flags: ['#e23b2e', '#ffffff', '#2f7fd6'],
  },
  grade: {
    exposure: 1.15,
    saturation: 1.1,
    contrast: 0.4,
    vignette: 0.36,
    glowPower: 0.22,
    shadows: [0, 0.002, 0.008],
    lights: [0.014, 0.004, -0.008],
    low: { exposure: 1.5 },
  },
};
const TRACK = {
  rimA: [0.6, 0.022, 0.018],
  rimB: [0.02, 0.13, 0.62],
  floorA: [0.4, 0.41, 0.42],
  leg: [0.02, 0.13, 0.62],
  rim: 1.15,
  thin: 0.015,
  print: `
    // red edges, then blue ones; three lanes with coloured ribs between them and arrows in the middle
    float blue1 = step(3.5, mod(n, 7.0)); rimC = mix(rimA, rimB, blue1);
    float rib = BAR(abs(lat), half1 / 3.0, 0.2, aa); floorC = mix(floorC, rimC, rib); bump1.x += sign(abs(lat) - half1 / 3.0) * sign(lat) * BAR(abs(lat), half1 / 3.0, 0.3, aa) * 0.5 * near1;
    float v1 = mod(s - abs(lat) * 0.9, 48.0), arrow = BAR(v1, 24.0, 0.7, as1) * step(abs(lat), 1.15); floorC = mix(floorC, rimC, arrow * 0.85);
    rough = 0.2; floorC *= 0.92 + 0.12 * big;`,
};
const WINDOWS = { west: [{ x: 10, w: 96, y: 34, h: 48, bars: [4, 2], bare: true }] };

/** Fills the three racks: boxes, toys, cans and pots of paint, at the height of each shelf. */
function onShelves(put, z) {
  const at = (x, y, turn = Math.PI, more = {}) => ({ x, y, z: z - 2, turn, ...more });
  return [
    put('carton', [
      ...[at(-134, 21.6, 0.2), at(-120, 21.6, 0.1), at(-96, 42.4, 0.4), at(-128, 56.4, 1.5), at(-112, 56.4, 0.1)],
      ...[at(-90, 74.6, 0.2), at(-46, 56.4, 0.15), at(-31, 56.4, 1.6), at(2, 21.6, 0.1), at(-30, 74.6, 0.4)],
      ...[at(44, 35.4, 0.1), at(66, 56.4, 1.4), at(98, 21.6, 0.2), at(97, 42.4, 0.1), at(80, 74.6, 0.3)],
    ]),
    put(
      'spray',
      [-84, -80, -76, -72, 44, 48, 53].map((x, i) => at(x, 21.6, i, { kind: i, scale: 1.1 })),
    ),
    put(
      'graffiti',
      [-50, -46, -42, 80, 84].map((x, i) => at(x, x > 0 ? 42.4 : 35.4, i, { kind: i, scale: 1.1 })),
    ),
    put('duck', [at(-122, 35.4, 2.8), at(74, 21.6, 3.4)], { tint: [1, 1, 1] }),
    put('elephant', [at(-28, 35.4, 2.2, { scale: 1.5 })]),
    put('volumes', [at(-38, 21.6, Math.PI), at(62, 35.4, Math.PI)], { whole: true }),
    put('tv', [at(4, 42.4, Math.PI, { scale: 1.1 })], { whole: true }),
    put('football', [at(-84, 42.4, 1, { kind: 1 })]),
  ];
}

export async function build(world) {
  const { quality, rand } = world;
  const BENCH = { x: 158, z: 6, top: 17.6 },
    NORTH = SIZE.d / 2 - 13;
  const shade = floorShade(world, SIZE, [
    { x: BENCH.x, z: BENCH.z, w: 21, d: 58, gap: 13, power: 0.7 },
    ...[-110, -20, 74].map((x) => ({ x, z: NORTH, w: 76, d: 24, gap: 3 })),
    { x: -76, z: -36, w: 24, d: 13 },
    { x: -92, z: -8, w: 26, d: 20 },
    { x: 46, z: 58, w: 13, d: 17 },
    { x: 20, z: -64, w: 26, d: 14 },
  ]);
  makeFloor(
    world,
    SIZE,
    { map: 'boards', size: 40, tint: [0.62, 0.54, 0.46], rough: 0.6, shine: 0.8, mirrorPower: 0.9, bumpy: 0.5 },
    shade,
  );
  makeRoom(
    world,
    SIZE,
    {
      // painted boards with holes for hooks, darker below
      wall: {
        tint: [0.17, 0.29, 0.31],
        roughness: 0.8,
        color: `vec2 peg = abs(fract(q1 / 2.6) - 0.5); float hole = smoothstep(0.1, 0.06, length(peg)) * step(30.0, at1.y) * smoothstep(0.5, 0.1, fwidth(q1.x));
          c *= (0.86 + 0.28 * hills(q1 * 0.06)) * (1.0 - 0.75 * hole); if (at1.y < 30.0) c = vec3(0.3, 0.27, 0.22) * (0.8 + 0.3 * hills(q1 * 0.09)); c *= 1.0 - 0.6 * smoothstep(0.7, 0.3, abs(at1.y - 30.0));`,
      },
      trim: [0.2, 0.17, 0.14],
      ceiling: [0.1, 0.1, 0.12],
      ceilingShadow: false, // the light that comes from everywhere above stands over it
    },
    WINDOWS,
  );
  viewOutside(world, duskPicture(rand), {
    at: [-SIZE.w / 2 - 60, 60, 10],
    turn: Math.PI / 2,
    w: 330,
    h: 150,
    power: 1.3,
  });
  plasticTrack(world, TRACK);
  boostPads(world, { power: 1.5, tint: [1, 0.42, 0.03] });

  const put = (name, list, more) => things(world, name, list, more),
    carton = (x, z, turn, y = 0, scale = 1) => ({ x, y, z, turn, scale });
  await Promise.all([
    hangingLamps(world, LAMPS, { ceiling: SIZE.h }),
    put(
      'rack',
      [-110, -20, 74].map((x) => ({ x, z: NORTH, turn: Math.PI })),
      { whole: true },
    ),
    ...onShelves(put, NORTH),
    put('bench', [{ x: BENCH.x, z: BENCH.z, turn: Math.PI / 2 }], { whole: true }),
    put('desklamp', [{ x: 160, y: BENCH.top, z: 26, turn: -1.2, scale: 0.8 }], { whole: true }),
    put('stool', [{ x: 146, z: 30, turn: 0.4 }], { whole: true }),
    put('chest', [{ x: -76, z: -36, turn: 0.35, scale: 1.1 }], { whole: true }),
    put('boombox', [{ x: 20, z: -62, turn: 2.8, scale: 1.05 }], { whole: true }),
    put('drill', [{ x: 70, z: 62, turn: 2.2, scale: 1.3 }], { whole: true }),
    put('screwdrivers', [
      { x: -56, z: -58, turn: 0.9, scale: 1.4, kind: 0 },
      { x: -50, z: -62, turn: 1.3, scale: 1.4, kind: 1 },
      { x: 158, y: BENCH.top, z: -10, turn: 0.3, kind: 0 },
    ]),
    put('hammer', [{ x: 60, z: -8, turn: 0.7, scale: 1.2 }], { whole: true }),
    put('spray', [
      { x: 20, z: 62, scale: 1.2, kind: 0 },
      { x: 26, z: 58, scale: 1.2, kind: 1, turn: 1 },
      { x: 158, y: BENCH.top, z: 6, kind: 1 },
    ]),
    put('graffiti', [
      { x: -46, z: -8, scale: 1.2, kind: 0 },
      { x: -51, z: -4, scale: 1.2, kind: 1 },
    ]),
    put('tape', [{ x: 34, z: 0, turn: 0.6, scale: 1.3 }], { whole: true }),
    put('carton', [
      carton(-92, -8, 0.2, 0, 1.4),
      carton(-104, 6, 1.1),
      carton(-91, -9, 0.6, 15.4, 0.9),
      carton(46, 58, 0.5),
      carton(84, -64, 1.2, 0, 1.1),
      carton(-150, -122, 0.3, 0, 1.6),
      carton(150, -120, 1.3, 0, 1.6),
      carton(148, 116, 0.8, 0, 1.5),
      carton(-46, 88, 0.2, 0, 0.9),
    ]),
    put('crate', [{ x: 60, z: -68, turn: 0.3 }], { whole: true }),
    put(
      'pencils',
      [0, 1, 2, 3, 4].map((kind) => ({ x: 6 + kind * 4, z: -6 + (kind % 3) * 4, turn: kind * 1.3, scale: 1.2, kind })),
    ),
    put('alarm', [{ x: 158, y: BENCH.top, z: -18, turn: -1.7, scale: 1.2 }], { whole: true }),
    put('clock', [{ x: SIZE.w / 2 - 0.8, y: 62, z: 46, turn: -Math.PI / 2, scale: 1.5 }], { whole: true }),
  ]);
  showLoop(world, { x: -78, z: 10 - 72, turn: 0.2, color: [0.75, 0.03, 0.025], base: [0.02, 0.13, 0.62] });
  bookPile(world, {
    x: 92,
    z: 60,
    turn: 0.5,
    books: [
      { w: 7.4, d: 9.6, h: 0.5, color: '#c33a22' },
      { w: 7.2, d: 9.4, h: 0.4, color: '#1f5fa8', turn: 0.25 },
      { w: 7.4, d: 9.6, h: 0.5, color: '#e4c04a', turn: -0.2 },
    ],
  });
  ball(world, { x: -62, z: -20, r: 2.4, kind: 'tennis' });
  crayons(
    world,
    Array.from({ length: 10 }, () => ({ x: 2 + rand() * 24, z: -18 + rand() * 9, turn: rand() * 6.28 })),
  );
  const wallS = -SIZE.d / 2 + 0.3,
    wallE = SIZE.w / 2 - 0.3;
  posters(world, [
    { at: [-112, 58, wallS], kind: 0, size: 30 },
    { at: [-74, 60, wallS], kind: 1, size: 26 },
    { at: [92, 58, wallS], kind: 2, size: 30 },
    { at: [wallE, 60, -40], turn: -Math.PI / 2, kind: 3, size: 28 },
    { at: [wallE, 58, -84], turn: -Math.PI / 2, kind: 1, size: 28 },
    { at: [wallE, 58, 92], turn: -Math.PI / 2, kind: 0, size: 28 },
  ]);
  neonSign(world, { at: [10, 62, wallS + 0.6], text: 'PIT STOP', color: '#ff3d7f', w: 104 });
  makeWeather(world, 'dust', {
    many: quality.id === 'low' ? 120 : 240,
    box: 60,
    fall: [0.08, -0.08, 0.04],
    size: 0.05,
    tremble: [0.7, 0.4, 0.7],
    colors: [
      [1.2, 0.95, 0.6],
      [0.6, 0.65, 0.8],
    ],
    alpha: 0.35,
  });
}
