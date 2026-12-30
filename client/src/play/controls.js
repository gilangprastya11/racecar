// Keyboard, gamepad and touch, all turned into one set of pedals and a wheel. Steering left is positive.
import { clamp } from '../../../shared/maths.js';
import { KeyWheel } from './key-wheel.js';

const KEYS = {
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'hand',
  ShiftLeft: 'hand',
  ShiftRight: 'hand',
  KeyQ: 'behind',
  KeyT: 'back',
};
const ONCE = { KeyC: 'camera', KeyR: 'reset', KeyH: 'honk', Escape: 'menu', KeyP: 'menu' };
const PAD_ONCE = { 0: 'skip', 3: 'camera', 2: 'reset', 1: 'honk', 9: 'menu' };

export class Controls {
  /** act(name) is called once for camera, reset, honk, menu and skip (which only does something after the finish). */
  constructor(act) {
    this.act = act;
    this.down = new Set();
    this.touch = null; // { steer, gas, brake, hand } while a finger is on the screen controls
    this.wheel = new KeyWheel();
    this.pressed = [];
    this.behind = false;
    this.back = false; // time runs backwards while this is held (only alone)
    this.off = false; // while a window is open
    this._onDown = (e) => {
      if (
        this.off ||
        e.target.closest?.('input, select, textarea, dialog, .skip') ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return;
      const k = KEYS[e.code],
        o = ONCE[e.code];
      if (k || o) e.preventDefault();
      if (k) this.down.add(k);
      if (o && !e.repeat) this.act(o);
    };
    this._onUp = (e) => KEYS[e.code] && this.down.delete(KEYS[e.code]);
    this._clear = () => this.down.clear();
    addEventListener('keydown', this._onDown);
    addEventListener('keyup', this._onUp);
    addEventListener('blur', this._clear);
  }
  _pad() {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected && g.mapping === 'standard');
    this.pad = p ?? null; // for vibration
    if (!p) return null;
    const v = (i) => p.buttons[i]?.value ?? 0;
    for (const [i, name] of Object.entries(PAD_ONCE)) {
      if (v(i) > 0.5 && !this.pressed[i]) this.act(name);
      this.pressed[i] = v(i) > 0.5;
    }
    const x = p.axes[0] ?? 0,
      steer = Math.abs(x) < 0.08 ? v(14) - v(15) : -Math.sign(x) * ((Math.abs(x) - 0.08) / 0.92) ** 1.35;
    return { steer, gas: v(7), brake: v(6), hand: Math.max(v(0), v(5)), behind: v(4) > 0.5, back: v(13) > 0.5 };
  }
  /** speed in metres a second: keys turn the wheel more slowly when you are fast. */
  read(dt, speed) {
    const pad = this._pad(),
      d = this.down,
      t = this.touch;
    this.back = !this.off && (d.has('back') || !!pad?.back || !!t?.back);
    if (this.off) return { steer: 0, throttle: 0, brake: 0.3, hand: 0 };
    const want = (d.has('left') ? 1 : 0) - (d.has('right') ? 1 : 0);
    const keys = this.wheel.turn(want, speed, dt);
    this.behind = d.has('behind') || !!pad?.behind || !!t?.behind;
    const strongest = [keys, pad?.steer ?? 0, t?.steer ?? 0].sort((a, b) => Math.abs(b) - Math.abs(a))[0];
    return {
      steer: clamp(strongest, -1, 1),
      throttle: Math.max(d.has('gas') ? 1 : 0, pad?.gas ?? 0, t?.gas ?? 0),
      brake: Math.max(d.has('brake') ? 1 : 0, pad?.brake ?? 0, t?.brake ?? 0),
      hand: Math.max(d.has('hand') ? 1 : 0, pad?.hand ?? 0, t?.hand ?? 0),
    };
  }
  dispose() {
    removeEventListener('keydown', this._onDown);
    removeEventListener('keyup', this._onUp);
    removeEventListener('blur', this._clear);
  }
}
