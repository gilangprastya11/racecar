// One engine: loops of a real car at several revs, blended and bent to the revs of now.
import { clamp } from '../../../shared/maths.js';
import { clips } from './bank.js';

const soft = (() => {
  // a little roughness at full throttle
  const c = new Float32Array(1025);
  for (let i = 0; i < 1025; i++) {
    const x = i / 512 - 1;
    c[i] = Math.tanh(x * 2.2) / Math.tanh(2.2);
  }
  return c;
})();

export class EngineSound {
  constructor(bank, file, car, out, own) {
    const { ctx } = bank;
    this.ctx = ctx;
    this.own = own;
    this.spec = clips.engines[car];
    this.pan = ctx.createStereoPanner();
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.Q.value = 0.4;
    const shape = ctx.createWaveShaper();
    shape.curve = soft;
    this.mix = ctx.createGain();
    this.mix.connect(shape).connect(this.tone).connect(this.gain).connect(this.pan).connect(out);
    this.voices = this.spec.bands.map(([hz, ...clip]) => this._voice(bank.loop(file, clip), hz));
    if (this.spec.idle) this.idle = this._voice(bank.loop(file, this.spec.idle), 0);
    if (car === 'volt')
      this.voices.push(this._voice(bank.loop(file, this.spec.bands[0].slice(1)), this.spec.bands[0][0] * 2.02)); // a second, lower note
    this.shifted = null;
    this.cut = 0;
  }
  _voice(source, hz) {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    source.connect(g).connect(this.mix);
    return { source, g: g.gain, hz };
  }
  /** p: pose. far: metres from the ear. side: -1 to 1. closing: metres a second towards the ear. */
  update(dt, p, { far = 0, side = 0, closing = 0 } = {}) {
    const now = this.ctx.currentTime,
      set = (param, v, slow = 0.04) => param.setTargetAtTime(v, now, slow),
      revs = clamp(p.rpm, 0.05, 1.08),
      bend = this.own ? 1 : 343 / (343 - clamp(closing, -90, 90)),
      hz = this.spec.red * revs;
    // equal loudness between neighbours
    const v = this.voices,
      electric = !this.idle,
      weights = v.map(() => 0);
    if (electric) {
      weights[0] = 0.2 + revs * 0.5;
      weights[1] = 0.35 * (1 - revs * 0.6);
    } else {
      let i = 0;
      while (i < v.length - 1 && hz > v[i + 1].hz) i++;
      const k = i === v.length - 1 ? 0 : clamp(Math.log(hz / v[i].hz) / Math.log(v[i + 1].hz / v[i].hz), 0, 1);
      weights[i] = Math.cos((k * Math.PI) / 2);
      if (i < v.length - 1) weights[i + 1] = Math.sin((k * Math.PI) / 2);
    }
    const low = electric ? 0 : clamp((0.34 - revs) / 0.17, 0, 1);
    v.forEach((x, i) => {
      set(x.g, weights[i] * Math.cos((low * Math.PI) / 2));
      set(x.source.playbackRate, clamp((hz / x.hz) * bend, 0.12, 6), 0.025);
    });
    if (this.idle) {
      set(this.idle.g, Math.sin((low * Math.PI) / 2) * 0.9);
      set(this.idle.source.playbackRate, clamp(0.75 + revs * 1.7, 0.6, 2) * bend, 0.03);
    }
    if (this.shifted !== null && p.shifted !== this.shifted) this.cut = 0.09;
    this.shifted = p.shifted;
    this.cut = Math.max(0, this.cut - dt);
    const load = clamp(p.load, 0, 1) * (this.cut > 0 ? 0.15 : 1);
    this.load = (this.load ?? 0) + (load - (this.load ?? 0)) * Math.min(1, dt * 14);
    const near = 1 / (1 + (far / 9) ** 1.5);
    set(this.tone.frequency, (900 + revs * 3200 + this.load * 7000) * (this.own ? 1 : 0.35 + 0.65 * near));
    set(this.mix.gain, 0.7 + this.load * 1.1);
    set(
      this.gain.gain,
      (this.own ? 0.34 : 0.5 * near) * (0.42 + 0.25 * revs + 0.33 * this.load) * (electric ? 0.62 : 1),
      0.05,
    );
    set(this.pan.pan, clamp(side, -0.9, 0.9));
  }
  stop() {
    for (const v of [...this.voices, this.idle].filter(Boolean)) v.source.stop(this.ctx.currentTime + 0.1);
    this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    setTimeout(() => this.pan.disconnect(), 300);
  }
}
