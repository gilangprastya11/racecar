// A car on the road: four tyres, springs, engine, brakes and some help for the driver.
// x, y, z: where its centre of mass is above the ground. yaw: which way it points. spin: how fast it turns (left is positive).
import { clamp, ease, smooth, turn } from '../maths.js';
import { Engine } from './engine.js';
import { BOOST } from '../track.js';
import { Drift } from './drift.js';
import { TYRE, roll } from './tyres.js';
import { walls } from './walls.js';

export const STEP = 1 / 120; // one call of step()
const PARTS = 2,
  G = 9.81,
  AIR = 0.6; // half the density of air
export const REST = { steer: 0, throttle: 0, brake: 0, hand: 0 };

export class CarBody {
  constructor(spec, track) {
    this.spec = spec;
    this.track = track;
    this.calm = false; // set by the driving help
    this.engine = new Engine(spec);
    this.slide = new Drift(this);
    const { base, front, track: wide, mass, size } = spec;
    this.inertia = (mass * (size[2] ** 2 + size[0] ** 2)) / 13;
    this.pitchInertia = (mass * size[2] ** 2) / 14;
    this.rollInertia = (mass * size[0] ** 2) / 9;
    const a = base * (1 - front),
      b = -base * front,
      h = wide / 2;
    // front left, front right, rear left, rear right
    this.wheels = [
      [a, h],
      [a, -h],
      [b, h],
      [b, -h],
    ].map(([along, across], i) => {
      const load = (mass * G * (i < 2 ? front : 1 - front)) / 2;
      const spring = load / 0.075; // sinks 7.5 cm under its own weight
      return {
        along,
        across,
        rest: load,
        spring,
        damp: 2 * 0.42 * Math.sqrt((spring * load) / G),
        spin: 0,
        squash: 0,
        load,
        slide: 0,
        turn: 0,
        ground: 'road',
      };
    });
    this.put(track.gridSlot(0));
  }

  /** Puts the car somewhere on the road. */
  put({ x, y = null, z, yaw, s, lat }, speed = 0) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    const at = s === undefined ? this.track.locate(x, z, -1, y) : { s, lat, i: Math.floor(s / this.track.step) };
    this.s = at.s;
    this.lat = at.lat;
    this.i = at.i % this.track.count;
    this.y = this.track.height(this.s, this.lat) + this.spec.tall;
    const p = this.track.at(this.s);
    this.vx = Math.sin(yaw) * speed;
    this.vz = Math.cos(yaw) * speed;
    this.vy = p.grade * speed;
    this.spin = 0;
    this.pitch = Math.atan(p.grade);
    this.roll = -Math.tan(p.bank);
    this.pitchRate = 0;
    this.rollRate = 0;
    this.steer = 0;
    this.speed = speed;
    this.drift = 0;
    this.wild = 0; // 0 the tyres hold, 1 a drift
    this.slide.stop();
    this.hit = 0;
    this.air = 0;
    this.boost = false;
    this.braking = 0;
    this.tow = 0;
    this.pushX = 0;
    this.pushZ = 0;
    this.engine.settle(speed);
    for (const w of this.wheels) {
      w.spin = speed / this.spec.radius;
      w.squash = 0.075;
      w.slide = 0;
    }
  }

  /** Moves on by STEP seconds. held: the car waits for the start. */
  step(raw, held = false) {
    const ok = (v, a, b) => (Number.isFinite(v) ? clamp(v, a, b) : 0);
    const input = {
      steer: ok(raw.steer, -1, 1),
      throttle: ok(raw.throttle, 0, 1),
      brake: ok(raw.brake, 0, 1),
      hand: ok(raw.hand, 0, 1),
      key: ok(raw.key ?? raw.steer, -1, 1), // what the driver holds, before any help
      path: Number.isFinite(raw.path) ? clamp(raw.path, -0.2, 0.2) : null, // the bend to follow in a drift, from the driving help
    };
    this.hit = 0;
    for (let k = 0; k < PARTS; k++) this._part(input, held, STEP / PARTS);
  }

  _part(input, held, dt) {
    const { spec, track, wheels } = this,
      { mass, radius, tall } = spec;
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw);
    const u = this.vx * sin + this.vz * cos, // forwards
      v = this.vx * cos - this.vz * sin; // to the left
    this.speed = u;
    const quick = Math.abs(u) + Math.abs(v);
    this.drift = quick > 4 ? Math.atan2(v, Math.abs(u)) : 0;

    this.wild = this.slide.update(input, Math.hypot(u, v), dt);
    this._steer(input, u, dt);
    // holding the brake when standing still drives backwards
    const back = input.brake > 0.1 && input.throttle < 0.1 && u < 1.2 && !held;
    const gas = held ? 0 : input.throttle * this._room(u),
      stop = held ? 1 : back ? 0 : input.brake;
    this.braking = back ? 0 : input.brake;
    const rear = (wheels[2].spin + wheels[3].spin) / 2,
      nose = (wheels[0].spin + wheels[1].spin) / 2;
    const driven = rear * spec.drive + nose * (1 - spec.drive);
    let force = this.engine.step(driven, held ? input.throttle : gas, dt);
    if (held) force = 0;
    if (back) force = -mass * 3.4 * radius * clamp(1 + u / 11, 0, 1);

    const road = track.at(this.s),
      rel = this.yaw - road.yaw,
      rs = Math.sin(rel),
      rc = Math.cos(rel);
    let fu = 0,
      fv = 0,
      lift = 0,
      twist = 0,
      nod = 0,
      lean = 0,
      flying = 0;
    const grounds = [];
    for (let i = 0; i < 4; i++) {
      const w = wheels[i],
        s = this.s + w.along * rc - w.across * rs,
        lat = this.lat + w.along * rs + w.across * rc;
      const ground = track.height(s, lat);
      grounds.push(ground);
      w.ground = track.ground(s, lat);
      // spring
      const corner = this.y + w.along * this.pitch + w.across * this.roll,
        squash = clamp(0.075 - (corner - ground - tall), -0.1, 0.2),
        rate = (squash - w.squash) / dt;
      w.squash = squash;
      const load = squash <= -0.02 ? 0 : clamp(w.spring * squash + w.damp * clamp(rate, -3, 3), 0, w.rest * 5);
      w.load = load;
      if (load <= 0) flying++;
      lift += load;
      nod += load * w.along;
      lean += load * w.across;
      // tyre
      const a = i < 2 ? this.steer : 0,
        ca = Math.cos(a),
        sa = Math.sin(a),
        lu = u - this.spin * w.across,
        lv = v + this.spin * w.along;
      const grip = this._grip(w, load, input, i),
        side = Math.min(1, Math.abs(w.slip ?? 0));
      const left = Math.sqrt(1 - Math.min(0.75, side * side * 0.75)),
        hold = load * grip * radius;
      let drive = (force * (i < 2 ? 1 - spec.drive : spec.drive)) / 2;
      const tail = Math.min(1, Math.abs(this.drift) * 5); // 1 when the tail is well out
      const loose = i > 1 ? 0.94 - 0.5 * tail * (1 - this.wild) + spec.slide * 0.34 * tail * this.wild : 0.9;
      drive = clamp(drive, -hold * left, hold * left * loose);
      const other = wheels[i ^ 1];
      drive += (other.spin - w.spin) * (i < 2 ? 8 : 40); // the two wheels of an axle help each other
      let brake = stop * mass * G * radius * (i < 2 ? 0.92 : 0.58);
      brake = Math.min(brake, hold * left * 0.97);
      const ahead = lu * ca + lv * sa,
        free = this._abs(w, ahead);
      brake *= free;
      if (drive < 0 && ahead > 0 && stop) drive *= free; // the engine must not lock the wheels either
      if (i > 1) brake = Math.max(brake, load * Math.min(grip, 1) * radius * 1.6 * this.slide.pull); // the lever is no stronger on a road with more grip
      const f = roll(
        w,
        { load, grip, radius, inertia: 1.7, along: ahead, across: lv * ca - lu * sa, drive, brake },
        dt,
      );
      w.slip = (lv * ca - lu * sa) / Math.max(Math.abs(lu), 3) / TYRE.PEAK_ANGLE;
      w.slide = f.slide;
      w.turn += w.spin * dt;
      const bu = f.fx * ca - f.fy * sa,
        bv = f.fx * sa + f.fy * ca;
      fu += bu;
      fv += bv;
      twist += w.along * bv - w.across * bu;
    }
    // slopes pull the car down
    const up = (grounds[0] + grounds[1] - grounds[2] - grounds[3]) / 2 / spec.base,
      tilt = (grounds[0] + grounds[2] - grounds[1] - grounds[3]) / 2 / spec.track;
    // with more grip than a real tyre has, the body must not tip over
    const arm = tall / Math.max(1, track.arena.grip.road);
    nod += fu * arm;
    lean += fv * arm;
    fu -= lift * up;
    fv -= lift * tilt;
    const f = this.slide.apply(input, u, v, lift, { fu, fv, twist: twist + this._help(input, u, v, lift) });
    ({ fu, fv } = f);
    const fast = Math.hypot(u, v),
      drag = AIR * spec.drag * fast * (1 - 0.35 * this.tow);
    fu -= u * drag + Math.sign(u) * Math.min(Math.abs(u) * 40, mass * 0.12);
    fv -= v * drag;
    const down = AIR * spec.wing * u * u;
    const ground = wheels.reduce((sum, w) => sum + (w.ground === 'verge' ? 0.25 : 0), 0);
    fu -= Math.sign(u) * Math.min(Math.abs(u) * 200, ground * mass * track.arena.drag); // sand, grass and snow slow you down

    this.boost = u > 1 && !held && !this.air && this._room(u / 1.12) > 0 && track.boost(this.s, this.lat);
    if (this.boost) fu += mass * BOOST.push;

    this.vx += ((fu * sin + fv * cos) / mass) * dt;
    this.vz += ((fu * cos - fv * sin) / mass) * dt;
    this.vy += ((lift - down) / mass - G) * dt;
    this.spin += (f.twist / this.inertia) * dt;
    this.pitchRate += (nod / this.pitchInertia - this.pitchRate * 3) * dt;
    this.rollRate += (lean / this.rollInertia - this.rollRate * 3) * dt;
    this.pitch = clamp(this.pitch + this.pitchRate * dt, -0.5, 0.5);
    this.roll = clamp(this.roll + this.rollRate * dt, -0.4, 0.4);
    this.accel = fu / mass;
    this.side = fv / mass;
    this.air = flying === 4 ? this.air + dt : 0;

    if (held) {
      this.vx = this.vz = this.spin = 0;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.y += this.vy * dt;
    this.yaw = turn(0, this.yaw + this.spin * dt);
    const at = track.locate(this.x, this.z, this.i);
    this.s = at.s;
    this.lat = at.lat;
    this.i = at.i;
    this.hit = Math.max(this.hit, walls(this, dt));
    const floor = track.height(this.s, this.lat) + tall - 0.12;
    if (this.y < floor) {
      this.y = floor;
      this.vy = Math.max(this.vy, 0);
    }
  }

  /** Toy cars have a top speed that suits their track, so that the speed stays level: 1 is all of the gas, 0 none. */
  _room(u) {
    const { top } = this.track.arena;
    return top ? clamp(((top / 3.6) * (this.spec.top / 332) ** 0.3 - u) / 2, 0, 1) : 1;
  }
  /** The wheels turn less at speed, and point themselves into a slide a little. */
  _steer(input, u, dt) {
    const { spec } = this,
      v = Math.max(Math.abs(u), 5),
      grip = spec.grip * this.track.arena.grip.road;
    const bend = (spec.base * grip * G * 1.05) / (v * v),
      most = Math.min(0.58, bend + TYRE.PEAK_ANGLE * 0.95);
    const slide = clamp(this.drift - Math.sign(this.drift) * 0.03, -0.75, 0.75),
      into = Math.abs(this.drift) > 0.03 && u > 5 ? slide * (0.82 - 0.12 * spec.slide) : 0;
    const want = clamp(input.steer * most + into, -0.68, 0.68),
      rate = 13;
    this.steer = ease(this.steer, want, rate, dt);
  }

  /** Lets the brake go when a wheel turns too slowly for the speed: 1 is full brakes, 0 is none. A locked wheel cannot steer. */
  _abs(w, ahead) {
    const lock = (ahead - w.spin * this.spec.radius) / Math.max(Math.abs(ahead), 3) / TYRE.PEAK_SLIP;
    return Math.abs(ahead) < 2 ? 1 : clamp((1.25 - lock) / 0.5, 0, 1);
  }

  _grip(w, load, input, i) {
    const { spec, track } = this,
      g = track.arena.grip;
    let grip = spec.grip * (w.ground === 'verge' ? g.verge : w.ground === 'kerb' ? g.road * 0.93 : g.road);
    grip *= clamp(1.06 - 0.06 * (load / w.rest), 0.8, 1.06); // twice the weight does not give twice the grip
    if (i > 1) {
      grip *= 1.04 - 0.05 * spec.slide;
      grip *= 1 - 0.22 * this.slide.pull * Math.min(1, 1 / track.arena.grip.road);
    }
    return grip;
  }

  /** Keeps a slide from becoming a spin, and calms the car when nobody asks for a slide. */
  _help(input, u, v, lift) {
    if (u < 4 || lift <= 0) return -this.spin * this.inertia * 0.6;
    const { spec } = this,
      grip = spec.grip * this.track.arena.grip.road;
    const most = (grip * G) / Math.max(u, 8),
      over = Math.abs(this.spin) - most * (input.hand ? 2.2 : 1.25);
    let help = 0;
    if (over > 0) help -= Math.sign(this.spin) * over * 7;
    const wide = Math.abs(this.drift) - 0.07 - (0.25 + 0.3 * spec.slide + (input.hand ? 0.25 : 0)) * this.wild;
    if (wide > 0) help += Math.sign(this.drift) * wide * (14 + 12 * this.wild) - this.spin * 2.5; // turns the nose back to where it goes
    const calm = input.hand || input.throttle > 0.8 ? 0.35 : 1.5;
    help -= this.spin * calm * (1 - Math.min(1, Math.abs(input.steer) * 1.4));
    return help * this.inertia;
  }

  /** The tyres' slide as one number from 0 to 1, for smoke and sound. */
  get skid() {
    if (this.air > 0) return 0;
    let most = 0;
    for (const w of this.wheels) if (w.load > w.rest * 0.2) most = Math.max(most, clamp((w.slide - 1.25) / 2, 0, 1));
    return most * clamp(Math.hypot(this.vx, this.vz) / 6, 0, 1);
  }
}
