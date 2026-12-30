// Points for driving with style. Skills that follow each other quickly make a chain, and a long chain counts several times.
// A hard hit loses the chain. Every device counts for its own driver only; the race itself does not care.
import { clamp } from './maths.js';

const HOLD = 2.8, // seconds a chain waits for the next skill
  MOST = 5, // times a chain can count
  STEP = 2, // skills for one time more
  CRASH = 5, // metres a second: a hit this hard loses the chain
  PAUSE = 1.2; // seconds after a crash without points
// how long skills are named by what they brought
const DRIFTS = [
  [900, 'Endless drift'],
  [500, 'Great drift'],
  [220, 'Good drift'],
  [0, 'Drift'],
];
const FLIGHTS = [
  [1.1, 'Huge jump'],
  [0.6, 'Big jump'],
  [0, 'Jump'],
];
const named = (list, v) => list.find(([from]) => v >= from)[1];

export class Skills {
  constructor() {
    this.total = 0; // points that are safe
    this.best = 0; // the best chain
    this.counts = {}; // how often each skill came
    this.near = new Map(); // the other cars, as they were a moment ago
    this.clean = 0; // seconds without touching anything
    this.wait = 0;
    this._empty();
  }
  _empty() {
    this.sum = 0;
    this.many = 0;
    this.left = 0;
    this.live = null; // a skill that is still going on: { name, points }
    this.slide = 0;
    this.edge = 0;
    this.flight = 0;
  }
  get times() {
    return Math.min(MOST, 1 + Math.floor(this.many / STEP));
  }
  /**
   * o: { t: race time, speed, drift: radians, sliding: 0 to 1, tow: 0 to 1, air, edge: metres to the barrier, hit: metres a second,
   *   smashed: [names], boost, cars: [{ id, gap: metres you are ahead, side: metres between the two cars, speed }] }.
   * Returns what happened: [{ e: 'skill', name, points } | { e: 'bank', points, times } | { e: 'lost', points }].
   */
  update(dt, o) {
    const out = [];
    this.wait -= dt;
    if (o.hit > 0.8) this.clean = 0;
    if (o.hit > CRASH) {
      const points = Math.round(this.sum + (this.live?.points ?? 0));
      if (points > 0) out.push({ e: 'lost', points: points * this.times });
      this._empty();
      this.wait = PAUSE;
    }
    if (this.wait > 0) {
      this._others(o, () => {});
      return out;
    }
    const win = (name, points) => {
      this.sum += points;
      this.many++;
      this.left = HOLD;
      this.counts[name] = (this.counts[name] ?? 0) + 1;
      out.push({ e: 'skill', name, points: Math.round(points) });
    };
    this.live = null;
    this._slide(dt, o, win);
    this._tow(dt, o, win);
    this._air(dt, o, win);
    this._wall(dt, o, win);
    this._others(o, win);
    for (const name of o.smashed ?? []) win(name, 60);
    if (o.boost && !this.boosted) win('Boost', 60);
    this.boosted = !!o.boost;
    this.clean = o.speed > 12 ? this.clean + dt : 0;
    if (this.clean > 15) {
      this.clean = 0;
      win('Clean driving', 150);
    }
    if (this.live) this.left = HOLD;
    else if (this.many) {
      this.left -= dt;
      if (this.left <= 0) out.push(this.bank());
    }
    return out;
  }
  _slide(dt, o, win) {
    const angle = Math.abs(o.drift);
    if (o.sliding > 0.4 && angle > 0.13 && o.speed > 9 && !o.air) {
      this.slide += dt * 170 * clamp(angle / 0.35, 0.4, 1.5) * clamp(o.speed / 30, 0.4, 1.6);
      if (this.slide > 40) this.live = { name: named(DRIFTS, this.slide), points: this.slide };
    } else if (this.slide) {
      if (this.slide > 40) win(named(DRIFTS, this.slide), this.slide);
      this.slide = 0;
    }
  }
  /** Behind another car, where the wind is weaker. */
  _tow(dt, o, win) {
    if (o.tow > 0.3) {
      this.towed = (this.towed ?? 0) + dt;
      if (this.towed > 0.8) this.live ??= { name: 'Slipstream', points: this.towed * 90 };
    } else if (this.towed) {
      if (this.towed > 0.8) win('Slipstream', Math.min(400, this.towed * 90));
      this.towed = 0;
    }
  }
  _air(dt, o, win) {
    if (o.air) this.flight += dt;
    else if (this.flight) {
      if (this.flight > 0.28 && o.speed > 10) win(named(FLIGHTS, this.flight), 100 + this.flight * 250);
      this.flight = 0;
    }
  }
  /** Fast along the barrier without touching it. */
  _wall(dt, o, win) {
    if (o.hit > 0.3) this.edge = 0;
    else if (o.edge < 0.6 && o.speed > 28) this.edge += dt;
    else if (this.edge && o.edge > 1) {
      if (this.edge > 0.35) win('Wall skim', 140);
      this.edge = 0;
    }
  }
  _others(o, win) {
    for (const c of o.cars ?? []) {
      const was = this.near.get(c.id) ?? { gap: c.gap, side: 9, rest: 0, hit: 0 };
      const beside = Math.abs(c.gap) < 5,
        now = {
          gap: c.gap,
          side: beside ? Math.min(was.side, c.side) : 9,
          rest: o.t < was.rest ? was.rest : 0,
          hit: o.hit > 0.3 && beside ? o.t : was.hit,
        };
      // from behind to clearly in front. A jump of the numbers, such as a car that was put back, is not an overtake
      if (was.gap <= 2.5 && c.gap > 2.5 && c.gap < 9 && o.speed > c.speed + 0.5 && !now.rest && o.t > 0) {
        const close = was.side < 1 && o.t - now.hit > 1.5;
        win(close ? 'Close pass' : 'Overtake', close ? 320 : 200);
        now.rest = o.t + 6; // changing places again and again is not a new skill
      }
      this.near.set(c.id, now);
    }
  }
  /** A single skill from outside, such as a good start. */
  award(name, points) {
    this.sum += points;
    this.many++;
    this.left = HOLD;
    this.counts[name] = (this.counts[name] ?? 0) + 1;
    return { e: 'skill', name, points };
  }
  /** Makes the chain safe. */
  bank() {
    const times = this.times,
      points = Math.round((this.sum + (this.live?.points ?? 0)) / 10) * 10 * times;
    this.total += points;
    this.best = Math.max(this.best, points);
    this._empty();
    return { e: 'bank', points, times };
  }
  /** For the display. */
  get state() {
    if (!this.many && !this.live) return null;
    return { sum: this.sum, times: this.times, left: clamp(this.left / HOLD, 0, 1), live: this.live };
  }
}

// ------------------------------------------------------------- the level of a driver
const PLACES = [1000, 700, 500, 350, 250];
/** What a race brings. */
export const earned = (skill, place, laps) => Math.round(skill / 5 + (PLACES[place - 1] ?? 200) * (0.6 + 0.4 * laps));
/** All points ever -> { level, have, need }: how far into the level. */
export function levelOf(xp) {
  let level = 1,
    have = Math.max(0, Math.floor(Number(xp) || 0)),
    need = 1500;
  while (have >= need) {
    have -= need;
    level++;
    need = 1500 + 500 * Math.min(level - 1, 17);
  }
  return { level, have, need };
}
