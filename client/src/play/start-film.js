// The pictures before the start: the whole grid, then your car from close by, then a swing to its back, where the race camera takes over.
import * as THREE from 'three';
import { COUNTDOWN } from '../../../shared/race.js';
import { lerp, smooth } from '../../../shared/maths.js';

const GRID = -5.6, // race time when each picture ends
  CLOSE = -4.2,
  SWING = -2.5;
/** When the display comes back. */
export const FILM_ENDS = -3.2;

export class StartFilm {
  /** cam: the ChaseCamera. calm: one quiet picture, no cuts. */
  constructor(cam, track, calm) {
    this.cam = cam;
    this.track = track;
    this.calm = calm;
    this.goal = new THREE.Vector3();
  }
  /** t: race time. p: pose of the car you see. Returns false when it is over. */
  update(dt, t, p) {
    if (t >= SWING) return false;
    const { cam } = this;
    if (this.calm) cam.orbit(dt, p, 2.7, { far: 6.4, up: 1.7, part: smooth(-3.6, SWING, t) });
    else if (t < GRID) this._grid((t + COUNTDOWN) / (GRID + COUNTDOWN), p);
    else if (t < CLOSE) {
      const k = (t - GRID) / (CLOSE - GRID);
      cam.orbit(dt, p, 2.55 - k * 0.45, { far: 4.1 - k * 0.3, up: 0.62 + k * 0.1, fov: 40 });
    } else {
      const k = (t - CLOSE) / (SWING - CLOSE);
      cam.orbit(dt, p, lerp(0.55, Math.PI, smooth(0, 1, k)), {
        far: 5.6 + k * 0.6,
        up: 0.8 + k * 0.7,
        part: smooth(0.45, 1, k),
      });
    }
    return true;
  }
  /** Low over the road in front of the first car, sliding past all of them. */
  _grid(k, p) {
    const { track, cam } = this,
      { camera } = cam,
      e = 1 - (1 - k) ** 2,
      from = track.gridSlot(0),
      eye = track.place(from.s + lerp(11, 6.5, e), lerp(-0.62, 0.15, e) * track.half);
    camera.position.set(eye.x, eye.y + lerp(0.55, 1.15, e), eye.z);
    // looks at the first cars, and a little towards yours
    const row = track.place(from.s - 9, 0);
    this.goal.set(lerp(row.x, p.x, 0.18), row.y + 0.75, lerp(row.z, p.z, 0.18));
    camera.lookAt(this.goal);
    cam._lens(lerp(50, 44, e));
  }
}

/** Engines that are warmed up before the start: revs from 0 to 1. seed: so that every car does it in its own way. */
export function warmUp(t, seed, idle = 0.14) {
  const wave = (long, from, high) => {
    const x = ((((t + from) % long) + long) % long) / long;
    return x < 0.24 ? high * smooth(0, 0.2, x) : x < 0.8 ? high * (1 - smooth(0.24, 0.8, x)) : 0;
  };
  const wild = smooth(-1.6, -0.5, t) * 0.36; // everybody is ready for the green light
  return Math.min(0.92, idle + Math.max(wave(1.3 + (seed % 5) * 0.17, seed * 0.71, 0.55), wild));
}
