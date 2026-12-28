// Small maths used by the server, the physics and the pictures.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Moves a towards b, at the same speed on every frame rate. */
export const ease = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
/** The shortest way from one heading to another, between -PI and PI. */
export const turn = (from, to) => {
  const d = (to - from) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
};
/** The remainder that is never negative. */
export const wrap = (v, n) => ((v % n) + n) % n;

/** Random numbers that are the same on every device for the same seed. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (x, y, seed) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth hills between -1 and 1. */
export function noise(x, y, seed = 1) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j,
    a = u * u * u * (u * (u * 6 - 15) + 10),
    b = v * v * v * (v * (v * 6 - 15) + 10);
  const top = lerp(hash(i, j, seed), hash(i + 1, j, seed), a),
    low = lerp(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), a);
  return lerp(top, low, b) * 2 - 1;
}
/** Several sizes of hills on top of each other. */
export function hills(x, y, seed = 1, layers = 4) {
  let sum = 0,
    size = 0.5;
  for (let k = 0; k < layers; k++) {
    sum += noise(x, y, seed + k * 17) * size;
    x *= 2.03;
    y *= 2.03;
    size *= 0.5;
  }
  return sum;
}
