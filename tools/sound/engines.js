// Turns recordings of accelerating cars into even loops at several engine speeds. The game blends and bends them.
import { SR, at, level, load, loop, rms, steady } from './dsp.js';

/** Where the engine note is in each recording: from second a (hz fa) to second b (hz fb). red: its pitch at full revs. */
const PULLS = {
  wedge: { from: 'speeding', a: 11.0, b: 16.7, fa: 136, fb: 240, red: 375, bands: 4 },
  strada: { from: 'race', a: 7.9, b: 15.0, fa: 104, fb: 204, red: 345, bands: 5 },
  granturo: { from: 'jag', a: 18.9, b: 21.3, fa: 92, fb: 144, red: 262, bands: 3 },
  titan: { from: 'tbird', a: 5.45, b: 9.32, fa: 149, fb: 228, red: 290, bands: 4 },
};
const IDLES = {
  wedge: ['v12a', 1.8, 10, 30],
  strada: ['sportIdle', 1.8, 10, 40],
  granturo: ['v12a', 1.8, 8, 30],
  titan: ['loud', 1.8, 3, 12],
};

/** Follows the engine note. Returns hz(t). */
function follow(x, { a, b, fa, fb }) {
  const hop = 0.02,
    win = 0.14,
    list = [];
  let f = fa;
  for (let t = a; t <= b; t += hop) {
    const i0 = Math.round((t - win / 2) * SR),
      n = Math.round((win * SR) / 4),
      goal = fa * (fb / fa) ** ((t - a) / (b - a));
    let best = [-1, f];
    for (let k = -14; k <= 14; k++) {
      const c = f * (1 + k * 0.0035);
      let sum = 0;
      for (const [h, w] of [[1, 1], [2, 1], [3, 0.7], [4, 0.5]]) {
        let re = 0,
          im = 0;
        const step = (2 * Math.PI * c * h * 4) / SR;
        for (let j = 0; j < n; j++) {
          const v = x[i0 + j * 4] * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / n));
          re += v * Math.cos(step * j);
          im += v * Math.sin(step * j);
        }
        sum += w * Math.hypot(re, im);
      }
      sum *= Math.exp(-((Math.log(c / goal) / 0.16) ** 2)); // stay near the line seen in the picture
      if (sum > best[0]) best = [sum, c];
    }
    f = f + (best[1] - f) * 0.5;
    list.push(f);
  }
  return (t) => {
    const p = Math.max(0, Math.min(list.length - 1.001, (t - a) / hop)),
      i = Math.floor(p);
    return list[i] + (list[i + 1] - list[i]) * (p - i);
  };
}
/** An even loop around second t: the rising pitch is flattened to hz(t). */
function flat(x, hz, t, a, b) {
  const base = hz(t),
    turns = Math.max(24, Math.round((base * 1.05) / 12) * 12),
    n = Math.round((turns * SR) / base),
    f = (turns * SR) / n,
    fade = Math.round(0.3 * SR),
    all = n + fade,
    y = new Float32Array(all);
  // start so that t is in the middle, but inside the passage
  let p = Math.max(a, Math.min(b - all / SR - 0.02, t - all / SR / 2));
  for (let i = 0; i < all; i++) {
    y[i] = at(x, p * SR);
    p += f / hz(p) / SR;
  }
  // even loudness as well
  const w = Math.round(0.12 * SR),
    e = [];
  for (let i = 0; i < all; i += w) e.push(rms(y, i, Math.min(all, i + w)));
  const mean = rms(y);
  for (let i = 0; i < all; i++) {
    const q = Math.max(0, Math.min(e.length - 1.001, i / w - 0.5)),
      j = Math.floor(q);
    y[i] *= mean / (e[j] + ((e[j + 1] ?? e[j]) - e[j]) * (q - j) + 1e-5);
  }
  return { hz: f, x: level(loop(y, fade), 0.17) };
}
/** { wedge: { red, idle, bands: [{ hz, x }] }, ..., volt } */
export function engines() {
  const out = {};
  for (const [id, p] of Object.entries(PULLS)) {
    const x = load(p.from, { hp: 45 }),
      hz = follow(x, p),
      bands = [];
    for (let i = 0; i < p.bands; i++) bands.push(flat(x, hz, p.a + (p.b - p.a) * ((i + 0.5) / p.bands), p.a, p.b));
    const [name, long, from, to] = IDLES[id],
      q = load(name, { hp: 35 }),
      s = Math.round(steady(q, long + 0.5, from, to) * SR);
    out[id] = { red: p.red, bands, idle: level(loop(q.slice(s, s + (long + 0.4) * SR), Math.round(0.4 * SR)), 0.17) };
  }
  // the electric car: the two clear notes of a running motor, played much higher
  const m = load('fast1', { hp: 120, lp: 900 }).slice(1.2 * SR, 4.9 * SR);
  out.volt = { red: 1050, bands: [{ hz: 184, x: level(loop(m, Math.round(0.5 * SR)), 0.17) }], idle: null };
  return out;
}
