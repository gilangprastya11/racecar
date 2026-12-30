// The time of the race on this device: follows the server without jumps.
export class Clock {
  constructor(t) {
    this.set(t);
  }
  set(t) {
    this.off = t - performance.now() / 1000;
    this.news = 0;
  }
  get t() {
    return this.still ?? performance.now() / 1000 + this.off;
  }
  /** Alone, the time stands still while the menu is open. */
  hold(on) {
    if (on) this.still ??= this.t;
    else if (this.still !== undefined) {
      const t = this.still;
      this.still = undefined;
      this.set(t);
    }
  }
  /** t: time in a message. late: how long it was on its way. */
  hear(t, late) {
    const d = t + late - this.t;
    if (Math.abs(d) > 0.4 || this.news++ < 3) this.off += d;
    else this.off += d * 0.04;
  }
}
