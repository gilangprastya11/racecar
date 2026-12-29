import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, ARENA_IDS } from '../shared/arenas.js';
import { buildTrack } from '../shared/track.js';
import { wrap } from '../shared/maths.js';

test('there are five arenas and three toy arenas', () => {
  assert.equal(ARENA_IDS.length, 8);
  assert.equal(ARENA_IDS.filter((id) => ARENAS[id].toy).length, 3);
});

for (const id of ARENA_IDS) {
  const t = buildTrack(ARENAS[id]),
    { toy } = ARENAS[id];
  test(`${id}: a closed loop of a good length`, () => {
    assert.ok(t.length > (toy ? 1000 : 1500) && t.length < 5000, `${t.length} m`);
    for (let i = 0; i < t.count; i++) {
      const j = (i + 1) % t.count,
        d = Math.hypot(t.x[j] - t.x[i], t.z[j] - t.z[i]);
      assert.ok(Math.abs(d - t.step) < 0.25, `gap of ${d} at ${i}`);
    }
  });
  test(`${id}: no part of the road runs into another`, () => {
    const room = 2 * t.edge + 4;
    for (let i = 0; i < t.count; i += 3)
      for (let j = i + 3; j < t.count; j += 3) {
        const along = Math.min(j - i, t.count - (j - i)) * t.step;
        if (along < room * 2.2) continue;
        const d = Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]);
        // a bridge needs room for a car below it
        if (toy && Math.abs(t.y[i] - t.y[j]) > 5) continue;
        assert.ok(d > room, `${d.toFixed(1)} m between ${(i * t.step) | 0} and ${(j * t.step) | 0}`);
      }
  });
  test(`${id}: corners and slopes can be driven`, () => {
    for (let i = 0; i < t.count; i++) {
      assert.ok(Math.abs(t.curve[i]) < 1 / (t.edge + 3), `radius ${1 / t.curve[i]} at ${i * t.step}`);
      assert.ok(Math.abs(t.grade[i]) < (toy ? 0.17 : 0.14), `slope ${t.grade[i]} at ${i * t.step}`);
    }
  });
  test(`${id}: the starting grid stands on a flat straight`, () => {
    for (let n = 0; n < 5; n++) {
      const { s } = t.gridSlot(n);
      assert.ok(Math.abs(t.at(s).bank) < 0.03, `place ${n + 1} leans ${t.at(s).bank}`);
      assert.ok(Math.abs(t.at(s).curve) < 1 / 200, `place ${n + 1} is in a corner`);
    }
  });
  test(`${id}: boost pads lie on straights`, () => {
    for (const [s] of ARENAS[id].boosts ?? [])
      for (let d = 0; d < 45; d += 5)
        assert.ok(Math.abs(t.at(wrap(s + d, t.length)).curve) < 1 / 100, `a corner ${d} m after the pad at ${s}`);
  });
  test(`${id}: a spot is found again`, () => {
    for (let s = 0; s < t.length; s += 13.7)
      for (const lat of [-t.edge, 0, t.edge]) {
        const p = t.place(s, lat),
          q = t.locate(p.x, p.z, -1, p.y);
        assert.ok(Math.abs(wrap(q.s - s + 50, t.length) - 50) < 0.8, `${s} became ${q.s}`);
        assert.ok(Math.abs(q.lat - lat) < 0.3, `${lat} became ${q.lat}`);
      }
  });
}
