// Help for the driver: follows the bend a little, keeps off the barriers, and brakes when a corner comes too fast.
// The controls then say how quickly to move across the road, not how far to turn the wheels.
import { speeds } from '../bots.js';
import { clamp, lerp, smooth, turn, wrap } from '../maths.js';

const G = 9.81;
// power: share of the help in the steering. follow: how much of a bend it takes by itself. care: 0 never brakes for you.
export const HELP = {
  easy: { power: 1, follow: 0.85, care: 0.8, guard: 1 }, // small children can finish a lap
  normal: { power: 1, follow: 0.4, care: 1, guard: 0.2 }, // forgives, but somebody has to steer
  off: { power: 0, follow: 0, care: 0, guard: 0 },
};
const ACROSS = 7.5, // metres a second across the road with full steering
  SOON = 0.42; // seconds until the car points where you want

export class DriverHelp {
  constructor(car, level = 'normal') {
    this.car = car;
    this.set(level);
  }
  set(level) {
    this.how = HELP[level] ?? HELP.normal;
    this.car.calm = this.how.power > 0; // the gas alone does not start a slide
    this.safe = this.how.care ? speeds(this.car, this.car.track, this.how.care) : null;
  }
  /** Returns the input for the car. */
  read(input) {
    const { car, how } = this,
      v = car.speed;
    if (!how.power || v < 3) return input;
    const steer = lerp(input.steer, this._steer(input.steer, v), how.power * this._sure(input));
    return { ...input, steer, ...this._brake(input, v) };
  }
  /** Which way the car goes against the road. Left is positive. */
  _off() {
    const { car } = this;
    return turn(car.track.at(car.s).yaw, Math.atan2(car.vx, car.vz));
  }
  /** 0 when the driver slides on purpose or has turned round. */
  _sure(input) {
    return (1 - input.hand) * (1 - this.car.wild) * clamp((1 - Math.abs(this._off())) / 0.4, 0, 1);
  }
  _steer(want, v) {
    const { car, how } = this,
      { track, spec } = car,
      grip = G * spec.grip * track.arena.grip.road,
      off = this._off(),
      most = Math.min(0.5, ACROSS / v);
    let angle = want * most;
    // close to the edge you can not push further out, and earlier where the barrier follows at once
    const soon = car.lat + v * Math.sin(off) * 0.5,
      over = clamp((Math.abs(soon) - Math.min(track.half - 1.6, track.edge - 3)) / 2.4, 0, 1) * how.guard;
    if (over > 0) angle = lerp(angle, -Math.sign(soon) * most * 0.55, over);
    const a = track.at(car.s + v * 0.12),
      b = track.at(car.s + v * 0.12 + 6),
      bend = (turn(a.yaw, b.yaw) / 6) * how.follow;
    const need = clamp(bend + (angle - off) / (v * SOON), (-grip * 0.97) / (v * v), (grip * 0.97) / (v * v));
    const reach = Math.min(0.58, (spec.base * grip * 1.05) / Math.max(v, 5) ** 2 + 0.138);
    // a corner that leans inwards does part of the work, and the tyres only the rest
    const push = (need * v * v - G * Math.sin(a.bank)) / grip;
    return clamp((Math.atan(need * spec.base) * 1.12 + push * 0.075 + car.drift * 0.12) / reach, -1, 1);
  }
  _brake(input, v) {
    if (!this.how.care || input.hand) return null;
    const { car, safe } = this,
      n = car.track.count,
      at = wrap(Math.round((car.s + v * 0.15) / car.track.step), n),
      over = v - Math.min(safe[at], safe[car.i]);
    if (over < -1) return null;
    return {
      throttle: input.throttle * (1 - smooth(-1, 1, over)),
      brake: Math.max(input.brake, clamp((over - 0.5) * 0.3, 0, 1)),
    };
  }
}
