// Drifting must be easy to hold: the same on every road, never a spin, and nobody ends up in the barrier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS } from '../shared/arenas.js';
import { CARS } from '../shared/cars.js';
import { CarBody, STEP } from '../shared/physics/car.js';
import { DriverHelp } from '../shared/physics/driver-help.js';
import { KeyWheel } from '../client/src/play/key-wheel.js';
import { flatTrack } from '../tools/flat-track.js';
import { person } from '../tools/person.js';

/** Gas down, a key to the left, and the handbrake for some seconds. */
function slide(spec, grip, kmh, pull, key = pull + 0.5) {
  const track = flatTrack(grip),
    car = new CarBody(spec, track),
    help = new DriverHelp(car, 'normal'),
    wheel = new KeyWheel(),
    m = { angle: 0, whip: 0, slowest: kmh };
  car.put(track.gridSlot(0), kmh / 3.6);
  for (let t = 0; t < 4; t += STEP) {
    const steer = wheel.turn(t > 0.2 && t < 0.2 + key ? 1 : 0, car.speed, STEP),
      hand = t > 0.4 && t < 0.4 + pull ? 1 : 0;
    car.step(help.read({ steer, throttle: 1, brake: 0, hand }));
    m.angle = Math.max(m.angle, Math.abs(car.drift));
    m.whip = Math.max(m.whip, Math.abs(car.spin));
    m.slowest = Math.min(m.slowest, Math.hypot(car.vx, car.vz) * 3.6);
  }
  return { ...m, after: Math.abs(car.drift) };
}

for (const spec of Object.values(CARS))
  test(`${spec.id}: the handbrake starts a drift that is easy to hold`, () => {
    const roads = [1, ...Object.values(ARENAS).map((a) => a.grip.road)];
    for (const grip of roads)
      for (const kmh of [80, 150, 230]) {
        const what = `grip ${grip}, ${kmh} km/h`,
          long = slide(spec, grip, kmh, 1.2),
          touch = slide(spec, grip, kmh, 0.08);
        assert.ok(long.angle > 0.2 && long.angle < 0.65, `${what}: ${long.angle.toFixed(2)} rad`);
        assert.ok(long.whip < 1.9, `${what}: whips round at ${long.whip.toFixed(1)} rad/s`);
        assert.ok(long.after < 0.05, `${what}: straight again`);
        assert.ok(long.slowest > kmh * 0.72, `${what}: down to ${long.slowest.toFixed(0)} km/h`);
        assert.ok(touch.angle < 0.12, `${what}: a short touch does nothing`);
      }
  });

for (const arena of Object.values(ARENAS))
  test(`${arena.id}: somebody can drift through the corners for a whole lap`, () => {
    for (const spec of Object.values(CARS))
      for (const [help, seed] of [
        ['normal', 4],
        ['off', 9],
      ]) {
        const m = person(spec, arena, { drifts: true, brakes: true, late: 0.25, help, seed }),
          who = `${spec.id}, help ${help}`;
        assert.ok(m.pulls >= 5 && m.angle > 0.2, `${who}: it does drift`);
        assert.equal(m.spins, 0, `${who} spins`);
        assert.ok(m.hits <= 2, `${who}: ${m.hits} hits`);
      }
  });
