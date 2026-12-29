// Music outside the race. It starts with the first press, because browsers allow no sound before that.
import { ROOT } from '../app/root.js';
import { prefs } from '../app/state.js';
import { sound } from './sound.js';

export const TRACKS = [
  { id: 'midnight-drive', name: 'Midnight Drive', by: 'congusbongus' },
  { id: 'space-city', name: 'Space City', by: 'MintoDog' },
  { id: 'synth-wave', name: 'Synth Wave', by: 'Alex McCulloch' },
  { id: 'liquid-flame', name: 'Liquid Flame', by: 'Of Far Different Nature' },
];
const FADE = 0.35; // seconds for two thirds of the way

class Music {
  constructor() {
    this.at = Math.max(
      0,
      TRACKS.findIndex((t) => t.id === prefs.track),
    );
    this.wanted = true; // false during a race
    this.pressed = false;
    this.changed = new Set(); // called when something to show has changed
  }
  get track() {
    return TRACKS[this.at];
  }
  get on() {
    return Number(prefs.music) > 0;
  }
  get playing() {
    return !!this.tape && !this.tape.paused;
  }
  /** Only after a press. */
  start() {
    this.pressed = true;
    if (!this.on || !this.wanted || document.hidden) return;
    sound.unlock();
    if (!sound.ctx) return;
    if (!this.tape) {
      this.tape = new Audio();
      this.tape.preload = 'auto';
      this.tape.addEventListener('ended', () => this.next());
      for (const e of ['play', 'pause']) this.tape.addEventListener(e, () => this._tell());
      this.gain = sound.ctx.createGain();
      this.gain.gain.value = 0;
      sound.ctx.createMediaElementSource(this.tape).connect(this.gain).connect(sound.ctx.destination);
    }
    clearTimeout(this.stopping);
    if (this.loaded !== this.track.id) {
      this.loaded = this.track.id;
      this.tape.src = `${ROOT}assets/music/${this.track.id}.mp3`;
    }
    this.tape.play().catch(() => this._tell());
    this.level();
    this._tell();
  }
  /** After one of the two volumes has changed. */
  level() {
    this.gain?.gain.setTargetAtTime(this._loud(), sound.ctx.currentTime, FADE);
  }
  _loud() {
    return this.wanted && this.on ? Number(prefs.music) * Number(prefs.volume) : 0;
  }
  _fadeOut() {
    if (!this.tape) return;
    this.level();
    clearTimeout(this.stopping);
    this.stopping = setTimeout(() => this.tape.pause(), FADE * 4000);
  }
  /** A race starts. */
  rest() {
    this.wanted = false;
    this._fadeOut();
  }
  /** Back in the garage or the room. */
  back() {
    if (this.wanted) return;
    this.wanted = true;
    if (this.pressed) this.start();
  }
  set(v) {
    prefs.music = v;
    if (Number(v) > 0) this.playing ? this.level() : this.start();
    else this._fadeOut();
    this._tell();
  }
  toggle() {
    this.set(this.on && this.playing ? 0 : this.on ? prefs.music : 0.6);
  }
  next() {
    this.at = (this.at + 1) % TRACKS.length;
    prefs.track = this.track.id;
    if (!this.on) prefs.music = 0.6;
    this.start();
  }
  _tell() {
    for (const f of this.changed) f();
  }
}
export const music = new Music();

const first = (e) => {
  if (e.target.closest?.('.music')) return; // its own buttons know what to do
  for (const k of ['pointerup', 'keydown']) removeEventListener(k, first, true);
  if (!music.pressed) music.start();
};
for (const k of ['pointerup', 'keydown']) addEventListener(k, first, true);
document.addEventListener('visibilitychange', () => {
  if (!music.tape) return;
  if (document.hidden) music.tape.pause();
  else if (music.pressed) music.start();
});
