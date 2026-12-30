// The car you drive. It moves on your device at once, and the others are told about it.
import { MODE, pack, unpack } from '../../../shared/car-state.js';
import { CARS } from '../../../shared/cars.js';
import { Bot } from '../../../shared/bots.js';
import { clamp, ease, lerp, turn } from '../../../shared/maths.js';
import { CarBody, REST, STEP } from '../../../shared/physics/car.js';
import { DriverHelp } from '../../../shared/physics/driver-help.js';
import { touch } from '../../../shared/physics/contact.js';

const GHOST = 2.4; // seconds others can drive through you after you were put back on the road

export class OwnCar {
  /** entry: from race.cars. help: 'easy', 'normal' or 'off'. brakes: whether the car brakes for corners by itself. */
  constructor(entry, track, help, brakes) {
    this.id = entry.id;
    this.track = track;
    this.spec = CARS[entry.car];
    this.body = new CarBody(this.spec, track);
    this.help = new DriverHelp(this.body, help, brakes);
    this.input = { ...REST };
    this.rest = 0;
    this.ghost = 0;
    this.slow = 0; // how long you have been stuck
    this.wrong = 0; // how long you have been going the wrong way
    this.bump = 0; // strength of the last hit, for sound, sparks and camera
    this.bumpAt = null;
    this.bumpOn = 'wall'; // or 'car'
    this.bumpSide = 0; // -1 left to 1 right
    this.pilot = null; // drives for you after the finish
    this.last = {};
    const s = unpack(entry.state);
    if (entry.lap > 0 || Math.hypot(s.vx, s.vz) > 1)
      this.body.put({ x: s.x, z: s.z, yaw: s.yaw }, Math.hypot(s.vx, s.vz)); // back after a break
    else this.body.put(track.gridSlot(entry.slot));
    this._keep();
  }
  _keep() {
    const { x, y, z, yaw, pitch, roll, steer } = this.body;
    this.last = { x, y, z, yaw, pitch, roll, steer, drop: this._drops(), turn: this.body.wheels.map((w) => w.turn) };
  }
  /** After it was put somewhere else: no gliding from the old place. */
  settle() {
    this.bump = 0;
    this._keep();
  }
  _drops() {
    const b = this.body;
    return b.wheels.map((w) => clamp(w.along * b.pitch + w.across * b.roll + w.squash - 0.075, -0.09, 0.12));
  }
  /** Somebody else drives from now on. */
  relax() {
    this.body.calm = false;
    this.pilot ??= new Bot(this.body, 'medium', 3);
  }
  /** Back in the middle of the road, rolling. */
  reset() {
    const s = this.body.s;
    this.body.put({ ...this.track.place(s, 0), s, lat: 0 }, 11);
    this.ghost = GHOST;
    this.slow = this.wrong = 0;
    this._keep();
  }

  /** input: from the controls. held: before the green light. others: [{ x, y, z, yaw, vx, vz, spec, solid }]. */
  update(dt, input, held, others) {
    const b = this.body;
    this.rest = Math.min(0.12, this.rest + dt);
    this.bump = 0;
    if (this.pilot) {
      this.pilot.drive(others, dt);
      input = { ...this.pilot.input, throttle: this.pilot.input.throttle * 0.7 };
    }
    this.input = input;
    b.tow = ease(b.tow, held ? 0 : this._tow(others), 3, dt);
    while (this.rest >= STEP) {
      this._keep();
      b.step(this.pilot || held ? input : this.help.read(input), held);
      if (b.hit > this.bump)
        this._bumped(
          'wall',
          b.hit,
          b.x + Math.cos(b.yaw) * Math.sign(b.lat) * 0.95,
          b.z - Math.sin(b.yaw) * Math.sign(b.lat) * 0.95,
        );
      if (this.ghost <= 0 && !held)
        for (const o of others) {
          if (!o.solid) continue;
          const hard = touch(b, o);
          if (hard > this.bump) this._bumped('car', hard, (b.x + o.x) / 2, (b.z + o.z) / 2);
        }
      this.rest -= STEP;
    }
    if (!held) this._watch(dt, input);
    this.ghost = Math.max(0, this.ghost - dt);
  }
  _bumped(on, v, x, z) {
    const b = this.body;
    this.bump = v;
    this.bumpOn = on;
    this.bumpSide = clamp((z - b.z) * Math.sin(b.yaw) - (x - b.x) * Math.cos(b.yaw), -1, 1);
    this.bumpAt = { x, y: b.y - this.spec.tall * 0.3, z };
  }
  /** Behind another car there is less wind. */
  _tow(others) {
    const b = this.body,
      sin = Math.sin(b.yaw),
      cos = Math.cos(b.yaw);
    let best = 0;
    if (b.speed > 25)
      for (const o of others) {
        const dx = o.x - b.x,
          dz = o.z - b.z,
          ahead = dx * sin + dz * cos,
          aside = Math.abs(dx * cos - dz * sin);
        if (ahead > 4 && ahead < 38 && aside < 1.9) best = Math.max(best, 1 - ahead / 44);
      }
    return best;
  }
  /** Nobody should have to sit in a wall: after two seconds without moving, the car goes back on the road. */
  _watch(dt, input) {
    const b = this.body,
      trying = input.throttle > 0.3 || input.brake > 0.3,
      way = Math.cos(b.yaw - this.track.at(b.s).yaw);
    const speed = Math.hypot(b.vx, b.vz);
    this.slow = trying && speed < 1.6 ? this.slow + dt : 0;
    this.wrong = way < -0.25 && speed > 3 ? this.wrong + dt : Math.max(0, this.wrong - dt * 3);
    const lost = Math.abs(b.lat) > this.track.edge + 3 || !Number.isFinite(b.x);
    if (this.slow > 1.8 || lost) this.reset();
  }
  get parked() {
    return Math.hypot(this.body.vx, this.body.vz) < 2.5;
  }
  /** For the network. */
  state() {
    const mode = (this.ghost > 0 || this.wrong > 1 ? MODE.GHOST : 0) | (this.pilot ? MODE.AUTO : 0);
    return pack(this.body, this.input, mode);
  }
  /** Between two steps, so that the picture moves evenly at any frame rate. */
  pose() {
    const t = this.rest / STEP,
      a = this.last,
      b = this.body,
      drop = this._drops();
    return {
      x: lerp(a.x, b.x, t),
      y: lerp(a.y, b.y, t),
      z: lerp(a.z, b.z, t),
      yaw: a.yaw + turn(a.yaw, b.yaw) * t,
      pitch: lerp(a.pitch, b.pitch, t),
      roll: lerp(a.roll, b.roll, t),
      steer: lerp(a.steer, b.steer, t),
      drop: drop.map((d, i) => lerp(a.drop[i], d, t)),
      turn: b.wheels.map((w, i) => lerp(a.turn[i], w.turn, t)),
      vx: b.vx,
      vz: b.vz,
      speed: b.speed,
      brake: b.braking,
      gas: this.input.throttle,
      rpm: b.engine.rpm / this.spec.redline,
      gear: b.engine.gear,
      load: b.engine.load,
      shifted: b.engine.shifted,
      skid: b.skid,
      boost: b.boost,
      ghost: this.ghost > 0,
      s: b.s,
      lat: b.lat,
      air: b.air > 0.05,
      wheels: b.wheels.map((w) => ({
        slide: b.air > 0 || w.load < w.rest * 0.15 ? 0 : clamp((w.slide - 1.1) / 2, 0, 1),
        ground: w.ground,
      })),
    };
  }
}
