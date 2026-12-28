// Wheels: tyre, rim, brake disc and caliper. The axle is the x axis and the outside looks to +x.
import { Mesh } from './mesh.js';
import { face, flat, turned } from './parts.js';

/** A bar from the hub to the rim. path: [radius, angle, width] from inside to outside. front(r): how far out its face is. */
function bar(path, front, thick) {
  const m = new Mesh(),
    n = path.length;
  for (const [r, a, w] of path) {
    const x = front(r),
      at = (off, out) => m.add(out, Math.cos(a) * r - Math.sin(a) * off, Math.sin(a) * r + Math.cos(a) * off, 0, 0, 0, 0, 0);
    at(-w / 2, x - thick);
    at(-w / 2, x - 0.007);
    at(-w * 0.32, x);
    at(w * 0.32, x);
    at(w / 2, x - 0.007);
    at(w / 2, x - thick);
  }
  for (let i = 0; i < n - 1; i++)
    for (let k = 0; k < 5; k++) {
      const a = i * 6 + k,
        b = a + 6;
      m.tri.push([a, a + 1, b], [a + 1, b + 1, b]);
    }
  // look outwards
  const f = flat(m);
  for (let i = 0; i < f.tri.length; i++) {
    const t = f.tri[i],
      p = t.map((q) => f.v[q]);
    if (p[0][3] < -0.2) {
      for (const q of p) [q[3], q[4], q[5]] = [-q[3], -q[4], -q[5]];
      f.tri[i] = [t[0], t[2], t[1]];
    }
  }
  return f;
}
const fan = (count, make) => {
  const m = new Mesh();
  for (let i = 0; i < count; i++) for (const p of [].concat(make((i / count) * Math.PI * 2))) m.join(p);
  return m;
};

const STYLES = {
  // five pairs of thin spokes
  twin: (R, front) => fan(5, (a) => [-1, 1].map((s) => bar([[0.05, a + s * 0.2, 0.034], [R * 0.45, a + s * 0.17, 0.026], [R, a + s * 0.24, 0.03]], front, 0.035))),
  // spokes that split like a Y
  fork: (R, front) =>
    fan(7, (a) => [
      bar([[0.045, a, 0.046], [R * 0.5, a, 0.034]], front, 0.04),
      ...[-1, 1].map((s) => bar([[R * 0.46, a + s * 0.02, 0.024], [R * 0.75, a + s * 0.12, 0.022], [R, a + s * 0.23, 0.026]], front, 0.035)),
    ]),
  // ten straight spokes
  star: (R, front) => fan(10, (a) => bar([[0.05, a, 0.03], [R * 0.6, a, 0.024], [R, a, 0.034]], front, 0.04)),
  // bent blades that all lean one way
  blade: (R, front) => fan(9, (a) => bar([[0.05, a, 0.05], [R * 0.4, a + 0.14, 0.052], [R * 0.75, a + 0.32, 0.05], [R, a + 0.42, 0.062]], front, 0.03)),
  // broad closed spokes, for less drag
  aero: (R, front) => fan(5, (a) => [bar([[0.05, a, 0.06], [R * 0.45, a, 0.135], [R, a, 0.2]], front, 0.022), bar([[R * 0.5, a + 0.63, 0.012], [R, a + 0.63, 0.03]], front, 0.02)]),
  // the round holes of the eighties
  dial: null,
};

export function buildWheel({ r, width, rim, style, dish = 0.03 }, low = false) {
  const round = low ? 32 : 56;
  const w = width / 2,
    R = rim;
  const parts = new Map();
  const tread = r,
    wall = r - 0.012;
  // tyre from the inner bead over the tread to the outer bead, with grooves
  const groove = (x) => [[tread, x - 0.007], [tread - 0.007, x - 0.005], [tread - 0.007, x + 0.005], [tread, x + 0.007]];
  parts.set(
    'tyre',
    face(
      turned(
        [[R - 0.004, -w + 0.02], [R + 0.012, -w + 0.004], [(R + r) / 2, -w - 0.007], [wall - 0.012, -w + 0.004], [wall, -w + 0.014], [tread, -w + 0.034], ...groove(-w * 0.5), ...groove(-w * 0.12), ...groove(w * 0.26), ...groove(w * 0.62), [tread, w - 0.034], [wall, w - 0.014], [wall - 0.012, w - 0.004], [(R + r) / 2, w + 0.007], [R + 0.014, w - 0.002], [R + 0.004, w - 0.008], [R - 0.004, w - 0.02]],
        round,
      ),
    ),
  );
  // rim: a deep barrel with a bright edge
  const lip = w - 0.012;
  parts.set(
    'rim',
    face(turned([[R + 0.004, lip - 0.004], [R + 0.002, lip], [R - 0.012, lip], [R - 0.018, lip - 0.012], [R - 0.024, lip - 0.05], [R - 0.03, -w * 0.4], [R - 0.012, -w + 0.02]], round)),
  );
  const front = (q) => lip - 0.012 - dish * (1 - (q / R) ** 1.6) * (1 - Math.max(0, 0.14 - q) * 2.4);
  if (style === 'dial') {
    // a solid dish with five round holes
    const m = new Mesh(),
      holes = 5,
      N = low ? 90 : 160,
      K = low ? 12 : 20;
    for (let k = 0; k <= K; k++)
      for (let i = 0; i <= N; i++) {
        const q = 0.03 + (R - 0.05) * (k / K),
          a = (i / N) * Math.PI * 2;
        m.add(front(q), Math.cos(a) * q, Math.sin(a) * q, 1, 0, 0, 0, 0);
      }
    for (let k = 0; k < K; k++)
      for (let i = 0; i < N; i++) {
        const a = k * (N + 1) + i,
          b = a + N + 1;
        m.tri.push([a, b, a + 1], [a + 1, b, b + 1]);
      }
    const hole = (p) => {
      let d = 1;
      for (let i = 0; i < holes; i++) {
        const a = (i / holes) * Math.PI * 2;
        d = Math.min(d, Math.hypot(p[1] - Math.cos(a) * R * 0.63, p[2] - Math.sin(a) * R * 0.63) - R * 0.235);
      }
      return d;
    };
    const [out, dish2] = m.cut(hole);
    parts.get('rim').join(face(dish2));
    parts.get('rim').join(out.walls((p) => [p[0] - 0.035, ...p.slice(1)]));
  } else parts.get('rim').join(STYLES[style](R - 0.018, front));
  // hub, nuts
  const h = front(0.03);
  parts.get('rim').join(face(turned([[0.066, h - 0.05], [0.064, h - 0.006], [0.058, h - 0.001], [0.034, h - 0.001]], 32)));
  parts.set('cap', face(turned([[0.034, h - 0.004], [0.032, h + 0.006], [0.001, h + 0.01]], 28)));
  const nuts = new Mesh();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    nuts.join(face(turned([[0.008, h - 0.004], [0.008, h + 0.006], [0.001, h + 0.006]], 6)).map((p) => [p[0], p[1] + Math.cos(a) * 0.047, p[2] + Math.sin(a) * 0.047, ...p.slice(3)]));
  }
  parts.get('cap').join(nuts);
  // brake disc, with slots
  const D = R * 0.84,
    x = lip - 0.105;
  parts.set('disc', face(turned([[0.07, x + 0.012], [0.095, x + 0.012], [0.1, x], [D, x], [D, x - 0.03], [0.1, x - 0.03]], round, false)));
  const slots = new Mesh();
  for (let i = 0; i < 12; i++)
    slots.join(bar([[0.115, (i / 12) * Math.PI * 2, 0.004], [D * 0.7, (i / 12) * Math.PI * 2 + 0.2, 0.004], [D - 0.012, (i / 12) * Math.PI * 2 + 0.34, 0.004]], () => x + 0.0015, 0.0008));
  parts.set('slots', slots);
  // caliper: stays still, so it is a piece of its own
  const cal = new Mesh(),
    N = 12,
    a0 = -2.1,
    a1 = -1;
  const prof = [[D + 0.018, x - 0.045], [D + 0.022, x - 0.02], [D + 0.02, x + 0.03], [D + 0.006, x + 0.036], [D * 0.7, x + 0.034], [D * 0.68, x + 0.012]];
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((a1 - a0) * i) / N;
    for (const [q, xx] of prof) cal.add(xx, Math.cos(a) * q * -1 * -1, Math.sin(a) * q, 0, 0, 0, 0, 0);
  }
  for (let i = 0; i < N; i++)
    for (let k = 0; k < prof.length - 1; k++) {
      const a = i * prof.length + k,
        b = a + prof.length;
      cal.tri.push([a, a + 1, b], [a + 1, b + 1, b]);
    }
  for (const e of [0, N]) {
    const s = e * prof.length;
    for (let k = 1; k < prof.length - 1; k++) cal.tri.push([s, s + k, s + k + 1]);
  }
  const solid = flat(cal);
  for (let i = 0; i < solid.tri.length; i++) {
    const p = solid.tri[i].map((q) => solid.v[q]),
      mid = (a0 + a1) / 2,
      c = [x, Math.cos(mid) * D * 0.86, Math.sin(mid) * D * 0.86];
    if ((p[0][0] - c[0]) * p[0][3] + (p[0][1] - c[1]) * p[0][4] + (p[0][2] - c[2]) * p[0][5] < 0) {
      for (const q of p) [q[3], q[4], q[5]] = [-q[3], -q[4], -q[5]];
      const t = solid.tri[i];
      solid.tri[i] = [t[0], t[2], t[1]];
    }
  }
  return { spin: parts, still: new Map([['caliper', solid]]) };
}
