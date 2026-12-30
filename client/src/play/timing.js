// Your laps against your best one: three times on the way round, the record, the speed trap, and the way for the ghost.
import { trapAt } from '../../../shared/trap.js';
import { kindOf, lapRecord, setGhost, setLapRecord, trapSpeed } from '../app/records.js';

const MARKS = [0.25, 0.5, 0.75], // of the way round
  GHOST = 0.1; // seconds between two points of the ghost
const small = (v, k) => Math.round(v * k) / k;

export class Timing {
  /** o: { track, arena, car, paint, hud, sound, world } */
  constructor(o) {
    Object.assign(this, o);
    this.trap = trapAt(o.track);
    this.begin(1, 0);
  }
  begin(lap, since) {
    this.lap = lap;
    this.since = since;
    this.clean = true; // no time was turned back in this lap
    this.splits = [];
    this.path = [];
    this.record = lapRecord(this.arena, this.car, kindOf(lap));
  }
  /** t: race time. p: pose of your car. */
  update(dt, t, p) {
    const now = t - this.since,
      from = this.s ?? p.s,
      step = p.s - from;
    this.s = p.s;
    while (this.path.length / 5 <= now / GHOST && this.path.length < 20000)
      this.path.push(small(p.x, 100), small(p.y, 100), small(p.z, 100), small(p.yaw, 1000), small(p.steer, 100));
    if (step <= 0 || step > 40) return; // backwards, or over the line
    const k = MARKS.findIndex((m) => from < m * this.track.length && p.s >= m * this.track.length);
    if (k >= 0 && k === this.splits.length) {
      const time = now - ((p.s - MARKS[k] * this.track.length) / step) * dt;
      this.splits.push(small(time, 1000));
      if (this.record) this.hud.split(time - this.record.splits[k]);
    }
    if (from < this.trap && p.s >= this.trap) this._trapped(p);
  }
  _trapped(p) {
    const kmh = Math.round(Math.hypot(p.vx, p.vz) * 3.6),
      best = this.clean ? trapSpeed(this.arena, kmh) : false;
    this.world.trap?.flash();
    this.sound.shutter();
    this.hud.trap(kmh, best);
  }
  /** A lap is over. Returns whether it is your best here, or null when there was none before. */
  over(time, at) {
    const { arena, car, paint, clean, splits, path, record, lap } = this,
      kind = kindOf(lap),
      better = clean && splits.length === MARKS.length && (!record || time < record.time);
    if (better) {
      setLapRecord(arena, car, kind, { time, splits });
      setGhost(arena, car, kind, { car, paint, time, path });
    }
    if (record) this.hud.split(time - record.time);
    this.begin(lap + 1, at);
    return better ? (record ? true : null) : false;
  }
  /** Time was turned back to t. */
  back(t, lap, since) {
    if (lap !== undefined && lap !== this.lap) this.begin(lap, since);
    this.clean = false;
    this.s = undefined;
    const now = t - this.since;
    this.splits = this.splits.filter((x) => x <= now);
    this.path.length = Math.min(this.path.length, Math.max(0, Math.ceil(now / GHOST)) * 5);
  }
}
