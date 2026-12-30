// A car that somebody else drives. Its messages are a little old, so we work out where it must be now.
import { Bot } from '../../../shared/bots.js';
import { MODE, pack, unpack } from '../../../shared/car-state.js';
import { CARS } from '../../../shared/cars.js';
import { clamp, ease, turn } from '../../../shared/maths.js';
import { CarBody, STEP } from '../../../shared/physics/car.js';
import { warmUp } from './start-film.js';

const STALE = 1.1; // seconds without news: then you can drive through it

export class Rival {
  constructor(entry, track) {
    this.id = entry.id;
    this.track = track;
    this.slot = entry.slot ?? 0;
    this.spec = CARS[entry.car];
    this.at = -1e9;
    this.s = unpack(entry.state);
    this.now = { ...this.s };
    this.turns = [0, 0, 0, 0];
    this.i = -1;
    this.slow = 0;
    this.gear = 1;
    this.shifted = 0;
    this.solid = true;
    this.brakeLight = 0;
  }
  /** at: race time of the state. */
  news(at, state) {
    if (at < this.at) return;
    this.at = at;
    this.s = unpack(state);
  }
  /** Time was turned back: at race time t the car is where this state says. */
  jump(t, at, state) {
    this.at = at;
    this.s = unpack(state);
    Object.assign(this.now, this.s, this._guess(t));
    this.i = -1;
    this.slow = 0;
  }
  /** No more news will come: from now on this device drives the car. */
  letGo(t, seed) {
    const n = this.now,
      body = new CarBody(this.spec, this.track);
    body.put({ x: n.x, y: n.y, z: n.z, yaw: n.yaw }, Math.max(4, this.speed ?? 0));
    this.free = { body, pilot: new Bot(body, 'medium', seed), rest: 0 };
    this._drive(0, t, []);
  }
  _drive(dt, t, others) {
    const { free } = this,
      { body, pilot } = free;
    pilot.drive(
      others.filter((o) => o.of !== this),
      dt,
    );
    pilot.input.throttle *= 0.65; // nobody races any more
    for (free.rest += dt; free.rest >= STEP; free.rest -= STEP) body.step(pilot.input);
    if (pilot.stuck > 2.5) {
      body.put({ ...this.track.place(body.s, 0), s: body.s, lat: 0 }, 12);
      pilot.stuck = 0;
    }
    this.news(t - free.rest, pack(body, pilot.input));
  }
  /** Where the last message says it is at race time t. */
  _guess(t) {
    const s = this.s,
      late = clamp(t - this.at, 0, 0.35),
      a = s.spin * late * 0.5,
      cos = Math.cos(a),
      sin = Math.sin(a);
    const vx = s.vx * cos + s.vz * sin, // half way round the bend
      vz = s.vz * cos - s.vx * sin;
    return { x: s.x + vx * late, z: s.z + vz * late, y: s.y + s.vy * late, yaw: s.yaw + s.spin * late };
  }
  /** others: the other cars, for when this one drives by itself. */
  update(dt, t, others = []) {
    if (this.free) this._drive(dt, t, others);
    const n = this.now,
      g = this._guess(t),
      s = this.s;
    // go on by its speed, and slide gently to where it should be
    const fresh = t - this.at < 0.35;
    if (fresh) {
      n.x += s.vx * dt;
      n.z += s.vz * dt;
      n.yaw += s.spin * dt;
    }
    const off = Math.hypot(g.x - n.x, g.z - n.z);
    if (off > 14) Object.assign(n, g);
    else {
      n.x = ease(n.x, g.x, 9, dt);
      n.z = ease(n.z, g.z, 9, dt);
      n.yaw += turn(n.yaw, g.yaw) * (1 - Math.exp(-10 * dt));
    }
    const at = this.track.locate(n.x, n.z, this.i, g.y);
    if (Math.abs(at.lat) > this.track.edge + 25) this.i = -1;
    else this.i = at.i;
    const air = s.mode & MODE.AIR;
    n.y = air ? ease(n.y, g.y, 14, dt) : this.track.height(at.s, at.lat) + this.spec.tall;
    for (const k of ['pitch', 'roll']) n[k] = ease(n[k], s[k], 12, dt);
    n.steer = ease(n.steer, s.steer, 14, dt);
    n.vx = s.vx;
    n.vz = s.vz;
    const speed = s.vx * Math.sin(n.yaw) + s.vz * Math.cos(n.yaw);
    this.speed = speed;
    this.where = at;
    this.slow = Math.hypot(s.vx, s.vz) < 2.5 ? this.slow + dt : 0;
    // before the green light nobody moves and no news comes: that is no reason to disappear
    if (t < 0) this.slow = 0;
    this.solid = !(s.mode & MODE.GHOST) && (t < 0.4 || (t - this.at < STALE && this.slow < 3 && !!fresh));
    for (let i = 0; i < 4; i++)
      this.turns[i] += (speed / this.spec.radius) * dt * (i > 1 && s.mode & MODE.HAND ? 0.2 : 1);
    // revs fall when the gear goes up
    if (this.rpm !== undefined && this.rpm - s.rpm > 0.12 && speed > 8) this.shifted++;
    this.rpm = s.rpm;
    this.warm = t < 0 && !this.spec.electric ? warmUp(t, this.slot * 3 + 1) : 0; // engines are played with before the start
  }
  /** For contact: like a CarBody. */
  get body() {
    const n = this.now;
    return {
      of: this,
      x: n.x,
      y: n.y,
      z: n.z,
      yaw: n.yaw,
      vx: n.vx,
      vz: n.vz,
      s: this.where?.s ?? 0,
      lat: this.where?.lat ?? 0,
      speed: this.speed ?? 0,
      spec: this.spec,
      solid: this.solid,
    };
  }
  pose() {
    const n = this.now,
      s = this.s,
      { base, front, track: wide } = this.spec,
      a = base * (1 - front),
      b = -base * front,
      h = wide / 2,
      verge = !!(s.mode & MODE.VERGE);
    return {
      ...n,
      drop: [
        [a, h],
        [a, -h],
        [b, h],
        [b, -h],
      ].map(([p, q]) => this._ground(p, q)),
      turn: this.turns,
      speed: this.speed ?? 0,
      brake: s.brake,
      gas: s.gas,
      rpm: Math.max(s.rpm, this.warm ?? 0),
      gear: 1,
      load: this.warm ? Math.max(0, this.warm - 0.14) : s.gas,
      shifted: this.shifted,
      skid: s.skid,
      ghost: !!(s.mode & MODE.GHOST) || !this.solid,
      s: this.where?.s ?? 0,
      lat: this.where?.lat ?? 0,
      air: !!(s.mode & MODE.AIR),
      wheels: [0, 0, 1, 1].map((k) => ({ slide: s.skid * (k ? 1 : 0.35), ground: verge ? 'verge' : 'road' })),
    };
  }
  /** Height of the road under one wheel, against the middle of the car. */
  _ground(along, across) {
    const { where, now: n, track } = this;
    if (!where) return 0;
    const rel = n.yaw - track.at(where.s).yaw,
      c = Math.cos(rel),
      s = Math.sin(rel);
    return clamp(
      track.height(where.s + along * c - across * s, where.lat + along * s + across * c) - (n.y - this.spec.tall),
      -0.12,
      0.12,
    );
  }
}
