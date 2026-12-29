// The sound of hitting something. Every crash is several recordings at once: the body of the car, and what it hits.
// Concrete, stone, a steel rail, snow, plastic and another car each answer in their own way. Rubbing along is one long scrape.
import { clamp, ease, smooth } from '../../../shared/maths.js';
import { clips } from './bank.js';

/** What stands beside the road in each arena. */
export const BARRIERS = {
  neon: 'concrete',
  canyon: 'concrete',
  cliffs: 'stone',
  touge: 'rail',
  alps: 'snow',
  garden: 'stone',
  lounge: 'plastic',
  circuit: 'plastic',
};
// body: how loud the car itself is, and pitch: how large it sounds. own: how loud the thing it hits is.
// The scrape: grind is metal on something rough, groan is steel that bends, mush is loose stuff, tone is how sharp.
const THINGS = {
  car: { body: 1, pitch: 1, own: 0.9, grind: 0.35, groan: 0.8, mush: 0, tone: 7000 },
  concrete: { body: 0.9, pitch: 1, own: 1, grind: 0.8, groan: 0.5, mush: 0, tone: 9000 },
  stone: { body: 0.85, pitch: 1, own: 1, grind: 0.7, groan: 0.35, mush: 0.3, tone: 7000 },
  rail: { body: 0.8, pitch: 1, own: 1, grind: 0.45, groan: 1, mush: 0, tone: 10000 },
  snow: { body: 0.25, pitch: 0.9, own: 1, grind: 0, groan: 0.12, mush: 1, tone: 3500 },
  plastic: { body: 0.4, pitch: 1.3, own: 1, grind: 0.22, groan: 0.3, mush: 0, tone: 2200 },
};
const AGAIN = 0.14, // seconds between two hits
  RUB = 0.1; // seconds of contact before it is a scrape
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
    this.long = this.rub = this.rubbing = 0;
    this.on = 'concrete';
  }
  _pick(kind) {
    const list = clips.hits[kind];
    let i = Math.floor(Math.random() * list.length);
    if (i === this.last[kind]) i = (i + 1) % list.length;
    this.last[kind] = i;
    return list[i];
  }
  /** v: how hard, in metres a second. what: one of THINGS. side: -1 left to 1 right. */
  hit(v, { what, side }) {
    const { sound } = this,
      since = sound.ctx.currentTime - this.at;
    this.on = what;
    // bouncing along a wall is not a row of new crashes
    if (since < AGAIN || (since < 0.7 && v < this.power * 0.6)) return this.scrape(what);
    this.at = sound.ctx.currentTime;
    this.power = v;
    const thing = THINGS[what],
      k = clamp(v / 13, 0.06, 1),
      loud = 0.22 + 0.78 * k ** 0.8,
      hard = smooth(2.5, 7.5, v); // from a knock to bent metal
    const play = (kind, gain, rate = 1, wait = 0) => {
      if (gain < 0.03) return;
      const pan = clamp(side * 0.45 + any(-0.18, 0.18), -1, 1);
      sound._hit(this._pick(kind), { gain, rate: rate * any(0.95, 1.05), pan, wait, crash: true });
    };
    play('thump', loud * 0.8, 1.2 - k * 0.35);
    play('knock', loud * (1 - hard * 0.7) * thing.body * 0.8, thing.pitch);
    play('crunch', loud * hard * thing.body, thing.pitch * (1.06 - k * 0.12));
    play(what, loud * thing.own * (0.6 + 0.4 * hard), 1.06 - k * 0.12);
    if (v > 7) play('bits', loud * 0.55 * thing.body, thing.pitch, any(0.09, 0.2));
    sound.duck(k);
  }
  /** Called while the car rubs along something. */
  scrape(what = this.on) {
    this.on = what;
    this.rubbing = 1;
  }
  /** quick: 0 to 1, the speed of the car. loops: { grind, groan, mush }, each { g, rate, tone }. */
  update(dt, quick, loops) {
    this.long = this.rubbing ? this.long + dt : Math.max(0, this.long - dt * 0.7);
    const want = this.rubbing && this.long > RUB ? 1 : 0;
    this.rub = ease(this.rub, want, want ? 14 : 5, dt);
    this.rubbing = 0;
    const now = this.sound.ctx.currentTime,
      thing = THINGS[this.on],
      speed = clamp(quick * 1.6, 0, 1);
    for (const kind of ['grind', 'groan', 'mush']) {
      const { g, rate, tone } = loops[kind];
      g.setTargetAtTime(this.rub * thing[kind] * speed ** 0.7 * 0.9, now, 0.02);
      rate.setTargetAtTime((0.75 + speed * 0.4) * (thing.pitch > 1 ? 1.15 : 1), now, 0.05);
      tone.setTargetAtTime(thing.tone * (0.35 + speed * 0.65), now, 0.05);
    }
  }
}
