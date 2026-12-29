// Makes the sounds of the game out of open recordings: node tools/sounds.js (needs ffmpeg).
// First: node tools/sounds-get.js. Out: client/public/assets/sound/*.mp3 and client/src/sound/clips.json (where each piece is).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { EFFECTS, PLACES } from './sound/clips.js';
import { SR } from './sound/dsp.js';
import { engines } from './sound/engines.js';

const OUT = 'client/public/assets/sound/',
  PAD = Math.round(0.12 * SR);
mkdirSync(OUT, { recursive: true });
/** Puts pieces one after another. A loop gets a bit of itself on both sides, so the few lost samples of an mp3 do no harm. */
class Tape {
  constructor() {
    this.parts = [];
    this.n = 0;
  }
  _add(x) {
    const from = this.n;
    this.parts.push(x);
    this.n += x.length;
    return from;
  }
  loop(x) {
    this._add(x.slice(-PAD));
    const s = this._add(x);
    this._add(x.slice(0, PAD));
    this._add(new Float32Array(PAD));
    return [+(s / SR).toFixed(5), x.length];
  }
  hit(x) {
    const s = this._add(x);
    this._add(new Float32Array(PAD));
    return [+(s / SR).toFixed(5), x.length];
  }
  save(name, rate) {
    const all = new Float32Array(this.n);
    let i = 0;
    for (const p of this.parts) {
      all.set(p, i);
      i += p.length;
    }
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-b:a', rate, `${OUT}${name}.mp3`], { input: Buffer.from(all.buffer) });
    console.log(name, (this.n / SR).toFixed(1), 's');
  }
}
const clips = { engines: {}, loops: {}, hits: {}, places: {} };
let t = new Tape();
for (const [id, e] of Object.entries(engines())) {
  clips.engines[id] = { red: e.red, idle: e.idle && t.loop(e.idle), bands: e.bands.map((b) => [+b.hz.toFixed(3), ...t.loop(b.x)]) };
  console.log(id, e.bands.map((b) => b.hz.toFixed(1)).join(' '));
}
t.save('engines', '112k');
t = new Tape();
const fx = EFFECTS();
for (const [k, x] of Object.entries(fx.loops)) clips.loops[k] = t.loop(x);
for (const [k, list] of Object.entries(fx.hits)) clips.hits[k] = list.map((x) => t.hit(x));
t.save('effects', '144k');
for (const [id, p] of Object.entries(PLACES())) {
  t = new Tape();
  clips.places[id] = { bed: t.loop(p.bed), some: p.some.map((x) => t.hit(x)) };
  t.save(id, '80k');
}
writeFileSync('client/src/sound/clips.json', `${JSON.stringify(clips)}\n`);
