// The way to the room: one socket that reconnects by itself, or a race on this device alone.
import { ROOT } from './root.js';
import { Solo } from './solo.js';

/** Remembers your place in the room for this tab. */
const seat = {
  get() {
    try {
      return JSON.parse(sessionStorage.getItem('apex.seat'));
    } catch {
      return null;
    }
  },
  set(v) {
    try {
      v ? sessionStorage.setItem('apex.seat', JSON.stringify(v)) : sessionStorage.removeItem('apex.seat');
    } catch {
      /* private window */
    }
  },
};

export class Net {
  static seat = seat;
  constructor(on) {
    this.on = on;
    this.ws = null;
    this.rtt = 0.05;
    this.pongs = 0;
    this.want = null;
    this.tries = 0;
    setInterval(() => this.open && this.send({ k: 'ping', c: performance.now() }), 2000);
    addEventListener('online', () => this.want && !this.open && this._dial());
    document.addEventListener('visibilitychange', () => !document.hidden && this.want && !this.open && this._dial());
  }
  get open() {
    return this.ws?.readyState === 1;
  }
  /** How long a message from the room is on its way, in seconds. */
  get late() {
    return this.solo ? 0 : this.rtt / 2;
  }
  /** first: { k: 'host' } or { k: 'join' } with name, car, paint and pin. */
  enter(first) {
    this.leave();
    this.want = first;
    this.tries = 0;
    this._dial();
  }
  alone(o) {
    this.leave();
    this.solo = new Solo((m) => this.on(m), o);
  }
  leave() {
    this.solo?.stop();
    this.solo = null;
    if (this.open) this.send({ k: 'leave' });
    this.want = null;
    seat.set(null);
    clearTimeout(this.timer);
    const w = this.ws;
    this.ws = null;
    w?.close();
  }
  send(m) {
    if (this.solo) this.solo.handle(m);
    else if (this.open) this.ws.send(JSON.stringify(m));
  }
  _dial() {
    clearTimeout(this.timer);
    if (this.ws && this.ws.readyState < 2) {
      const w = this.ws;
      this.ws = null;
      w.close();
    }
    const url = new URL('ws', ROOT);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = (this.ws = new WebSocket(url));
    ws.onopen = () => ws.send(JSON.stringify(this.want));
    ws.onmessage = (e) => ws === this.ws && this._hear(JSON.parse(e.data));
    ws.onclose = () => {
      if (ws !== this.ws || !this.want) return;
      this.on({ k: 'offline' });
      this.timer = setTimeout(() => this._dial(), Math.min(4000, 400 * 1.6 ** this.tries++));
    };
  }
  _hear(m) {
    if (m.k === 'pong') {
      const trip = (performance.now() - m.c) / 1000;
      this.rtt = this.pongs++ ? this.rtt + (trip - this.rtt) * 0.3 : trip;
      return;
    }
    if (m.k === 'welcome') {
      this.tries = this.pongs = 0;
      this.send({ k: 'ping', c: performance.now() });
      seat.set({ pin: m.pin, token: m.token });
      this.want = { ...this.want, k: 'join', pin: m.pin, token: m.token };
    }
    if (m.k === 'error' || m.k === 'kicked' || m.k === 'replaced') {
      this.want = null;
      if (m.k !== 'replaced') seat.set(null);
    }
    this.on(m);
  }
}
