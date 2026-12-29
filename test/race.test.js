import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, ARENA_IDS } from '../shared/arenas.js';
import { CAR_IDS } from '../shared/cars.js';
import { pack } from '../shared/car-state.js';
import { COUNTDOWN, Race } from '../shared/race.js';

const field = (people = 0) =>
  CAR_IDS.map((car, i) => ({ id: `c${i}`, name: `Car ${i}`, car, paint: 0, bot: i >= people }));
const TICK = 1 / 60;
/** Drives a person's car along the middle of the road, like an honest device. */
function honest(race, id, speed) {
  const c = race.cars.get(id);
  let far = c.far;
  return () => {
    if (race.t < 0) return;
    far += speed * TICK;
    const p = race.track.place(far, 0);
    const body = {
      ...c.body,
      engine: c.body.engine,
      spec: c.body.spec,
      wheels: c.body.wheels,
      skid: 0,
      x: p.x,
      y: p.y + 0.4,
      z: p.z,
      yaw: p.yaw,
      vx: Math.sin(p.yaw) * speed,
      vz: Math.cos(p.yaw) * speed,
    };
    return race.report(id, pack(body, { throttle: 1, hand: 0 }));
  };
}

for (const arena of ARENA_IDS)
  test(`${arena}: five bots race to the end`, () => {
    const race = new Race({ arena, laps: 1, level: 'hard', entries: field() }),
      ev = [];
    let hits = 0;
    while (!race.over && race.t < 260) {
      race.step(TICK);
      ev.push(...race.flush());
      for (const c of race.cars.values()) if (c.body.hit > 4) hits++;
    }
    const names = ev.map((e) => e.e);
    assert.deepEqual(names.slice(0, 4), ['count', 'count', 'count', 'go']);
    assert.equal(
      names.filter((n) => n === 'finish').length,
      5,
      `all finish, not ${names.filter((n) => n === 'finish').length}`,
    );
    const r = race.result();
    assert.ok(r.rows.every((x, i) => x.time && (!i || x.time >= r.rows[i - 1].time)));
    assert.ok(r.rows[4].time < 150, `last after ${r.rows[4].time}`);
    assert.ok(hits < 60, `${hits} hard hits`);
  });

test('jumping ahead or round the lap does not count', () => {
  const race = new Race({ arena: 'cliffs', laps: 2, level: 'easy', entries: field(1) });
  while (race.t < 1) race.step(TICK);
  const c = race.cars.get('c0'),
    fake = (far) => {
      const p = race.track.place(far, 0);
      const s = [...c.state];
      [s[0], s[1], s[2], s[3]] = [p.x, p.y, p.z, p.yaw];
      return race.report('c0', s);
    };
  const far = c.far;
  assert.equal(fake(900), false);
  assert.equal(fake(1700), false);
  assert.equal(
    race.report(
      'c0',
      c.state.map(() => NaN),
    ),
    false,
  );
  assert.equal(race.report('c0', 'x'), false);
  assert.equal(race.report('nobody', c.state), false);
  assert.equal(c.far, far);
  // reversing over the line and coming back is not a lap either
  for (let i = 0; i < 3; i++) {
    for (const d of [4, -4, -14, 4]) {
      race.step(0.4);
      assert.equal(fake(d), true);
    }
  }
  assert.equal(c.lap, 1);
});

test('the race ends soon after the first person, and orders the rest by distance', () => {
  const race = new Race({ arena: 'touge', laps: 1, level: 'easy', entries: field(3) });
  const a = honest(race, 'c0', 60),
    b = honest(race, 'c1', 30);
  let n = 0;
  while (!race.over && race.t < 300) {
    race.step(TICK);
    if (++n % 3 === 0) {
      for (let k = 0; k < 2; k++) (a(), b());
      a();
      b();
    }
  }
  const { rows } = race.result();
  assert.equal(rows[0].id, 'c0');
  assert.ok(race.t < rows[0].time + 41);
  assert.equal(rows.at(-1).id, 'c2');
  assert.ok(rows.find((r) => r.id === 'c1').place < 5);
});

test('the autopilot drives for somebody who lost the connection, and gives the car back', () => {
  const race = new Race({ arena: ARENAS.canyon.id, laps: 1, level: 'medium', entries: field(2) });
  while (race.t < 0.1) race.step(TICK);
  race.setAway('c0', true);
  while (race.t < 16) race.step(TICK);
  const c = race.cars.get('c0');
  assert.ok(c.far > 200, `went ${c.far}`);
  race.setAway('c0', false);
  assert.equal(c.pilot, null);
  race.step(TICK);
  assert.equal(race.report('c0', c.state), true);
});

test('the countdown waits until every device has loaded, but not for ever', () => {
  const entries = [
    { id: 'a', name: 'A', car: 'wedge', paint: 0, bot: false },
    { id: 'b', name: 'B', car: 'volt', paint: 0, bot: false },
    { id: 'c', name: 'C', car: 'titan', paint: 0, bot: true },
  ];
  const race = new Race({ arena: 'neon', laps: 1, level: 'easy', entries, wait: true });
  const run = (s) => {
    for (let i = 0; i < s * 60; i++) race.step(1 / 60);
  };
  run(3);
  assert.equal(race.t, -COUNTDOWN);
  assert.equal(race.snapshot().wait, 2);
  race.ready('a');
  run(1);
  assert.equal(race.t, -COUNTDOWN, 'still waiting for b');
  race.setAway('b', true); // a lost connection does not hold up the others
  run(1);
  assert.ok(race.t > -COUNTDOWN);
  assert.equal(race.snapshot().wait, undefined);

  const slow = new Race({ arena: 'neon', laps: 1, level: 'easy', entries, wait: true });
  for (let i = 0; i < 16 * 60; i++) slow.step(1 / 60);
  assert.ok(slow.t > -COUNTDOWN, 'one slow phone cannot stop the race');
});

test('a false height at a bridge does not skip a piece of the road', () => {
  const race = new Race({ arena: 'circuit', laps: 2, level: 'easy', entries: field(1).slice(0, 1) }),
    { track } = race,
    drive = honest(race, 'c0', 30);
  // the two places where the road crosses itself, the lower one comes first
  let low = 0,
    high = 0,
    near = Infinity;
  for (let i = 0; i < track.count; i++)
    for (let j = i + 60; j < track.count - 60; j++) {
      const d = Math.hypot(track.x[i] - track.x[j], track.z[i] - track.z[j]);
      if (d < near) [near, low, high] = [d, i * track.step, j * track.step];
    }
  assert.ok(near < 2 && high - low > 200, 'there is a bridge');
  const c = race.cars.get('c0');
  while (c.far < low) {
    race.step(TICK);
    drive();
  }
  const before = c.far,
    p = track.place(high, 0),
    lie = [...c.state];
  [lie[0], lie[1], lie[2]] = [p.x, p.y + 0.4, p.z];
  race.step(TICK);
  assert.equal(race.report('c0', lie), false, 'not believed');
  assert.ok(c.far - before < 20, `went ${(c.far - before).toFixed(0)} m at once`);
  // and an honest car goes on
  for (let k = 0; k < 60; k++) {
    race.step(TICK);
    assert.notEqual(drive(), false);
  }
  assert.ok(c.far > before + 25);
});
