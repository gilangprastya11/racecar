// Cuts the smooth shells into panels, glass, lamps and openings.
import { Mesh } from './mesh.js';
import { bodyShell, cabinShell } from './body.js';
import { circle } from './shapes.js';

/** Collects the pieces of a car by material. Everything added here is the left half, and is mirrored at the end. */
export class Kit {
  constructor(design, fine = 1) {
    this.d = design;
    this.parts = new Map();
    this.body = bodyShell(design, fine);
    this.whole = this.body.clone();
    this.cabin = cabinShell(design, fine);
    this.body.size = this.cabin.size = fine < 1 ? 0.07 : 0.036;
  }
  put(material, mesh, { mirror = true } = {}) {
    if (!this.parts.has(material)) this.parts.set(material, new Mesh());
    this.parts.get(material).join(mirror ? mesh.both() : mesh);
    return this;
  }
  /** Takes a shape out of a shell ('body' or 'cabin') and returns that piece. */
  take(shell, [f, only], size) {
    const [inside, outside] = this[shell].cut(f, only, size && size * (this.low ? 3 : 1));
    this[shell] = outside;
    return inside;
  }
  /** Removes a piece for good. */
  drop(shell, shape) {
    this.take(shell, shape);
  }
  /** The point of a shell that is seen at (x, y) from the front (way 1) or from the back (way -1). */
  surface(shell, x, y, way) {
    let best = null,
      near = Infinity;
    for (const p of this[shell].v) {
      if (p[5] * way < 0.05) continue;
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < near) [near, best] = [d, p];
    }
    return best.slice(0, 3);
  }
  /** How high the body is at (x, z). */
  deck(x, z) {
    let y = 9,
      near = Infinity;
    for (const p of this.whole.v) {
      if (p[4] < 0.15) continue;
      const d = Math.hypot(p[0] - x, p[2] - z);
      if (d < near) [near, y] = [d, p[1]];
    }
    return y;
  }
  /** An opening with walls going in and a floor of another material. push: [x, y, z] into the car, or a depth along the surface. */
  recess(shell, shape, push, { floor = 'black', wall = 'black', lens = null, shrink = 0, size } = {}) {
    const piece = this.take(shell, shape, size),
      move = typeof push === 'number' ? (p) => [p[0] - p[3] * push, p[1] - p[4] * push, p[2] - p[5] * push, ...p.slice(3)] : (p) => [p[0] + push[0], p[1] + push[1], p[2] + push[2], ...p.slice(3)];
    if (!piece.tri.length) console.warn('  nothing was cut', new Error().stack.split('\n').find((l) => l.includes('designs')));
    const middle = (p, q) => p[0] > 1e-4 || q[0] > 1e-4;
    this.put(wall, piece.walls(move, middle));
    if (floor) this.put(floor, piece.map(move));
    if (lens) this.put(lens, piece.map((p) => [p[0] - p[3] * shrink, p[1] - p[4] * shrink, p[2] - p[5] * shrink, ...p.slice(3)]));
    return piece;
  }
  /** The thin gap round a door or a lid. */
  gap(shell, [f, only], wide = 0.0032, deep = 0.012) {
    const [lid, rest] = this[shell].cut((p) => f(p) + wide, only),
      [line, outer] = rest.cut((p) => f(p) - wide, only);
    this[shell] = lid.join(outer);
    this[shell].size = outer.size;
    const move = (p) => [p[0] - p[3] * deep, p[1] - p[4] * deep, p[2] - p[5] * deep, ...p.slice(3)];
    if (line.tri.length) this.put('seam', line.map(move)).put('seam', line.walls(move, (p, q) => p[0] > 1e-4 || q[0] > 1e-4));
  }
  /** Round openings for the wheels, with a lip and a dark house behind. */
  arches() {
    const { axles, arch = 0.045 } = this.d;
    for (const [z, r, y = r] of axles) {
      const hole = [(p) => circle(z, y, r + arch)(p[2], p[1]), (p) => p[0] > 0.68 && p[1] < 1];
      const piece = this.take('body', hole);
      const lip = (p) => {
        const dx = p[2] - z,
          dy = p[1] - y,
          l = Math.hypot(dx, dy) || 1;
        return [p[0] - 0.05, p[1] + (dy / l) * 0.012, p[2] + (dx / l) * 0.012, ...p.slice(3)];
      };
      this.put('paint', piece.walls(lip, (p) => p[1] > 0.13 && Math.hypot(p[2] - z, p[1] - y) > r + arch - 0.01));
      const house = new Mesh(),
        n = 40,
        R = r + arch + 0.004,
        x0 = Math.max(...piece.v.map((p) => p[0])) - 0.05,
        x1 = 0.57;
      for (let i = 0; i <= n; i++) {
        const a = -0.35 + ((Math.PI + 0.7) * i) / n,
          c = Math.cos(a),
          s = Math.sin(a);
        for (const x of [x0, x1]) house.add(x, y + s * R, z + c * R, 0, -s, -c, 0, 0);
        if (i < n) house.tri.push([2 * i, 2 * i + 1, 2 * i + 2], [2 * i + 1, 2 * i + 3, 2 * i + 2]);
      }
      // stay below the bonnet
      for (const p of house.v) if (p[0] === x1) p[1] = Math.min(p[1], this.deck(p[0], p[2]) - 0.025);
      const hub = house.add(x1, y, z, 1, 0, 0, 0, 0);
      for (let i = 0; i < n; i++) {
        const a = house.add(...house.v[2 * i + 1].slice(0, 3), 1, 0, 0, 0, 0),
          b = house.add(...house.v[2 * i + 3].slice(0, 3), 1, 0, 0, 0, 0);
        house.tri.push([hub, a, b], [hub, b, a]);
      }
      this.put('under', house);
    }
  }
  finish() {
    this.put('paint', this.body.tidy());
    this.put(this.d.roof ?? 'paint', this.cabin.tidy());
    return this.parts;
  }
}
