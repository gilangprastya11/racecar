// Loose things: where they stand, and how they tumble.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ARENAS, ARENA_IDS } from '../shared/arenas.js';
import { buildTrack } from '../shared/track.js';
import { Tumble } from '../client/src/world/loose/body.js';
import { KINDS } from '../client/src/world/loose/kinds.js';
import { layout } from '../client/src/world/loose/layout.js';

const size = (id) => KINDS[id].size ?? [0.7, 0.9, 0.7];

for (const id of ARENA_IDS)
  test(`${id}: loose things stand beside the road, not in the way, and the same every time`, () => {
    const track = buildTrack(ARENAS[id]),
      list = layout(track, size),
      { length } = track;
    assert.ok(list.length > 45 && list.length < 190, `${list.length} things`);
    assert.deepEqual(layout(track, size), list);
    for (const o of list) {
      const inner = Math.abs(o.lat) - size(o.kind)[0] / 2,
        bots = Math.min(track.half - 1.3, track.edge - 2.4) + 1; // where the other cars drive, with their width
      assert.ok(inner > bots - 0.1, `${o.kind} at ${o.s | 0}: ${inner.toFixed(1)} is in the way (${bots.toFixed(1)})`);
      assert.ok(Math.abs(o.lat) < track.edge, `${o.kind} stands in the barrier`);
      assert.ok(o.s > 40 && o.s < length - 45, 'the start is free');
    }
  });

function fall(box, at, push, spinAt) {
  const b = new Tumble(box, new THREE.Vector3(...at), new THREE.Quaternion());
  b.push(...push, spinAt && new THREE.Vector3(...spinAt));
  let t = 0,
    top = 0;
  while (!b.asleep && t < 14) {
    b.update(1 / 60, () => 0);
    top = Math.max(top, b.at.y);
    t += 1 / 60;
  }
  return { b, t, top };
}
test('a thing that is hit flies, tumbles, and comes to rest on the ground', () => {
  for (const [box, speed] of [
    [[0.42, 0.74, 0.42], 40],
    [[0.56, 0.88, 0.56], 60],
    [[0.8, 1.6, 0.26], 30],
    [[1.05, 1.25, 0.16], 25],
  ]) {
    const { b, t, top } = fall(box, [0, box[1] / 2, 0], [0, speed * 0.1 + 0.9, speed * 0.8], [0.1, box[1] * 0.3, 0]);
    assert.ok(b.asleep, `${box} never came to rest`);
    assert.ok(t < 12, `${box} took ${t} s`);
    assert.ok(b.at.y > 0.02 && b.at.y < Math.max(...box) / 2 + 0.06, `${box} rests at ${b.at.y}`);
    assert.ok(b.at.z > 5 && b.at.z < 140, `${box} went ${b.at.z} m`);
    assert.ok(top < 8, `${box} flew ${top} m high`);
    assert.ok(Number.isFinite(b.way.x + b.at.x));
  }
});
test('a thing without its support falls straight down', () => {
  const { b } = fall([0.6, 0.6, 0.6], [0, 1.6, 0], [0.1, 0, 0]);
  assert.ok(b.at.y < 0.5 && Math.hypot(b.at.x, b.at.z) < 1.5);
});
