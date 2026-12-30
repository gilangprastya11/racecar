// Going back in time, when you race alone: hold the key and the race runs backwards, let go and drive on from there.
import { keep, keepRace, put, putRace } from '../../../shared/rewind.js';
import { h } from '../app/dom.js';
import { isTouch, prefs } from '../app/state.js';

const EVERY = 1 / 30, // seconds between two memories
  LONG = 20, // seconds that are kept
  FAST = 2.6; // how many times faster than the race it runs back

export class Rewind {
  /** play: the Play. solo: the Solo that runs the race on this device. */
  constructor(play, solo) {
    this.play = play;
    this.solo = solo;
    this.tape = [];
    this.on = false;
    this.used = 0;
    this.seconds = h('b');
    this.note = h('div.rewind-note', { role: 'status', hidden: true }, h('span', null, 'Rewind'), this.seconds);
    play.hud.el.append(this.note);
  }
  get race() {
    return this.solo.room.race;
  }
  /** After the first hard crash on this device: that you can take it back. */
  tell() {
    if (this.used || prefs.rewound || this.play.finish) return;
    prefs.rewound = '1';
    this.play.hud.say(
      isTouch() ? 'Hold the button with two arrows to go back in time' : 'Hold T to go back in time',
      5000,
      'hot',
    );
  }
  /** After every frame that was driven. */
  record() {
    const { play, race, tape } = this;
    if (!race || play.finish || race.t <= 0 || race.t - (tape.at(-1)?.race.t ?? -1) < EVERY) return;
    const { own, lap, since, best } = play,
      { ghost, slow, wrong, rest } = own;
    tape.push({
      race: keepRace(race),
      body: keep(own.body),
      own: { ghost, slow, wrong, rest },
      play: { lap, since, best },
      worn: play.views.get(own.id).worn,
      order: play.order,
      bests: [...play.entries].map(([id, e]) => [id, e.best, e.done]),
    });
    if (tape.length > LONG / EVERY) tape.shift();
  }
  /** Once per frame, before anything moves. want: the key is held. Returns whether time runs backwards. */
  run(dt, want) {
    const { play, tape } = this;
    if (!want || play.finish || !this.race) {
      if (this.on) this._end();
      return false;
    }
    if (!this.on) {
      if (tape.length < 10) return false;
      this._begin();
    }
    const from = this.at;
    this.goal -= dt * FAST;
    while (tape.length > 1 && tape.at(-1).race.t > this.goal) tape.pop();
    const m = tape.at(-1);
    this.goal = Math.max(this.goal, m.race.t);
    this.at = m.race.t;
    this._show(m);
    play.loose.back(from - this.at);
    this.seconds.textContent = `${(this.start - this.at).toFixed(1)} s`;
    this.note.classList.toggle('empty', tape.length <= 1);
    return true;
  }
  _begin() {
    this.on = true;
    this.used++;
    this.solo.paused = true;
    this.start = this.goal = this.at = this.tape.at(-1).race.t;
    this.note.hidden = false;
    document.body.classList.add('rewinding');
    this.play.skills.drop();
    this.play.sound.far(true);
    this.play.hud.shout('');
  }
  _show({ race, body, own, play: p, worn, order, bests }) {
    const { play } = this;
    putRace(this.race, race);
    put(play.own.body, body);
    Object.assign(play.own, own);
    play.own.settle();
    Object.assign(play, p);
    play.order = order;
    play.views.get(play.own.id).worn = worn;
    for (const [id, best, done] of bests) Object.assign(play.entries.get(id), { best, done });
    play.clock.set(race.t);
    for (const c of race.cars) play.rivals.get(c.id)?.jump(race.t, c.own.at, c.own.state);
  }
  _end() {
    this.on = false;
    this.note.hidden = true;
    document.body.classList.remove('rewinding');
    this.play.timing.back(this.at, Math.max(1, this.play.lap), this.play.since);
    if (this.play.ghostCar?.lap !== this.play.lap) this.play.ghostCar?.begin(Math.max(1, this.play.lap));
    this.play.sound.far(false);
    this.play.clock.set(this.race.t);
    this.solo.paused = false;
  }
  dispose() {
    if (this.on) this._end();
  }
}
