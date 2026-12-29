// Drivers for empty places. They follow a racing line, brake for corners and go round slower cars.
import { clamp, random, turn, wrap } from './maths.js';

export const LEVELS = {
  easy: { pace: 0.78, care: 0.86 },
  medium: { pace: 0.92, care: 0.95 },
  hard: { pace: 1, care: 1.03 },
};
const lines = new WeakMap();

/** The racing line: how far left of the middle to drive, for every sample of the road. */
export function racingLine(track) {
  if (lines.has(track)) return lines.get(track);
  const n = track.count,
    room = track.half - 1.7,
    lat = new Float64Array(n);
  // pull the line straight like a rubber band, but keep it on the road
  const px = Float64Array.from(track.x),
    pz = Float64Array.from(track.z);
  for (let round = 0; round < 700; round++) {
    const gap = round < 500 ? 5 : 2;
    for (let i = 0; i < n; i++) {
      const a = wrap(i - gap, n),
        b = (i + gap) % n,
        mx = (px[a] + px[b]) / 2 - px[i],
        mz = (pz[a] + pz[b]) / 2 - pz[i];
      const cos = Math.cos(track.yaw[i]),
        sin = Math.sin(track.yaw[i]);
      lat[i] = clamp(lat[i] + (mx * cos - mz * sin) * 0.5, -room, room);
      px[i] = track.x[i] + cos * lat[i];
      pz[i] = track.z[i] - sin * lat[i];
    }
  }
  const bend = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 4, n),
      b = (i + 4) % n;
    const h1 = Math.atan2(px[i] - px[a], pz[i] - pz[a]),
      h2 = Math.atan2(px[b] - px[i], pz[b] - pz[i]);
    bend[i] = Math.abs(turn(h1, h2)) / (Math.hypot(px[b] - px[a], pz[b] - pz[a]) / 2 || 1);
  }
  const line = { lat, bend };
  lines.set(track, line);
  return line;
}

const SOFT = 22; // hardest braking before a corner, m/s2
/** How fast the car may be at every sample, looking at the corners that follow. */
export function speeds(car, track, care) {
  const { bend } = racingLine(track),
    n = track.count,
    v = new Float64Array(n),
    { spec } = car;
  const g = spec.grip * track.arena.grip.road * 9.81 * care,
    brake = Math.min(g * 0.64, SOFT); // the tyres could do more, but that is a jolt
  for (let i = 0; i < n; i++) {
    const k = Math.max(bend[i], 1e-4),
      wing = (0.6 * spec.wing) / spec.mass; // the wing helps in fast corners
    v[i] = Math.min(130, Math.sqrt((g * 0.8) / Math.max(k - wing * spec.grip * 0.3, 4e-4)));
  }
  for (let round = 0; round < 2; round++)
    for (let i = n - 1; i >= 0; i--) {
      const next = v[(i + 1) % n];
      v[i] = Math.min(v[i], Math.sqrt(next * next + 2 * brake * track.step));
    }
  return v;
}

export class Bot {
  constructor(car, level = 'medium', seed = 1) {
    this.car = car;
    this.level = LEVELS[level] ?? LEVELS.medium;
    this.rnd = random(seed);
    this.care = this.level.care * (0.975 + this.rnd() * 0.05);
    this.want = speeds(car, car.track, this.care);
    this.line = racingLine(car.track).lat;
    this.side = 0; // moved over to pass somebody
    this.stuck = 0;
    this.hold = 1; // below 1 it waits a little, above 1 it hurries
    this.input = { steer: 0, throttle: 0, brake: 0, hand: 0 };
  }
  /** others: the other cars, as { s, lat, speed }. */
  drive(others, dt) {
    const { car } = this,
      { track } = car,
      n = track.count,
      v = Math.max(car.speed, 0);
    // pass slower cars on the side with more room
    let over = 0;
    for (const o of others) {
      const gap = wrap(o.s - car.s + track.length / 2, track.length) - track.length / 2;
      if (gap < 0 || gap > 8 + v * 0.7 || o.speed > v + 1.5) continue;
      if (Math.abs(o.lat - car.lat - this.side * 0.2) < 2.6) over = o.lat > 0 ? -1 : 1;
    }
    this.side += (over * 3.4 - this.side) * (1 - Math.exp(-(over ? 2.2 : 0.7) * dt));
    const ahead = 5 + v * 0.34,
      at = wrap(Math.round((car.s + ahead) / track.step), n);
    const room = Math.min(track.half - 1.3, track.edge - 2.4), // on toy tracks the wall stands beside the road
      lat = clamp(this.line[at] + this.side, -room, room);
    const aim = track.at(car.s + ahead),
      x = aim.x + Math.cos(aim.yaw) * lat,
      z = aim.z - Math.sin(aim.yaw) * lat;
    const off = turn(car.yaw, Math.atan2(x - car.x, z - car.z));
    const need = (2 * Math.sin(off)) / ahead,
      most = Math.min(
        0.58,
        (car.spec.base * car.spec.grip * track.arena.grip.road * 10.3) / Math.max(v, 5) ** 2 + 0.138,
      );
    const push = clamp((need * v * v) / (9.81 * car.spec.grip * track.arena.grip.road), -1.1, 1.1); // tyres need an angle to push sideways
    const steer = clamp((Math.atan(need * car.spec.base) * 1.12 + push * 0.075 + car.drift * 0.12) / most, -1, 1);
    const now = Math.min(this.want[wrap(Math.round((car.s + v * 0.05) / track.step), n)], this.want[car.i]);
    const top = (car.spec.top / 3.6) * (0.72 + 0.28 * this.level.pace),
      want = Math.min(now * (0.9 + 0.1 * this.level.pace), top) * this.hold;
    const gap = want - v;
    this.input.steer = steer;
    this.input.throttle =
      gap > 0
        ? clamp(gap * 0.5, 0.15, 1) * (0.6 + 0.4 * this.level.pace) * (1 - Math.min(0.55, Math.abs(car.drift) * 1.6))
        : 0;
    this.input.brake = gap < -0.8 ? clamp(-gap * 0.22, 0, 1) : 0;
    this.input.hand = 0;
    this.stuck = v < 2.5 ? this.stuck + dt : 0;
    return this.input;
  }
}
