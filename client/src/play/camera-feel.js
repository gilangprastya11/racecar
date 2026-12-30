// What makes the camera feel the car: it dives when you brake, leans in corners, drops when you land,
// is pushed to the side by a hit, and trembles in the wind and on rough ground. All of it comes on top of the race camera.
import { clamp, ease, smooth } from '../../../shared/maths.js';

/** Swings back to the middle like something on a spring. */
class Spring {
  constructor(stiff, damp) {
    Object.assign(this, { stiff, damp, at: 0, v: 0 });
  }
  step(dt) {
    for (let n = Math.ceil(dt / 0.008), k = 0; k < n; k++) {
      const h = dt / n;
      this.v += (-this.stiff * this.at - this.damp * this.v) * h;
      this.at += this.v * h;
    }
    return this.at;
  }
}

export class CameraFeel {
  constructor() {
    this.side = new Spring(150, 13); // metres
    this.down = new Spring(170, 15);
    this.roll = new Spring(110, 11); // radians
    this.nod = new Spring(140, 14);
    this.shake = 0;
    this.dive = this.lean = this.rough = 0;
    this.t = 0;
    this.air = 0;
    this.speed = null;
    this.yaw = null;
  }
  /** v: how hard, in metres a second. side: -1 left to 1 right, where the car was hit. */
  hit(v, side = 0) {
    const k = clamp(v / 12, 0, 1);
    this.shake = Math.min(1, this.shake + 0.25 + k * 0.75);
    this.side.v -= side * k * 3.4;
    this.roll.v += side * k * 0.9;
    this.nod.v += k * (1 - Math.abs(side)) * 0.8;
    this.down.v -= k * 1.2;
  }
  /** p: pose of the car. fast: 0 to 1, how near it is to its top speed. inside: the camera sits on the car. */
  update(dt, p, fast, inside = false) {
    if (dt <= 0) return;
    this.t += dt;
    const flat = Math.hypot(p.vx, p.vz) * Math.sign(p.speed || 1);
    let turned = this.yaw === null ? 0 : p.yaw - this.yaw;
    if (Math.abs(turned) > 1) turned = 0; // round the circle once, or put back on the road
    const push = this.speed === null ? 0 : clamp((flat - this.speed) / dt, -45, 25),
      side = clamp((turned / dt) * flat, -60, 60);
    this.speed = flat;
    this.yaw = p.yaw;
    this.dive = ease(this.dive, -push * 0.0011, 7, dt);
    this.lean = ease(this.lean, side * (inside ? 0.0004 : 0.0009), 5, dt);
    // a landing pushes the camera down, more after a long flight
    if (p.air) this.air += dt;
    else {
      if (this.air > 0.12) {
        this.down.v -= clamp(this.air * 3.6, 0.6, 3.2);
        this.nod.v += clamp(this.air, 0, 0.8) * 0.5;
        this.shake = Math.min(1, this.shake + this.air * 0.6);
      }
      this.air = 0;
    }
    const off = p.air ? 0 : p.wheels.filter((w) => w.ground !== 'road').length / 4;
    this.rough = ease(this.rough, off * Math.min(1, Math.abs(flat) / 22), 12, dt);
    this.shake = ease(this.shake, 0, 5, dt);
    this.wind = smooth(0.55, 1, fast);
    for (const s of [this.side, this.down, this.roll, this.nod]) s.step(dt);
  }
  /** Moves a camera that already stands where it belongs. */
  apply(camera) {
    const { t } = this,
      big = this.shake * 0.085,
      small = this.wind * 0.009 + this.rough * 0.024;
    const x = Math.sin(t * 47) * big + Math.sin(t * 83 + 1) * small,
      y = Math.sin(t * 61 + 2) * big + Math.sin(t * 97) * small;
    camera.translateX(this.side.at + x);
    camera.position.y += Math.max(-0.4, this.down.at) + y;
    camera.rotateX(-this.dive - this.nod.at + y * 0.1);
    camera.rotateZ(this.lean + this.roll.at + x * 0.12);
  }
}
