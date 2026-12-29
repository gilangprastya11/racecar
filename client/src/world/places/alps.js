// Aurora Ridge: a mountain pass in snow under the northern lights.
import * as THREE from 'three';
import { hills, smooth } from '../../../../shared/maths.js';
import { cornerBoards, snowBank } from '../barriers.js';
import { makeChalets } from '../chalets.js';
import { makePlants } from '../plants.js';
import { makeProps } from '../props.js';
import { alongRoad, overLand } from '../scatter.js';
import { alongEdge } from '../sweep.js';
import { makeWeather } from '../weather.js';

export const look = {
  mist: { mist: 0.006, sun: [0.1, 0.17, 0.26], color: [0.02, 0.05, 0.06], fall: 0.16, cones: 0.22 },
  mirror: true,
  night: true,
  wind: [1.1, 0.3],
  sky: {
    heading: -0.5,
    sunUp: 0.62,
    night: true,
    gain: 0.3,
    sunColor: [0.05, 0.06, 0.08],
    disc: 0.0001,
    horizon: [0.035, 0.085, 0.115],
    tint: [0.7, 0.9, 1.25],
    ground: [0.07, 0.1, 0.15],
    haze: 0.09,
    aurora: 1.15,
    stars: 2.2,
  },
  air: { color: [0.038, 0.085, 0.12], density: 0.00085, fall: 0.007, base: 0, glow: [0.02, 0.03, 0.045] },
  light: { color: [0.62, 0.78, 1], power: 1.15, above: [0.05, 0.12, 0.13], below: [0.04, 0.06, 0.09], sky: 1.7 },
  road: {
    road: 'tarmac',
    side: 'snow',
    sideSize: 4,
    sideTint: [0.98, 1.02, 1.1],
    roadTint: [0.6, 0.62, 0.68],
    lines: 1,
    flags: ['SNOW'],
    ragged: 0.7,
  },
  land: {
    flat: 'snow',
    steep: 'crag',
    size: 7,
    steepSize: 24,
    flatTint: [0.92, 0.97, 1.06],
    steepTint: [0.5, 0.52, 0.58],
    slopes: [0.56, 0.74],
  },
  gantry: { back: '#062c33', front: '#8dffd0', glow: 1 },
  grade: {
    exposure: 1.55,
    saturation: 1.1,
    contrast: 0.4,
    black: 0.012,
    glowPower: 0.16,
    shadows: [0, 0.004, 0.016],
    vignette: 0.45,
    low: { exposure: 1.7, black: 0 },
  },
};
export function shape(p) {
  const near = smooth(3, 80, p.d),
    far = smooth(90, 1300, p.d);
  const fold = 1 - Math.abs(hills(p.x * 0.0011, p.z * 0.0011, 41, p.d > 260 ? 3 : 5)) * 2.1,
    bumps = hills(p.x * 0.012, p.z * 0.012, 17, 4);
  return p.base + bumps * 24 * near + 0.9 * smooth(0, 3, p.d) + far * (60 + Math.max(0, fold) ** 1.4 * 620);
}
export async function build(world) {
  const k = world.quality.plants;
  snowBank(world);
  cornerBoards(world, { back: '#c4161c', front: '#ffffff', glow: 0.7, lift: 1.3 });
  poles(world);
  const spots = [
    ...overLand(world, 9000 * k, { from: 9, slope: 0.95, dense: (p) => 0.3 + p.wild * 1.1, reach: 80 }),
    ...alongRoad(world, 1100 * k, { from: 7, to: 40, slope: 1 }),
  ];
  makePlants(
    world,
    'fir',
    spots.map((p) => ({ ...p, tall: 9 + p.tone ** 1.5 * 13, y: p.y - 0.3 })),
    {
      white: 0.85,
      tint: [
        [0.05, 0.1, 0.09],
        [0.08, 0.15, 0.12],
      ],
      tintShare: 0.5,
      through: 0.2,
    },
  );
  await makeProps(
    world,
    'boulders',
    alongRoad(world, 90, { from: 6, to: 40, slope: 1 }).map((p) => ({ ...p, size: 3 + p.tone * 6 })),
    { white: 1, tint: [0.7, 0.75, 0.85] },
  );
  await makeProps(
    world,
    'cliff',
    overLand(world, 1600, { from: 20, to: 190, slope: 5, dense: (p) => (p.slope > 0.62 ? 0.7 : 0.03) })
      .slice(0, 80)
      .map((p) => ({ ...p, size: 16 + p.tone * 22 })),
    { white: 0.95, tint: [0.6, 0.64, 0.74], sink: 0.28 },
  );
  makeChalets(world);
  makeWeather(world, 'snow', {
    many: 5200,
    box: 34,
    fall: [1.7, -2.1, 0.6],
    size: 0.05,
    streak: 0.004,
    tremble: [0.35, 0.15, 0.35],
    colors: [
      [0.42, 0.5, 0.6],
      [0.62, 0.7, 0.8],
    ],
    alpha: 0.75,
  });
}
/** Orange poles that show the road under the snow, with a lamp that glows. */
function poles(world) {
  const { track } = world;
  alongEdge(
    world,
    new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6).translate(0, 1.3, 0),
    new THREE.MeshStandardMaterial({ color: '#d9480f', roughness: 0.6 }),
    20,
    (i, s, side) => ({ lat: side * (track.edge + 0.35) }),
  );
  alongEdge(
    world,
    new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8).translate(0, 2.45, 0),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.7, 0.35) }),
    20,
    (i, s, side) => ({ lat: side * (track.edge + 0.35) }),
    { shadow: false },
  );
}
