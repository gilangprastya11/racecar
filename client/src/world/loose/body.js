// A box that tumbles: a small rigid body that hits the ground with its corners and comes to rest.
import * as THREE from 'three';

const G = 9.81,
  BOUNCE = 0.28,
  RUB = 0.55,
  STEP = 1 / 90;
const r = new THREE.Vector3(),
  vel = new THREE.Vector3(),
  turn = new THREE.Vector3(),
  dq = new THREE.Quaternion();

export class Tumble {
  /** size: [wide, high, long] in metres. at: Vector3, the middle of the box. way: Quaternion. */
  constructor(size, at, way) {
    this.half = size.map((v) => v / 2);
    this.at = at;
    this.way = way;
    this.v = new THREE.Vector3();
    this.spin = new THREE.Vector3(); // radians a second, about the axes of the world
    const [w, h, l] = size;
    this.inertia = (w * w + h * h + l * l) / 18; // for one kilogram, about the same in every direction
    this.reach = Math.hypot(w, h, l) / 2;
    this.quiet = 0;
    this.asleep = true;
    this.rest = 0;
  }
  /** A push at a place, in metres a second. */
  push(x, y, z, at = null) {
    this.asleep = false;
    this.quiet = 0;
    this.v.x += x;
    this.v.y += y;
    this.v.z += z;
    if (!at) return;
    r.subVectors(at, this.at);
    this.spin.add(
      turn
        .set(x, y, z)
        .crossVectors(r, turn)
        .multiplyScalar(0.5 / this.inertia),
    );
    this.spin.clampLength(0, 16);
  }
  /** ground(x, z): height there. wall(at): may push the box back. */
  update(dt, ground, wall) {
    if (this.asleep) return;
    this.rest = Math.min(0.1, this.rest + dt);
    while (this.rest >= STEP && !this.asleep) {
      this.rest -= STEP;
      this._step(STEP, ground, wall);
    }
  }
  _step(dt, ground, wall) {
    const { at, v, spin, way, half } = this;
    v.y -= G * dt;
    v.multiplyScalar(1 - 0.12 * dt);
    spin.multiplyScalar(1 - 0.5 * dt);
    at.addScaledVector(v, dt);
    const s = spin.length();
    if (s > 1e-4) way.premultiply(dq.setFromAxisAngle(turn.copy(spin).divideScalar(s), s * dt)).normalize();
    wall?.(at, v);
    const floor = ground(at.x, at.z);
    let deep = 0,
      touching = 0;
    if (at.y - floor < this.reach)
      for (let i = 0; i < 8; i++) {
        r.set(i & 1 ? half[0] : -half[0], i & 2 ? half[1] : -half[1], i & 4 ? half[2] : -half[2]).applyQuaternion(way);
        const under = floor - (at.y + r.y);
        if (under <= 0) continue;
        touching++;
        deep = Math.max(deep, under);
        vel.crossVectors(spin, r).add(v);
        if (vel.y >= 0) continue;
        // straight up, and against the sliding
        const hit = (vel.y < -0.9 ? 1 + BOUNCE : 1) * -vel.y,
          up = hit / (1 + (r.x * r.x + r.z * r.z) / this.inertia);
        this._kick(0, up, 0);
        const flat = Math.hypot(vel.x, vel.z);
        if (flat > 1e-3) {
          const rub = Math.min(RUB * up, flat / (1 + (r.y * r.y) / this.inertia)) / flat;
          this._kick(-vel.x * rub, 0, -vel.z * rub);
        }
      }
    if (deep > 0) at.y += deep * 0.5;
    // lying still
    const slow = touching > 1 && v.lengthSq() < 0.12 && spin.lengthSq() < 0.35;
    this.quiet = slow ? this.quiet + dt : 0;
    if (touching) {
      spin.multiplyScalar(1 - 1.6 * dt);
      v.x *= 1 - 1.4 * dt;
      v.z *= 1 - 1.4 * dt;
    }
    if (this.quiet > 0.35) this.asleep = true;
  }
  /** At the corner r. */
  _kick(x, y, z) {
    this.v.x += x;
    this.v.y += y;
    this.v.z += z;
    turn.set(r.y * z - r.z * y, r.z * x - r.x * z, r.x * y - r.y * x);
    this.spin.addScaledVector(turn, 1 / this.inertia);
  }
}
