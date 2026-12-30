// What you read while driving: place, lap, time, speed, revs, map and short messages.
import { h } from '../app/dom.js';
import { icons } from '../app/icons.js';

export const time = (s) => {
  if (s === null || s === undefined || !Number.isFinite(s)) return '–';
  const v = Math.max(0, s),
    m = Math.floor(v / 60);
  return `${m}:${(v - m * 60).toFixed(2).padStart(5, '0')}`;
};
export const nth = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

export class Hud {
  /** o: { track, laps, you, cars, act(name), electric } */
  constructor(o) {
    this.o = o;
    const cell = (name, label) => h(`div.${name}`, null, h('small', null, label), h('b'));
    this.place = h('div.place', null, h('b', null, '–'), h('span', null, `of ${o.cars.length}`));
    this.lap = cell('lap', 'Lap');
    this.clock = cell('clock', 'Time');
    this.best = cell('best', 'Best lap');
    this.end = cell('end', 'Race ends in');
    this.end.hidden = true;
    this.board = h('ol.board', { 'aria-label': 'Order' });
    this.map = h('canvas.map', { 'aria-hidden': 'true' });
    this.speed = h('b.speed', null, '0');
    this.gear = h('span.gear', null, o.electric ? 'E' : '1');
    this.revs = h('i');
    this.helper = h('span.assist', { 'aria-hidden': 'true' }, 'Auto brake');
    this.gap = h('b.gap', { 'aria-hidden': 'true' });
    this.speedTrap = h('div.trap', { role: 'status' });
    this.big = h('div.big', { role: 'status' });
    this.note = h('div.note', { role: 'status' });
    this.tags = new Map();
    this.tagBox = h('div.tags', { 'aria-hidden': 'true' });
    this.el = h(
      'div.hud',
      null,
      this.tagBox,
      h('div.top-left', null, this.place, h('div.times', null, this.lap, this.clock, this.gap, this.best, this.end)),
      this.board,
      h('div.map-box', null, this.map),
      h('div.dial', null, h('div.revs', null, this.revs), this.gear, this.speed, h('small', null, 'km/h'), this.helper),
      this.speedTrap,
      this.big,
      this.note,
      h('button.menu-key', { type: 'button', 'aria-label': 'Menu', html: icons.menu, onclick: () => o.act('menu') }),
    );
    this.rows = new Map();
    this._drawTrack();
    this.text = new Map();
  }
  /** For somebody who came in during the race. name: whose car they see. */
  watching(name) {
    this.el.classList.add('watching');
    this._put(this.place.firstChild, 'Watching');
    this._put(this.place.lastChild, name);
  }
  /** Writes only when something changed. */
  _put(el, v) {
    if (this.text.get(el) === v) return;
    this.text.set(el, v);
    el.textContent = v;
  }
  _drawTrack() {
    const { track } = this.o,
      size = 168,
      dpr = Math.min(2, devicePixelRatio || 1),
      c = this.map;
    c.width = c.height = size * dpr;
    const xs = [Math.min(...track.x), Math.max(...track.x)],
      zs = [Math.min(...track.z), Math.max(...track.z)],
      k = (size - 26) / Math.max(xs[1] - xs[0], zs[1] - zs[0]);
    const mid = [(xs[0] + xs[1]) / 2, (zs[0] + zs[1]) / 2];
    // seen from above, with +x to the left, because left of north is west when you look down
    this.spot = (x, z) => [size / 2 - (x - mid[0]) * k, size / 2 - (z - mid[1]) * k];
    const g = document.createElement('canvas');
    g.width = g.height = size * dpr;
    const p = g.getContext('2d');
    p.scale(dpr, dpr);
    p.lineJoin = 'round';
    for (const [w, color] of [
      [7, 'rgba(8,9,12,.55)'],
      [3.4, '#f4f2ec'],
    ]) {
      p.lineWidth = w;
      p.strokeStyle = color;
      p.beginPath();
      for (let i = 0; i < track.count; i += 4) p.lineTo(...this.spot(track.x[i], track.z[i]));
      p.closePath();
      p.stroke();
    }
    const s = track.at(0),
      [x, y] = this.spot(s.x, s.z);
    p.save();
    p.translate(x, y);
    p.rotate(-s.yaw);
    p.fillStyle = '#ffc400';
    p.fillRect(-6, -1.5, 12, 3);
    p.restore();
    this.base = g;
    this.dpr = dpr;
  }
  /** cars: [{ id, x, z, color }], yours last. */
  drawMap(cars) {
    const g = this.map.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.map.width, this.map.height);
    g.drawImage(this.base, 0, 0);
    g.scale(this.dpr, this.dpr);
    for (const c of cars) {
      const [x, y] = this.spot(c.x, c.z),
        me = c.id === this.o.you;
      g.beginPath();
      g.arc(x, y, me ? 5.6 : 4, 0, 7);
      g.fillStyle = c.color;
      g.fill();
      g.lineWidth = me ? 2.4 : 1.4;
      g.strokeStyle = me ? '#ffc400' : '#0b0c10';
      g.stroke();
    }
  }
  /** order: [{ id, name, gap (metres behind the first), done }]. */
  setOrder(order) {
    const mine = order.findIndex((c) => c.id === this.o.you);
    if (mine >= 0) this._put(this.place.firstChild, nth(mine + 1));
    order.forEach((c, i) => {
      let r = this.rows.get(c.id);
      if (!r) {
        r = h('li', { class: c.id === this.o.you ? 'me' : '' }, h('i'), h('span', null, c.name), h('em'));
        r.firstChild.style.background = c.color;
        this.rows.set(c.id, r);
      }
      this._put(r.lastChild, c.done ? time(c.done) : i === 0 ? '' : `+${Math.round(c.gap)} m`);
      if (this.board.children[i] !== r) this.board.insertBefore(r, this.board.children[i] ?? null);
    });
    for (const [id, r] of this.rows)
      if (!order.some((c) => c.id === id)) {
        r.remove();
        this.rows.delete(id);
      }
  }
  update({ speed, rpm, gear, lap, laps, t, best }) {
    this._put(this.speed, String(Math.round(Math.abs(speed) * 3.6)));
    this._put(this.gear, this.o.electric ? 'E' : speed < -0.5 ? 'R' : String(gear));
    this.revs.style.transform = `scaleX(${Math.max(0, Math.min(1, rpm)).toFixed(3)})`;
    this.revs.classList.toggle('hot', rpm > 0.93);
    this._put(this.lap.lastChild, `${Math.max(1, Math.min(lap, laps))}/${laps}`);
    this._put(this.clock.lastChild, time(Math.max(0, t)));
    this._put(this.best.lastChild, best ? time(best) : '–');
  }
  /** Against your best lap, in seconds: less is better. */
  split(seconds) {
    this.gap.textContent = `${seconds < 0 ? '−' : '+'}${Math.abs(seconds).toFixed(2)}`;
    this.gap.className = `gap on ${seconds < 0 ? 'good' : 'bad'}`;
    clearTimeout(this.gapTimer);
    this.gapTimer = setTimeout(() => this.gap.classList.remove('on'), 3200);
  }
  /** What the speed trap measured. best: true for the best so far, null for the first. */
  trap(kmh, best) {
    this.speedTrap.replaceChildren(
      h('small', null, best ? 'Speed trap, your best' : 'Speed trap'),
      h('b', null, String(kmh)),
      h('small', null, 'km/h'),
    );
    this.speedTrap.className = 'trap';
    void this.speedTrap.offsetWidth;
    this.speedTrap.className = `trap on ${best ? 'best' : ''}`;
  }
  /** Seconds that are left for those who are still driving, or null. */
  ends(seconds) {
    this.end.hidden = seconds === null;
    if (seconds !== null) this._put(this.end.lastChild, String(Math.max(0, Math.ceil(seconds))));
  }
  /** What race this is, over the pictures before the start. */
  title(name, place, laps) {
    this.el.append(
      h(
        'div.race-title',
        null,
        h('b', null, name),
        h('span', null, place),
        h('span', null, `${laps} ${laps === 1 ? 'lap' : 'laps'}`),
      ),
    );
  }
  /** Shows that the car brakes for you, so that nobody wonders where the speed goes. */
  assist(on) {
    if (on) this.assisted = performance.now();
    this.helper.classList.toggle('on', performance.now() - (this.assisted ?? -1e4) < 350); // does not flicker
  }
  /** A large word in the middle, such as the countdown. */
  shout(text, cls = '') {
    this.big.className = `big ${cls}`;
    this.big.textContent = text;
    void this.big.offsetWidth;
    if (text) this.big.classList.add('on');
  }
  /** A short line. ms 0: until it is replaced. */
  say(text, ms = 2600, cls = '') {
    clearTimeout(this.timer);
    this.note.className = `note ${text ? 'on' : ''} ${cls}`;
    this.note.textContent = text;
    if (ms) this.timer = setTimeout(() => (this.note.className = 'note'), ms);
  }
  /** Name above a car. x, y: pixels; far: metres. */
  tag(id, name, x, y, far, seen) {
    let t = this.tags.get(id);
    if (!t) {
      t = h('span', null, name);
      this.tagBox.append(t);
      this.tags.set(id, t);
    }
    t.style.opacity = seen ? Math.max(0, Math.min(1, (130 - far) / 40, (far - 5) / 4)).toFixed(2) : 0;
    if (seen)
      t.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.max(0.72, Math.min(1, 18 / far + 0.55)).toFixed(3)})`;
  }
  untag(id) {
    this.tags.get(id)?.remove();
    this.tags.delete(id);
  }
  dispose() {
    clearTimeout(this.timer);
    clearTimeout(this.gapTimer);
    this.el.remove();
  }
}
