// Simple solid parts: boxes with round edges, pipes, plates and turned pieces.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Mesh, fromGeometry } from './mesh.js';

const placed = (g, at = [0, 0, 0], turn = [0, 0, 0]) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1));
  return fromGeometry(g.applyMatrix4(m));
};
export const box = (w, h, l, r, at, turn) => placed(new RoundedBoxGeometry(w, h, l, 3, Math.min(r, w / 2.01, h / 2.01, l / 2.01)), at, turn);
export const ball = (r, at, stretch = [1, 1, 1], parts = 24) => placed(new THREE.SphereGeometry(r, parts, parts * 0.7).scale(...stretch), at);
export const pipe = (points, r, sides = 10, steps = 24, closed = false) =>
  fromGeometry(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), steps, r, sides, closed));
export const ring = (r, thick, at, turn, parts = 40) => placed(new THREE.TorusGeometry(r, thick, 10, parts), at, turn);
/** A profile of [radius, x] turned round the axle (the x axis). */
export function turned(profile, parts = 64, smooth = true) {
  const m = new Mesh();
  const seg = profile.length;
  for (let s = 0; s < seg - 1; s++) {
    const [r0, x0] = profile[s],
      [r1, x1] = profile[s + 1],
      l = Math.hypot(r1 - r0, x1 - x0) || 1;
    const face = [-(r1 - r0) / l, (x1 - x0) / l]; // along x, outwards
    const soft = (k) => {
      if (!smooth || k <= 0 || k >= seg - 1) return face;
      const [ra, xa] = profile[k - 1],
        [rb, xb] = profile[k],
        [rc, xc] = profile[k + 1],
        la = Math.hypot(rb - ra, xb - xa) || 1,
        lb = Math.hypot(rc - rb, xc - xb) || 1;
      const n = [-(rb - ra) / la - (rc - rb) / lb, (xb - xa) / la + (xc - xb) / lb],
        ll = Math.hypot(...n) || 1;
      const turnBy = ((rb - ra) * (rc - rb) + (xb - xa) * (xc - xb)) / (la * lb);
      return turnBy < 0.6 ? face : [n[0] / ll, n[1] / ll];
    };
    const n0 = soft(s),
      n1 = soft(s + 1),
      k = m.v.length;
    for (let i = 0; i <= parts; i++) {
      const a = (i / parts) * Math.PI * 2,
        c = Math.cos(a),
        q = Math.sin(a);
      m.add(x0, c * r0, q * r0, n0[0], c * n0[1], q * n0[1], i / parts, s / seg);
      m.add(x1, c * r1, q * r1, n1[0], c * n1[1], q * n1[1], i / parts, (s + 1) / seg);
    }
    for (let i = 0; i < parts; i++) {
      const a = k + 2 * i;
      m.tri.push([a, a + 2, a + 1], [a + 1, a + 2, a + 3]);
    }
  }
  return m;
}
/** A flat plate cut from an outline, with a soft edge. The outline is drawn in (x, y) and grows along z. */
export function plate(outline, thick, { bevel = 0.004, at, turn, holes = [], curve = 10 } = {}) {
  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(...p)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(...p))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: curve });
  g.translate(0, 0, -thick / 2 + bevel);
  return placed(g, at, turn);
}
/** A wing: a section swept from one side to the other. at(k) gives { x, y, z, chord, tilt } for k from -1 to 1. */
export function wing(at, parts = 24, thick = 0.1) {
  const m = new Mesh(),
    prof = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2,
      c = Math.cos(a),
      t = Math.sin(a);
    prof.push([c * 0.5, t * thick * 0.5 * (1 + c * 0.75) - 0.045 * (1 - c * c)]);
  }
  const row = [];
  for (let k = 0; k <= parts; k++) {
    const w = at((k / parts) * 2 - 1),
      c = Math.cos(w.tilt ?? 0),
      s = Math.sin(w.tilt ?? 0);
    row.push(prof.map(([z, y]) => [w.x, w.y + (y * c - z * s) * w.chord, w.z + (z * c + y * s) * w.chord]));
  }
  for (let k = 0; k <= parts; k++)
    for (let i = 0; i <= 24; i++) {
      const a = row[Math.min(parts, k + 1)][i],
        b = row[Math.max(0, k - 1)][i],
        c = row[k][(i + 1) % 24],
        d = row[k][(i + 23) % 24];
      const u = a.map((v, q) => v - b[q]),
        v = c.map((w, q) => w - d[q]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        l = Math.hypot(...n) || 1;
      m.add(...row[k][i], ...n.map((q) => q / l), 0, 0);
    }
  for (let k = 0; k < parts; k++)
    for (let i = 0; i < 24; i++) {
      const a = k * 25 + i,
        b = a + 25;
      m.tri.push([a, b, a + 1], [a + 1, b, b + 1]);
    }
  return face(m);
}
/** Makes sure the triangles look the way their normals look. */
export function face(m) {
  for (const t of m.tri) {
    const [a, b, c] = t.map((i) => m.v[i]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (n[0] * (a[3] + b[3] + c[3]) + n[1] * (a[4] + b[4] + c[4]) + n[2] * (a[5] + b[5] + c[5]) < 0) [t[1], t[2]] = [t[2], t[1]];
  }
  return m;
}
/** Every triangle flat, for hard edges. */
export function flat(m) {
  const o = new Mesh();
  for (const t of m.tri) {
    const [a, b, c] = t.map((i) => m.v[i]),
      u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      l = Math.hypot(...n) || 1;
    o.tri.push([a, b, c].map((p) => o.add(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, 0, 0)));
  }
  return o;
}
