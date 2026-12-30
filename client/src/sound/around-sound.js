// What you hear around you: things that are knocked over, cars and posts that rush by, the people beside the road, and your points.
import { clamp } from '../../../shared/maths.js';
import { clips } from './bank.js';

// what a thing is made of: which recordings, how loud, how high
const MADE_OF = {
  plastic: ['plastic', 0.5, 1.1],
  wood: ['wood', 0.62, 1],
  bin: ['tin', 0.6, 1],
  pot: ['pot', 0.62, 1],
  straw: ['straw', 0.8, 0.8],
  foam: ['foam', 0.6, 0.9],
  rubber: ['thump', 0.45, 1.3],
};
const MANY = 4; // sounds of things within a tenth of a second
const any = (from, to) => from + Math.random() * (to - from);
const pick = (kind) => clips.hits[kind][Math.floor(Math.random() * clips.hits[kind].length)];

export class AroundSound {
  constructor(sound) {
    this.sound = sound;
    this.stop();
  }
  stop() {
    this.gaps = new Map(); // how far ahead each car was
    this.recent = [];
    this.roared = -99;
    this.cheer = 0;
  }
  /** kind: see MADE_OF. fast: metres a second. at: where. own: your car did it. */
  knock(kind, fast, at, own) {
    const { sound } = this,
      now = sound.ctx.currentTime,
      [name, loud, pitch] = MADE_OF[kind],
      { far, side } = sound.where(at);
    this.recent = this.recent.filter((t) => now - t < 0.1);
    if (this.recent.length >= MANY || (!own && far > 70)) return;
    this.recent.push(now);
    const near = own ? 1 : 1 / (1 + (far / 10) ** 1.6),
      gain = loud * (0.35 + 0.65 * clamp(fast / 40, 0, 1)) * near * (1 - this.recent.length * 0.12);
    const o = { pan: side * 0.6, crash: own };
    sound._hit(pick(name), { ...o, gain, rate: pitch * any(0.88, 1.12) });
    if (own && kind !== 'plastic') sound._hit(pick('thump'), { ...o, gain: gain * 0.55, rate: any(1.1, 1.4) });
  }
  /** Air that is pushed aside. power: 0 to 1. */
  whoosh(side, power, big = false) {
    if (power < 0.08) return;
    const { sound } = this;
    sound._hit(clips.hits.whoosh[big ? 1 : 0], {
      gain: 0.75 * power,
      rate: (big ? 0.95 : 0.62) + power * 0.35 + any(-0.05, 0.05),
      pan: clamp(side * 0.8, -1, 1),
    });
  }
  /** me: your pose. others: [{ id, pose }]. crowd: { spots: [{ x, y, z, many }] } or undefined. */
  update(dt, me, others, crowd) {
    this._passing(me, others);
    this._people(dt, me, crowd);
  }
  _passing(me, others) {
    const sin = Math.sin(me.yaw),
      cos = Math.cos(me.yaw);
    for (const { id, pose: o } of others) {
      const dx = o.x - me.x,
        dz = o.z - me.z,
        ahead = dx * sin + dz * cos,
        aside = dx * cos - dz * sin, // to the left
        was = this.gaps.get(id);
      this.gaps.set(id, ahead);
      if (was === undefined || Math.abs(ahead) > 12 || was > 0 === ahead > 0 || Math.abs(aside) > 7) continue;
      const quick = Math.abs((o.vx - me.vx) * sin + (o.vz - me.vz) * cos);
      this.whoosh(-Math.sign(aside), clamp((quick - 3) / 16, 0, 1) * clamp((8 - Math.abs(aside)) / 5, 0, 1));
    }
  }
  _people(dt, me, crowd) {
    const { sound } = this,
      { g, tone } = sound.tyres.crowd,
      now = sound.ctx.currentTime;
    let loud = 0,
      close = 1e9;
    for (const c of crowd?.spots ?? []) {
      const far = Math.hypot(c.x - me.x, c.z - me.z);
      loud += c.many / 30 / (1 + (far / 16) ** 1.7);
      close = Math.min(close, far);
    }
    g.setTargetAtTime(clamp(loud, 0, 1) * 0.5, now, 0.15);
    tone.setTargetAtTime(clamp(16000 - close * 90, 2200, 16000), now, 0.2);
    // they get louder when you come fast
    if (close < 45 && now - this.roared > 9 && Math.hypot(me.vx, me.vz) > 18) {
      this.roared = now;
      sound._hit(pick('roar'), { gain: clamp(loud, 0.3, 0.9) * 0.6 });
      if (Math.random() < 0.4)
        sound._hit(pick('airhorn'), { gain: 0.16, rate: any(0.94, 1.06), wait: any(0.2, 0.9), pan: any(-0.7, 0.7) });
    }
  }
  /** Points: a small click for a skill, a bell when the chain is safe, a dull knock when it is lost. */
  skill(e) {
    const { sound } = this;
    if (e.e === 'skill') sound._hit(pick('gear'), { gain: 0.3, rate: 1.5 });
    else if (e.e === 'bank')
      sound._hit(clips.hits.lap[0], { gain: clamp(0.12 + e.points / 40000, 0.12, 0.4), rate: 1.5 });
    else sound._hit(pick('thump'), { gain: 0.4, rate: 0.8 });
  }
  shutter() {
    for (const wait of [0, 0.13]) this.sound._hit(pick('shutter'), { gain: 0.6, wait });
  }
}
