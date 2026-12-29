import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS } from '../shared/arenas.js';
import { CARS, CAR_IDS } from '../shared/cars.js';
import { CarBody, STEP } from '../shared/physics/car.js';
import { touch } from '../shared/physics/contact.js';
import { buildTrack } from '../shared/track.js';
import { brakes, measure } from '../tools/drive.js';

const between = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${v.toFixed(2)} is not between ${a} and ${b}`);

test('there are five cars', () => assert.equal(CAR_IDS.length, 5));

for (const spec of Object.values(CARS))
  test(`${spec.id}: drives like a supercar`, () => {
    const dry = measure(spec, 1),
      wet = measure(spec, 0.8),
      snow = measure(spec, 0.7);
    between(dry.to100, 2, 4.2, 'seconds to 100 km/h');
    between(dry.top, spec.top * 0.93, spec.top * 1.04, 'top speed');
    between(dry.stop, 28, 40, 'metres to stop from 100 km/h');
    between(dry.g, 0.95, 1.6, 'sideways g');
    assert.ok(wet.stop > dry.stop * 1.1 && snow.stop > wet.stop * 1.05, 'longer stops on wet and snow');
    for (const [name, m] of Object.entries({ dry, wet, snow })) {
      between(m.angle, 0.2, 1.05, `${name} handbrake angle`);
      assert.ok(m.after < 0.08, `${name}: straight again after letting go, not ${m.after.toFixed(2)}`);
      assert.ok(m.lean < 0.35, `${name}: no surprise slide in a steady corner, not ${m.lean.toFixed(2)}`);
      assert.ok(m.left > 60, `${name}: keeps rolling, ${m.left.toFixed(0)} km/h`);
    }
  });

for (const spec of Object.values(CARS))
  test(`${spec.id}: the brakes never lock the wheels, and it still steers`, () => {
    for (const [name, grip] of [
      ['dry', 1],
      ['wet', 0.8],
      ['snow', 0.7],
    ]) {
      const m = brakes(spec, grip);
      assert.ok(m.slide < 2, `${name}: a wheel slides ${m.slide.toFixed(1)} times its best slip`);
      assert.ok(m.gear > 1, `${name}: first gear at ${m.speed.toFixed(0)} km/h`);
      assert.ok(m.aside > 2.5, `${name}: steers only ${m.aside.toFixed(1)} m aside while braking`);
      assert.ok(m.drift < 0.2, `${name}: the tail steps out ${m.drift.toFixed(2)}`);
    }
  });

test('barriers hold at full speed, whatever the frame rate', () => {
  for (const arena of Object.values(ARENAS)) {
    const track = buildTrack(arena);
    for (const spec of [CARS.titan, CARS.wedge])
      for (const angle of [0.15, 0.7, 1.5, -1.2]) {
        const car = new CarBody(spec, track),
          spot = track.place(90, 0);
        car.put({ ...spot, s: 90, lat: 0, yaw: spot.yaw + angle }, 100);
        for (let k = 0; k < 6 / STEP; k++) {
          car.step({ steer: angle > 0 ? 1 : -1, throttle: 1, brake: 0, hand: 0 });
          const real = track.locate(car.x, car.z, -1, car.y);
          assert.ok(Math.abs(real.lat) <= track.edge + 0.1, `${arena.id}: outside at ${real.lat}`);
          assert.ok(Number.isFinite(car.x + car.y + car.z + car.yaw + car.spin + car.pitch));
        }
      }
  }
});

test('nonsense from the controls does nothing', () => {
  const car = new CarBody(CARS.strada, buildTrack(ARENAS.cliffs));
  for (let i = 0; i < 200; i++) car.step({ steer: NaN, throttle: undefined, brake: Infinity, hand: 'x' });
  assert.ok(Number.isFinite(car.x) && Math.abs(car.speed) < 3);
});

test('two cars bounce off each other and do not stay inside each other', () => {
  const track = buildTrack(ARENAS.cliffs),
    a = new CarBody(CARS.strada, track),
    b = new CarBody(CARS.titan, track);
  a.put({ ...track.place(60, 0), s: 60, lat: 0 }, 50);
  b.put({ ...track.place(66, 0.4), s: 66, lat: 0.4 }, 20);
  let hit = 0;
  for (let i = 0; i < 240; i++) {
    a.step({ throttle: 0 });
    b.step({ throttle: 0 });
    const before = { x: a.x, y: a.y, z: a.z, yaw: a.yaw, vx: a.vx, vz: a.vz, spec: a.spec };
    hit = Math.max(hit, touch(a, b));
    touch(b, before);
  }
  assert.ok(hit > 20 && b.speed > 25, `hit ${hit}, pushed to ${b.speed}`);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 3.4);
});
