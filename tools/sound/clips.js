// Which pieces of the recordings the game uses for everything except engines.
import { SR, level, load, loop, rms, steady } from './dsp.js';

/** A loop of the most even part. */
const even = (name, long, { from = 0, to, fade = 0.5, want = 0.14, ...filter } = {}) => {
  const x = load(name, filter),
    s = Math.round(steady(x, long + fade, from, to) * SR);
  return level(loop(x.slice(s, s + Math.round((long + fade) * SR)), Math.round(fade * SR)), want);
};
/** One sound, from where it begins between a and b. snap: from its strongest moment there, so that it strikes at once. dense: how loud its first moment becomes, 0 to 1; what is too quiet for that is pressed together. */
const hit = (name, a, b, long, { pre = 0.004, want = 0.2, snap = false, dense = 0, ...filter } = {}) => {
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
  if (!dense) return level(y, want);
  const most = y.reduce((a, v) => Math.max(a, Math.abs(v)), 0),
    press = (d) => y.map((v) => (Math.tanh((v / most) * d) / Math.tanh(d)) * 0.92);
  let d = 1;
  while (d < 14 && rms(press(d), 0, Math.round(0.12 * SR)) < dense) d *= 1.15;
  return press(d);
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
    grind: strokes('metalOnConcrete', [[3.55, 4.45], [8.05, 8.65], [4.8, 5.3], [9.35, 9.9], [6.75, 7.3], [10.85, 11.4], [12.2, 12.65]], 0.17, { hp: 90, lp: 11000 }),
    groan: even('railScrape', 2.4, { from: 0.4, to: 3.5, fade: 0.5 }),
    mush: even('dirt', 1.3, { hp: 60, lp: 5000, from: 0.5, to: 5, fade: 0.4 }),
    rush: even('windNoise', 5, { from: 10, to: 60, fade: 1 }),
    crowd: even('crowdD', 9, { hp: 180, fade: 2, want: 0.16 }),
  },
  hits: {
    // every crash: the weight, the body of the car (a knock or a crunch), what it hit, and what falls off
    thump: [hit('thud', 0.15, 0.3, 0.32, { lp: 500, dense: 0.42 }), hit('rockSmash', 4.15, 4.35, 0.35, { lp: 240, dense: 0.42 }), hit('bangs', 7.9, 8.1, 0.35, { lp: 280, dense: 0.42 })],
    knock: [hit('doorHit', 0.05, 0.2, 0.28, { dense: 0.32 }), hit('hoodHit', 0.2, 0.4, 0.42, { dense: 0.32 }), hit('bangs', 1.4, 1.6, 0.42, { dense: 0.32 }), hit('bangs', 4.85, 5.05, 0.4, { dense: 0.32 })],
    crunch: [hit('crashA', 0.36, 0.5, 1.4, { dense: 0.34 }), hit('crashGlass', 0, 0.1, 1.1, { dense: 0.34 }), hit('crashOut', 3.6, 3.8, 1.2, { dense: 0.34 }), hit('crashB', 0, 0.12, 0.9, { dense: 0.34 }), hit('crashShort', 0, 0.05, 0.55, { dense: 0.34 })],
    car: [hit('lightCrash', 0.46, 0.62, 1.1, { dense: 0.3 }), hit('steelHit', 0.03, 0.12, 0.6, { dense: 0.3 }), hit('lightCrash', 4.42, 4.6, 0.6, { dense: 0.3 }), hit('metalHit', 0.15, 0.25, 0.5, { dense: 0.3 })],
    concrete: [hit('rockSmash', 0.33, 0.45, 0.6, { dense: 0.34 }), hit('rockSmash', 2.62, 2.75, 0.6, { dense: 0.34 }), hit('rockSmash', 6.65, 6.8, 0.7, { dense: 0.34 }), hit('rubble', 0, 0.12, 1.2, { dense: 0.34 })],
    stone: [hit('stones', 7.83, 7.95, 0.35, { dense: 0.26 }), hit('stones', 9.48, 9.62, 0.35, { dense: 0.26 }), hit('stones', 13.07, 13.2, 0.35, { dense: 0.26 }), hit('rockSmash', 6.65, 6.8, 0.6, { hp: 90, dense: 0.26 })],
    rail: [hit('steelHit', 0.03, 0.12, 1.2, { dense: 0.3 }), hit('metalHit', 0.15, 0.25, 0.9, { dense: 0.3 }), hit('lightCrash', 0.46, 0.62, 1.5, { dense: 0.3 }), hit('bangs', 13.8, 13.95, 0.6, { dense: 0.3 })],
    snow: [hit('snowA', 0, 0.05, 0.5, { dense: 0.24 }), hit('snowB', 0, 0.1, 0.7, { dense: 0.24 }), hit('snowC', 0, 0.1, 0.7, { dense: 0.24 })],
    plastic: [hit('toyCrash', 0, 0.05, 0.2, { dense: 0.26 }), hit('plasticDrop', 0.5, 0.6, 0.35, { dense: 0.26 }), hit('plasticFall', 0.17, 0.27, 0.4, { dense: 0.26 }), hit('bricks', 2.2, 2.45, 0.3, { dense: 0.26 }), hit('bricks', 0.85, 1.1, 0.35, { dense: 0.26 })],
    bits: [hit('headlight', 10.14, 10.25, 0.9), hit('scrapMetal', 2.5, 2.6, 0.9, { want: 0.14 }), hit('scrapMetal', 4.75, 4.85, 1, { want: 0.14 }), hit('crashGlass', 0.85, 0.95, 1)],
    pop: [hit('blowout', 0, 0.6, 0.28, { lp: 2600 }), hit('blowout', 2.4, 3.2, 0.24, { lp: 2600 })],
    // things beside the road that cars knock over
    wood: [hit('crateC', 0, 0.2, 0.9, { dense: 0.3 }), hit('crateD', 0, 0.1, 0.7, { dense: 0.3 }), hit('planks', 0.2, 0.4, 1.1, { dense: 0.3 }), hit('crateB', 0, 0.05, 0.4, { dense: 0.28 }), hit('crateA', 0, 0.05, 0.35, { dense: 0.28 })],
    tin: [hit('tankHit', 0.02, 0.12, 0.9, { dense: 0.26 }), hit('binTaps', 37.4, 37.9, 0.7, { dense: 0.26 }), hit('binToss', 1.8, 2.2, 0.8, { dense: 0.26 }), hit('binTaps', 33.2, 33.7, 0.7, { dense: 0.26 }), hit('binToss', 27.9, 28.4, 0.9, { dense: 0.26 })],
    pot: [hit('potBreak', 2.8, 3, 0.9, { dense: 0.3 }), hit('potBreak', 5.8, 6.1, 0.8, { dense: 0.3 }), hit('potBreak', 8.9, 9.2, 0.7, { dense: 0.3 }), hit('cupBreak', 0.1, 0.3, 0.9, { dense: 0.26 })],
    straw: [hit('grass', 5.6, 5.8, 0.5, { dense: 0.2 }), hit('grass', 7.4, 7.6, 0.5, { dense: 0.2 }), hit('grass', 2.8, 3, 0.5, { dense: 0.2 })],
    foam: [hit('partsBreak', 15.2, 15.5, 0.4, { dense: 0.24 }), hit('partsBreak', 25.2, 25.6, 0.4, { dense: 0.24 }), hit('planks', 0.35, 0.5, 0.3, { hp: 400, dense: 0.24 })],
    whoosh: [hit('whooshA', 0, 0.1, 0.5, { want: 0.2 }), hit('whooshB', 0.5, 0.65, 1, { pre: 0.05, want: 0.2 })],
    roar: [hit('crowdA', 1.6, 2.2, 4.5, { pre: 0.3, hp: 150, want: 0.17 }), hit('crowdC', 4.7, 5.1, 4, { pre: 0.3, hp: 150, want: 0.17 }), hit('crowdB', 20.2, 20.9, 4.5, { pre: 0.4, hp: 150, want: 0.17 })],
    airhorn: [hit('airhorn', 0, 0.05, 1.5, { hp: 200, want: 0.12 })],
    shutter: [hit('shutter', 0.15, 0.3, 0.12, { hp: 300, want: 0.12 }), hit('shutter', 0.75, 0.9, 0.12, { hp: 300, want: 0.12 }), hit('shutterB', 0.45, 0.6, 0.35, { hp: 300, want: 0.12 })],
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
