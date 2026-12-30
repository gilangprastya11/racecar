// Vibration: a gamepad shakes with hits, sliding tyres, rough ground, gear changes and full revs. A phone only answers to hits and drops.
import { clamp } from '../../../shared/maths.js';
import { prefs } from '../app/state.js';

const EVERY = 0.05; // seconds between two orders to the gamepad

export class Rumble {
  constructor() {
    this.kick = 0; // what is left of the last hit
    this.click = 0;
    this.wait = 0;
    this.shifted = null;
    this.air = 0;
  }
  /** v: how hard, in metres a second. */
  hit(v) {
    this.kick = Math.max(this.kick, clamp(v / 9, 0.25, 1));
    this._phone(20 + clamp(v / 12, 0, 1) * 90);
  }
  _phone(ms) {
    if (!prefs.shake || !matchMedia('(pointer: coarse)').matches || !navigator.userActivation?.hasBeenActive) return;
    navigator.vibrate?.(Math.round(ms));
  }
  /** p: pose of your car. pad: the gamepad in use, or null. */
  update(dt, p, pad) {
    if (this.shifted !== null && p.shifted !== this.shifted) this.click = 0.09;
    this.shifted = p.shifted;
    if (p.air) this.air += dt;
    else {
      if (this.air > 0.25) this.hit(this.air * 6);
      this.air = 0;
    }
    this.kick = Math.max(0, this.kick - dt * 3.4);
    this.click = Math.max(0, this.click - dt);
    this.wait -= dt;
    if (this.wait > 0 || !pad?.vibrationActuator || !prefs.shake) return;
    this.wait = EVERY;
    const quick = clamp(Math.hypot(p.vx, p.vz) / 30, 0, 1),
      slide = Math.max(...p.wheels.map((w) => w.slide)) * quick,
      off = (p.wheels.filter((w) => w.ground === 'verge').length / 4) * quick,
      kerb = p.wheels.some((w) => w.ground === 'kerb') ? quick * 0.4 : 0;
    const strong = clamp(this.kick + off * 0.45 + kerb * 0.5 + (p.boost ? 0.4 : 0), 0, 1),
      weak = clamp(this.kick * 0.6 + slide * 0.4 + kerb + (this.click ? 0.35 : 0) + (p.rpm > 0.95 ? 0.12 : 0), 0, 1);
    if (strong < 0.03 && weak < 0.03) return;
    pad.vibrationActuator
      .playEffect?.('dual-rumble', { duration: EVERY * 1600, strongMagnitude: strong, weakMagnitude: weak })
      ?.catch?.(() => {});
  }
}
