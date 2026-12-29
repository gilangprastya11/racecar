// The shape of the land round a road. Close to the road it follows the road, further out the arena decides.
import { clamp, lerp, smooth } from '../../../shared/maths.js';

const CELL = 5;

export class Land {
  /** shape(p) returns the height at { x, z, base, d, side, s, road }: base is the height of the roads nearby, d the distance from the barrier. */
  constructor(track, shape, margin = 240) {
    this.track = track;
    this.shape = shape;
    const xs = [Math.min(...track.x) - margin, Math.max(...track.x) + margin],
      zs = [Math.min(...track.z) - margin, Math.max(...track.z) + margin];
    this.x0 = xs[0];
    this.z0 = zs[0];
    this.nx = Math.ceil((xs[1] - xs[0]) / CELL) + 1;
    this.nz = Math.ceil((zs[1] - zs[0]) / CELL) + 1;
    this.cell = CELL;
    this.middle = [(xs[0] + xs[1]) / 2, (zs[0] + zs[1]) / 2];
    this.h = new Float32Array(this.nx * this.nz); // what is drawn: lower near the road, whose own mesh lies on top
    this.top = new Float32Array(this.nx * this.nz); // what you see and stand on
    this.dist = new Float32Array(this.nx * this.nz); // from the barrier
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++) {
        const p = this.near(this.x0 + i * CELL, this.z0 + j * CELL),
          k = j * this.nx + i;
        this.top[k] = this.real(p);
        this.h[k] = this.top[k] - (p.d < 7.5 && !track.deck(p.s) ? 0.35 + 0.9 * smooth(7.5, 2, p.d) : 0);
        this.dist[k] = p.d;
      }
  }
  /** Where a spot is, seen from the road. */
  near(x, z) {
    const t = this.track,
      n = t.count;
    let best = 0,
      min = Infinity,
      sum = 0,
      weight = 0;
    for (let i = 0; i < n; i += 5) {
      const d2 = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2;
      if (d2 < min) [min, best] = [d2, i];
      const w = 1 / (d2 * Math.sqrt(d2) + 400);
      sum += t.y[i] * w;
      weight += w;
    }
    const at = t.locate(x, z, best);
    return {
      x,
      z,
      base: sum / weight,
      s: at.s,
      side: Math.sign(at.lat) || 1,
      d: Math.max(0, Math.abs(at.lat) > 0 ? this._far(at, x, z) - t.edge : 0),
      road: t.at(at.s).y,
      lat: at.lat,
    };
  }
  _far(at, x, z) {
    const p = this.track.at(at.s);
    return Math.max(Math.abs(at.lat), Math.hypot(p.x - x, p.z - z));
  }
  /** Height that joins the road at the barrier. */
  real(p) {
    if (this.track.deck(p.s)) return this.shape(p); // the road is a bridge here
    const edge = this.track.height(p.s, p.side * this.track.edge),
      out = this.shape(p);
    return lerp(edge - 0.05, out, smooth(0, 1, p.d / 9) * 0.999);
  }
  height(x, z) {
    const u = clamp((x - this.x0) / CELL, 0, this.nx - 1.001),
      v = clamp((z - this.z0) / CELL, 0, this.nz - 1.001),
      i = Math.floor(u),
      j = Math.floor(v),
      k = j * this.nx + i;
    return lerp(
      lerp(this.top[k], this.top[k + 1], u - i),
      lerp(this.top[k + this.nx], this.top[k + this.nx + 1], u - i),
      v - j,
    );
  }
  /** Distance from the nearest barrier. */
  away(x, z) {
    const i = clamp(Math.round((x - this.x0) / CELL), 0, this.nx - 1),
      j = clamp(Math.round((z - this.z0) / CELL), 0, this.nz - 1);
    return this.dist[j * this.nx + i];
  }
  slope(x, z) {
    const a = this.height(x + 3, z) - this.height(x - 3, z),
      b = this.height(x, z + 3) - this.height(x, z - 3);
    return Math.hypot(a, b) / 6;
  }
}

/** The flat floor of a room, with the same questions answered. */
export class Floor {
  constructor(track, margin = 40) {
    this.track = track;
    this.cell = CELL;
    this.x0 = Math.min(...track.x) - margin;
    this.z0 = Math.min(...track.z) - margin;
    this.nx = Math.ceil((Math.max(...track.x) + margin - this.x0) / CELL) + 1;
    this.nz = Math.ceil((Math.max(...track.z) + margin - this.z0) / CELL) + 1;
  }
  height() {
    return 0;
  }
  slope() {
    return 0;
  }
  /** Distance from the edge of the track, whatever its height. */
  away(x, z) {
    return Math.max(0, Math.abs(this.track.locate(x, z).lat) - this.track.edge);
  }
}
