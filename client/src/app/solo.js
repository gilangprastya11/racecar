// A race against bots that runs on this device alone. It answers like the server does.
import { Room } from '../../../shared/room.js';

export class Solo {
  /** on(message) gets what the server would send. o: { name, car, paint, cfg } */
  constructor(on, o) {
    this.room = new Room('', { rate: 60 });
    this.room.configure({ ...o.cfg, bots: true });
    this.sock = {
      readyState: 1,
      bufferedAmount: 0,
      send: (text) => queueMicrotask(() => this.sock.readyState === 1 && on(JSON.parse(text))),
      close() {},
      terminate() {},
    };
    this.person = this.room.join(this.sock, { ...o, host: true }).person;
    this.paused = false;
    this.handle({ k: 'start' });
    this.last = performance.now();
    this.timer = setInterval(() => this._tick(), 8);
  }
  handle(m) {
    if (this.sock.readyState === 1) this.room.handle(this.person, m);
  }
  _tick() {
    const now = performance.now(),
      dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    if (document.hidden || this.paused) return;
    try {
      this.room.update(dt);
    } catch (e) {
      console.error(e);
      this.room.abort();
    }
  }
  stop() {
    this.sock.readyState = 3;
    clearInterval(this.timer);
  }
}
