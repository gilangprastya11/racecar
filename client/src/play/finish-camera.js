// The pictures after the finish: the camera swings round the car while it drives on,
// then waits beside the road until the car comes past, then follows from above, and so on.
import * as THREE from 'three';
import { clamp, ease, lerp, smooth, turn } from '../../../shared/maths.js';

const BEHIND = Math.PI;
// angle: 0 is in front of the car, half a turn is behind it. fov: how wide the lens is.
const ROUND = { kind: 'round', long: 6.4, swing: 3.4, angle: [BEHIND, 0.62], far: 5.4, up: 0.95, fov: 46 },
  POST = { kind: 'post', long: 5 },
  ABOVE = { kind: 'round', long: 6, angle: [2.75, 2.3], far: 9.5, up: 3.6, fov: 44 },
  LOW = { kind: 'round', long: 6, angle: [1.05, 0.5], far: 4.9, up: 0.62, fov: 44 },
  CALM = { ...ROUND, long: Infinity, swing: 6 };
const LINE = [ROUND, POST, ABOVE, LOW]; // after the last one it starts again at the second

export class FinishCamera {
  /** chase: the ChaseCamera of the race; it goes on for a moment after the line. calm: no cuts. */
  constructor(chase, track, calm) {
    this.chase = chase;
    this.track = track;
    this.calm = calm;
    this.n = -1;
    this.side = 1;
    this.eye = new THREE.Vector3();
    this.goal = new THREE.Vector3();
    this.frame = { x: 0, y: 0 }; // where in the picture the car is
  }
  /** Leaves room for the result. x, y: how far left and up the car goes, in parts of the picture. */
  makeRoom(x, y) {
    this.room = { x, y };
  }
  /** p: pose of the car. */
  update(dt, p) {
    this.t = (this.t ?? 0) + dt;
    if (!this.shot || this.t > this.shot.long || this._passed(p)) this._next(p);
    if (this.shot.kind === 'post') this._post(dt, p);
    else this._round(dt, p);
    const { camera } = this.chase;
    camera.position.copy(this.eye);
    camera.lookAt(this.goal);
    this._frame(dt, camera);
    this.chase._lens(this.fov);
  }
  _next(p) {
    this.t = 0;
    this.yaw = p.yaw;
    if (this.calm) this.shot = CALM;
    else {
      this.n = this.n + 1 < LINE.length ? this.n + 1 : 1;
      this.shot = LINE[this.n];
      if (this.shot.kind === 'post' && !this._findPost(p)) this.shot = LINE[++this.n];
    }
    if (this.n > 0) this.side = -this.side;
    else this._start(p);
  }
  /** The first picture begins exactly where the race camera is. */
  _start(p) {
    const { chase } = this;
    this.side = p.lat > 0 ? -1 : 1; // swings through the wider side
    this.yaw = chase.yaw ?? p.yaw;
    if (chase.view === 'bonnet') {
      this.from = { angle: BEHIND, far: 5.9, up: 1.5, look: 0.2, ahead: 0, fov: 56 };
      return;
    }
    const { eye, goal } = chase,
      dx = eye.x - p.x,
      dz = eye.z - p.z;
    this.from = {
      angle: Math.abs(turn(this.yaw, Math.atan2(dx, dz))),
      far: Math.hypot(dx, dz),
      up: eye.y - p.y,
      look: goal.y - p.y,
      ahead: Math.hypot(goal.x - p.x, goal.z - p.z),
      fov: chase.fov,
    };
  }
  /** Round the car, moving with it. */
  _round(dt, p) {
    const { shot } = this,
      first = !!shot.swing,
      k = first ? smooth(0, shot.swing, this.t) : 1,
      late = first ? Math.max(0, this.t - shot.swing * 0.7) : this.t;
    const a = first
      ? this.from
      : { angle: shot.angle[0], far: shot.far, up: shot.up, look: 0.1, ahead: 0, fov: shot.fov };
    this.yaw += turn(this.yaw, p.yaw) * (1 - Math.exp(-5 * dt)); // the car shakes its head a little; the camera does not
    const angle = first
        ? lerp(a.angle, shot.angle[1], k) - late * 0.03
        : lerp(shot.angle[0], shot.angle[1], clamp(this.t / shot.long, 0, 1)),
      far = lerp(a.far, shot.far * clamp(1.15 / this.chase.camera.aspect, 1, 1.4), k), // narrow pictures need more distance
      way = this.yaw + angle * this.side;
    const { chase } = this;
    chase.eye.set(p.x + Math.sin(way) * far, p.y + lerp(a.up, shot.up, k), p.z + Math.cos(way) * far);
    chase._stayInside();
    this.eye.copy(chase.eye);
    const ahead = lerp(a.ahead, 0, k);
    this.goal.set(p.x + Math.sin(this.yaw) * ahead, p.y + lerp(a.look, 0.1, k), p.z + Math.cos(this.yaw) * ahead);
    this.fov = lerp(a.fov, shot.fov, k);
  }
  /** A place beside the road ahead from where the car can be seen all the way. */
  _findPost(p) {
    const { track } = this,
      most = track.edge - 0.55;
    for (const far of [2.6, 2, 1.5, 1.1, 0.75].map((k) => clamp(k * p.speed, 16, 150)))
      for (const side of [this.side, -this.side]) {
        const q = track.place(p.s + far, side * most);
        q.y = track.height(p.s + far, side * most) + 0.85;
        if (!this._clear(p, q)) continue;
        this.post = { ...q, s: p.s + far };
        this.fresh = true;
        return true;
      }
    return false;
  }
  /** Is there only road between the car and this place? */
  _clear(p, q) {
    let i = -1;
    for (let k = 0; k <= 16; k++) {
      const x = lerp(p.x, q.x, k / 16),
        y = lerp(p.y + 0.4, q.y, k / 16),
        z = lerp(p.z, q.z, k / 16),
        at = this.track.locate(x, z, i, y - 0.8);
      i = at.i;
      if (Math.abs(at.lat) > this.track.edge - 0.3 || y < this.track.height(at.s, at.lat) + 0.3) return false;
    }
    return true;
  }
  _post(dt, p) {
    const q = this.post,
      far = Math.hypot(p.x - q.x, p.z - q.z);
    this.eye.set(q.x, q.y, q.z);
    this.goal.set(p.x, p.y + 0.1, p.z);
    const want = clamp((2 * Math.atan(3.1 / Math.max(far, 1)) * 180) / Math.PI, 7, 62);
    this.fov = this.fresh ? want : ease(this.fov, want, 9, dt);
    this.fresh = false;
  }
  /** The car has gone past the place beside the road, and is getting small. */
  _passed(p) {
    if (this.shot.kind !== 'post') return false;
    const { x, z } = this.post,
      away = (p.x - x) * p.vx + (p.z - z) * p.vz > 0;
    return away && Math.hypot(p.x - x, p.z - z) > 32;
  }
  _frame(dt, camera) {
    if (!this.room) return;
    const f = this.frame;
    f.x = ease(f.x, this.room.x, 2.6, dt);
    f.y = ease(f.y, this.room.y, 2.6, dt);
    camera.setViewOffset(camera.aspect, 1, f.x * camera.aspect, f.y, camera.aspect, 1);
  }
  dispose() {
    this.chase.camera.clearViewOffset();
  }
}
