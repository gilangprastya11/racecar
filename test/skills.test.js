import test from 'node:test';
import assert from 'node:assert/strict';
import { Skills, earned, levelOf } from '../shared/skills.js';

const calm = { t: 5, speed: 40, drift: 0, sliding: 0, tow: 0, air: false, edge: 4, hit: 0, smashed: [], cars: [] };
/** Runs for some seconds and returns everything that happened. */
function run(s, seconds, o, change = () => ({})) {
  const ev = [];
  for (let i = 0; i < seconds * 60; i++) ev.push(...s.update(1 / 60, { ...calm, ...o, ...change(i / 60) }));
  return ev;
}
const names = (ev) => ev.filter((e) => e.e === 'skill').map((e) => e.name);

test('a drift brings points, more for a longer one, and is safe after a moment', () => {
  const a = new Skills(),
    b = new Skills();
  run(a, 1, { drift: 0.4, sliding: 1 });
  run(b, 4, { drift: 0.4, sliding: 1 });
  assert.equal(b.state.live.name, 'Endless drift');
  const ev = run(b, 3.5, {});
  run(a, 3.5, {});
  assert.deepEqual(names(ev), ['Endless drift']);
  assert.equal(ev.filter((e) => e.e === 'bank').length, 1);
  assert.ok(b.total > a.total * 3 && a.total > 100, `${a.total} ${b.total}`);
  assert.equal(b.state, null);
});

test('driving straight or a slip of a moment is not a drift', () => {
  const s = new Skills();
  assert.deepEqual(names(run(s, 3, { drift: 0.05, sliding: 1 })), []);
  run(s, 0.1, { drift: 0.3, sliding: 1 });
  assert.deepEqual(names(run(s, 1, {})), []);
});

test('several skills in a row count several times', () => {
  const s = new Skills();
  for (let i = 0; i < 4; i++) s.update(1 / 60, { ...calm, smashed: ['Smash'] });
  assert.equal(s.times, 3);
  const ev = run(s, 3, {});
  assert.deepEqual(ev, [{ e: 'bank', points: 720, times: 3 }]);
  assert.equal(s.total, 720);
});

test('a hard hit loses the chain, a light one does not', () => {
  const s = new Skills();
  s.update(1 / 60, { ...calm, smashed: ['Smash'] });
  assert.deepEqual(s.update(1 / 60, { ...calm, hit: 2 }), []);
  assert.deepEqual(s.update(1 / 60, { ...calm, hit: 9 }), [{ e: 'lost', points: 60 }]);
  assert.equal(s.state, null);
  assert.deepEqual(run(s, 1, { smashed: ['Smash'] }), [], 'no points right after a crash');
  assert.equal(s.total, 0);
});

test('overtaking counts once, a close pass more, and being overtaken nothing', () => {
  const pass = (side, more = {}) => {
    const s = new Skills();
    return [s, run(s, 2, more, (t) => ({ t: 5 + t, cars: [{ id: 'a', gap: -8 + t * 8, side, speed: 32 }] }))];
  };
  assert.deepEqual(names(pass(3)[1]), ['Overtake']);
  assert.deepEqual(names(pass(0.5)[1]), ['Close pass']);
  assert.deepEqual(names(pass(0.5, { hit: 1 })[1]), ['Overtake'], 'touching is not a close pass');
  const s = new Skills();
  const back = run(s, 2, { speed: 30 }, (t) => ({ t: 5 + t, cars: [{ id: 'a', gap: 8 - t * 8, side: 2, speed: 38 }] }));
  assert.deepEqual(names(back), []);
  // side by side, a little in front, a little behind: one overtake at most
  const many = run(new Skills(), 5, {}, (t) => ({
    t: 5 + t,
    cars: [{ id: 'a', gap: 2.5 + Math.sin(t * 6) * 2, side: 2, speed: 32 }],
  }));
  assert.ok(names(many).length <= 1);
  // a rival that was put back on the road jumps
  const jump = run(new Skills(), 1, {}, (t) => ({
    t: 5 + t,
    cars: [{ id: 'a', gap: t < 0.5 ? -30 : 40, side: 2, speed: 0 }],
  }));
  assert.deepEqual(names(jump), []);
});

test('slipstream, jump, wall skim, boost and clean driving', () => {
  const s = new Skills();
  run(s, 2, { tow: 0.6 });
  assert.equal(s.state.live.name, 'Slipstream');
  assert.deepEqual(names(run(s, 0.1, {})), ['Slipstream']);
  run(s, 0.7, { air: true });
  assert.deepEqual(names(run(s, 0.1, {})), ['Big jump']);
  run(s, 0.6, { edge: 0.3 });
  assert.deepEqual(names(run(s, 0.1, {})), ['Wall skim']);
  assert.deepEqual(names(run(s, 0.5, { boost: true })), ['Boost']);
  assert.deepEqual(names(run(new Skills(), 31, {})), ['Clean driving', 'Clean driving']);
});

test('the level rises with the points and never breaks on nonsense', () => {
  assert.deepEqual(levelOf(0), { level: 1, have: 0, need: 1500 });
  assert.equal(levelOf(1500).level, 2);
  assert.ok(levelOf(40000).level > 8);
  for (const v of [NaN, -5, undefined, 'x']) assert.equal(levelOf(v).level, 1);
  assert.ok(earned(4000, 1, 2) > earned(4000, 5, 2));
  assert.ok(earned(0, 9, 1) > 0);
});
