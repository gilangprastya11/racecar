// A person with on/off keys and late eyes must be able to drive every car.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS } from '../shared/arenas.js';
import { CARS } from '../shared/cars.js';
import { CarBody, STEP } from '../shared/physics/car.js';
import { DriverHelp } from '../shared/physics/driver-help.js';
import { buildTrack } from '../shared/track.js';
import { people } from '../tools/person.js';

for (const arena of Object.values(ARENAS))
  test(`${arena.id}: a person with a keyboard gets round cleanly`, () => {
    for (const spec of Object.values(CARS)) {
      const m = people(spec, arena, {}, 3);
      assert.ok(m.hits <= 5, `${spec.id}: ${m.hits.toFixed(1)} hits`);
      assert.ok(m.drift < 2, `${spec.id}: slides for ${m.drift.toFixed(1)} s without the handbrake`);
      assert.equal(m.spins, 0, `${spec.id} spins`);
      const easy = people(spec, arena, { help: 'easy' }, 2);
      assert.ok(easy.hits < 1, `${spec.id}, easy: ${easy.hits.toFixed(1)} hits`);
    }
  });

test('a short press moves the car a little, and the handbrake still starts a drift', () => {
  for (const spec of Object.values(CARS)) {
    const run = (input, seconds, speed) => {
      const car = new CarBody(spec, buildTrack(ARENAS.cliffs)),
        help = new DriverHelp(car);
      car.put({ ...car.track.place(90, -2), s: 90, lat: -2 }, speed);
      let most = 0;
      for (let t = 0; t < seconds; t += STEP) {
        car.step(help.read(input(t)));
        most = Math.max(most, Math.abs(car.drift));
      }
      return { car, most };
    };
    const press = run((t) => ({ steer: t < 0.4 ? 1 : 0, throttle: 1, brake: 0, hand: 0 }), 1.6, 42);
    assert.ok(press.car.lat > -1.2 && press.car.lat < 3, `${spec.id}: ${(press.car.lat + 2).toFixed(1)} m aside`);
    assert.ok(press.most < 0.12, `${spec.id}: no drift`);
    const slide = run((t) => ({ steer: 1, throttle: 0.5, brake: 0, hand: t < 0.6 ? 1 : 0 }), 0.8, 28);
    assert.ok(slide.most > 0.3, `${spec.id}: drifts ${slide.most.toFixed(2)}`);
  }
});
