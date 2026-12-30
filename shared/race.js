// One race: the countdown, the bots, how far everybody is, laps and the result.
// People's cars drive on their own devices and report here. Bots drive here.
import { ARENAS } from './arenas.js';
import { Bot } from './bots.js';
import { CARS } from './cars.js';
import { MODE, pack, sane, unpack } from './car-state.js';
import { CarBody, STEP } from './physics/car.js';
import { touch } from './physics/contact.js';
import { buildTrack } from './track.js';
import { wrap } from './maths.js';

export const COUNTDOWN = 7.6; // seconds from the start of the race view to the green light
export const LATE = 40, // seconds the others get after the first person has finished
  LAST = 200; // seconds after the winner, whoever that is
const AWAY = 2.5, // then the autopilot takes the car of somebody who lost the connection
  FASTEST = 125, // metres a second
  PATIENCE = 14, // seconds to wait for people whose device is still loading
  SHOW = 9; // seconds the race goes on after the last person has finished, before the result

export class Race {
  /** entries: [{ id, name, car, paint, bot }] in the order of the grid. */
  constructor({ arena, laps, level, entries, wait = false }) {
    this.arena = ARENAS[arena];
    this.track = buildTrack(this.arena);
    this.laps = laps;
    this.level = level;
    this.t = -COUNTDOWN;
    this.events = [];
    this.said = 4;
    this.over = false;
    this.showAt = null; // when the last person had finished; from then on the cars only drive on
    this.skipped = new Set(); // people who want to see the result at once
    this.loading = new Set(wait ? entries.filter((e) => !e.bot).map((e) => e.id) : []);
    this.waited = 0;
    this.cars = new Map();
    entries.forEach((e, i) => this._enter(e, i));
  }
  _enter(e, i) {
    const slot = this.track.gridSlot(i),
      body = new CarBody(CARS[e.car], this.track);
    body.put(slot);
    const c = {
      ...e,
      slot: i,
      body,
      far: slot.s - this.track.length,
      s: slot.s,
      lat: slot.lat,
      speed: 0,
      lap: 0,
      since: 0, // when this lap began
      best: 0,
      done: 0, // finishing time
      state: null,
      at: this.t,
      awayAt: null,
      left: false,
      pilot: e.bot ? new Bot(body, this.level, 11 + i * 7) : null,
    };
    c.state = pack(body, { throttle: 0, hand: 0 });
    this.cars.set(e.id, c);
  }

  // ------------------------------------------------------------- people
  /** A device says where its car is. Returns whether it was believed. */
  report(id, state) {
    const c = this.cars.get(id);
    if (!c || c.pilot || c.left || !sane(state) || this.t < 0) return false;
    const at = unpack(state),
      where = this.track.locate(at.x, at.z, -1, at.y);
    if (Math.abs(where.lat) > this.track.edge + 2.5) return false;
    const old = unpack(c.state),
      way = Math.hypot(at.x - old.x, at.z - old.z),
      most = (this.t - c.at) * FASTEST + 16;
    // along the road too: where it crosses itself, another height would be somewhere else on the lap
    if (way > most || Math.abs(this._along(c, where.s)) > most) return false;
    this._moved(c, where);
    c.state = state;
    c.at = this.t;
    c.speed = at.vx * Math.sin(at.yaw) + at.vz * Math.cos(at.yaw);
    return true;
  }
  /** This device has loaded everything. The countdown starts when all have. */
  ready(id) {
    this.loading.delete(id);
  }
  /** This person has seen enough after the finish. */
  skip(id) {
    if (this.showAt !== null && this.cars.has(id)) this.skipped.add(id);
  }
  /** Lost or found the connection. */
  setAway(id, away) {
    if (away) this.loading.delete(id);
    const c = this.cars.get(id);
    if (!c || c.bot) return;
    if (away) c.awayAt ??= this.t;
    else {
      c.awayAt = null;
      if (c.pilot) {
        c.state = pack(c.body, c.pilot.input);
        c.pilot = null;
      }
      c.at = this.t;
    }
  }
  /** Somebody left for good: the car goes away, unless it already has a result. */
  remove(id) {
    this.loading.delete(id);
    const c = this.cars.get(id);
    if (!c) return;
    c.left = true;
    if (!c.done) this.cars.delete(id);
  }

  // ------------------------------------------------------------- time
  step(dt) {
    if (this.over) return;
    if (this.loading.size && (this.waited += dt) < PATIENCE) return;
    this.loading.clear();
    this.t += dt;
    if (this.t < 0) {
      const n = Math.ceil(-this.t);
      if (n < this.said && n <= 3) this.events.push({ e: 'count', n });
      this.said = Math.min(this.said, n);
      return;
    }
    if (this.said > 0) {
      this.said = 0;
      for (const c of this.cars.values()) c.at = 0;
      this.events.push({ e: 'go' });
    }
    this._bots(dt);
    this._end();
  }
  _bots(dt) {
    const all = [...this.cars.values()].filter((c) => !c.left),
      people = all.filter((c) => !c.bot && !c.done);
    const lead = people.length ? Math.max(...people.map((c) => c.far)) : null;
    for (const c of all) {
      if (!c.pilot && c.awayAt !== null && this.t - c.awayAt > AWAY) this._takeOver(c);
      if (!c.pilot) continue;
      const { body, pilot } = c;
      if (this.level !== 'hard' && lead !== null && c.bot) {
        const gap = c.far - lead; // stay near the people, so there is somebody to race
        pilot.hold = gap > 120 ? 0.9 : gap < -180 ? 1.05 : 1;
      }
      pilot.drive(
        all.filter((o) => o !== c),
        dt,
      );
      if (c.done) pilot.input.throttle *= 0.6;
      c.rest = (c.rest ?? 0) + dt;
      while (c.rest >= STEP) {
        body.step(pilot.input);
        c.rest -= STEP;
      }
      for (const o of all) if (o !== c && !(o.state[15] & MODE.GHOST)) touch(body, this._now(o));
      if (pilot.stuck > 2.5) {
        body.put({ ...this.track.place(c.s, 0), s: c.s, lat: 0 }, 12);
        pilot.stuck = 0;
      }
      this._moved(c, body);
      c.speed = body.speed;
      c.state = pack(body, pilot.input, c.bot ? 0 : MODE.AUTO);
      c.at = this.t;
    }
  }
  /** Where a car is now, although its last message is a little old. */
  _now(c) {
    const o = unpack(c.state),
      late = Math.min(0.25, this.t - c.at);
    return { ...o, x: o.x + o.vx * late, z: o.z + o.vz * late, yaw: o.yaw + o.spin * late, spec: CARS[c.car] };
  }
  _takeOver(c) {
    const o = unpack(c.state);
    c.body.put({ x: o.x, y: o.y, z: o.z, yaw: o.yaw }, Math.max(0, c.speed));
    c.pilot = new Bot(c.body, 'medium', 5);
  }
  /** Metres along the road from where the car was to s, the shorter way round. */
  _along(c, s) {
    const { length } = this.track;
    return wrap(s - c.s + length / 2, length) - length / 2;
  }
  _moved(c, { s, lat }) {
    const { length } = this.track;
    c.far += this._along(c, s);
    c.s = s;
    c.lat = lat;
    if (c.done || c.far < c.lap * length) return;
    if (this.showAt !== null && !c.bot) return; // the time was up
    // over the line. c.lap counts the laps begun
    const v = Math.max(5, Math.abs(c.speed)),
      over = c.far - c.lap * length,
      time = Math.max(0.001, this.t - Math.min(0.5, over / v));
    if (c.lap > 0) {
      const lap = time - c.since,
        best = !c.best || lap < c.best;
      if (best) c.best = lap;
      this.events.push({ e: 'lap', id: c.id, lap: c.lap, time: +lap.toFixed(3), at: +time.toFixed(3), best });
    }
    c.since = c.lap ? time : 0;
    c.lap++;
    if (c.lap > this.laps) {
      c.done = time;
      this.events.push({
        e: 'finish',
        id: c.id,
        time: +time.toFixed(3),
        place: this.standings().findIndex((o) => o.id === c.id) + 1,
      });
    }
  }
  _end() {
    const all = [...this.cars.values()],
      done = all.filter((c) => c.done),
      people = all.filter((c) => !c.bot && !c.left),
      waiting = people.filter((c) => !c.done && c.awayAt === null);
    const first = Math.min(...people.filter((c) => c.done).map((c) => c.done)),
      winner = Math.min(...done.map((c) => c.done));
    const everybody = people.length ? !waiting.length && people.some((c) => c.done) : done.length === all.length;
    if (this.showAt === null) {
      if (!everybody && this.t <= first + LATE && this.t <= winner + LAST) return;
      this.showAt = this.t;
      this.events.push({ e: 'show' });
    }
    const here = people.filter((c) => c.awayAt === null);
    if (this.t > this.showAt + SHOW || here.every((c) => this.skipped.has(c.id))) {
      this.over = true;
      this.events.push({ e: 'over' });
    }
  }

  // ------------------------------------------------------------- output
  /** Everybody, best first. */
  standings() {
    return [...this.cars.values()].sort((a, b) =>
      a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.far - a.far,
    );
  }
  flush() {
    const ev = this.events;
    this.events = [];
    return ev;
  }
  /** What everybody needs to draw the race. */
  snapshot() {
    return {
      t: +this.t.toFixed(3),
      ...(this.loading.size ? { wait: this.loading.size } : {}),
      c: [...this.cars.values()]
        .filter((c) => !c.left)
        .map((c) => [c.id, +c.at.toFixed(3), +c.far.toFixed(1), ...c.state]),
    };
  }
  /** What somebody needs who comes in later. */
  info() {
    return {
      arena: this.arena.id,
      laps: this.laps,
      t: this.t,
      show: this.showAt !== null,
      cars: [...this.cars.values()].map(
        ({ id, name, car, paint, bot, slot, lap, since, best, done, left, state, far }) => ({
          id,
          name,
          car,
          paint,
          bot: !!bot,
          slot,
          lap,
          since,
          best,
          done,
          left,
          state,
          far,
        }),
      ),
    };
  }
  result() {
    const order = this.standings(),
      win = order[0];
    return {
      arena: this.arena.id,
      laps: this.laps,
      rows: order.map((c, i) => ({
        id: c.id,
        name: c.name,
        car: c.car,
        paint: c.paint,
        bot: !!c.bot,
        place: i + 1,
        time: c.done ? +c.done.toFixed(3) : null,
        behind: c.done ? +(c.done - win.done).toFixed(3) : null,
        best: c.best ? +c.best.toFixed(3) : null,
      })),
    };
  }
}
