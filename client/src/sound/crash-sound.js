// The sound of hitting something: a deep thump, metal that bends, and bits that fall, all depending on how hard it was.
// A car, a barrier and a plastic toy track each sound different. Rubbing along something is one long scrape.
import { clamp, ease } from '../../../shared/maths.js';
import { clips } from './bank.js';

const HARD = 4.5, // metres a second from which metal bends
  AGAIN = 0.14; // seconds between two hits
const any = (from, to) => from + Math.random() * (to - from);

export class CrashSound {
  /** sound: the Sound that plays the pieces. */
  constructor(sound) {
    this.sound = sound;
    this.last = {}; // so that the same recording does not come twice in a row
    this.stop();
  }
  stop() {
    this.at = -9;
    this.power = 0;
    this.rub = this.rubbing = 0;
  }
  _pick(kind) {
    const list = clips.hits[kind];
    let i = Math.floor(Math.random() * list.length);
    if (i === this.last[kind]) i = (i + 1) % list.length;
    this.last[kind] = i;
    return list[i];
  }
  /** v: how hard, in metres a second. what: 'car' or 'wall'. side: -1 left to 1 right. */
  hit(v, { what, side, plastic }) {
    const { sound } = this,
      since = sound.ctx.currentTime - this.at;
    // bouncing along a wall is not a row of new crashes
    if (since < AGAIN || (since < 0.7 && v < this.power * 0.6)) return this.scrape(0.6);
    this.at = sound.ctx.currentTime;
    this.power = v;
    const k = clamp(v / 13, 0.08, 1),
      pan = side * 0.5,
      play = (kind, gain, rate, wait = 0) =>
        sound._hit(this._pick(kind), { gain, rate: rate * any(0.94, 1.06), pan, wait });
    play('thump', 0.35 + k * 0.65, 1.15 - k * 0.35);
    if (plastic) {
      play('brick', 0.3 + k * 0.6, 0.95 - k * 0.3);
      if (v > HARD) play('brick', 0.2 + k * 0.4, 0.8, any(0.05, 0.12));
    }
    const loud = plastic ? 0.45 : 1;
    if (v > HARD) {
      play(what === 'car' ? 'car' : 'wall', (0.45 + k * 0.55) * loud, 1.08 - k * 0.16);
      if (v > HARD * 1.7) play('bits', (0.15 + k * 0.4) * loud, 1, any(0.1, 0.22));
    } else play(what === 'car' ? 'dent' : 'graze', (0.25 + (v / HARD) * 0.5) * loud, 1);
  }
  /** Called while the car rubs along something. */
  scrape(k = 1) {
    this.rubbing = Math.max(this.rubbing, k);
  }
  /** quick: 0 to 1, the speed of the car. loop: { g, rate, tone } of the scraping recording. */
  update(dt, quick, loop, plastic) {
    this.rub = ease(this.rub, this.rubbing, this.rubbing > this.rub ? 30 : 9, dt);
    this.rubbing = 0;
    const now = this.sound.ctx.currentTime,
      speed = clamp(quick * 1.6, 0, 1);
    loop.g.setTargetAtTime(this.rub * speed * (plastic ? 0.22 : 0.5), now, 0.02);
    loop.rate.setTargetAtTime(0.7 + speed * 0.4, now, 0.05);
    loop.tone.setTargetAtTime(plastic ? 2600 : 2500 + speed * 6000, now, 0.05);
  }
}
