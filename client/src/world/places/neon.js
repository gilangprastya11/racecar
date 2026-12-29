// Neon Mile: a city at night in heavy rain.
import { blocks, cornerBoards } from '../barriers.js';
import { makeCity } from '../city/city.js';
import { lightArches, streetLamps } from '../city/street-lights.js';
import { streetThings } from '../city/street-things.js';
import { makeSplashes } from '../splashes.js';
import { makeWeather } from '../weather.js';

const LAMP = [1, 0.66, 0.36];
export const look = {
  night: true,
  wet: 0.38,
  mirror: 'flat',
  wind: [0.6, 0.2],
  mist: { mist: 0.0045, color: [0.4, 0.32, 0.72], fall: 0.1, cones: 0.3 },
  sky: {
    heading: 0.6,
    night: true,
    gain: 0.5,
    tint: [0.75, 0.8, 1.15],
    horizon: [0.05, 0.035, 0.085],
    city: [0.16, 0.07, 0.2],
    ground: [0.02, 0.018, 0.03],
    haze: 0.12,
    stars: 0,
  },
  air: { color: [0.05, 0.036, 0.082], density: 0.0036, fall: 0.012, base: 0 },
  light: {
    color: [0.55, 0.65, 1],
    power: 0.35,
    above: [0.05, 0.05, 0.09],
    below: [0.05, 0.03, 0.05],
    shadow: false,
    sky: 1.3,
  },
  lamps: { lat: 6.4, color: LAMP.map((v) => v * 1.5) },
  road: {
    road: 'asphalt',
    side: 'paving',
    sideSize: 3,
    sideTint: [0.5, 0.5, 0.55],
    roadTint: [0.62, 0.64, 0.7],
    lines: 3,
    flags: ['WET'],
    ragged: 0,
    mirrorPower: 1,
  },
  land: {
    flat: 'paving',
    steep: 'concrete',
    size: 4,
    flatTint: [0.3, 0.3, 0.34],
    steepTint: [0.4, 0.4, 0.4],
    far: 2200,
  },
  gantry: { back: '#12051f', front: '#29e8ff', glow: 1.8, steel: '#3a3d46' },
  grade: {
    exposure: 1.25,
    saturation: 1.16,
    contrast: 0.42,
    glowPower: 0.42,
    black: 0.018,
    shadows: [0.006, 0.0, 0.02],
    vignette: 0.45,
    low: { exposure: 2.1, black: 0, glowPower: 0.5, contrast: 0.3 },
  },
};
export const shape = (p) => p.base;

export async function build(world) {
  blocks(world, {
    tint: [0.55, 0.55, 0.6],
    light: [
      [0.1, 1.9, 2.6],
      [2.8, 0.25, 1.3],
    ],
  });
  cornerBoards(world, { back: '#05060a', front: '#ff3d8b', glow: 2.6 });
  streetLamps(world, { color: LAMP });
  makeCity(world);
  streetThings(world);
  lightArches(world, 90, 9, 30, [
    [0.2, 2.6, 3.6],
    [3.8, 0.4, 2],
  ]);
  lightArches(world, 1500, 7, 26, [
    [3.6, 1.2, 0.2],
    [2, 0.5, 3.8],
  ]);
  makeSplashes(world);
  makeWeather(world, 'rain', {
    many: 9000,
    box: 34,
    fall: [1.2, -13, 0.4],
    size: 0.011,
    streak: 0.034,
    colors: [
      [0.34, 0.38, 0.5],
      [0.6, 0.62, 0.72],
    ],
    alpha: 0.24,
  });
}
