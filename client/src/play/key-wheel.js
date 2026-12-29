// Keys are either pressed or not. This turns the wheel for them, at a speed a car can follow.
import { clamp } from '../../../shared/maths.js';

export class KeyWheel {
  constructor() {
    this.at = 0; // -1 right, 1 left
  }
  /** want: -1, 0 or 1. speed: metres a second. */
  turn(want, speed, dt) {
    const rate = want === 0 || want * this.at < 0 ? 6.5 : 4.2 - clamp(speed / 45, 0, 1) * 1.7;
    this.at += clamp(want - this.at, -rate * dt, rate * dt);
    return this.at;
  }
}
