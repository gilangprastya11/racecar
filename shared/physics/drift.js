// Drifting. The handbrake with some steering starts it, and the gas keeps it going round the bend.
// The steering says how far the tail hangs out, not how fast the car whips round, so it stays easy to hold.
// The angle comes and goes smoothly, and it is the same on every road, however much its tyres grip.
import { clamp, ease, smooth } from '../maths.js';

const G = 9.81,
  ANGLE = 0.36, // radians the tail hangs out in a calm car, with full steering
  WILDER = 0.16, // more for the wildest car
  OUT = 1.15, // radians a second at most, when the tail steps out
  BACK = 1.5, // and when the car straightens
  SCRUB = 0.1, // speed lost to the sliding tyres, in g
  PULL = 0.2, // and more while the handbrake is pulled
  REST = 0.35, // seconds without steering until it ends
  START = 0.7; // how far the lever must be up, so that a short touch does nothing

export class Drift {
  constructor(car) {
    this.car = car;
    this.stop();
  }
  stop() {
    this.side = 0; // the corner it goes round: 1 left, -1 right, 0 none
    this.pull = 0; // the handbrake, which builds up like a real lever
    this.much = 0; // 0 the tyres decide, 1 it is a drift
    this.on = false;
    this.rest = 0; // seconds without steering
  }
  /** Is the driver asking for it? speed: metres a second. */
  update(input, speed, dt) {
    const { car } = this,
      { key, throttle, hand } = input;
    this.pull = ease(this.pull, hand, hand > this.pull ? 9 : 14, dt);
    if (!this.side && this.pull > START && Math.abs(key) > 0.15 && car.speed > 6) this.side = Math.sign(key);
    // steering hard the other way with the handbrake swings the tail over
    if (this.on && this.pull > 0.3 && key * this.side < -0.5) this.side = -this.side;
    const into = key * this.side;
    // people tap the keys, so a drift outlives a short moment without steering
    this.rest = into > 0.2 || this.pull > 0.3 ? 0 : this.rest + dt;
    this.on = !!this.side && speed > 6 && into > -0.2 && this.rest < REST && (this.pull > 0.3 || throttle > 0.4);

    const rate = this.on || Math.abs(car.drift) < 0.06 ? 9 : 2;
    this.much = ease(this.much, this.on ? 1 : 0, rate, dt) * smooth(3, 7, speed);
    if (!this.on && this.much < 0.04) this.side = this.much = 0;
    return this.much;
  }
  /** The forces on the car while it drifts. f: { fu, fv, twist } from the tyres and the ground, forwards, to the left, and turning. */
  apply(input, u, v, lift, f) {
    const { car, much } = this,
      { mass } = car.spec,
      speed = Math.hypot(u, v);
    if (much < 0.01 || lift <= 0 || speed < 3) return f;
    const cu = u / speed,
      cv = v / speed;
    // where the car goes: round the bend, with the sideways push that takes
    const most = car.spec.grip * car.track.arena.grip.road * 0.9 * lift,
      bend = input.path ?? (input.steer * Math.min(0.55 * most, mass * 12)) / (mass * speed * speed),
      across = clamp(mass * bend * speed * speed, -most, most);
    // how much speed it loses: a real slide's worth, not all that these tyres could take
    const slow = mass * G * (SCRUB + PULL * this.pull + input.brake * 1.2),
      along = Math.max(f.fu * cu + f.fv * cv, -slow);
    // which way it points
    const size = (ANGLE + WILDER * car.spec.slide) * (1 - 0.3 * smooth(30, 70, speed)),
      into = clamp(input.key * this.side, -1, 1),
      want = this.on ? -this.side * size * (0.6 + 0.4 * into) * (0.8 + 0.2 * this.pull) : 0;
    const fast = Math.abs(want) > Math.abs(car.drift) ? OUT : BACK,
      rate = clamp((want - car.drift) * 3.5, -fast, fast),
      twist = (across / mass / speed - rate - car.spin) * 12 * car.inertia;
    const mix = (a, b) => a + (b - a) * much;
    return {
      fu: mix(f.fu, along * cu - across * cv),
      fv: mix(f.fv, along * cv + across * cu),
      twist: mix(f.twist, twist),
    };
  }
}
