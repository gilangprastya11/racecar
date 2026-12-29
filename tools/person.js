// Laps driven the way a person with a keyboard drives: keys are on or off, eyes are late, speed is a guess.
// node tools/person.js [easy|normal|off] [arena]
import { KeyWheel } from '../client/src/play/key-wheel.js';
import { ARENAS } from '../shared/arenas.js';
import { racingLine, speeds } from '../shared/bots.js';
import { CARS } from '../shared/cars.js';
import { random, turn, wrap } from '../shared/maths.js';
import { CarBody, STEP } from '../shared/physics/car.js';
import { DriverHelp } from '../shared/physics/driver-help.js';
import { buildTrack } from '../shared/track.js';

const LATE = 0.2, // seconds between seeing and pressing
  THINK = 0.07; // how often the fingers can change

export function person(spec, arena, { help = 'normal', brakes = false, seed = 1, nerve = 0.92, late = LATE, foresight = 0.7, // how well they foresee that the car goes on turning
    novice = false, drifts = false, // pulls the handbrake for a moment in every real corner
    onHit = null } = {}) {
  const track = buildTrack(arena),
    car = new CarBody(spec, track),
    helper = new DriverHelp(car, help, brakes),
    wheel = new KeyWheel(),
    rnd = random(seed),
    safe = speeds(car, track, 0.95),
    line = racingLine(track).lat;
  const seen = [];
  let keys = { side: 0, gas: 1, brake: 0 },
    next = 0,
    far = 0,
    last = car.s,
    t = 0,
    guess = 1,
    pull = 0;
  const m = { time: 0, hits: 0, verge: 0, drift: 0, spins: 0, keys: 0, angle: 0, whip: 0, pulls: 0, lost: 0 };
  let touching = false,
    spun = false;
  for (; far < track.length && t < 300; t += STEP) {
    seen.push({ s: car.s, x: car.x, z: car.z, yaw: car.yaw, v: Math.max(0, car.speed), way: Math.hypot(car.vx, car.vz) > 4 ? Math.atan2(car.vx, car.vz) : car.yaw, spin: car.spin });
    if (seen.length > late / STEP) seen.shift();
    next -= STEP;
    if (next <= 0) {
      next = THINK;
      const e = seen[0];
      guess += (nerve * (0.94 + rnd() * 0.12) - guess) * 0.1; // how fast they think the corner can be taken
      const ahead = 7 + e.v * 0.62,
        i = wrap(Math.round((e.s + ahead) / track.step), track.count),
        aim = track.at(e.s + ahead),
        lat = line[i] * 0.5; // people keep nearer to the middle
      const x = aim.x + Math.cos(aim.yaw) * lat,
        z = aim.z - Math.sin(aim.yaw) * lat;
      const off = turn(e.way + e.spin * late * foresight, Math.atan2(x - e.x, z - e.z)) * ahead; // metres the car will miss the point by
      const was = keys;
      keys = { ...keys, side: Math.abs(off) > (keys.side ? 0.7 : 1.7) ? Math.sign(off) : 0 };
      const want = Math.min(...[0, 0.35, 0.8].map((q) => safe[wrap(Math.round((e.s + e.v * q) / track.step), track.count)])) * guess;
      keys.gas = e.v < want ? 1 : 0;
      keys.brake = e.v > want + 3 ? 1 : 0;
      if (novice) [keys.gas, keys.brake] = [1, 0]; // holds the gas all the time
      if (keys.side !== was.side) m.keys++;
      const sharp = Math.abs(track.at(e.s + e.v * 0.25).curve) > 0.012;
      if (drifts && sharp && keys.side && pull < -0.6 && e.v > 17) {
        pull = 0.3;
        m.pulls++;
      }
    }
    pull -= STEP;
    if (drifts && pull > -1.5) keys.gas = 1;
    car.step(helper.read({ steer: wheel.turn(keys.side, car.speed, STEP), throttle: keys.gas, brake: keys.brake, hand: pull > 0 ? 1 : 0 }));
    m.angle = Math.max(m.angle, Math.abs(car.drift));
    m.whip = Math.max(m.whip, Math.abs(car.spin));
    let d = car.s - last;
    if (d < -track.length / 2) d += track.length;
    if (d > track.length / 2) d -= track.length;
    far += d;
    last = car.s;
    const now = car.hit > 0.8;
    if (now && !touching) {
      m.hits++;
      onHit?.(car);
    }
    touching = now;
    if (Math.abs(car.lat) > track.half) m.verge += STEP;
    if (Math.abs(car.drift) > 0.12) m.drift += STEP;
    const round = Math.abs(turn(track.at(car.s).yaw, car.yaw)) > 1.2;
    if (round && !spun) m.spins++;
    spun = round;
  }
  m.time = t;
  return m;
}
/** The mean over a few people. */
export function people(spec, arena, o, many = 4) {
  const all = Array.from({ length: many }, (_, i) => person(spec, arena, { ...o, seed: 11 + i * 7, nerve: 0.86 + i * 0.05 }));
  return Object.fromEntries(Object.keys(all[0]).map((k) => [k, all.reduce((a, r) => a + r[k], 0) / many]));
}
if (process.argv[1]?.endsWith('person.js')) {
  const [help, only] = process.argv.slice(2);
  for (const arena of Object.values(ARENAS).filter((a) => !only || a.id === only))
    for (const spec of Object.values(CARS)) {
      const r = people(spec, arena, { help });
      console.log(arena.id.padEnd(7), spec.id.padEnd(9), Object.entries(r).map(([k, v]) => `${k} ${v.toFixed(1)}`).join('  '));
    }
}
