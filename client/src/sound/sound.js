// Everything you hear: engines, tyres, wind, hits, and the background of the arena.
import * as THREE from 'three';
import { clamp } from '../../../shared/maths.js';
import { prefs } from '../app/state.js';
import { AroundSound } from './around-sound.js';
import { Bank, clips } from './bank.js';
import { BARRIERS, CrashSound } from './crash-sound.js';
import { Echo } from './echo.js';
import { EngineSound } from './engine-sound.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];

class Sound {
  constructor() {
    this.ctx = null;
    this.engines = new Map();
    this.on = false;
    this.crashes = new CrashSound(this);
    this.around = new AroundSound(this);
    this.ear = new THREE.Vector3();
    this.side = new THREE.Vector3();
  }
  /** Browsers allow sound only after a press. */
  unlock() {
    if (!this.ctx) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) return;
      this.ctx = new Context({ latencyHint: 'interactive' });
      this.bank = new Bank(this.ctx);
      this.master = this.ctx.createGain();
      this.master.gain.value = Number(prefs.volume);
      // keeps five engines and a crash from distorting
      const limit = this.ctx.createDynamicsCompressor();
      limit.threshold.value = -14;
      limit.ratio.value = 6;
      limit.attack.value = 0.004;
      limit.release.value = 0.18;
      this.world = this.ctx.createGain(); // becomes quieter for a moment in a crash, and behind the result
      this.level = 1;
      this.master.connect(this.world).connect(limit).connect(this.ctx.destination);
      // a crash has a way out of its own: the limit above would take away the bang
      this.bang = this.ctx.createGain();
      this.bang.gain.value = Number(prefs.volume);
      const edge = this.ctx.createDynamicsCompressor();
      edge.threshold.value = -4;
      edge.knee.value = 3;
      edge.ratio.value = 20;
      edge.attack.value = 0.001;
      edge.release.value = 0.09;
      this.bang.connect(edge).connect(this.ctx.destination);
      this.echo = new Echo(this.ctx, [this.master, this.bang], this.world);
      this.bank.load('engines');
      this.bank.load('effects').then((b) => (this.fx = b));
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  volume(v) {
    for (const out of [this.master, this.bang]) out?.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }
  /** Behind the result the race is only heard softly. */
  far(on) {
    this.level = on ? 0.22 : 1;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.world.gain.cancelScheduledValues(now);
    this.world.gain.setTargetAtTime(this.level, now, on ? 0.5 : 0.01);
  }
  /** The race stands still. */
  hold(on) {
    if (on) this.ctx?.suspend();
    else this.ctx?.resume();
  }
  /** simple: without the echo, for weak devices. */
  async start(arena, simple = false) {
    this.unlock();
    this.stop();
    if (!this.ctx) return;
    const run = (this.run = {});
    this.on = true;
    this.far(false);
    const [engines, fx, place] = await Promise.all(['engines', 'effects', arena].map((n) => this.bank.load(n)));
    if (this.run !== run || !engines || !fx) return;
    this.fx = fx;
    this.file = engines;
    this.arena = arena;
    this.plastic = arena === 'lounge' || arena === 'circuit';
    this.crashes.stop();
    this.around.stop();
    this.echo.set(simple ? null : arena);
    this.beds = [];
    const { ctx, bank } = this;
    const bed = (buffer, clip, pan, at) => {
      const s = bank.loop(buffer, clip, at),
        g = ctx.createGain(),
        p = ctx.createStereoPanner(),
        f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 18000;
      g.gain.value = 0;
      p.pan.value = pan;
      s.connect(f).connect(g).connect(p).connect(this.master);
      this.beds.push(s);
      return { g: g.gain, rate: s.playbackRate, tone: f.frequency };
    };
    this.tyres = Object.fromEntries(Object.entries(clips.loops).map(([k, c]) => [k, bed(fx, c, 0)]));
    this.place = place;
    if (place)
      // the same recording from two moments, left and right, sounds wide
      for (const [pan, at] of [
        [-0.75, 0],
        [0.75, 0.5],
      ])
        bed(place, clips.places[arena].bed, pan, at).g.setTargetAtTime(
          arena === 'neon' ? 0.5 : 0.42,
          ctx.currentTime,
          0.8,
        );
    this.next = 6;
    this.ready = true;
  }
  stop() {
    this.on = this.ready = false;
    this.run = null;
    for (const e of this.engines.values()) e.stop();
    this.engines.clear();
    for (const s of this.beds ?? []) s.stop();
    this.beds = [];
  }
  _hit(clip, { gain = 1, rate = 1, pan = 0, wait = 0, crash = false, buffer = this.fx } = {}) {
    if (!this.ctx || !buffer || !clip) return;
    const s = this.bank.hit(buffer, clip, rate, wait),
      g = this.ctx.createGain(),
      p = this.ctx.createStereoPanner();
    g.gain.value = gain;
    p.pan.value = pan;
    s.connect(g)
      .connect(p)
      .connect(crash ? this.bang : this.master);
    s.onended = () => p.disconnect();
  }
  /** Where something is for your ears: { far, side: -1 left to 1 right }. */
  where({ x, z }) {
    const dx = x - this.ear.x,
      dz = z - this.ear.z,
      far = Math.hypot(dx, dz) || 1;
    return { far, side: (dx * this.side.x + dz * this.side.z) / far };
  }
  /** cars: [{ id, car, pose, own }]. crowd: the people beside the road, see world/crowd. */
  update(dt, { own, camera, cars, crowd }) {
    if (!this.ready || this.ctx.state !== 'running') return;
    const seen = new Set(),
      right = this.side.setFromMatrixColumn(camera.matrixWorld, 0),
      ear = camera.position,
      me = own ?? cars[0]?.pose;
    this.ear.copy(ear);
    for (const c of cars) {
      seen.add(c.id);
      let e = this.engines.get(c.id);
      if (!e) this.engines.set(c.id, (e = new EngineSound(this.bank, this.file, c.car, this.master, c.own)));
      if (c.own) {
        this._shift(c, e);
        e.update(dt, c.pose);
        continue;
      }
      const dx = c.pose.x - ear.x,
        dz = c.pose.z - ear.z,
        far = Math.hypot(dx, dz) || 1,
        closing = me ? -((c.pose.vx - me.vx) * dx + (c.pose.vz - me.vz) * dz) / far : 0;
      e.update(dt, c.pose, { far, side: ((dx * right.x + dz * right.z) / far) * 0.85, closing });
    }
    for (const [id, e] of this.engines)
      if (!seen.has(id)) {
        e.stop();
        this.engines.delete(id);
      }
    if (own) {
      this._tyres(own);
      this.crashes.update(dt, Math.hypot(own.vx, own.vz) / 85, this.tyres);
    }
    if (me)
      this.around.update(
        dt,
        me,
        cars.filter((c) => c.pose !== me),
        crowd,
      );
    this._nature(dt);
  }
  knock(...o) {
    if (this.ready && this.level === 1) this.around.knock(...o);
  }
  whoosh(...o) {
    if (this.ready) this.around.whoosh(...o);
  }
  skill(e) {
    if (this.ready) this.around.skill(e);
  }
  shutter() {
    if (this.ready) this.around.shutter();
  }
  _shift(c, e) {
    const { shifted, rpm, speed } = c.pose;
    if (e.shifted === null || e.shifted === shifted || !clips.engines[c.car].idle) return;
    this._hit(pick(clips.hits.gear), { gain: 0.25 });
    if (rpm > 0.6 && speed > 10) this._hit(pick(clips.hits.pop), { gain: 0.3, rate: 0.8 + Math.random() * 0.3 });
  }
  _tyres(p) {
    const now = this.ctx.currentTime,
      quick = clamp(Math.hypot(p.vx, p.vz) / 85, 0, 1.1),
      slide = p.air ? 0 : clamp(Math.max(...p.wheels.map((w) => w.slide)) * Math.min(1, quick * 12), 0, 1),
      off = p.air ? 0 : p.wheels.filter((w) => w.ground === 'verge').length / 4,
      wet = this.arena === 'neon',
      snow = this.arena === 'alps',
      { plastic } = this,
      push = p.boost ? 1 : 0,
      t = this.tyres,
      set = (k, g, rate = 1, tone = 18000) => {
        t[k].g.setTargetAtTime(g, now, 0.05);
        t[k].rate.setTargetAtTime(rate, now, 0.06);
        t[k].tone.setTargetAtTime(tone, now, 0.08);
      };
    const squeal = (1 - off) * slide * (snow ? 0 : wet ? 0.25 : 0.62);
    set('skid', squeal * 0.8, 0.86 + quick * 0.24);
    set('skid2', squeal * 0.55, 0.92 + slide * 0.16);
    set('dirt', off * clamp(quick * 5, 0, 1) * 0.85 + (snow ? slide * 0.7 : 0), 0.8 + quick * 0.5, snow ? 2600 : 9000);
    set(
      'wet',
      (wet ? 0.75 : snow ? 0.3 : this.arena === 'garden' ? 0.4 : plastic ? 0 : 0.06) * quick ** 0.8,
      0.8 + quick * 0.4,
      wet ? 14000 : 5000,
    );
    set('roll', plastic && !p.air ? 0.5 * quick ** 0.7 : 0, 0.8 + quick * 1.1, 2500 + quick * 5000);
    set('rush', quick ** 1.8 * 0.62 + push * 0.5, 0.7 + quick * 0.8 + push * 0.5, 1200 + quick * 5000 + push * 5000);
  }
  /** Now and then a bird, or thunder. */
  _nature(dt) {
    this.next -= dt;
    if (this.next > 0 || !this.place) return;
    this.next = 9 + Math.random() * 14;
    this._hit(pick(clips.places[this.arena].some), {
      buffer: this.place,
      gain: 0.7,
      pan: Math.random() * 1.6 - 0.8,
      rate: 0.94 + Math.random() * 0.12,
    });
  }
  /** v: how hard, in metres a second. what: 'car' or 'wall'. side: -1 left to 1 right. */
  crash(v, what, side) {
    if (this.ready && this.level === 1)
      this.crashes.hit(v, { what: what === 'car' ? 'car' : BARRIERS[this.arena], side });
  }
  scrape(what) {
    this.crashes.scrape(what === 'car' ? 'car' : BARRIERS[this.arena]);
  }
  /** Engine and wind step back while something crashes. k: 0 to 1, how hard. */
  duck(k) {
    const { gain } = this.world,
      now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(this.level * (1 - 0.65 * k), now, 0.006);
    gain.setTargetAtTime(this.level, now + 0.12 + 0.2 * k, 0.16);
  }
  beep(go) {
    this._hit(clips.hits[go ? 'go' : 'count'][0], { gain: 0.55, rate: go ? 1.5 : 1 });
  }
  ding() {
    this._hit(clips.hits.lap[0], { gain: 0.5 });
  }
  finish(place) {
    this._hit(clips.hits.cheer[0], { gain: place === 1 ? 1 : 0.55 });
  }
  horn(id, pose, own) {
    const clip = clips.hits.horn[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % clips.hits.horn.length];
    this._hit(clip, { gain: own ? 0.4 : pose ? 0.6 : 0.3 });
  }
  /** For the tests: is anything audible? */
  probe() {
    return { state: this.ctx?.state, engines: this.engines.size, ready: !!this.ready };
  }
}
export const sound = new Sound();
document.addEventListener('visibilitychange', () => {
  if (!sound.ctx) return;
  if (document.hidden) sound.ctx.suspend();
  else if (sound.on) sound.ctx.resume();
});
