// A car as a short list of numbers, for sending over the network.
import { ARENAS } from './arenas.js';
const NAMES = [
  'x',
  'y',
  'z',
  'yaw',
  'vx',
  'vy',
  'vz',
  'spin',
  'pitch',
  'roll',
  'steer',
  'rpm',
  'gas',
  'brake',
  'skid',
  'mode',
];
const DIGITS = [2, 2, 2, 3, 2, 2, 2, 3, 3, 3, 2, 2, 1, 1, 1, 0];
/** Bits of mode. */
export const MODE = { HAND: 1, AIR: 2, GHOST: 4, VERGE: 8, AUTO: 16 };

/** From a CarBody. */
export function pack(car, input, mode = 0) {
  const v = {
    x: car.x,
    y: car.y,
    z: car.z,
    yaw: car.yaw,
    vx: car.vx,
    vy: car.vy,
    vz: car.vz,
    spin: car.spin,
    pitch: car.pitch,
    roll: car.roll,
    steer: car.steer,
    rpm: car.engine.rpm / car.spec.redline,
    gas: input.throttle,
    brake: car.braking,
    skid: car.skid,
    mode:
      mode |
      (input.hand ? MODE.HAND : 0) |
      (car.air > 0.05 ? MODE.AIR : 0) |
      (car.wheels.filter((w) => w.ground === 'verge').length > 1 ? MODE.VERGE : 0),
  };
  return NAMES.map((n, i) => +v[n].toFixed(DIGITS[i]));
}
export const unpack = (a) => Object.fromEntries(NAMES.map((n, i) => [n, a[i]]));

/** Is this a list that a real device could have sent? */
export function sane(a) {
  if (!Array.isArray(a) || a.length !== NAMES.length || !a.every((v) => typeof v === 'number' && Number.isFinite(v)))
    return false;
  const c = unpack(a);
  return (
    Math.abs(c.x) < 5000 &&
    Math.abs(c.z) < 5000 &&
    Math.abs(c.y) < 500 &&
    Math.hypot(c.vx, c.vz) < 140 &&
    Math.abs(c.vy) < 60 &&
    Math.abs(c.spin) < 12 &&
    Math.abs(c.yaw) < 7 &&
    Math.abs(c.pitch) < 1 &&
    Math.abs(c.roll) < 1 &&
    Math.abs(c.steer) <= 1 &&
    c.rpm >= 0 &&
    c.rpm < 1.2 &&
    c.mode >= 0 &&
    c.mode < 32
  );
}
export const isArena = (id) => typeof id === 'string' && Object.hasOwn(ARENAS, id);
