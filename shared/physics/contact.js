// Cars touching each other. Every device works out only what happens to its own car.
const BOUNCE = 0.25;

/** Three circles along the length of a car stand in for its shape. */
const circles = (o, size) => {
  const r = size[0] * 0.52,
    d = size[2] / 2 - r,
    s = Math.sin(o.yaw),
    c = Math.cos(o.yaw);
  return [d, 0, -d].map((a) => ({ x: o.x + s * a, z: o.z + c * a, r, a }));
};

/** me: a CarBody. other: { x, y, z, yaw, vx, vz, spec }. Returns how hard they hit, in metres a second. */
export function touch(me, other) {
  const reach = (me.spec.size[2] + other.spec.size[2]) / 2 + 0.3;
  if (Math.abs(me.x - other.x) > reach || Math.abs(me.z - other.z) > reach || Math.abs(me.y - other.y) > 1.6) return 0;
  let deep = 0,
    best = null;
  for (const p of circles(me, me.spec.size))
    for (const q of circles(other, other.spec.size)) {
      const dx = p.x - q.x,
        dz = p.z - q.z,
        d = Math.hypot(dx, dz) || 0.01,
        over = p.r + q.r - d;
      if (over > deep) {
        deep = over;
        best = { nx: dx / d, nz: dz / d, p };
      }
    }
  if (!best) return 0;
  const { nx, nz, p } = best;
  const share = other.spec.mass / (me.spec.mass + other.spec.mass);
  me.x += nx * deep * 0.5;
  me.z += nz * deep * 0.5;
  const rx = p.x - me.x,
    rz = p.z - me.z;
  const vx = me.vx + me.spin * rz - other.vx,
    vz = me.vz - me.spin * rx - other.vz,
    into = -(vx * nx + vz * nz);
  if (into <= 0) return 0;
  const push = (1 + BOUNCE) * into * share;
  me.vx += nx * push;
  me.vz += nz * push;
  const arm = rz * nx - rx * nz;
  me.spin += Math.max(-0.7, Math.min(0.7, (arm * push * me.spec.mass * 0.35) / me.inertia));
  return into;
}
