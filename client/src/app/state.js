// What the screens share, and what this device remembers.
import { CARS } from '../../../shared/cars.js';

export const S = { screen: '', you: null, pin: '', room: null, result: null, solo: false };

const box = {
  get(k) {
    try {
      return localStorage.getItem(`apex.${k}`);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(`apex.${k}`, v);
    } catch {
      /* private window */
    }
  },
};
const DEFAULTS = {
  name: '',
  car: 'strada',
  paints: '{}',
  arena: 'neon',
  laps: '2',
  level: 'medium',
  quality: 'auto',
  volume: '0.8',
  help: 'normal',
  brakes: matchMedia('(pointer: coarse)').matches ? '1' : '', // a phone gives gas by itself, so it brakes by itself too
  line: 'full',
  music: '0.6',
  track: '',
  autoGas: '1',
  arrows: '',
  calm: matchMedia('(prefers-reduced-motion: reduce)').matches ? '1' : '',
  camera: 'chase',
};
/** prefs.car, prefs.car = ... : kept as text on this device. */
export const prefs = Object.defineProperties(
  {},
  Object.fromEntries(
    Object.entries(DEFAULTS).map(([k, d]) => [k, { get: () => box.get(k) ?? d, set: (v) => box.set(k, String(v)) }]),
  ),
);
if (!CARS[prefs.car]) prefs.car = 'strada';
export function paintFor(car) {
  try {
    const v = JSON.parse(prefs.paints)[car];
    return Number.isInteger(v) && CARS[car].paints[v] ? v : 0;
  } catch {
    return 0;
  }
}
export function rememberPaint(car, i) {
  let all = {};
  try {
    all = JSON.parse(prefs.paints) ?? {};
  } catch {
    /* start again */
  }
  prefs.paints = JSON.stringify({ ...all, [car]: i });
}
export const me = () => S.room?.people.find((p) => p.id === S.you);
export const hosting = () => S.room?.host === S.you;
export const isTouch = () => matchMedia('(pointer: coarse)').matches;
export const pinText = (pin) => String(pin).replace(/(\d{3})(?=\d)/g, '$1 ');
