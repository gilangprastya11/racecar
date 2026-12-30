// How a place answers: a canyon rings for long, a living room only a little. Made here, no recordings.
import { random } from '../../../shared/maths.js';

// long: seconds until it is gone. wet: how much of it you hear. tone: 0 to 1, how bright. walls: seconds until the first answers.
const PLACES = {
  neon: { long: 1.7, wet: 0.2, tone: 0.5, walls: [0.05, 0.09, 0.14] },
  touge: { long: 0.9, wet: 0.08, tone: 0.3, walls: [0.08] },
  cliffs: { long: 1.3, wet: 0.09, tone: 0.4, walls: [0.11, 0.2] },
  canyon: { long: 2.8, wet: 0.24, tone: 0.42, walls: [0.16, 0.29, 0.41] },
  alps: { long: 1.6, wet: 0.09, tone: 0.18, walls: [0.22] },
  garden: { long: 0.4, wet: 0.05, tone: 0.3, walls: [0.03] },
  lounge: { long: 0.55, wet: 0.2, tone: 0.45, walls: [0.012, 0.021, 0.034] },
  circuit: { long: 0.8, wet: 0.24, tone: 0.6, walls: [0.015, 0.027, 0.04] },
};

function answer(ctx, { long, tone, walls }) {
  const rate = ctx.sampleRate,
    n = Math.round(long * rate),
    b = ctx.createBuffer(2, n, rate);
  for (let c = 0; c < 2; c++) {
    const x = b.getChannelData(c),
      rnd = random(7 + c * 31);
    let soft = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate,
        bright = tone * Math.exp(-t * 1.6); // high notes are gone first
      soft += (rnd() * 2 - 1 - soft) * (0.06 + bright * 0.8);
      x[i] = soft * Math.exp((-6.2 * t) / long) * Math.min(1, t / (walls[0] ?? 0.02)) * 0.5;
    }
    walls.forEach((w, k) => {
      const at = Math.round((w + c * 0.004 * (k % 2 ? 1 : -1)) * rate);
      for (let i = 0; i < 90 && at + i < n; i++) x[at + i] += (0.55 / (k + 1)) * (1 - i / 90) * (rnd() * 0.6 + 0.4);
    });
  }
  return b;
}

export class Echo {
  /** from: what is heard in the place. to: where it goes. */
  constructor(ctx, from, to) {
    this.ctx = ctx;
    this.send = ctx.createGain();
    this.send.gain.value = 0;
    this.room = ctx.createConvolver();
    for (const f of from) f.connect(this.send);
    this.send.connect(this.room).connect(to);
  }
  /** arena: or null for none. */
  set(arena) {
    if (arena === this.arena) return;
    this.arena = arena;
    const p = PLACES[arena];
    this.send.gain.value = p?.wet ?? 0;
    if (p) this.room.buffer = answer(this.ctx, p);
  }
}
