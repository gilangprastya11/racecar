// Barriers beside the road. The car glances off and keeps going along them.
const BOUNCE = 0.12,
  RUB = 0.16,
  SCRAPE = 7; // metres a second lost every second along the barrier

/** Pushes a car back between the barriers. Returns how hard it hit, in metres a second. */
export function walls(car, dt) {
  const { track, spec } = car,
    [wide, , long] = spec.size;
  const road = track.at(car.s).yaw,
    rel = car.yaw - road,
    c = Math.cos(rel),
    s = Math.sin(rel);
  let hit = 0,
    touching = false;
  for (const a of [long * 0.47, -long * 0.47])
    for (const b of [wide * 0.47, -wide * 0.47]) {
      // corner of the car, along and across the road
      const lat = car.lat + a * s + b * c,
        side = Math.sign(lat),
        deep = Math.abs(lat) - track.edge;
      if (deep <= 0) continue;
      touching = true;
      const lx = Math.cos(road),
        lz = -Math.sin(road); // to the left of the road
      car.x -= lx * side * deep;
      car.z -= lz * side * deep;
      car.lat -= side * deep;
      const rx = a * Math.sin(car.yaw) + b * Math.cos(car.yaw),
        rz = a * Math.cos(car.yaw) - b * Math.sin(car.yaw);
      const vx = car.vx + car.spin * rz,
        vz = car.vz - car.spin * rx;
      const out = (vx * lx + vz * lz) * side;
      if (out <= 0) continue;
      const nx = -lx * side,
        nz = -lz * side; // back to the road
      const arm = rz * nx - rx * nz;
      const push = ((1 + BOUNCE) * out) / (1 / spec.mass + (arm * arm) / car.inertia);
      car.vx += (nx * push) / spec.mass;
      car.vz += (nz * push) / spec.mass;
      car.spin += Math.max(-0.9, Math.min(0.9, (arm * push) / car.inertia));
      const fx = Math.sin(road),
        fz = Math.cos(road),
        slip = car.vx * fx + car.vz * fz,
        rub = Math.sign(slip) * Math.min(Math.abs(slip) * 0.3, RUB * out);
      car.vx -= fx * rub;
      car.vz -= fz * rub;
      hit = Math.max(hit, out);
    }
  const fast = Math.hypot(car.vx, car.vz);
  if (touching && fast > 8) {
    const left = 1 - (SCRAPE * dt) / fast;
    car.vx *= left;
    car.vz *= left;
  }
  return hit;
}
