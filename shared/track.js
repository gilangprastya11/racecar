// Turns the corners of an arena into a smooth road that physics, bots and pictures all use.
// Distances along the road are called s, distances across it lat. Positive lat is the left side.
import { clamp, hills, lerp, wrap } from './maths.js';

const STEP = 2; // metres between samples
const LIP = 2.6; // metres: how wide the raised edge of a plastic track is
const cache = new Map();
/** Size of a pad that pushes the car, in metres. */
export const BOOST = { long: 9, wide: 4.4, push: 15 };

/** Straights and arcs through the corners, as points about half a metre apart. */
function outline(path) {
  const pts = [],
    n = path.length;
  const cut = path.map(([x, z, r], i) => {
    const a = path[wrap(i - 1, n)],
      b = path[(i + 1) % n];
    const ax = a[0] - x,
      az = a[1] - z,
      bx = b[0] - x,
      bz = b[1] - z,
      la = Math.hypot(ax, az),
      lb = Math.hypot(bx, bz);
    const between = Math.acos(clamp((ax * bx + az * bz) / (la * lb), -1, 1)),
      t = r / Math.tan(between / 2);
    return {
      from: [x + (ax / la) * t, z + (az / la) * t],
      to: [x + (bx / lb) * t, z + (bz / lb) * t],
      tangent: t,
      legs: [la, lb],
    };
  });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (cut[i].tangent + cut[j].tangent > cut[i].legs[1] + 0.01)
      throw new Error(`corners ${i} and ${j} are too close for their radius`);
  }
  for (let i = 0; i < n; i++) {
    const [x, z, , y] = path[i],
      c = cut[i],
      next = cut[(i + 1) % n];
    const turn = 24; // the arc, drawn as a circle through both ends
    const mx = (c.from[0] + c.to[0]) / 2 - x,
      mz = (c.from[1] + c.to[1]) / 2 - z,
      md = Math.hypot(mx, mz) || 1,
      r = path[i][2],
      centre = Math.hypot(r, c.tangent);
    const cx = x + (mx / md) * centre,
      cz = z + (mz / md) * centre;
    const a0 = Math.atan2(c.from[1] - cz, c.from[0] - cx);
    let da = Math.atan2(c.to[1] - cz, c.to[0] - cx) - a0;
    if (da > Math.PI) da -= 2 * Math.PI;
    if (da < -Math.PI) da += 2 * Math.PI;
    for (let k = 0; k <= turn; k++) {
      const a = a0 + (da * k) / turn;
      pts.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]);
    }
    const y2 = path[(i + 1) % n][3],
      len = Math.hypot(next.from[0] - c.to[0], next.from[1] - c.to[1]),
      parts = Math.max(1, Math.round(len / 2));
    for (let k = 1; k < parts; k++) {
      const t = k / parts;
      pts.push([lerp(c.to[0], next.from[0], t), lerp(y, y2, t * t * (3 - 2 * t)), lerp(c.to[1], next.from[1], t)]);
    }
  }
  return pts;
}

/** Points at equal distances along a closed line, measured on the ground. */
function evenly(pts, count, offset = 0) {
  const n = pts.length,
    sum = [0];
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    sum.push(sum[i] + Math.hypot(b[0] - a[0], b[2] - a[2]));
  }
  const total = sum[n],
    out = [];
  for (let k = 0, i = 0; k < count; k++) {
    const want = wrap((k / count) * total + offset, total);
    if (sum[i] > want) i = 0;
    while (sum[i + 1] < want) i++;
    const t = (want - sum[i]) / (sum[i + 1] - sum[i] || 1),
      a = pts[i],
      b = pts[(i + 1) % n];
    out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
  }
  return { out, total };
}

/** Rounds a closed list of numbers off, so that corners begin gently. */
function soften(list, reach, times) {
  let a = list;
  for (let k = 0; k < times; k++) {
    const n = a.length,
      b = new Array(n);
    let sum = 0;
    for (let i = -reach; i <= reach; i++) sum += a[wrap(i, n)];
    for (let i = 0; i < n; i++) {
      b[i] = sum / (2 * reach + 1);
      sum += a[(i + reach + 1) % n] - a[wrap(i - reach, n)];
    }
    a = b;
  }
  return a;
}

export class Track {
  constructor(arena) {
    this.arena = arena;
    this.half = arena.width / 2;
    this.edge = this.half + arena.verge; // the barrier
    const rough = outline(arena.path),
      first = evenly(rough, 16).total,
      n = Math.round(first / STEP);
    const even = evenly(rough, n, arena.start).out;
    const x = soften(
        even.map((p) => p[0]),
        4,
        2,
      ),
      z = soften(
        even.map((p) => p[2]),
        4,
        2,
      ),
      y = soften(
        even.map((p) => p[1]),
        14,
        3,
      );
    const { out } = evenly(
      x.map((v, i) => [v, y[i], z[i]]),
      n,
    );
    this.count = n;
    this.x = Float64Array.from(out, (p) => p[0]);
    this.y = Float64Array.from(out, (p) => p[1]);
    this.z = Float64Array.from(out, (p) => p[2]);
    this.length = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.length += Math.hypot(this.x[j] - this.x[i], this.z[j] - this.z[i]);
    }
    this.step = this.length / n;
    this.yaw = new Float64Array(n);
    this.grade = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = wrap(i - 1, n),
        b = (i + 1) % n;
      this.yaw[i] = Math.atan2(this.x[b] - this.x[a], this.z[b] - this.z[a]);
      this.grade[i] = (this.y[b] - this.y[a]) / (2 * this.step);
    }
    const bend = Array.from({ length: n }, (_, i) => {
      let d = this.yaw[(i + 1) % n] - this.yaw[wrap(i - 1, n)];
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      return d / (2 * this.step);
    });
    this.curve = Float64Array.from(soften(bend, 2, 2));
    const [lean, most] = arena.lean ?? [2.6, 0.075]; // corners lean inwards, city streets are flat
    this.bank = Float64Array.from(
      soften(
        Array.from(this.curve, (k) => clamp(k * lean, -most, most)),
        8,
        2,
      ),
    );
    if (arena.lip) this._lift();
  }

  /** A plastic track that leans is lifted, so that its lower edge does not go through the floor. */
  _lift() {
    const n = this.count;
    for (let i = 0; i < n; i++) this.y[i] += Math.abs(this.bank[i]) * this.edge;
    for (let i = 0; i < n; i++) this.grade[i] = (this.y[(i + 1) % n] - this.y[wrap(i - 1, n)]) / (2 * this.step);
  }

  /** The middle of the road at a distance s from the line. */
  at(s) {
    const f = wrap(s, this.length) / this.step,
      i = Math.floor(f) % this.count,
      j = (i + 1) % this.count,
      t = f - Math.floor(f);
    let dy = this.yaw[j] - this.yaw[i];
    if (dy > Math.PI) dy -= 2 * Math.PI;
    if (dy < -Math.PI) dy += 2 * Math.PI;
    return {
      x: lerp(this.x[i], this.x[j], t),
      y: lerp(this.y[i], this.y[j], t),
      z: lerp(this.z[i], this.z[j], t),
      yaw: this.yaw[i] + dy * t,
      grade: lerp(this.grade[i], this.grade[j], t),
      bank: lerp(this.bank[i], this.bank[j], t),
      curve: lerp(this.curve[i], this.curve[j], t),
    };
  }
  /** A place beside the middle line, on the ground. */
  place(s, lat, up = 0) {
    const p = this.at(s);
    return { ...p, x: p.x + Math.cos(p.yaw) * lat, y: this.height(s, lat) + up, z: p.z - Math.sin(p.yaw) * lat };
  }

  /** Where on the road a spot is. hint: the i of last time, which makes it quick and keeps it on the same road. y: its height, for a road that crosses itself on a bridge. */
  locate(x, z, hint = -1, y = null) {
    const n = this.count;
    let best = 0,
      near = Infinity;
    const look = (i) => {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2 + (y === null ? 0 : (this.y[i] - y) ** 2 * 9);
      if (d < near) {
        near = d;
        best = i;
      }
    };
    if (hint >= 0) for (let k = -14; k <= 14; k++) look(wrap(hint + k, n));
    else for (let i = 0; i < n; i++) look(i);
    let bestS = 0,
      bestLat = 0,
      bestD = Infinity;
    for (const i of [wrap(best - 1, n), best]) {
      const j = (i + 1) % n,
        ax = this.x[i],
        az = this.z[i],
        dx = this.x[j] - ax,
        dz = this.z[j] - az,
        len2 = dx * dx + dz * dz;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1),
        ox = x - ax - dx * t,
        oz = z - az - dz * t,
        d = ox * ox + oz * oz;
      if (d < bestD) {
        bestD = d;
        bestS = (i + t) * this.step;
        const yaw = Math.atan2(dx, dz);
        bestLat = ox * Math.cos(yaw) - oz * Math.sin(yaw);
      }
    }
    return { s: wrap(bestS, this.length), lat: bestLat, i: best };
  }

  /** Height of the ground between the barriers. */
  height(s, lat) {
    const p = this.at(s),
      l = Math.abs(lat);
    let y = p.y - lat * Math.tan(p.bank);
    y -= Math.min(l, this.half) * 0.006; // the road is a little higher in the middle, so water runs off
    if (l > this.half) y -= Math.min(0.12, (l - this.half) * 0.05);
    // the edges of a plastic track curve upwards and lead the car back
    const { lip } = this.arena;
    if (lip) y += lip * (Math.max(0, l - this.half + LIP) / LIP) ** 2;
    const b = this.arena.bumps * (l > this.half ? 4 : 1);
    return y + hills(s * 0.11, lat * 0.16, 7, 2) * b * 2;
  }
  /** What the tyre stands on. */
  ground(s, lat) {
    const l = Math.abs(lat);
    if (l <= this.half) return 'road';
    return l <= this.half + this.kerb(s, Math.sign(lat)) ? 'kerb' : 'verge';
  }
  /** How wide the kerb is on one side: only where the road bends. */
  kerb(s, side) {
    const k = this.at(s).curve,
      need = Math.abs(k) > 0.006;
    return need && this.arena.kerbs !== false ? (Math.sign(k) === side || Math.abs(k) > 0.011 ? 0.9 : 0) : 0;
  }
  /** Whether this piece of the road stands on legs. */
  deck(s) {
    return !!this.arena.decks?.some(([a, b]) => s >= a && s <= b);
  }
  /** Whether a tyre here is on a striped pad that pushes the car. */
  boost(s, lat) {
    return !!this.arena.boosts?.some(
      ([at, mid]) => Math.abs(s - at) < BOOST.long / 2 && Math.abs(lat - mid) < BOOST.wide / 2,
    );
  }
  /** Where car number n (0 is first) waits for the start. */
  gridSlot(n) {
    const s = wrap(-9 - n * 8.5, this.length),
      lat = (n % 2 ? -1 : 1) * this.half * 0.42;
    return { ...this.place(s, lat), s, lat };
  }
}

export function buildTrack(arena) {
  if (!cache.has(arena.id)) cache.set(arena.id, new Track(arena));
  return cache.get(arena.id);
}
