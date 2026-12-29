// Loads the recordings. clips.json says where each piece is: loops as [start, samples], engine loops as [hz, start, samples].
import { ROOT } from '../app/root.js';
import clips from './clips.json';

export { clips };
const RATE = 44100;
export class Bank {
  constructor(ctx) {
    this.ctx = ctx;
    this.files = new Map();
  }
  load(name) {
    if (!this.files.has(name)) {
      const job = fetch(`${ROOT}assets/sound/${name}.mp3`)
        .then((r) => r.arrayBuffer())
        .then((b) => this.ctx.decodeAudioData(b))
        .catch((e) => {
          console.warn('sound', name, e);
          this.files.delete(name);
          return null;
        });
      this.files.set(name, job);
    }
    return this.files.get(name);
  }
  /** A loop that runs for ever. at: 0 to 1, where in the loop it begins. */
  loop(buffer, [start, samples], at = Math.random()) {
    const s = this.ctx.createBufferSource(),
      long = samples / RATE;
    s.buffer = buffer;
    s.loop = true;
    s.loopStart = start + 0.03; // an mp3 may begin a moment late; the loop has room on both sides
    s.loopEnd = start + 0.03 + long;
    s.start(0, start + 0.03 + at * long * 0.98);
    return s;
  }
  /** wait: seconds until it begins. */
  hit(buffer, [start, samples], rate = 1, wait = 0) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    s.start(wait && this.ctx.currentTime + wait, start + 0.02, samples / RATE + 0.05);
    return s;
  }
}
