// The people beside the road: always behind the barrier, never on another piece of road, the same on every device.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, ARENA_IDS } from '../shared/arenas.js';
import { buildTrack } from '../shared/track.js';
import { crowdPlaces, seats } from '../client/src/world/crowd/places.js';

for (const id of ARENA_IDS)
  test(`${id}: people stand behind the barrier`, () => {
    const track = buildTrack(ARENAS[id]),
      indoors = id === 'lounge' || id === 'circuit',
      // flat land as high as the road; in a room the floor
      land = {
        height: (x, z) => {
          if (indoors) return 0;
          const { s, lat } = track.locate(x, z);
          return track.height(s, Math.sign(lat) * track.edge);
        },
      },
      list = crowdPlaces(track, land, { groups: 10 });
    assert.deepEqual(crowdPlaces(track, land, { groups: 10 }), list, 'the same every time');
    assert.ok(list.filter((p) => p.kind === 'stand').length >= 3, 'stands at the line');
    if (!indoors) assert.ok(list.length > 7, `${list.length} places`);
    let people = 0;
    for (const place of list) {
      const own = seats(place);
      assert.deepEqual(seats(place), own);
      people += own.length;
      for (const o of own) {
        assert.ok(o.out > 0.7, 'behind the barrier');
        const at = track.place(place.s + o.along, place.side * (track.edge + o.out)),
          { lat } = track.locate(at.x, at.z);
        assert.ok(Math.abs(lat) > track.edge + 0.4, `someone stands on the road at ${place.s | 0}`);
      }
    }
    assert.ok(people > 60 && people < 420, `${people} people`);
  });
