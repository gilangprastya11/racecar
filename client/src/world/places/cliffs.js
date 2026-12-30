// Costa Alta: a coast road high above the sea at noon.
import * as THREE from 'three';
import { hills, lerp, smooth } from '../../../../shared/maths.js';
import { cornerBoards, stoneWall } from '../barriers.js';
import { makeParasols } from '../parasols.js';
import { makeVillage } from '../village.js';
import { makeGrass } from '../grass.js';
import { makePlants } from '../plants.js';
import { makeProps } from '../props.js';
import { alongRoad, overLand } from '../scatter.js';
import { makeSea } from '../sea.js';

export const look = {
  mist: { mist: 0.0022, sun: [1, 0.95, 0.85], color: [0.02, 0.03, 0.045], fall: 0.05 },
  wind: [0.8, 0.8],
  sky: {
    heading: -2.1,
    sunUp: 0.82,
    sunColor: [1, 0.95, 0.85],
    horizon: [0.62, 0.78, 0.96],
    ground: [0.22, 0.2, 0.15],
    haze: 0.05,
    gain: 1.15,
  },
  air: { color: [0.5, 0.68, 0.9], density: 0.00024, fall: 0.004, base: 0, glow: [0.25, 0.22, 0.16] },
  light: { color: [1, 0.94, 0.84], power: 4.6, above: [0.36, 0.44, 0.56], below: [0.2, 0.17, 0.12], sky: 1.25 },
  road: {
    road: 'tarmac',
    side: 'gravel',
    sideSize: 3,
    sideTint: [1.15, 1.02, 0.84],
    landTint: [0.95, 0.95, 0.85],
    roadTint: [1.7, 1.62, 1.5],
    lines: 1,
    ragged: 0.6,
  },
  land: {
    flat: 'meadow',
    steep: 'crag',
    size: 6,
    steepSize: 22,
    flatTint: [0.95, 0.86, 0.55],
    flatTint2: [0.8, 0.9, 0.5],
    steepTint: [1.18, 1.08, 0.94],
    slopes: [0.7, 0.86],
  },
  gantry: { back: '#0c4a9e', front: '#ffffff' },
  grade: { exposure: 0.98, saturation: 1.14, contrast: 0.32, lights: [0.012, 0.006, -0.01] },
};
/** How much a spot belongs to the sea (0 land, 1 water). */
const toSea = (p) =>
  p.side > 0 && p.d < 400 && inside(p) ? 0 : smooth(470, 330, p.x + hills(p.x * 0.004, p.z * 0.004, 3, 3) * 130);
const inside = (p) => p.x > -40 && p.x < 640 && p.z > -430 && p.z < 780 && p.side > 0;
export function shape(p) {
  const water = toSea(p),
    rough = hills(p.x * 0.017, p.z * 0.017, 7, 4),
    big = 1 - Math.abs(hills(p.x * 0.0013, p.z * 0.0013, 21, 4)) * 2;
  // seaward: a short meadow, then a steep fall
  const lip = 4 + 11 * (hills(p.x * 0.011, p.z * 0.011, 2, 3) + 0.6),
    fall = smooth(lip, lip + 24 + rough * 14, p.d);
  const coast = lerp(
    p.road + rough * 5 * smooth(3, 20, p.d),
    -6 - smooth(40, 200, p.d) * 26 + rough * 7 * smooth(150, 40, p.d),
    fall,
  );
  const inland =
    p.base + rough * 24 * smooth(6, 90, p.d) + smooth(60, 1300, p.d) * (150 + big * 420) * (inside(p) ? 0.25 : 1);
  return lerp(inland, coast, water);
}
export async function build(world) {
  const k = world.quality.plants,
    dry = (p) => (p.y > 6 ? 1 : 0);
  stoneWall(world, { tint: [3.1, 3.0, 2.8] });
  cornerBoards(world, { back: '#ffffff', front: '#d3222a' });
  makeSea(world, { level: 0 });
  makeParasols(world, 16); // before the plants, which keep away from them
  const trees = [
    ...overLand(world, 3600 * k, {
      from: 9,
      slope: 0.55,
      dense: (p) => dry(p) * (0.35 + p.wild) * (p.x < 60 ? 0.35 : 1),
    }),
    ...alongRoad(world, 420 * k, { from: 6, to: 30, slope: 0.7, dense: dry }),
  ];
  makePlants(
    world,
    'olive',
    trees.filter((p) => p.tone < 0.62).map((p) => ({ ...p, tall: 5 + p.tone * 5 })),
    { through: 0.9 },
  );
  makePlants(
    world,
    'slim',
    trees.filter((p) => p.tone >= 0.62).map((p) => ({ ...p, tall: 7 + p.tone * 4 })),
    { through: 0.9 },
  );
  makePlants(
    world,
    'shrub',
    [
      ...overLand(world, 5200 * k, { from: 5, slope: 0.9, dense: (p) => dry(p) * (0.4 + p.wild) }),
      ...alongRoad(world, 900 * k, { from: 3, to: 24, slope: 1, dense: dry }),
    ].map((p) => ({ ...p, tall: 1.6 + p.tone * 1.7 })),
    { shadow: false },
  );
  makePlants(
    world,
    'bush',
    alongRoad(world, 260 * k, { from: 5, to: 40, slope: 0.8, dense: dry }).map((p) => ({
      ...p,
      tall: 2.6 + p.tone * 2,
    })),
    {
      tint: [
        [0.55, 0.05, 0.3],
        [0.12, 0.2, 0.06],
      ],
      tintShare: 0.75,
    },
  );
  makeGrass(world, {
    colors: [
      [0.16, 0.16, 0.05],
      [0.5, 0.42, 0.16],
    ],
    many: 17000,
    tall: 0.5,
    bald: 0.12,
  });
  await makeProps(
    world,
    'cliff',
    overLand(world, 5200, { from: 12, to: 75, slope: 9, dense: (p) => (p.slope > 0.75 && p.y > -6 ? 0.8 : 0) })
      .slice(0, 110)
      .map((p) => ({ ...p, size: 18 + p.tone * 20 })),
    { tint: [1.25, 1.16, 1.02], sink: 0.3 },
  );
  await makeProps(
    world,
    'outcrop',
    overLand(world, 4200, { from: 24, to: 150, slope: 9, dense: (p) => (p.y < -2 && p.y > -16 ? 0.35 : 0) })
      .slice(0, 45)
      .map((p) => ({ ...p, y: -4, size: 14 + p.tone * 26 })),
    { tint: [0.95, 0.9, 0.8] },
  );
  await makeProps(
    world,
    'boulder',
    alongRoad(world, 130, { from: 4, to: 30, slope: 1, dense: dry }).map((p) => ({ ...p, size: 1 + p.tone * 2.6 })),
    { tint: [1.3, 1.25, 1.15] },
  );
  makeVillage(world);
  boats(world);
}
/** Sail boats far out. */
function boats(world) {
  const sail = new THREE.Shape(
      [
        [0, 0],
        [0, 9],
        [-3.4, 0.4],
      ].map((p) => new THREE.Vector2(...p)),
    ),
    jib = new THREE.Shape(
      [
        [0.3, 0.2],
        [0.2, 7.6],
        [2.6, 0.2],
      ].map((p) => new THREE.Vector2(...p)),
    );
  const white = new THREE.MeshStandardMaterial({ color: '#fbfaf5', roughness: 0.8, side: THREE.DoubleSide }),
    hull = new THREE.MeshStandardMaterial({ color: '#e9ecef', roughness: 0.3 });
  const body = new THREE.SphereGeometry(1, 16, 8, 0, 6.283, 1.45, 1.7).scale(4.4, 1.2, 1.15).translate(0, 0.9, 0),
    cloth = new THREE.ShapeGeometry([sail, jib]).translate(0, 1.4, 0);
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    g.userData.moves = true;
    const b = new THREE.Mesh(body, hull),
      c = new THREE.Mesh(cloth, white);
    g.add(b, c);
    const x = -190 - world.rand() * 900,
      z = -500 + world.rand() * 1500;
    g.position.set(x, 0, z);
    g.rotation.y = world.rand() * 6.28;
    g.scale.setScalar(1.3 + world.rand());
    world.add(g);
    world.onUpdate(() => {
      const t = world.time.value;
      g.rotation.z = Math.sin(t * 0.7 + i) * 0.07;
      g.position.y = Math.sin(t * 0.9 + i * 2) * 0.25;
    });
  }
  world.onFree(() => [white, hull, body, cloth].forEach((o) => o.dispose()));
}
