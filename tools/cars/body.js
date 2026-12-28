// The smooth outside of a car, drawn from rows of measurements from nose to tail.
// Body row:  [z, sill x, sill y, side x, side y, crest x, crest y, middle y]
// Cabin row: [z, base x, base y, roof x, roof y, middle y]
import { Mesh } from './mesh.js';

const mix = (a, b, t) => a + (b - a) * t;
/** A smooth curve through rows of numbers, that does not swing past them. */
function through(rows, at) {
  const n = rows.length,
    pos = [0];
  for (let i = 1; i < n; i++) {
    const a = rows[i - 1],
      b = rows[i],
      last = a.length - 1;
    pos.push(pos[i - 1] + Math.max(0.004, Math.hypot(b[0] - a[0], (b[last] - a[last]) * 1, (b[last - 1] - a[last - 1]) * 0.6)));
  }
  const total = pos[n - 1],
    slope = (i, k) => {
      if (i === 0) return (rows[1][k] - rows[0][k]) / (pos[1] - pos[0]);
      if (i === n - 1) return (rows[n - 1][k] - rows[n - 2][k]) / (pos[n - 1] - pos[n - 2]);
      const h0 = pos[i] - pos[i - 1],
        h1 = pos[i + 1] - pos[i],
        d0 = (rows[i][k] - rows[i - 1][k]) / h0,
        d1 = (rows[i + 1][k] - rows[i][k]) / h1;
      if (d0 * d1 <= 0) return 0;
      const w0 = 2 * h1 + h0,
        w1 = h1 + 2 * h0;
      return (w0 + w1) / (w0 / d0 + w1 / d1);
    };
  const s = at * total;
  let i = 0;
  while (i < n - 2 && pos[i + 1] < s) i++;
  const h = pos[i + 1] - pos[i],
    t = (s - pos[i]) / h;
  return rows[i].map((_, k) => {
    const a = rows[i][k],
      b = rows[i + 1][k],
      ma = slope(i, k) * h,
      mb = slope(i + 1, k) * h;
    return (2 * t ** 3 - 3 * t * t + 1) * a + (t ** 3 - 2 * t * t + t) * ma + (3 * t * t - 2 * t ** 3) * b + (t ** 3 - t * t) * mb;
  });
}
/** A smooth line through points, for one slice of the car. soft: 0 is sharp corners, 1 is round. */
function slice(pts, t, soft = 1) {
  const n = pts.length - 1,
    f = Math.min(n - 1e-9, t * n),
    i = Math.floor(f),
    u = f - i,
    at = (k) => pts[Math.max(0, Math.min(n, k))];
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return [0, 1].map((k) => {
    const m0 = ((c[k] - a[k]) / 2) * soft,
      m1 = ((d[k] - b[k]) / 2) * soft;
    return (2 * u ** 3 - 3 * u * u + 1) * b[k] + (u ** 3 - 2 * u * u + u) * m0 + (3 * u * u - 2 * u ** 3) * c[k] + (u ** 3 - u * u) * m1;
  });
}

const CAP = 0.015;
/** Builds a surface from place(u, t) with nu by nt squares, with smooth normals. */
function sheet(place, nu, nt, seam, caps = 0) {
  const m = new Mesh(),
    e = 1e-3;
  // more rows on the flat ends, where lamps and grilles are cut
  const at = [];
  for (let i = 0; i < caps; i++) at.push((CAP * i) / caps);
  for (let i = 0; i <= nu; i++) at.push(caps ? CAP + ((1 - 2 * CAP) * i) / nu : i / nu);
  for (let i = caps - 1; i >= 0; i--) at.push(1 - (CAP * i) / caps);
  nu = at.length - 1;
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nt; j++) {
      const u = at[i],
        t = j / nt,
        p = place(u, t);
      const u0 = place(Math.max(0, u - e), t),
        u1 = place(Math.min(1, u + e), t),
        t0 = place(u, Math.max(0, t - e)),
        t1 = place(u, Math.min(1, t + e));
      const a = u1.map((v, k) => v - u0[k]),
        b = t1.map((v, k) => v - t0[k]);
      let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      if (seam && j === nt) n[0] = 0; // the middle of the car
      let l = Math.hypot(...n);
      if (l < 1e-9) [n, l] = [[0, 0, u < 0.5 ? 1 : -1], 1]; // the point where a flat end closes
      n = n.map((v) => v / l);
      m.add(...p, ...n, u, t);
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nt; j++) {
      const a = i * (nt + 1) + j,
        b = a + 1,
        c = a + nt + 1,
        d = c + 1;
      m.tri.push([a, c, b], [b, c, d]);
    }
  return m;
}

/** d: a design. Returns the left half of the body without holes. */
export function bodyShell(d, fine = 1) {
  const rows = d.body,
    zf = rows[0][0],
    zr = rows.at(-1)[0];
  const place = (u, t) => {
    // both ends close to a line
    const k = u < 0.015 ? 1 - u / 0.015 : u > 0.985 ? (u - 0.985) / 0.015 : 0,
      at = Math.max(0, Math.min(1, (u - 0.015) / 0.97));
    const [z, sx, sy, wx, wy, cx, cy, my] = through(rows, at);
    const lower = (d.tuck ?? 0.02) * 1;
    const pts = [
      [sx, sy],
      [mix(sx, wx, 0.6) - lower, mix(sy, wy, 0.42)],
      [wx, wy],
      [mix(wx, cx, 0.4), mix(wy, cy, 0.72)],
      [cx, cy],
      [cx * 0.66, mix(cy, my, 0.62)],
      [cx * 0.3, mix(cy, my, 0.95)],
      [0, my],
    ];
    let [x, y] = slice(pts, t, d.soft ?? 0.95);
    if (k > 0) {
      x *= 1 - k;
      y = mix(y, sy, k);
    }
    // round in plan: the corners of nose and tail sweep back
    const w = x / (wx || 1),
      near = (e, len) => Math.max(0, 1 - Math.abs(z - e) / len) ** 2;
    let zz = z - (d.bow[0] * near(zf, 1.1) - d.bow[1] * near(zr, 0.8)) * w * w;
    // muscles over the wheels, hollows in the sides
    const flank = Math.max(0, Math.min(1, (x - wx * 0.72) / (wx * 0.2)));
    for (const [bz, by, rz, ry, out] of d.muscle ?? []) {
      const q = ((zz - bz) / rz) ** 2 + ((y - by) / ry) ** 2;
      x += out * Math.exp(-q * 1.6) * flank;
    }
    for (const [bz, bx, rz, rx, up] of d.swell ?? []) {
      const q = ((zz - bz) / rz) ** 2 + ((x - bx) / rx) ** 2;
      y += up * Math.exp(-q * 1.6) * (1 - flank * 0.6);
    }
    return [x, y, zz];
  };
  return sheet(place, Math.round(130 * fine), Math.round(50 * fine), true, Math.round(14 * fine));
}

/** The glasshouse: windscreen, roof, pillars and the engine cover behind. t = 0.5 is the edge of the roof. */
export function cabinShell(d, fine = 1) {
  const rows = d.cabin,
    zf = rows[0][0],
    zr = rows.at(-1)[0];
  const place = (u, t) => {
    const [z, bx, by, rx, ry, my] = through(rows, u);
    const bulge = d.bulge ?? 0.03;
    const pts = [
      [bx, by],
      [mix(bx, rx, 0.33) + bulge * 0.8, mix(by, ry, 0.36)],
      [mix(bx, rx, 0.7) + bulge * 0.7, mix(by, ry, 0.74)],
      [rx, ry],
      [rx * 0.78, mix(ry, my, 0.45)],
      [rx * 0.4, mix(ry, my, 0.86)],
      [0, my],
    ];
    const [x, y] = slice(pts, t, d.cabinSoft ?? 1);
    const w = x / (bx || 1),
      near = (e, len) => Math.max(0, 1 - Math.abs(z - e) / len) ** 1.5;
    return [x, y, z - (d.screenBow ?? 0.22) * near(zf, 1.3) * w * w + 0.1 * near(zr, 0.6) * w * w];
  };
  return sheet(place, Math.round(80 * fine), Math.round(34 * fine), true);
}
