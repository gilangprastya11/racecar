// Watches how you drive, gives points for it (shared/skills.js) and shows the chain on the screen.
import { clamp, wrap } from '../../../shared/maths.js';
import { Skills } from '../../../shared/skills.js';
import { h } from '../app/dom.js';

const number = (n) => Math.round(n).toLocaleString('en');

export class SkillShow {
  /** track; box: where the display goes; say(event) for sounds. */
  constructor(track, box, say = () => {}) {
    this.track = track;
    this.say = say;
    this.rules = new Skills();
    this.name = h('b');
    this.sum = h('span.sum');
    this.times = h('span.times-by');
    this.bar = h('i');
    this.el = h(
      'div.skills',
      { 'aria-hidden': 'true' },
      this.name,
      h('div', null, this.sum, this.times),
      h('div.wait', null, this.bar),
    );
    box.append(this.el);
    this.smashed = [];
  }
  /** Something was knocked over. */
  smash(name) {
    this.smashed.push(name);
  }
  /** own: the OwnCar. p: its pose. others: the bodies of the other cars. */
  update(dt, t, own, p, others) {
    const { track, rules } = this,
      { length } = track,
      size = own.spec.size;
    const cars = others.map((o) => ({
      id: o.of.id,
      gap: wrap(p.s - o.s + length / 2, length) - length / 2,
      side: Math.max(0, Math.abs(p.lat - o.lat) - (size[0] + o.spec.size[0]) / 2),
      speed: o.speed,
    }));
    const news = rules.update(dt, {
      t,
      speed: Math.hypot(p.vx, p.vz),
      drift: own.body.drift,
      sliding: own.body.wild,
      tow: own.body.tow,
      air: p.air,
      edge: track.edge - Math.abs(p.lat) - size[0] / 2,
      hit: own.bump,
      smashed: this.smashed.splice(0),
      boost: p.boost,
      cars,
    });
    for (const e of news) this._news(e);
    this._draw();
  }
  award(name, points) {
    this._news(this.rules.award(name, points));
  }
  /** The race is over: what is on the table counts. */
  close() {
    if (this.rules.state) this._news(this.rules.bank());
    return this.rules.total;
  }
  /** Turning back time gives the chain away. */
  drop() {
    this.rules._empty();
    this._draw();
  }
  _news(e) {
    this.say(e);
    if (e.e === 'skill') this._flash(e.name, 'hit');
    else {
      // the end of a chain stays on the screen for a moment
      this.ended = performance.now() + 1300;
      this._write(e.e === 'bank' ? 'Banked' : 'Chain lost', `${e.e === 'bank' ? '+' : '−'}${number(e.points)}`, '');
      this.el.className = `skills on ${e.e === 'bank' ? 'safe' : 'lost'}`;
      this.bar.style.transform = 'scaleX(0)';
    }
  }
  _flash(text, cls) {
    this.ended = 0;
    this.shown = text;
    this.el.classList.remove('hit', 'safe', 'lost');
    void this.el.offsetWidth;
    this.el.classList.add(cls);
  }
  _write(name, sum, times) {
    if (this.name.textContent !== name) this.name.textContent = name;
    if (this.sum.textContent !== sum) this.sum.textContent = sum;
    if (this.times.textContent !== times) this.times.textContent = times;
  }
  _draw() {
    const s = this.rules.state;
    if (!s) {
      if (!(this.ended > performance.now())) this.el.classList.remove('on');
      return;
    }
    if (this.ended) {
      this.ended = 0;
      this.el.classList.remove('safe', 'lost');
    }
    this.el.classList.add('on');
    this._write(
      s.live?.name ?? this.shown ?? '',
      number(s.sum + (s.live?.points ?? 0)),
      s.times > 1 ? `×${s.times}` : '',
    );
    this.bar.style.transform = `scaleX(${clamp(s.left, 0, 1).toFixed(3)})`;
  }
}
