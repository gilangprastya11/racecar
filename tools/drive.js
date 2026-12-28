// Measures the cars on a long flat road: node tools/drive.js
import { ARENAS } from '../shared/arenas.js';
import { CARS } from '../shared/cars.js';
import { CarBody, STEP } from '../shared/physics/car.js';
import { flatTrack } from './flat-track.js';

/** Full brakes from 200 km/h for 1.5 seconds, first straight on and then with some steering. */
export function brakes(spec, grip = 1) {
  const track = flatTrack(grip),
    m = { slide: 0, gear: 9, speed: 0, aside: 0, drift: 0 };
  for (const steer of [0, 0.6]) {
    const car = new CarBody(spec, track);
    car.put(track.gridSlot(0), 200 / 3.6);
    for (let t = 0; t < 1.5; t += STEP) {
      car.step({ steer, throttle: 0, brake: 1, hand: 0 });
      if (!steer) m.slide = Math.max(m.slide, ...car.wheels.map((w) => w.slide));
      m.drift = Math.max(m.drift, Math.abs(car.drift));
    }
    if (steer) m.aside = Math.abs(car.x);
    else Object.assign(m, { gear: spec.gears === 1 ? 9 : car.engine.gear, speed: car.speed * 3.6 });
  }
  return m;
}

export function measure(spec, grip = 1) {
  const track = flatTrack(grip),
    run = (car, input, seconds, each) => {
      for (let t = 0; t < seconds; t += STEP) {
        car.step(typeof input === 'function' ? input(car, t) : input);
        if (each?.(car, t) === true) return t;
      }
      return Infinity;
    };
  const full = { steer: 0, throttle: 1, brake: 0, hand: 0 };
  let car = new CarBody(spec, track);
  const to100 = run(car, full, 20, (c) => c.speed * 3.6 >= 100),
    to200 = to100 + run(car, full, 40, (c) => c.speed * 3.6 >= 200);
  run(car, full, 60);
  const top = car.speed * 3.6;
  car = new CarBody(spec, track);
  car.put(track.gridSlot(0), 100 / 3.6);
  const z = car.z;
  run(car, { steer: 0, throttle: 0, brake: 1, hand: 0 }, 10, (c) => c.speed < 0.6);
  const stop = Math.hypot(car.z - z, car.x);
  // hold a corner at about 110 km/h and measure the sideways push
  car = new CarBody(spec, track);
  car.put(track.gridSlot(0), 110 / 3.6);
  let g = 0,
    n = 0,
    slide = 0;
  run(car, (c) => ({ steer: 1, throttle: c.speed < 110 / 3.6 ? 0.55 : 0, brake: 0, hand: 0 }), 5, (c, t) => {
    if (t > 2) {
      g += (Math.abs(c.spin) * Math.hypot(c.vx, c.vz)) / 9.81;
      n++;
      slide = Math.max(slide, Math.abs(c.drift));
    }
  });
  // handbrake turn, then let go
  car = new CarBody(spec, track);
  car.put(track.gridSlot(0), 90 / 3.6);
  let angle = 0;
  run(car, { steer: 1, throttle: 0.2, brake: 0, hand: 1 }, 0.7, (c) => void (angle = Math.max(angle, Math.abs(c.drift))));
  run(car, { steer: 0.4, throttle: 0.9, brake: 0, hand: 0 }, 1.2, (c) => void (angle = Math.max(angle, Math.abs(c.drift))));
  const held = Math.abs(car.drift);
  run(car, { steer: 0, throttle: 0.5, brake: 0, hand: 0 }, 2);
  return { to100, to200, top, stop, g: g / n, lean: slide, angle, held, after: Math.abs(car.drift), left: car.speed * 3.6 };
}
if (process.argv[1]?.endsWith('drive.js'))
  for (const spec of Object.values(CARS))
    for (const [name, grip] of [
      ['dry', 1],
      ['wet', ARENAS.neon.grip.road],
      ['snow', ARENAS.alps.grip.road],
    ]) {
      const m = measure(spec, grip);
      console.log(spec.id.padEnd(9), name.padEnd(5), Object.entries(m).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('  '));
    }
