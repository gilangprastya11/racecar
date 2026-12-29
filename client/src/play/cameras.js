// Cameras: behind the car, further back, on the bonnet, and one that flies round the car.
import * as THREE from 'three';
import { clamp, ease, lerp, smooth, turn } from '../../../shared/maths.js';

const VIEWS = {
  chase: { back: 5.9, up: 1.95, look: 1.0, ahead: 5, fov: 60 },
  far: { back: 8.6, up: 3.0, look: 1.1, ahead: 6, fov: 58 },
  bonnet: { back: -0.35, up: 1.12, look: 1.0, ahead: 12, fov: 68, fixed: true },
};
export const CAMERAS = Object.keys(VIEWS);

export class ChaseCamera {
  constructor(camera, track, { calm = false } = {}) {
    this.camera = camera;
    this.track = track;
    this.calm = calm; // for people who feel sick from motion
    this.view = 'chase';
    this.yaw = null;
    this.eye = new THREE.Vector3();
    this.goal = new THREE.Vector3();
    this.fov = 60;
    this.shake = 0;
    this.stretch = 0;
    this.push = 0;
    this.t = 0;
    this.i = -1;
  }
  next() {
    this.view = CAMERAS[(CAMERAS.indexOf(this.view) + 1) % CAMERAS.length];
    return this.view;
  }
  jump() {
    this.yaw = null;
  }
  hit(v) {
    if (!this.calm) this.shake = Math.min(1, this.shake + v * 0.07);
  }
  /** p: pose of the car. top: its top speed in metres a second. */
  update(dt, p, { behind = false, top = 90, size = 4.5, seat = null } = {}) {
    const v = VIEWS[this.view],
      fast = clamp(Math.abs(p.speed) / top, 0, 1);
    this.t += dt;
    // the camera looks where the car goes, not only where it points: you see into the corner while drifting
    const going = Math.hypot(p.vx, p.vz) > 6 && p.speed > 0 ? Math.atan2(p.vx, p.vz) : p.yaw;
    const want = v.fixed ? p.yaw : p.yaw + clamp(turn(p.yaw, going), -0.6, 0.6) * 0.55;
    if (this.yaw === null) {
      this.yaw = want;
      this.height = p.y;
    }
    this.yaw += turn(this.yaw, want) * (v.fixed ? 1 : 1 - Math.exp(-dt * (6.5 + fast * 3)));
    this.height = ease(this.height, p.y, v.fixed ? 60 : 14, dt);
    this.stretch = ease(
      this.stretch,
      v.fixed ? 0 : clamp(p.gas * 0.5 - p.brake * 0.8, -0.6, 0.5) * 0.7 + fast * 0.9,
      2.4,
      dt,
    );
    const flip = behind ? -1 : 1,
      sin = Math.sin(this.yaw) * flip,
      cos = Math.cos(this.yaw) * flip,
      back = behind && v.fixed ? 5.5 : v.fixed ? -seat.ahead : v.back + (size - 4.5) * 0.5 + this.stretch;
    const up = v.fixed && !behind ? seat.up : v.fixed ? 1.95 : v.up;
    this.eye.set(
      p.x - sin * back,
      this.height + up - 0.45 + (v.fixed && !behind ? Math.sin(p.pitch) * seat.ahead : 0),
      p.z - cos * back,
    );
    if (!v.fixed || behind) this._stayInside();
    this.goal.set(
      p.x + sin * v.ahead,
      this.height + v.look - 0.45 + (v.fixed ? Math.tan(p.pitch) * v.ahead : 0),
      p.z + cos * v.ahead,
    );
    this.shake = ease(this.shake, 0, 5, dt);
    const rumble = this.calm
      ? 0
      : smooth(0.55, 1, fast) * 0.012 +
        this.shake * 0.11 +
        (p.wheels.some((w) => w.ground !== 'road') ? 0.02 * Math.min(1, fast * 3) : 0);
    this.eye.x += Math.sin(this.t * 47) * rumble;
    this.eye.y += Math.sin(this.t * 61 + 2) * rumble;
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.goal);
    if (v.fixed) this.camera.rotateZ(-p.roll * 0.5);
    // a boost pad opens the view for a moment
    this.push = p.boost ? 1 : ease(this.push, 0, 1.6, dt);
    this.fov = ease(this.fov, v.fov + (this.calm ? 4 : 17) * fast ** 1.4 + (this.calm ? 2 : 11) * this.push, 3, dt);
    this._lens(this.fov);
  }
  /** Never inside a wall or the ground. */
  _stayInside() {
    const at = this.track.locate(this.eye.x, this.eye.z, this.i, this.eye.y - 2),
      most = this.track.edge - 0.35;
    this.i = Math.abs(at.lat) > 40 ? -1 : at.i;
    let lat = at.lat;
    if (Math.abs(lat) > most && Math.abs(lat) < 40) {
      lat = Math.sign(lat) * most;
      const q = this.track.place(at.s, lat);
      this.eye.x = q.x;
      this.eye.z = q.z;
    }
    this.eye.y = Math.max(this.eye.y, this.track.height(at.s, clamp(lat, -most, most)) + 0.7);
  }
  /** Phones held upright see enough of the road too. */
  _lens(fov) {
    const c = this.camera,
      wide = clamp(1.35 / c.aspect, 1, 1.55);
    const f = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * wide) * 180) / Math.PI;
    if (Math.abs(c.fov - f) > 0.01) {
      c.fov = Math.min(100, f);
      c.updateProjectionMatrix();
    }
  }
  /** Round the car: before the start and after the finish. part: 0 to 1 blends into the chase camera. */
  orbit(dt, p, angle, { far = 6.4, up = 1.5, part = 0 } = {}) {
    this.t += dt;
    const a = p.yaw + angle,
      eye = new THREE.Vector3(p.x + Math.sin(a) * far, p.y + up - 0.45, p.z + Math.cos(a) * far),
      goal = new THREE.Vector3(p.x, p.y + 0.2, p.z);
    this.eye.copy(eye);
    this._stayInside();
    eye.copy(this.eye);
    if (part > 0) {
      const v = VIEWS.chase,
        k = smooth(0, 1, part);
      const e2 = new THREE.Vector3(p.x - Math.sin(p.yaw) * v.back, p.y + v.up - 0.45, p.z - Math.cos(p.yaw) * v.back),
        g2 = new THREE.Vector3(p.x + Math.sin(p.yaw) * v.ahead, p.y + v.look - 0.45, p.z + Math.cos(p.yaw) * v.ahead);
      eye.lerp(e2, k);
      goal.lerp(g2, k);
      this.yaw = p.yaw;
      this.height = p.y;
    }
    this.camera.position.copy(eye);
    this.camera.lookAt(goal);
    this.fov = lerp(48, 60, part);
    this._lens(this.fov);
  }
}
