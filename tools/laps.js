// Lap times of every car in every arena, driven by a bot: node tools/laps.js [level]
import { ARENAS } from '../shared/arenas.js';
import { Bot } from '../shared/bots.js';
import { CARS } from '../shared/cars.js';
import { CarBody, STEP } from '../shared/physics/car.js';
import { buildTrack } from '../shared/track.js';

export function lap(spec, arena, level = 'hard') {
  const track = buildTrack(arena),
    car = new CarBody(spec, track),
    bot = new Bot(car, level, 3);
  let far = 0,
    last = car.s,
    hits = 0,
    top = 0,
    t = 0,
    air = 0,
    lean = 0;
  for (; far < track.length && t < 240; t += STEP) {
    if (Math.round(t / STEP) % 2 === 0) bot.drive([], STEP * 2);
    car.step(bot.input);
    let d = car.s - last;
    if (d < -track.length / 2) d += track.length;
    if (d > track.length / 2) d -= track.length;
    far += d;
    last = car.s;
    if (car.hit > 1) hits++;
    air = Math.max(air, car.air);
    lean = Math.max(lean, Math.abs(car.drift));
    top = Math.max(top, car.speed);
  }
  return { time: t, hits, top: top * 3.6, air, lean };
}
if (process.argv[1]?.endsWith('laps.js'))
  for (const arena of Object.values(ARENAS))
    console.log(arena.id.padEnd(8), Object.values(CARS).map((c) => { const r = lap(c, arena, process.argv[2]); return `${c.id} ${r.time.toFixed(1)}s top ${r.top.toFixed(0)} hits ${r.hits} air ${r.air.toFixed(2)} lean ${r.lean.toFixed(2)}`; }).join(' | '));
