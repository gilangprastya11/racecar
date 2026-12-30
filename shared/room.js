// One room: people, settings, and the running race.
// The server keeps one for every PIN; the browser runs its own for racing alone.
//
// Messages are JSON with a kind k.
// From a device: host/join (first message, handled by the server), me (car, paint), cfg, start, ready (loaded),
//   st (state of the own car), honk, ping, lobby, kick, leave.
// To a device: welcome, room, race (a race begins), s (all cars, and events), result, honk, notice, pong, error, kicked, replaced.
import { ARENAS } from './arenas.js';
import { CARS, CAR_IDS } from './cars.js';
import { LEVELS } from './bots.js';
import { isArena } from './car-state.js';
import { Race } from './race.js';

export const MAX_PEOPLE = 5;
const TICK = 1 / 60;
const EMPTY_TTL = 90_000; // everyone gone
const AWAY_TTL = 60_000; // one person gone
const HOST_TTL = 20_000; // then someone else may run the room
const BOT_NAMES = ['Rafi', 'Mika', 'Nadia', 'Leo', 'Sari', 'Hugo', 'Yuna', 'Tomas'];

const uid = (bytes) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
export function cleanName(v) {
  const s = String(v ?? '')
    .normalize('NFC')
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...s].slice(0, 14).join('');
}
const pick = (v, list, d) => (list.includes(v) ? v : d);

export class Room {
  /** rate: how many times a second people get the race. */
  constructor(pin, { rate = 30 } = {}) {
    this.pin = pin;
    this.gap = 1 / rate;
    this.people = new Map(); // id -> person
    this.hostId = null;
    this.cfg = { arena: 'neon', laps: 2, level: 'medium', bots: true };
    this.race = null;
    this.stage = 'lobby'; // lobby | race | podium
    this.acc = 0;
    this.sinceSnap = 0;
    this.emptyAt = Date.now();
    this.dead = false;
    this.result = null;
  }

  // ------------------------------------------------------------- people
  /** The person this secret belongs to, if they are in the room. */
  knows(token) {
    return token ? [...this.people.values()].find((p) => p.token === token) : undefined;
  }
  join(sock, { name, car, paint, token, host = false } = {}) {
    const back = this.knows(token);
    if (back) {
      if (back.sock && back.sock !== sock) {
        back.sock.person = null;
        send(back.sock, { k: 'replaced' });
        back.sock.close(4001, 'replaced');
      }
      back.sock = sock;
      back.awayAt = 0;
      this.race?.setAway(back.id, false);
      this._welcome(back);
      return { person: back };
    }
    if (this.people.size >= MAX_PEOPLE) return { error: 'full' };
    const nm = cleanName(name) || 'Driver',
      taken = new Set([...this.people.values()].map((p) => p.name.toLowerCase()));
    let own = nm;
    for (let i = 2; taken.has(own.toLowerCase()); i++) own = `${nm} ${i}`;
    const person = {
      id: uid(4),
      token: uid(16),
      sock,
      name: own,
      car: pick(car, CAR_IDS, CAR_IDS[this.people.size % CAR_IDS.length]),
      paint: 0,
      awayAt: 0,
      joined: Date.now() + this.people.size / 100,
    };
    this._paint(person, paint);
    this.people.set(person.id, person);
    if (host || !this.hostId) this.hostId = person.id;
    this._welcome(person);
    return { person };
  }
  _paint(p, v) {
    p.paint = Number.isInteger(v) && v >= 0 && v < CARS[p.car].paints.length ? v : 0;
  }
  _welcome(p) {
    send(p.sock, {
      k: 'welcome',
      you: p.id,
      token: p.token,
      pin: this.pin,
      room: this.info(),
      race: this.race?.info() ?? null,
      result: this.result,
    });
    this.sync();
  }
  drop(p) {
    p.sock = null;
    p.awayAt = Date.now();
    if (this.stage === 'lobby' && p.id !== this.hostId) p.removeAt = Date.now() + 8000;
    this.race?.setAway(p.id, true);
    this.sync();
  }
  remove(p) {
    this.people.delete(p.id);
    this.race?.remove(p.id);
    if (p.id === this.hostId) this._newHost();
    this.sync();
  }
  _newHost() {
    const next = [...this.people.values()].filter((q) => q.sock).sort((a, b) => a.joined - b.joined)[0];
    if (next) this.hostId = next.id;
    else if (!this.people.has(this.hostId)) this.hostId = null;
  }

  // ------------------------------------------------------------- messages
  handle(p, m) {
    const host = p.id === this.hostId;
    switch (m.k) {
      case 'st':
        this.race?.report(p.id, m.s);
        break;
      case 'ready':
        this.race?.ready(p.id);
        break;
      case 'skip':
        this.race?.skip(p.id);
        break;
      case 'ping':
        send(p.sock, { k: 'pong', c: m.c, t: this.race?.t ?? null });
        break;
      case 'me':
        if (m.name !== undefined) p.name = cleanName(m.name) || p.name;
        if (CAR_IDS.includes(m.car) && m.car !== p.car) {
          p.car = m.car;
          p.paint = 0;
        }
        if (m.paint !== undefined) this._paint(p, m.paint);
        this.sync();
        break;
      case 'honk':
        this.cast({ k: 'honk', id: p.id });
        break;
      case 'leave': {
        const s = p.sock;
        p.sock = null;
        if (s) s.person = null;
        this.remove(p);
        break;
      }
      // host only
      case 'cfg':
        if (host && this.stage !== 'race') {
          this.configure(m);
          this.sync();
        }
        break;
      case 'start':
        if (host && this.stage !== 'race') this.start();
        break;
      case 'lobby':
        if (host) this.toLobby();
        break;
      case 'kick': {
        const q = host && m.id !== p.id && this.people.get(m.id);
        if (!q) break;
        const s = q.sock;
        q.sock = null;
        if (s) {
          s.person = null;
          send(s, { k: 'kicked' });
          s.close(4002, 'kicked');
        }
        this.remove(q);
        break;
      }
      default:
    }
  }

  /** Takes over the settings that make sense and keeps the rest. */
  configure(m) {
    const c = this.cfg;
    if (!m || typeof m !== 'object') return;
    this.cfg = {
      arena: isArena(m.arena) ? m.arena : c.arena,
      laps: pick(m.laps, [1, 2, 3, 5], c.laps),
      level: pick(m.level, Object.keys(LEVELS), c.level),
      bots: typeof m.bots === 'boolean' ? m.bots : c.bots,
    };
  }

  // ------------------------------------------------------------- race
  start() {
    this.result = null;
    const people = [...this.people.values()].filter((p) => p.sock);
    const entries = people.map(({ id, name, car, paint }) => ({ id, name, car, paint, bot: false }));
    if (this.cfg.bots) {
      const names = BOT_NAMES.filter((n) => !people.some((p) => p.name === n)),
        cars = CAR_IDS.filter((c) => !entries.some((e) => e.car === c));
      const from = Math.floor(Math.random() * names.length);
      for (let i = 0; entries.length < MAX_PEOPLE; i++) {
        const car = cars[i] ?? CAR_IDS[i % CAR_IDS.length],
          paint = Math.floor(Math.random() * CARS[car].paints.length);
        entries.unshift({ id: `bot${i}`, name: names[(from + i) % names.length], car, paint, bot: true });
      }
    }
    this.race = new Race({ ...this.cfg, entries, wait: true });
    this.stage = 'race';
    this.acc = this.sinceSnap = 0;
    this.sync();
    this.cast({ k: 'race', race: this.race.info() });
  }
  toLobby() {
    this.race = null;
    this.stage = 'lobby';
    this.result = null;
    for (const p of [...this.people.values()]) if (!p.sock) this.remove(p);
    this.sync();
  }
  abort() {
    this.race = null;
    this.stage = 'lobby';
    this.cast({ k: 'notice', text: 'The race hit a problem and was stopped. Start a new one.' });
    this.sync();
  }

  update(dt) {
    const now = Date.now();
    const live = [...this.people.values()].some((p) => p.sock);
    if (live) this.emptyAt = 0;
    else if (!this.emptyAt) this.emptyAt = now;
    else if (now - this.emptyAt > EMPTY_TTL) {
      this.dead = true;
      return;
    }
    for (const p of [...this.people.values()]) {
      if (p.sock) {
        p.removeAt = 0;
        continue;
      }
      if (p.id === this.hostId && live && now - p.awayAt > HOST_TTL) {
        this._newHost();
        this.sync();
      }
      if ((p.removeAt && now > p.removeAt) || (live && now - p.awayAt > AWAY_TTL)) this.remove(p);
    }
    if (!this.race || this.stage !== 'race' || !live) return;
    this.acc += dt;
    while (this.acc >= TICK) {
      this.race.step(TICK);
      this.acc -= TICK;
      this.sinceSnap += TICK;
    }
    const ev = this.race.flush(),
      snap = this.sinceSnap >= this.gap - 1e-6;
    if (ev.length || snap) this.cast({ k: 's', ...this.race.snapshot(), ...(ev.length ? { ev } : {}) });
    if (snap) this.sinceSnap %= this.gap;
    if (this.race.over) {
      this.stage = 'podium';
      this.result = this.race.result();
      this.race = null;
      this.cast({ k: 'result', result: this.result });
      this.sync();
    }
  }

  // ------------------------------------------------------------- output
  info() {
    return {
      pin: this.pin,
      stage: this.stage,
      cfg: this.cfg,
      host: this.hostId,
      people: [...this.people.values()].map(({ id, name, car, paint, sock }) => ({
        id,
        name,
        car,
        paint,
        away: !sock,
      })),
    };
  }
  sync() {
    this.cast({ k: 'room', room: this.info() });
  }
  cast(m) {
    const s = JSON.stringify(m);
    for (const p of this.people.values()) send(p.sock, s);
  }
  closeAll() {
    for (const p of this.people.values()) p.sock?.close(4000, 'room closed');
  }
}

export function send(sock, m) {
  if (!sock || sock.readyState !== 1) return;
  // A stalled phone must not queue minutes of old positions.
  if (sock.bufferedAmount > 256 * 1024) {
    sock.terminate();
    return;
  }
  sock.send(typeof m === 'string' ? m : JSON.stringify(m));
}
