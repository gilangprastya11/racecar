// Living Room GP: an orange toy track round the sofa and over the coffee table, on a sunny afternoon.
import * as THREE from 'three';
import { ROOT } from '../../app/root.js';
import { makeArch } from '../toy/arch.js';
import { boostPads } from '../toy/boost-pads.js';
import { makeCat } from '../toy/cat.js';
import { plasticTrack } from '../toy/plastic-track.js';
import { floorShade, makeFloor, makeRoom, viewOutside } from '../toy/room.js';
import { skin } from '../toy/skin.js';
import { solid, things } from '../toy/things.js';
import { alphabetBlocks, ball, bookPile, crayons, showLoop } from '../toy/toys.js';
import { posters } from '../toy/workshop.js';
import { makeWeather } from '../weather.js';

export const room = true;
export const gate = makeArch;
const SIZE = { w: 316, d: 252, h: 84 };
export const look = {
  mist: { mist: 0.0032, sun: [1.5, 1.2, 0.8], color: [0.012, 0.011, 0.01], fall: 0.001 },
  close: { from: 55, to: 230, blur: 0.011, shade: 0.85 },
  mirror: 'flat',
  wind: [0.2, 0.1],
  sky: {
    gain: 1,
    tint: [0.84, 0.96, 1.2],
    heading: Math.PI + 0.42,
    sunUp: 0.56,
    sunColor: [0, 0, 0],
    horizon: [0.75, 0.6, 0.42],
    ground: [0.3, 0.2, 0.12],
    haze: 0.02,
    disc: 0,
  },
  air: { color: [0.62, 0.5, 0.36], density: 0.0002, fall: 0.001, base: 0, glow: [0, 0, 0] },
  light: {
    color: [1, 0.86, 0.66],
    power: 7.5,
    above: [0.62, 0.55, 0.45],
    below: [0.3, 0.2, 0.12],
    sky: 0.85,
    room: [0, 30, 0, 212],
  },
  gantry: {
    back: '#c8261d',
    front: '#fff6e2',
    edge: '#1c1c20',
    post: [0.03, 0.22, 0.75],
    flags: ['#e23b2e', '#f6b21b', '#2f7fd6', '#f4f1e6'],
  },
  grade: {
    exposure: 0.95,
    saturation: 1.1,
    contrast: 0.36,
    vignette: 0.34,
    glowPower: 0.1,
    shadows: [0.004, 0.002, 0],
    lights: [0.012, 0.004, -0.01],
    low: { exposure: 1.05 },
  },
};
const TRACK = {
  rimA: [0.92, 0.2, 0.012],
  rimB: [0.03, 0.2, 0.72],
  floorA: [0.93, 0.225, 0.014],
  leg: [0.03, 0.2, 0.72],
  rim: 1.05,
  thin: 0.05,
  roof: [-26, 102, 37, 15],
  print: `
    // five orange pieces, then three blue ones, with a white line on both sides
    float blue1 = step(4.5, mod(n + 5.0, 8.0)); rimC = mix(rimA, rimB, blue1); floorC = mix(floorA, rimB, blue1);
    floorC = mix(floorC, vec3(0.9), BAR(wide, half1 - 2.7, 0.13, aa) * 0.92);
    float dash = BAR(mod(s, 12.0), 6.0, 2.2, as1) * BAR(lat, 0.0, 0.12, aa); floorC = mix(floorC, vec3(0.9), dash * 0.8);`,
};
const TABLE = { x: -20, z: 36, w: 46, d: 23 };
const WINDOWS = {
  south: [
    { x: -76, w: 62, y: 22, h: 50, bars: [3, 2] },
    { x: 52, w: 62, y: 22, h: 50, bars: [3, 2] },
  ],
};

/** A woven rug with a border and a pattern of diamonds. */
function rug(world, { x, z, w, d }) {
  const m = skin({
    map: 'weave',
    size: 5,
    by: 'top',
    bumpy: 1.4,
    roughness: 1,
    tint: [2.4, 2.4, 2.4],
    uniforms: { mid1: { value: new THREE.Vector2(x, z) }, half2: { value: new THREE.Vector2(w / 2, d / 2) } },
    color: `vec2 r2 = at1.xz - mid1, in3 = half2 - abs(r2); float rim2 = min(in3.x, in3.y);
      vec2 dia = abs(fract(r2 / 15.0 + 0.5) - 0.5); float k2 = dia.x + dia.y;
      vec3 red = vec3(0.36, 0.035, 0.03), blue = vec3(0.022, 0.045, 0.12), cream = vec3(0.6, 0.5, 0.34), gold = vec3(0.5, 0.26, 0.05);
      vec3 pat = k2 < 0.12 ? cream : k2 < 0.2 ? blue : k2 < 0.26 ? gold : k2 > 0.46 ? cream * 0.8 : red;
      if (rim2 < 13.0) { vec2 b2 = abs(fract(r2 / 5.0) - 0.5); pat = rim2 < 1.4 ? blue : rim2 < 2.2 ? cream : rim2 < 10.5 ? (b2.x + b2.y < 0.3 ? gold : blue) : rim2 < 11.4 ? cream : red; }
      c *= pat * (0.8 + 0.4 * hills(at1.xz * 0.7)); float pile = hash12(floor(at1.xz * 7.0)); c *= 0.8 + 0.4 * pile; bump1 += (pile - 0.5) * 0.5;`,
  });
  solid(world, new THREE.BoxGeometry(w, 0.34, d).translate(0, 0.17, 0), m, {
    at: [x, 0, z],
    shadow: false,
    name: 'rug',
  });
}

export async function build(world) {
  const { track, quality } = world,
    low = quality.id === 'low';
  // the table is as high as the track that goes over it
  let top = 99;
  for (let i = 0; i < track.count; i++)
    if (Math.abs(track.x[i] - TABLE.x) < TABLE.w / 2 && Math.abs(track.z[i] - TABLE.z) < 9)
      top = Math.min(top, track.y[i]);
  top -= 0.5;
  const onTable = (x, z) => (Math.abs(x - TABLE.x) < TABLE.w / 2 && Math.abs(z - TABLE.z) < TABLE.d / 2 ? top : 0);
  const shade = floorShade(world, SIZE, [
    { x: -26, z: 101, w: 76, d: 31, gap: 5 },
    { x: TABLE.x, z: TABLE.z, w: TABLE.w, d: TABLE.d, gap: 12, power: 0.6 },
    { x: 145, z: 18, w: 18, d: 80, gap: 4 },
    { x: 86, z: 62, w: 30, d: 30, gap: 5, power: 0.7 },
    { x: 42, z: -64, w: 8, d: 11, power: 0.8 },
    { x: -147, z: 60, w: 15, d: 40 },
    { x: -96, z: 66, w: 13, d: 13 },
  ]);
  makeFloor(
    world,
    SIZE,
    { map: 'parquet', size: 34, tint: [1.05, 0.92, 0.78], rough: 0.62, shine: 0.75, mirrorPower: 0.85, bumpy: 0.35 },
    shade,
  );
  makeRoom(
    world,
    SIZE,
    {
      wall: {
        tint: [0.6, 0.66, 0.56],
        roughness: 0.95,
        color:
          'c *= 0.94 + 0.12 * hills(q1 * 0.05); bump1 += (vec2(hills(q1 * 2.4), hills(q1 * 2.4 + 9.0)) - 0.47) * 0.12;',
      },
      trim: [0.86, 0.84, 0.79],
      ceiling: [0.85, 0.82, 0.76],
      curtains: [2.3, 2.05, 1.6],
      curtainLight: 0.35,
    },
    WINDOWS,
  );
  const view = new THREE.TextureLoader().load(`${ROOT}assets/sky/garden${low ? '-low' : ''}.webp`);
  view.colorSpace = THREE.SRGBColorSpace;
  // the picture has only the half above the horizon
  view.repeat.set(0.36, 0.3);
  view.offset.set(0.08, 0.5);
  viewOutside(world, view, { at: [0, 46, -230], turn: 0, w: 420, h: 150, power: 15, tint: [1.25, 1, 0.72] });
  rug(world, { x: -18, z: 8, w: 150, d: 104 });
  plasticTrack(world, TRACK, { under: onTable });
  boostPads(world, { power: 1.1 });

  const put = (name, list, more) => things(world, name, list, more);
  await Promise.all([
    put('sofa', [{ x: -26, z: 102, turn: Math.PI, scale: 1.46 }], { whole: true }),
    put('table', [{ x: TABLE.x, z: TABLE.z, turn: Math.PI / 2, scale: 1 }], {
      whole: true,
      change: () => {},
    }).then(([size]) => stretch(world, 'table', size, top)),
    put('armchair', [{ x: 86, z: 64, turn: -2.4, scale: 0.95 }], { whole: true }),
    put('cabinet', [{ x: 147, z: 18, turn: -Math.PI / 2 }], { whole: true }),
    put('tv', [{ x: 146, y: 21.8, z: 12, turn: -Math.PI / 2, scale: 1.7 }], { whole: true }),
    put('console', [{ x: 143, y: 21.8, z: 40, turn: -1.4 }], { whole: true }),
    put('gamepad', [{ x: 92, z: -52, turn: 0.6, scale: 1.1 }], { whole: true }),
    put('shelf', [{ x: -150, z: 62, turn: 0, scale: 1.15 }], { whole: true }),
    put('volumes', [{ x: -149, y: 28.5, z: 62, turn: Math.PI / 2 }], { whole: true }),
    put('houseplant', [
      { x: -96, z: 68, turn: 1, scale: 1.7, kind: 1 },
      { x: -96, z: 68, turn: 1, scale: 1.7, kind: 0 },
      { x: -96, z: 68, turn: 1, scale: 1.7, kind: 2 },
    ]),
    put('painting', [{ x: -30, y: 44, z: 125.4, turn: Math.PI, scale: 1.9 }], { whole: true }),
    put(
      'photo',
      [
        { x: 30, y: 46, z: 125.4, turn: Math.PI, scale: 1.2 },
        { x: 52, y: 44, z: 125.4, turn: Math.PI, scale: 1.2 },
      ],
      { whole: true },
    ),
    put('clock', [{ x: 157.2, y: 56, z: -40, turn: -Math.PI / 2, scale: 1.5 }], { whole: true }),
    put('pendant', [{ x: TABLE.x, y: SIZE.h - 32, z: TABLE.z, scale: 1.05 }], { whole: true }),
    put('duck', [{ x: 8, z: -50, turn: -0.9, scale: 0.8 }]),
    put('elephant', [{ x: 143, y: 21.8, z: -12, turn: -1.3, scale: 1.4 }]),
    put('basket', [{ x: 96, z: -40, turn: 0.3, scale: 1.5 }]),
    put('ukulele', [{ x: 137, z: 62, turn: -1.9, tip: -0.22, scale: 1.15 }]),
    put('pillows', [{ x: 60, z: 4 + 60, turn: 0.4, tip: -0.2, scale: 0.9, kind: 0 }]),
    put(
      'succulent',
      [0, 1, 2, 3].map((kind) => ({ x: 143, y: 21.8, z: -4, turn: 0.4, kind })),
    ),
    makeCat(world, { at: [42, 0, -65], turn: -2.1, size: 1.05 }),
  ]);
  const wallE = SIZE.w / 2 - 0.3;
  posters(world, [
    { at: [wallE, 52, -92], turn: -Math.PI / 2, kind: 3, size: 28 },
    { at: [wallE, 50, 88], turn: -Math.PI / 2, kind: 0, size: 26 },
    { at: [-wallE, 54, -8], turn: Math.PI / 2, kind: 1, size: 27 },
    { at: [-wallE, 51, -48], turn: Math.PI / 2, kind: 2, size: 24 },
    { at: [-wallE, 53, -84], turn: Math.PI / 2, kind: 0, size: 26 },
  ]);
  alphabetBlocks(
    world,
    [
      { x: -8, z: -56, turn: 0.3 },
      { x: -6.4, z: -54, turn: 1 },
      { x: -7.4, y: 2.6, z: -55.2, turn: 0.7 },
      { x: -1.5, z: -58, turn: 2 },
      { x: -88, z: -58, turn: 0.5 },
      { x: -91, z: -60, turn: 1.4 },
      { x: -34, z: 12, turn: 0.8 },
      { x: -37, z: 9, turn: 0.1 },
    ],
    2.6,
  );
  bookPile(world, {
    x: -40,
    z: -66,
    turn: 0.4,
    books: [
      { w: 7.4, d: 9.6, h: 1.1, color: '#8c2a1e' },
      { w: 6.8, d: 9, h: 0.8, color: '#e0b050', turn: 0.3 },
      { w: 6, d: 8.4, h: 1.2, color: '#24506e', turn: -0.2 },
      { w: 5.6, d: 7.8, h: 0.6, color: '#efe8d8', turn: 0.5 },
    ],
  });
  bookPile(world, {
    x: 8,
    z: 14,
    turn: -0.5,
    books: [
      { w: 8, d: 10.4, h: 0.5, color: '#2d7d62' },
      { w: 7.4, d: 10, h: 0.4, color: '#d8562c', turn: 0.4 },
    ],
  });
  ball(world, { x: -78, z: -62, r: 2.4, kind: 'tennis' });
  ball(world, { x: 66, z: 12, r: 6.2, kind: 'beach' });
  ball(world, { x: -62, z: -58, r: 1.1, color: [0.05, 0.3, 0.75] });
  crayons(
    world,
    Array.from({ length: 12 }, () => ({
      x: 24 + world.rand() * 16,
      z: -44 + world.rand() * 12,
      turn: world.rand() * 6.28,
    })),
  );
  showLoop(world, { x: -100, z: -62, turn: 0.35 });
  makeWeather(world, 'dust', {
    many: 260,
    box: 60,
    fall: [0.12, -0.1, 0.05],
    size: 0.05,
    tremble: [0.8, 0.5, 0.8],
    colors: [
      [1.6, 1.3, 0.9],
      [1, 0.85, 0.6],
    ],
    alpha: 0.4,
  });
}
/** Makes the table exactly as high as the track needs. */
function stretch(world, name, size, top) {
  world.scene.traverse((o) => {
    if (o.name !== name || !o.isInstancedMesh) return;
    const m = new THREE.Matrix4();
    o.getMatrixAt(0, m);
    m.premultiply(new THREE.Matrix4().makeScale(1, top / size.y, 1));
    o.setMatrixAt(0, m);
    o.computeBoundingSphere();
  });
}
