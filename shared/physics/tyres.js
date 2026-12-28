// How a tyre grips: more slip gives more force up to a peak, then it slides and gives a little less.
const PEAK_SLIP = 0.11, // spinning or locking, as a share of the speed
  PEAK_ANGLE = 0.145; // tangent of the angle between where the wheel points and where it goes
const SLIDING = 0.84; // grip left when it slides completely
export const TYRE = { PEAK_SLIP, PEAK_ANGLE };

/** Force as a share of the grip, for a combined slip of p (1 is the peak). */
export const bite = (p) => (p < 1 ? 1.5 * p - 0.5 * p * p * p : SLIDING + (1 - SLIDING) / (1 + 0.7 * (p - 1) ** 2));

/**
 * One wheel for one small step. Works the wheel's spin out together with the force, so it stays calm at any speed.
 * w: { spin }. Returns the force forwards and to the left, in the wheel's own directions, and how much it slides.
 */
export function roll(w, { load, grip, radius, inertia, along, across, drive, brake }, dt) {
  const v = Math.max(Math.abs(along), 3),
    slip = (w.spin * radius - along) / v,
    angle = across / v;
  const p = Math.hypot(slip / PEAK_SLIP, angle / PEAK_ANGLE),
    pull = load * grip * (p > 1e-4 ? bite(p) / p : 1.5);
  const kx = pull / (PEAK_SLIP * v),
    ky = pull / (PEAK_ANGLE * v);
  const f = dt / inertia,
    before = w.spin;
  let spin = (before + f * (drive + kx * along * radius)) / (1 + f * kx * radius * radius);
  const stop = f * brake;
  spin = Math.abs(spin) <= stop ? 0 : spin - Math.sign(spin) * stop;
  w.spin = spin;
  // the force can never be more than the tyre holds
  const limit = load * grip;
  let fx = kx * (spin * radius - along),
    fy = -ky * across;
  const size = Math.hypot(fx, fy);
  if (size > limit) {
    fx *= limit / size;
    fy *= limit / size;
  }
  return { fx, fy, slide: p };
}
