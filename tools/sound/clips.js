// Which pieces of the recordings the game uses for everything except engines.
import { SR, level, load, loop, rms, steady } from './dsp.js';

/** A loop of the most even part. */
const even = (name, long, { from = 0, to, fade = 0.5, want = 0.14, ...filter } = {}) => {
  const x = load(name, filter),
    s = Math.round(steady(x, long + fade, from, to) * SR);
  return level(loop(x.slice(s, s + Math.round((long + fade) * SR)), Math.round(fade * SR)), want);
};
/** One sound, from where it begins between a and b. snap: from its strongest moment there, so that it strikes at once. */
const hit = (name, a, b, long, { pre = 0.004, want = 0.2, snap = false, ...filter } = {}) => {
  const x = load(name, filter),
    w = Math.round(0.004 * SR);
  let peak = 0,
    s = Math.round(a * SR);
  for (let i = s; i < b * SR; i += w) peak = Math.max(peak, rms(x, i, i + w));
  while (s < b * SR && rms(x, s, s + w) < peak * (snap ? 0.85 : 0.35)) s += w;
  s = Math.max(0, s - Math.round(pre * SR));
  const y = x.slice(s, s + Math.round(long * SR)),
    out = Math.round(y.length * 0.3);
  for (let i = 0; i < out; i++) y[y.length - 1 - i] *= Math.sin(((i / out) * Math.PI) / 2);
  for (let i = 0; i < 60; i++) y[i] *= i / 60;
  return level(y, want);
};

/** A loop out of several strokes [from, to], each running into the next. */
const strokes = (name, list, fade, { want = 0.16, ...filter } = {}) => {
  const x = load(name, filter),
    f = Math.round(fade * SR),
    all = list.map(([a, b]) => level(x.slice(Math.round(a * SR), Math.round(b * SR)), want));
  const out = new Float32Array(all.reduce((n, y) => n + y.length - f, f));
  let at = 0;
  all.forEach((y, k) => {
    for (let i = 0; i < y.length; i++) {
      const up = k && i < f ? Math.sin(((i / f) * Math.PI) / 2) : 1,
        down = k < all.length - 1 && y.length - i < f ? Math.sin((((y.length - i) / f) * Math.PI) / 2) : 1;
      out[at + i] += y[i] * up * down;
    }
    at += y.length - f;
  });
  return level(loop(out, f), want);
};

export const EFFECTS = () => ({
  loops: {
    skid: even('skidHeavy', 2.6, { hp: 480, from: 26, to: 33, fade: 0.6 }),
    skid2: even('skidCorners', 2.2, { hp: 480, fade: 0.5 }),
    dirt: even('dirt', 1.3, { hp: 90, from: 0.5, to: 5, fade: 0.4 }),
    wet: even('wetRoad', 4, { hp: 350, from: 6, to: 13, fade: 0.8 }),
    roll: even('cart', 1.7, { hp: 70, from: 33.6, to: 37, fade: 0.4 }), // small wheels on a hard, hollow track
    scrape: strokes('scrapes', [[6.05, 6.95], [9, 9.6], [13.6, 14.4], [16.05, 16.9], [19, 19.5], [11.2, 11.9]], 0.16, { hp: 120, lp: 9000 }),
    rush: even('windNoise', 5, { from: 10, to: 60, fade: 1 }),
  },
  hits: {
    thump: [hit('hood', 15.4, 15.7, 0.35, { lp: 420, want: 0.3 }), hit('hood', 19.3, 19.55, 0.3, { lp: 420, want: 0.3 }), hit('hood', 9.6, 9.9, 0.35, { lp: 420, want: 0.3 })],
    car: [hit('bump', 0.05, 0.4, 1.1), hit('fourCrashes', 0.45, 0.9, 1.5), hit('fourCrashes', 5.6, 5.9, 1.7), hit('glassCrash', 0, 0.3, 1.8)],
    wall: [hit('bigCrash', 0.6, 1, 1.2, { snap: true }), hit('fourCrashes', 12.6, 13, 1.3, { snap: true }), hit('sweetener', 0.4, 0.8, 0.9), hit('crashHeavy', 0.3, 0.8, 1.5, { snap: true })],
    dent: [hit('hood', 12.2, 12.5, 0.4), hit('hood', 16.25, 16.55, 0.45), hit('hood', 7.95, 8.2, 0.4), hit('bump', 0.9, 1.1, 0.4)],
    graze: [hit('swipe', 0, 0.2, 0.36), hit('swipe', 1.1, 1.35, 0.36), hit('swipe', 1.48, 1.65, 0.4)],
    bits: [hit('crunch', 3.35, 3.6, 0.95, { hp: 500, want: 0.14 }), hit('crunch', 4.5, 4.75, 0.9, { hp: 500, want: 0.14 }), hit('crunch', 6.88, 7.1, 0.6, { hp: 500, want: 0.14 })],
    brick: [hit('bricks', 0, 0.3, 0.4), hit('bricks', 0.85, 1.1, 0.35), hit('bricks', 2.2, 2.45, 0.3), hit('bricks', 3.3, 3.4, 0.25), hit('bricks', 3.75, 3.9, 0.22)],
    pop: [hit('blowout', 0, 0.6, 0.28, { lp: 2600 }), hit('blowout', 2.4, 3.2, 0.24, { lp: 2600 })],
    gear: [hit('gear', 5.3, 6.3, 0.22, { hp: 200 }), hit('gear', 9.2, 10, 0.22, { hp: 200 }), hit('gear', 11.3, 12, 0.22, { hp: 200 })],
    count: [hit('horn', 7.6, 8, 0.2)],
    go: [hit('horn', 8, 8.4, 0.75)],
    lap: [hit('bell', 6.2, 7, 1.3)],
    cheer: [hit('cheer', 0.4, 2, 5.5, { want: 0.14 })],
    horn: [hit('horn2', 2.4, 3.2, 0.6), hit('horn2', 0, 0.8, 0.6)],
  },
});
/** The background of each arena. bed: always there. now and then: single sounds. */
export const PLACES = () => ({
  neon: { bed: even('rain', 10, { from: 30, to: 46, fade: 2 }), some: [hit('thunder', 1.2, 2, 8, { lp: 1200, want: 0.12 }), hit('traffic', 20, 21, 6, { pre: 0.2, want: 0.08 })] },
  touge: { bed: even('windTrees', 12, { from: 20, to: 70, fade: 2, want: 0.09 }), some: [hit('forest', 0.2, 1.4, 1.9, { hp: 900, want: 0.06 }), hit('owl', 2.3, 3.5, 2.3, { want: 0.05 })] },
  cliffs: { bed: even('surf', 14, { from: 1, to: 41, fade: 3, want: 0.11 }), some: [hit('gulls', 1.2, 2, 1.5, { hp: 700, want: 0.06 }), hit('gulls', 45, 47, 3, { hp: 900, want: 0.05 })] },
  canyon: { bed: even('windDry', 12, { from: 30, to: 105, fade: 2, want: 0.1 }), some: [hit('hawk', 3.7, 4.6, 1.8, { hp: 500, want: 0.06 }), hit('hawk', 9, 10, 1.6, { hp: 500, want: 0.05 })] },
  alps: { bed: even('windCold', 12, { from: 4, to: 40, fade: 2, want: 0.11 }), some: [hit('owl', 6.2, 8, 2.2, { want: 0.05 })] },
  garden: { bed: even('gardenBirds', 14, { hp: 250, from: 8, to: 110, fade: 3, want: 0.08 }), some: [hit('bees', 26, 27, 3.2, { pre: 0.3, hp: 120, want: 0.05 }), hit('forest', 0.2, 1.4, 1.9, { hp: 900, want: 0.06 }), hit('gardenBirds', 142, 146, 2.4, { pre: 0.1, hp: 600, want: 0.06 })] },
  lounge: { bed: even('clock', 12, { hp: 60, from: 2, to: 25, fade: 1, want: 0.03 }), some: [hit('meows', 0, 0.6, 1.3, { hp: 150, want: 0.09 }), hit('meows', 2, 2.8, 1.3, { hp: 150, want: 0.08 }), hit('meows', 13, 13.6, 1.4, { hp: 150, want: 0.08 }), hit('purr', 4, 6, 4, { pre: 0.2, hp: 40, want: 0.07 })] },
  circuit: { bed: even('woodshop', 14, { hp: 60, lp: 5000, from: 40, to: 200, fade: 3, want: 0.06 }), some: [hit('pipes', 1, 2.6, 0.9, { lp: 2600, want: 0.04 }), hit('clock', 28, 30, 3, { hp: 60, want: 0.05 })] },
});
