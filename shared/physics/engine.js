// Engine and gearbox. The gearbox changes gear by itself.
import { clamp, ease } from '../maths.js';

export class Engine {
  constructor(car) {
    this.car = car;
    this.gear = 1;
    this.rpm = 1000;
    this.shift = 0; // seconds left of the gear change
    this.load = 0; // how hard it works, for the sound
    this.shifted = 0; // counts gear changes, for sound and flames
    const { gears, first, top, redline, radius } = car,
      spin = (redline * Math.PI) / 30;
    this.ends = Array.from({ length: gears }, (_, i) =>
      gears === 1 ? top / 3.6 : (first / 3.6) * (top / first) ** (i / (gears - 1)),
    );
    this.ratios = this.ends.map((v) => spin / (v / radius));
  }
  /** Turning force at a share x of the highest revs. */
  torque(x) {
    const { torque, power, redline, electric } = this.car;
    if (electric) return Math.min(torque, (power * 1000) / Math.max(1, (x * redline * Math.PI) / 30) / 0.92);
    const shape = x < 0.35 ? 0.74 + 0.26 * (x / 0.35) : x < 0.78 ? 1 : 1 - 1.15 * (x - 0.78);
    return torque * shape;
  }
  /** wheels: how fast the driven wheels turn. Returns the turning force at the wheels, all together. */
  step(wheels, throttle, dt) {
    const { redline, electric, gears, radius } = this.car,
      ratio = this.ratios[this.gear - 1];
    const turns = (Math.max(0, wheels) * ratio * 30) / Math.PI;
    if (this.shift > 0) this.shift -= dt;
    else if (gears > 1) {
      const v = wheels * radius;
      if (turns > redline * 0.965 && this.gear < gears && throttle > 0.1) this._change(1);
      else if (this.gear > 1 && v < this.ends[this.gear - 2] * (throttle > 0.6 ? 0.74 : 0.56)) this._change(-1);
    }
    // pulling away, the clutch slips so the engine already spins fast
    const launch = electric ? 0 : 950 + throttle * redline * 0.42;
    const want = this.shift > 0 && throttle > 0.1 ? turns * 0.93 : Math.max(turns, this.gear === 1 ? launch : 950);
    this.rpm = ease(this.rpm, Math.min(want, redline * 1.02), 26, dt);
    this.load = ease(this.load, this.shift > 0 ? 0 : throttle, 18, dt);
    if (turns > redline * 1.02 || this.shift > 0) return 0;
    const drag = electric ? 0.1 : 0.13; // engine braking
    const share = clamp(Math.max(turns, launch) / redline, 0, 1);
    return (
      ratio * (throttle * this.torque(share) * 0.92 - (1 - throttle) * drag * this.car.torque * clamp(wheels / 8, 0, 1))
    );
  }
  _change(d) {
    this.gear += d;
    this.shift = d > 0 ? 0.09 : 0.07;
    this.shifted++;
  }
  /** Speed at the wheels when the car is put somewhere. */
  settle(v) {
    this.gear = 1;
    while (this.gear < this.ends.length && v > this.ends[this.gear - 1] * 0.8) this.gear++;
    this.shift = 0;
  }
}
