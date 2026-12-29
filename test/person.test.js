// A person with on/off keys and late eyes must be able to drive every car.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS } from '../shared/arenas.js';
import { CARS } from '../shared/cars.js';
import { CarBody, STEP } from '../shared/physics/car.js';
import { DriverHelp } from '../shared/physics/driver-help.js';
import { buildTrack } from '../shared/track.js';
import { flatTrack } from '../tools/flat-track.js';
import { people } from '../tools/person.js';

for (const arena of Object.values(ARENAS))
  test(`${arena.id}: a person with a keyboard gets round cleanly`, () => {
    for (const spec of Object.values(CARS)) {
      const m = people(spec, arena, {}, 3);
      assert.ok(m.hits <= 5, `${spec.id}: ${m.hits.toFixed(1)} hits`);
      assert.ok(m.drift < 2, `${spec.id}: slides for ${m.drift.toFixed(1)} s without the handbrake`);
      assert.equal(m.spins, 0, `${spec.id} spins`);
      const little = people(spec, arena, { help: 'off' }, 2);
      assert.ok(little.hits <= 3 && !little.spins, `${spec.id}, little help: ${little.hits.toFixed(1)} hits`);
      // the game as it starts: somebody with slow reactions who only holds the gas
      const novice = people(spec, arena, { brakes: true, novice: true, late: 0.3 }, 2);
      assert.ok(novice.hits <= 3 && !novice.spins, `${spec.id}, only gas: ${novice.hits.toFixed(1)} hits`);
      const easy = people(spec, arena, { help: 'easy' }, 2);
      assert.ok(easy.hits < 1, `${spec.id}, easy: ${easy.hits.toFixed(1)} hits`);
    }
  });

test('the car keeps its speed while you press the gas, unless it may brake for you', () => {
  const run = (level, brakes) => {
    const car = new CarBody(CARS.strada, buildTrack(ARENAS.cliffs)),
      help = new DriverHelp(car, level, brakes);
    let less = 0;
    for (let t = 0; t < 20; t += STEP) {
      const input = help.read({ steer: 0, throttle: 1, brake: 0, hand: 0 });
      if (input.throttle < 1 || input.brake > 0) less += STEP;
      assert.equal(help.braking > 0, input.throttle < 1, 'the light tells the truth');
      car.step(input);
    }
    return less;
  };
  assert.equal(run('normal', false), 0);
  assert.equal(run('off', false), 0);
  assert.ok(run('easy', false) > 1, 'easy always brakes, for small children');
});

for (const arena of Object.values(ARENAS))
  test(`${arena.id}: the car does not slow down much by itself while you hold the gas`, () => {
    const track = buildTrack(arena),
      car = new CarBody(CARS.strada, track),
      help = new DriverHelp(car, 'normal', true),
      road = new DriverHelp(car, 'easy'); // keeps it on the road
    const gas = { steer: 0, throttle: 1, brake: 0, hand: 0 };
    car.calm = true;
    let away = 0,
      time = 0,
      slowest = Infinity;
    for (let far = 0; far < track.length && time < 150; time += STEP) {
      const { steer } = road.read(gas);
      car.step({ ...help.read(gas), steer });
      far += car.speed * STEP;
      if (help.braking > 0.4) away += STEP;
      if (time > 8) slowest = Math.min(slowest, car.speed * 3.6);
    }
    assert.ok(away / time < 0.25, `the gas is taken away for ${Math.round((away / time) * 100)}% of the lap`);
    assert.ok(slowest > 105, `down to ${slowest.toFixed(0)} km/h`);
  });

test('the car does not swing back when you let the key go', () => {
  for (const spec of Object.values(CARS))
    for (const kmh of [60, 100, 200]) {
      const track = flatTrack(),
        car = new CarBody(spec, track),
        help = new DriverHelp(car);
      car.put(track.gridSlot(0), kmh / 3.6);
      let there = 0,
        back = 0;
      for (let t = 0; t < 3; t += STEP) {
        car.step(help.read({ steer: t < 0.8 ? 1 : 0, throttle: 0.35, brake: 0, hand: 0 }));
        there = Math.max(there, car.spin);
        back = Math.max(back, -car.spin);
      }
      assert.ok(there > 0.3, `${spec.id} at ${kmh}: turns when asked`);
      assert.ok(back < 0.45, `${spec.id} at ${kmh}: swings back with ${back.toFixed(2)} radians a second`);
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
