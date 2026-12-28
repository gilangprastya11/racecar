// Triangle meshes that can be cut along smooth shapes. Every corner keeps its place, normal and address on the surface.
// A corner is [x, y, z, nx, ny, nz, u, t].
export class Mesh {
  constructor(v = [], tri = []) {
    this.v = v;
    this.tri = tri;
  }
  add(...n) {
    return this.v.push(n) - 1;
  }
  clone() {
    return new Mesh(this.v.map((p) => [...p]), this.tri.map((t) => [...t]));
  }
  join(o) {
    const k = this.v.length;
    for (const p of o.v) this.v.push(p);
    for (const t of o.tri) this.tri.push(t.map((i) => i + k));
    return this;
  }
  /** Equal corners become one. */
  weld() {
    const map = new Map(),
      v = [];
    const to = this.v.map((p) => {
      const key = p.slice(0, 6).map((n, i) => Math.round(n * (i < 3 ? 1e5 : 200))).join();
      if (!map.has(key)) map.set(key, v.push(p) - 1);
      return map.get(key);
    });
    return new Mesh(v, this.tri.map((t) => t.map((i) => to[i])).filter(([a, b, c]) => a !== b && b !== c && a !== c));
  }
  /** Only the corners that are used. */
  tidy() {
    const map = new Map(),
      v = [];
    const tri = this.tri.map((t) =>
      t.map((i) => {
        if (!map.has(i)) map.set(i, v.push(this.v[i]) - 1);
        return map.get(i);
      }),
    );
    return new Mesh(v, tri);
  }
  map(fn) {
    return new Mesh(this.v.map(fn), this.tri);
  }
  /** The other side of the car. */
  mirror() {
    return new Mesh(
      this.v.map(([x, y, z, a, b, c, u, t]) => [-x, y, z, -a, b, c, u, t]),
      this.tri.map(([a, b, c]) => [a, c, b]),
    );
  }
  both() {
    return this.clone().join(this.mirror());
  }

  /** Makes the triangles smaller near the edge of a shape, so that small lamps are really round. */
  refine(f, only, size) {
    const { v } = this;
    const mid = (p, q) => {
      const w = p.map((n, i) => (n + q[i]) / 2),
        l = Math.hypot(w[3], w[4], w[5]) || 1;
      for (const k of [3, 4, 5]) w[k] /= l;
      return w;
    };
    for (let round = 0; round < 8; round++) {
      const val = v.map((p) => (only(p) ? f(p) : Infinity)),
        cuts = new Map(),
        key = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`),
        far = (a, b) => Math.hypot(v[a][0] - v[b][0], v[a][1] - v[b][1], v[a][2] - v[b][2]);
      for (const t of this.tri) {
        const near = Math.min(...t.map((i) => Math.abs(val[i])));
        if (near === Infinity) continue;
        const long = [0, 1, 2].map((k) => far(t[k], t[(k + 1) % 3])),
          most = Math.max(...long);
        if (most <= size || near > most * 0.75) continue;
        const k = long.indexOf(most);
        cuts.set(key(t[k], t[(k + 1) % 3]), -1);
      }
      if (!cuts.size) break;
      for (const k of cuts.keys()) {
        const [a, b] = k.split(',').map(Number);
        cuts.set(k, v.push(mid(v[a], v[b])) - 1);
      }
      const next = [];
      const split = (t) => {
        // cut one marked edge at a time, always in the same order, so that neighbours agree
        for (let k = 0; k < 3; k++) {
          const a = t[k],
            b = t[(k + 1) % 3],
            c = t[(k + 2) % 3],
            m = cuts.get(key(a, b));
          if (m === undefined) continue;
          split([a, m, c]);
          split([m, b, c]);
          return;
        }
        next.push(t);
      };
      this.tri.forEach(split);
      this.tri = next;
    }
  }

  /** Splits the mesh where f changes sign. Returns [inside, outside]; inside is where f < 0. */
  cut(f, only = () => true, size = this.size) {
    if (size) this.refine(f, only, size);
    const { v } = this,
      val = v.map((p) => (only(p) ? f(p) : 1)),
      made = new Map(),
      inside = [],
      outside = [];
    const between = (a, b) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (made.has(key)) return made.get(key);
      const p = v[a],
        q = v[b];
      let lo = 0,
        hi = 1,
        fa = val[a];
      for (let k = 0; k < 14; k++) {
        const m = (lo + hi) / 2,
          w = p.map((n, i) => n + (q[i] - n) * m),
          fm = only(w) ? f(w) : 1;
        if (fm < 0 === fa < 0) lo = m;
        else hi = m;
      }
      const w = p.map((n, i) => n + (q[i] - n) * ((lo + hi) / 2)),
        l = Math.hypot(w[3], w[4], w[5]) || 1;
      w[3] /= l;
      w[4] /= l;
      w[5] /= l;
      const i = v.push(w) - 1;
      val.push(0);
      made.set(key, i);
      return i;
    };
    for (const t of this.tri) {
      const s = t.map((i) => val[i] < 0),
        n = s.filter(Boolean).length;
      if (n === 3) inside.push(t);
      else if (n === 0) outside.push(t);
      else {
        const lone = s.findIndex((x) => x === (n === 1)),
          [a, b, c] = [t[lone], t[(lone + 1) % 3], t[(lone + 2) % 3]];
        const ab = between(a, b),
          ac = between(a, c);
        (n === 1 ? inside : outside).push([a, ab, ac]);
        (n === 1 ? outside : inside).push([ab, b, c], [ab, c, ac]);
      }
    }
    const share = v.slice();
    const both = [new Mesh(share, inside).tidy(), new Mesh(share, outside).tidy()];
    for (const m of both) m.size = this.size;
    return both;
  }

  /** Edges that belong to one triangle only, as [from, to]. */
  rim() {
    const at = new Map(),
      key = (i) => this.v[i].slice(0, 3).map((n) => Math.round(n * 20000)).join();
    const seen = new Map();
    for (const t of this.tri)
      for (let k = 0; k < 3; k++) {
        const a = t[k],
          b = t[(k + 1) % 3],
          ka = key(a),
          kb = key(b);
        if (ka === kb) continue;
        const back = `${kb}|${ka}`;
        if (seen.has(back)) seen.delete(back);
        else seen.set(`${ka}|${kb}`, [a, b]);
      }
    at.clear();
    return [...seen.values()];
  }

  /** Walls from the rim of this piece to the same rim moved by move(corner). keep: leaves out rim edges, such as the middle of the car. */
  walls(move, keep = () => true) {
    const out = new Mesh();
    for (const [a, b] of this.rim()) {
      const p = this.v[a],
        q = this.v[b];
      if (!keep(p, q)) continue;
      const p2 = move(p),
        q2 = move(q);
      const e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
        d = [p2[0] - p[0], p2[1] - p[1], p2[2] - p[2]];
      const n = [e[1] * d[2] - e[2] * d[1], e[2] * d[0] - e[0] * d[2], e[0] * d[1] - e[1] * d[0]],
        l = Math.hypot(...n) || 1,
        m = n.map((x) => x / l);
      const i = [p, q, q2, p2].map((c) => out.add(c[0], c[1], c[2], ...m, 0, 0));
      out.tri.push([i[0], i[1], i[2]], [i[0], i[2], i[3]]);
    }
    return out;
  }
}

/** Turns a three.js geometry into a Mesh. */
export function fromGeometry(g) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    m = new Mesh();
  for (let i = 0; i < p.count; i++) m.add(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), 0, 0);
  const ix = g.index ? g.index.array : [...Array(p.count).keys()];
  for (let i = 0; i < ix.length; i += 3) m.tri.push([ix[i], ix[i + 1], ix[i + 2]]);
  return m;
}
