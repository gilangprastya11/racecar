// Help for the driver: follows the bend a little and keeps off the barriers. Braking for corners is a setting of its own.
// The controls then say how quickly to move across the road, not how far to turn the wheels.
import { speeds } from '../bots.js';
import { clamp, lerp, smooth, turn, wrap } from '../maths.js';

const G = 9.81;
// power: share of the help in the steering. follow: how much of a bend it takes by itself.
// soft: how quickly the car may straighten when you let go, in radians a second.
// care: how close to the limit it takes corners when it brakes for you. always: it does that whatever the setting says.
export const HELP = {
  easy: { power: 1, follow: 0.85, care: 0.8, always: true, guard: 1, soft: 9 }, // small children can finish a lap
  normal: { power: 1, follow: 0.4, care: 1.05, guard: 0.2, soft: 0.14 }, // forgives, but somebody has to steer
  off: { power: 0.7, follow: 0.2, care: 1.05, guard: 0, soft: 9 }, // little help; with none at all, keys are too coarse for these speeds
};
const ACROSS = 7.5, // metres a second across the road with full steering
  CALM = 0.15, // how strongly the wheels stop a turn that nobody asked for
  SOON = 0.42; // seconds until the car points where you want

export class DriverHelp {
  /** brakes: whether it also brakes for corners. */
  constructor(car, level = 'normal', brakes = false) {
    this.car = car;
    this.braking = 0; // how much of the pedals it takes over now, 0 to 1
    this.set(level, brakes);
  }
  set(level, brakes = false) {
    this.how = HELP[level] ?? HELP.normal;
    this.car.calm = true; // the gas alone does not start a slide
    this.safe = brakes || this.how.always ? speeds(this.car, this.car.track, this.how.care) : null;
  }
  /** Returns the input for the car. */
  read(input) {
    const { car, how } = this,
      v = car.speed;
    this.braking = 0;
    if (v < 3) return input;
    const need = this._need(input.steer, v),
      steer = lerp(input.steer, this._steer(need, v), how.power * this._sure());
    return { ...input, steer, key: input.steer, path: need, ...this._brake(input, v) };
  }
  /** Which way the car goes against the road. Left is positive. */
  _off() {
    const { car } = this;
    return turn(car.track.at(car.s).yaw, Math.atan2(car.vx, car.vz));
  }
  /** 0 when the car has turned round. */
  _sure() {
    return clamp((1 - Math.abs(this._off())) / 0.4, 0, 1);
  }
  /** The bend the car should follow now. In a drift it follows the road by itself, and the keys move it across more gently. */
  _need(want, v) {
    const { car, how } = this,
      { track, spec, wild } = car,
      grip = G * spec.grip * track.arena.grip.road,
      off = this._off(),
      most = Math.min(0.5, (ACROSS * (1 - 0.5 * wild)) / v);
    let angle = want * most;
    // close to the edge you can not push further out, and earlier where the barrier follows at once
    const soon = car.lat + v * Math.sin(off) * 0.5,
      over =
        clamp((Math.abs(soon) - Math.min(track.half - 1.6, track.edge - 3)) / 2.4, 0, 1) * lerp(how.guard, 1, wild);
    if (over > 0) angle = lerp(angle, -Math.sign(soon) * most * 0.55, over);
    const a = track.at(car.s + v * 0.12),
      b = track.at(car.s + v * 0.12 + 6),
      bend = (turn(a.yaw, b.yaw) / 6) * lerp(how.follow, 1, wild);
    // it turns quickly to the side of the key that is down; when you let go it does not snap back
    const fast = (side) => lerp(how.soft, 2, wild) + clamp(want * side * 3, 0, 1) * 9;
    return clamp(
      bend + clamp((angle - off) / SOON, -fast(-1), fast(1)) / v,
      (-grip * 0.97) / (v * v),
      (grip * 0.97) / (v * v),
    );
  }
  /** How far to turn the wheels for that bend. */
  _steer(need, v) {
    const { car } = this,
      { track, spec } = car,
      grip = G * spec.grip * track.arena.grip.road,
      a = track.at(car.s + v * 0.12);
    const reach = Math.min(0.58, (spec.base * grip * 1.05) / Math.max(v, 5) ** 2 + 0.138);
    // a corner that leans inwards does part of the work, and the tyres only the rest
    const push = (need * v * v - G * Math.sin(a.bank)) / grip;
    return clamp(
      (Math.atan(need * spec.base) * 1.12 + push * 0.075 + car.drift * 0.12 + (need * v - car.spin) * CALM) / reach,
      -1,
      1,
    );
  }
  _brake(input, v) {
    if (!this.safe || input.hand) return null;
    const { car, safe } = this,
      n = car.track.count,
      at = wrap(Math.round((car.s + v * 0.15) / car.track.step), n),
      over = v - Math.min(safe[at], safe[car.i]);
    if (over < -1) return null;
    const less = smooth(-1, 1, over);
    this.braking = less * input.throttle;
    return {
      throttle: input.throttle * (1 - less),
      brake: Math.max(input.brake, clamp((over - 0.5) * 0.3, 0, 1)),
    };
  }
}
