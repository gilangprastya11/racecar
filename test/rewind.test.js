// Going back in time, and where the speed traps stand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, ARENA_IDS } from '../shared/arenas.js';
import { Race } from '../shared/race.js';
import { keepRace, putRace } from '../shared/rewind.js';
import { buildTrack } from '../shared/track.js';
import { trapAt } from '../shared/trap.js';

const bots = ['strada', 'wedge', 'volt'].map((car, i) => ({ id: `b${i}`, name: car, car, paint: 0, bot: true }));
const look = (race) =>
  [...race.cars.values()].map((c) => [
    c.far,
    c.lap,
    c.body.x,
    c.body.z,
    c.body.yaw,
    c.body.vx,
    c.body.engine.rpm,
    c.body.wheels[2].spin,
  ]);

test('a race can go back to an earlier moment and runs on from there just the same', () => {
  const race = new Race({ arena: 'neon', laps: 2, level: 'medium', entries: bots });
  while (race.t < 12) race.step(1 / 60);
  const kept = keepRace(race),
    before = structuredClone(look(race));
  for (let i = 0; i < 300; i++) race.step(1 / 60);
  const later = structuredClone(look(race));
  assert.notDeepEqual(later, before);
  putRace(race, kept);
  assert.equal(race.t, kept.t);
  assert.deepEqual(look(race), before);
  for (let i = 0; i < 300; i++) race.step(1 / 60);
  look(race).forEach((c, i) =>
    assert.ok(Math.abs(c[0] - later[i][0]) < 6, `car ${i} came ${c[0] - later[i][0]} m from where it was`),
  );
});
test('going back over the line gives the lap back', () => {
  const race = new Race({ arena: 'circuit', laps: 3, level: 'hard', entries: bots }),
    c = race.cars.get('b0');
  let kept;
  while (c.lap < 2) {
    if (race.t > 5 && c.far > race.track.length - 60) kept ??= keepRace(race);
    race.step(1 / 60);
  }
  assert.ok(c.best > 0);
  putRace(race, kept);
  assert.equal(c.lap, 1);
  assert.equal(c.best, 0);
  race.flush();
  while (c.lap < 2) race.step(1 / 60);
  assert.equal(race.flush().filter((e) => e.e === 'lap' && e.id === 'b0').length, 1);
});
test('a memory does not change when the race goes on', () => {
  const race = new Race({ arena: 'neon', laps: 1, level: 'easy', entries: bots });
  while (race.t < 3) race.step(1 / 60);
  const kept = keepRace(race),
    text = JSON.stringify(kept);
  for (let i = 0; i < 200; i++) race.step(1 / 60);
  assert.equal(JSON.stringify(kept), text);
  assert.ok(text.length < 25000, `one memory takes ${text.length} letters`);
});
for (const id of ARENA_IDS)
  test(`${id}: the speed trap stands on a straight, away from the starting line`, () => {
    const track = buildTrack(ARENAS[id]),
      s = trapAt(track);
    assert.ok(s >= 70 && s <= track.length - 70);
    assert.equal(trapAt(track), s);
  });
