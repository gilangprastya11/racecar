// Parts that every car has in its own size and shape: glass, lamps, mirrors, exhausts, diffuser, doors.
import { Mesh } from './mesh.js';
import { ball, box, face, pipe, plate, turned, wing } from './parts.js';
import { front, poly, rear, side, stroke } from './shapes.js';

/** Glass with a black frame round it. shape: from shapes.js (front, rear, side or top). */
export function glass(kit, shape, { shell = 'cabin', frame = 0.022, deep = 0.006 } = {}) {
  const [f, only] = shape,
    piece = kit.take(shell, shape);
  const [pane, edge] = piece.cut((p) => f(p) + frame);
  const sink = (p) => [p[0] - p[3] * deep, p[1] - p[4] * deep, p[2] - p[5] * deep, ...p.slice(3)];
  kit.put('trim', edge.map(sink)).put('trim', piece.walls(sink, offMiddle));
  kit.put('glass', pane.map(sink));
  return only;
}
export const offMiddle = (p, q) => p[0] > 1e-4 || q[0] > 1e-4;

/** A lamp: a hole with a dark floor, lights that follow the surface, and a clear lens on top. */
export function lamp(kit, view, outline, { deep = 0.05, lights = [], lens = 'lens', floor = 'housing', shell = 'body' } = {}) {
  const shape = view(outline),
    piece = kit.recess(shell, shape, deep, { floor, wall: floor, lens, shrink: 0.003, size: 0.016 });
  piece.size = 0.014;
  for (const { path, wide, at = 0.022, material, solid } of lights) {
    const [inner] = piece.cut(view(solid ?? stroke(path, wide))[0]);
    if (!inner.tri.length) continue;
    const up = (p) => [p[0] - p[3] * at, p[1] - p[4] * at, p[2] - p[5] * at, ...p.slice(3)],
      down = (p) => [p[0] - p[3] * 0.02, p[1] - p[4] * 0.02, p[2] - p[5] * 0.02, ...p.slice(3)];
    const lit = inner.map(up);
    kit.put(material, lit).put(material, lit.walls(down, offMiddle));
  }
  return piece;
}

/** Round projector lenses behind the glass of a headlamp. */
export function projectors(kit, spots, r = 0.03) {
  for (const [x, y] of spots) {
    const [px, py, pz] = kit.surface('body', x, y, 1),
      at = [px, py, pz - 0.05];
    kit.put('chrome', turnedZ([[r * 1.25, 0.022], [r * 1.1, 0.03], [r * 0.95, 0.012]], at));
    kit.put('projector', ball(r * 0.95, at, [1, 1, 0.55], 18));
  }
}
/** A turned piece whose axle looks along z. */
export function turnedZ(profile, at, parts = 28) {
  return face(turned(profile, parts)).map(([x, y, z, a, b, c, u, t]) => [y + at[0], z + at[1], x + at[2], b, c, a, u, t]);
}

export function mirrors(kit, { at, out = 0.2, size = [0.19, 0.105, 0.1], rise = 0.09, material = 'paint' }) {
  const [x, y, z] = at,
    c = [x + out, y + rise, z - 0.05];
  kit.put('trim', pipe([[x - 0.03, y, z], [x + out * 0.4, y + rise * 0.35, z - 0.005], [c[0] - 0.03, c[1] - 0.01, c[2] + 0.02]], 0.013, 8, 10));
  const shell = ball(1, [0, 0, 0], [1, 1, 1], 28).map((p) => {
    const [a, b, d] = p,
      flat = d < -0.35 ? -0.35 + (d + 0.35) * 0.06 : d;
    const sq = (v) => Math.sign(v) * Math.abs(v) ** 0.72;
    return [c[0] + sq(a) * size[0] * 0.5, c[1] + sq(b) * size[1] * 0.5, c[2] + flat * size[2], p[3], p[4], p[5], 0, 0];
  });
  kit.put(material, face(shell));
  kit.put('mirror', box(size[0] * 0.84, size[1] * 0.74, 0.004, 0.001, [c[0], c[1], c[2] - size[2] * 0.4]));
  kit.put('amber', box(size[0] * 0.5, 0.007, 0.012, 0.003, [c[0] + size[0] * 0.18, c[1] - 0.002, c[2] + size[2] * 0.78]));
}

export function exhaust(kit, spots, { r = 0.045, long = 0.16, material = 'pipe', mirror = true } = {}) {
  for (const [x, y, z] of spots)
    kit
      .put(material, turnedZ([[r * 0.86, long], [r, long * 0.95], [r, 0.004], [r * 0.96, -0.003], [r * 0.86, 0.002], [r * 0.82, long * 0.9]], [x, y, z]), { mirror })
      .put('black', turnedZ([[r * 0.84, long * 0.55], [0.001, long * 0.55]], [x, y, z]), { mirror });
}

/** Fins under the tail, on a floor that rises to the back. */
export function diffuser(kit, { z, len = 0.42, wide, low = 0.13, high = 0.33, fins = 3, material = 'carbon' }) {
  const m = new Mesh(),
    n = 8;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      y = low + (high - low) * t * t * 0.9 + (high - low) * 0.1 * t;
    m.add(0, y, z + len * (1 - t), 0, -1, -0.4 * t, 0, 0);
    m.add(wide, y, z + len * (1 - t), 0, -1, -0.4 * t, 0, 0);
    if (i < n) m.tri.push([2 * i, 2 * i + 1, 2 * i + 2], [2 * i + 1, 2 * i + 3, 2 * i + 2]);
  }
  kit.put('under', face(m));
  kit.put('under', box(wide, high - low + 0.05, 0.02, 0.004, [wide / 2, (high + low) / 2, z + len * 0.55]));
  for (let i = 0; i < fins; i++) {
    const x = ((i + 0.5) / fins) * wide;
    kit.put(material, plate([[0, low - 0.01], [len + 0.02, (low + high) / 2 - 0.04], [len + 0.02, high - 0.02], [len * 0.4, low + 0.1]], 0.012, { bevel: 0.003, turn: [0, Math.PI / 2, 0], at: [x, 0, z + len] }));
  }
}

/** A thin flat lip that follows the outline of the nose or the sills. path: [x, z] along the outer edge. */
export function lip(kit, path, { y, inner = 0.16, thick = 0.014, material = 'carbon', up = 0 }) {
  const m = new Mesh();
  path.forEach(([x, z], i) => {
    const a = path[Math.max(0, i - 1)],
      b = path[Math.min(path.length - 1, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (a[1] - b[1]) / l,
      nz = (b[0] - a[0]) / l,
      s = nx * x + nz * (Math.abs(z) > 0.1 ? z : 0) < 0 ? -1 : 1;
    const ix = Math.max(0, x - nx * s * inner),
      iz = z - nz * s * inner,
      yy = y + up * (i / (path.length - 1));
    m.add(ix, yy + thick, iz, 0, 1, 0, 0, 0);
    m.add(x, yy + thick * 0.8, z, 0, 1, 0, 0, 0);
    m.add(x, yy + thick * 0.8, z, nx * s, 0, nz * s, 0, 0);
    m.add(x, yy, z, nx * s, 0, nz * s, 0, 0);
    m.add(x, yy, z, 0, -1, 0, 0, 0);
    m.add(ix, yy, iz, 0, -1, 0, 0, 0);
  });
  for (let i = 0; i < path.length - 1; i++)
    for (const k of [0, 2, 4]) {
      const a = i * 6 + k,
        b = a + 6;
      m.tri.push([a, a + 1, b], [a + 1, b + 1, b]);
    }
  kit.put(material, face(m));
}

/** The flat floor of the car, so that nobody sees through it. */
export function floor(kit, { front: zf, rear: zr, wide, y = 0.13 }) {
  const m = new Mesh();
  for (const [x, z] of [[0, zf], [wide, zf - 0.2], [wide, zr], [0, zr]]) m.add(x, y, z, 0, -1, 0, 0, 0);
  m.tri.push([0, 1, 2], [0, 2, 3]);
  kit.put('under', face(m));
}

/** A number plate with nothing on it that could be a real one. */
export function numberPlate(kit, y, z, tilt = 0) {
  const m = box(0.42, 0.1, 0.012, 0.004, [0, y, z], [tilt, 0, 0]);
  for (const p of m.v) [p[6], p[7]] = [0.5 - p[0] / 0.42, 0.5 - (p[1] - y) / 0.1]; // the driver's name goes here
  kit.put('plate', m, { mirror: false });
}

export function rearWing(kit, { wide, y, z, chord, tilt = 0.16, thick = 0.1, sweep = 0, dip = 0, post = null, ends = 0, material = 'carbon' }) {
  const foil = wing((k) => ({ x: k * wide, y: y - dip * k * k, z: z - sweep * k * k, chord: chord * (1 - 0.12 * k * k), tilt }), 26, thick);
  kit.put(material, foil, { mirror: false });
  if (post) kit.put('trim', plate(post.shape, post.thick ?? 0.016, { bevel: 0.004, turn: [0, Math.PI / 2, 0], at: [post.x, 0, 0] }));
  if (ends) kit.put(material, plate([[-z - chord * 0.62, y - dip - ends * 0.7], [-z + chord * 0.62, y - dip - ends * 0.55], [-z + chord * 0.66, y - dip + ends * 0.5], [-z - chord * 0.5, y - dip + ends * 0.35]], 0.014, { bevel: 0.004, turn: [0, Math.PI / 2, 0], at: [wide, 0, 0] }));
}

/** Slats across an opening. */
export function slats(kit, list, { material = 'trim', mirror = false } = {}) {
  for (const { w, h, l, at, turn } of list) kit.put(material, box(w, h, l, Math.min(h, l) * 0.35, at, turn), { mirror });
}
export { front, poly, rear, side, stroke };
