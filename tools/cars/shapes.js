// Flat shapes for cutting. Each is a function of a point that is negative inside and grows with the distance outside.
export const circle = (cx, cy, r) => (x, y) => Math.hypot(x - cx, y - cy) - r;

/** A polygon with rounded corners. The corners are cut off by r and rounded back. */
export function poly(points, r = 0) {
  const n = points.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = points[i],
      [c, d] = points[(i + 1) % n];
    area += a * d - c * b;
  }
  const p = area > 0 ? points : [...points].reverse();
  // move every side inwards by r, then grow again by r: that rounds the corners
  const q = r
    ? p.map((b, i) => {
        const a = p[(i + n - 1) % n],
          c = p[(i + 1) % n];
        const u = unit(a, b),
          v = unit(b, c),
          n1 = [-u[1], u[0]],
          n2 = [-v[1], v[0]],
          k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
        return [b[0] + ((n1[0] + n2[0]) / Math.max(k, 0.3)) * r, b[1] + ((n1[1] + n2[1]) / Math.max(k, 0.3)) * r];
      })
    : p;
  return (x, y) => {
    let d = Infinity,
      inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = q[i],
        [bx, by] = q[j],
        ex = bx - ax,
        ey = by - ay,
        wx = x - ax,
        wy = y - ay;
      const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
      d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return (inside ? -d : d) - r;
  };
}
const unit = (a, b) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};
export const both = (f, g) => (x, y) => Math.max(f(x, y), g(x, y));
export const either = (f, g) => (x, y) => Math.min(f(x, y), g(x, y));

// Seen from one side. The corner's normal has to look that way.
export const side = (f) => [(p) => f(p[2], p[1]), (p) => p[3] > 0.25];
export const front = (f) => [(p) => f(Math.abs(p[0]), p[1]), (p) => p[5] > 0.12 && p[2] > -0.3];
export const rear = (f) => [(p) => f(Math.abs(p[0]), p[1]), (p) => p[5] < -0.2 && p[2] < 0.2];
export const top = (f) => [(p) => f(Math.abs(p[0]), p[2]), (p) => p[4] > 0.2];
/** A line with a width, through points. */
export function stroke(points, wide) {
  return (x, y) => {
    let d = Infinity;
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, ay] = points[i],
        ex = points[i + 1][0] - ax,
        ey = points[i + 1][1] - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
      d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t));
    }
    return d - wide / 2;
  };
}
