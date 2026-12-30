// Where the speed trap of a track stands: near the end of its longest straight.
import { turn } from './maths.js';

const cache = new WeakMap();
export function trapAt(track) {
  if (cache.has(track)) return cache.get(track);
  const { count: n, step, yaw, length } = track,
    reach = Math.round(12 / step),
    straight = (i) => Math.abs(turn(yaw[(i - reach + n) % n], yaw[(i + reach) % n])) < 0.05;
  let best = { long: 0, end: 0 },
    run = 0;
  for (let i = 0; i < n * 2; i++) {
    run = straight(i % n) ? run + 1 : 0;
    if (run > best.long && run < n) best = { long: run, end: i % n };
  }
  let s = (best.end - best.long * 0.15) * step;
  s = ((s % length) + length) % length;
  if (s < 70) s = 70; // not on the starting line
  if (s > length - 70) s = length - 70;
  cache.set(track, s);
  return s;
}
