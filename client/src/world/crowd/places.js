// Where people watch the race: stands before and behind the line, and groups on the outside of bends.
import { random, wrap } from '../../../../shared/maths.js';

const STANDS = [-36, 36]; // metres from the line, on both sides
export const STAND = { long: 10, rows: 3, deep: 0.86, rise: 0.5, from: 1.15 };
/** How high the lowest people stand above the road: they have to look over the wall. */
const HIGH = { garden: 2.3, neon: 1.15 };
const GROUP = { long: 5, from: 0.9, to: 2.4 };
/** On the floor of a room the track stands on legs; there only these places are free: [s, side]. */
const ROOMS = {
  lounge: [
    [-36, 1],
    [-36, -1],
    [48, 1],
    [48, -1],
  ],
  circuit: [
    [-36, 1],
    [-36, -1],
    [36, 1],
    [36, -1],
  ],
};

/** The lowest and the highest ground beside the road, against the edge of the road. */
function ground(track, land, s, side, long, from, to) {
  let low = 1e9,
    high = -1e9;
  for (const a of [-0.5, 0, 0.5])
    for (const d of [from, to]) {
      const at = wrap(s + a * long, track.length),
        p = track.place(at, side * (track.edge + d));
      if (Math.abs(track.locate(p.x, p.z).lat) < track.edge + from - 0.4) return null; // another piece of road
      const h = land.height(p.x, p.z) - track.height(at, side * track.edge);
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
  return { low, high };
}

/** Returns [{ kind: 'stand' | 'group', s, side, low, x, z, r }]; x, z, r: the place that has to stay free. */
export function crowdPlaces(track, land, { groups = 9 } = {}) {
  const { arena, length } = track,
    out = [];
  const add = (kind, s, side, low, lat, r) => {
    const p = track.place(s, side * (track.edge + lat));
    out.push({ kind, s, side, low: low.low, up: HIGH[arena.id] ?? 0.85, x: p.x, z: p.z, r });
  };
  const room = ROOMS[arena.id],
    stands =
      room ??
      STANDS.flatMap((s) => [
        [s, 1],
        [s, -1],
      ]);
  for (const [near, side] of stands) {
    const s = wrap(near, length),
      to = STAND.from + STAND.rows * STAND.deep,
      g = ground(track, land, s, side, STAND.long, 1, to);
    if (g && g.low > -6 && g.high < 1.3) add('stand', s, side, g, 2.6, 7);
  }
  if (room) return out;
  // the middle of every bend that has room, then as many as wanted, spread over the lap
  const bends = [];
  for (let s = 90, from = null; s < length - 80; s += 4) {
    const bent = Math.abs(track.at(s).curve) > 0.006;
    if (bent && from === null) from = s;
    if (bent || from === null) continue;
    const mid = (from + s) / 2,
      side = -Math.sign(track.at(mid).curve);
    from = null;
    for (const at of [mid, mid - 10, mid + 10, mid - 20]) {
      if (track.deck(at)) continue;
      const g = ground(track, land, at, side, GROUP.long, GROUP.from, GROUP.to);
      if (!g || g.low < -0.9 || g.high > 0.75) continue;
      bends.push([at, side, g]);
      break;
    }
  }
  // every third of them on a stand; behind a high wall all of them, but fewer
  const wall = !!HIGH[arena.id],
    step = Math.max(1, bends.length / (wall ? groups * 0.6 : groups));
  for (let i = 0, n = 1; i < bends.length; i += step, n++) {
    const [at, side, g] = bends[Math.floor(i)],
      wide =
        (wall || n % 3 === 0) && ground(track, land, at, side, STAND.long, 1, STAND.from + STAND.rows * STAND.deep);
    if (wide && wide.low > -3 && wide.high < 0.9) add('stand', at, side, wide, 2.6, 7);
    else if (!wall) add('group', at, side, g, 1.6, 4);
  }
  return out;
}

/** Where each person stands: [{ along, out: metres from the barrier, up (null: on the ground), turn }]. */
export function seats(place, full = 1) {
  const rand = random(Math.round(place.s) * 7 + place.side + 3),
    out = [];
  if (place.kind === 'stand') {
    for (let row = 0; row < STAND.rows; row++)
      for (let a = -STAND.long / 2 + 0.6; a < STAND.long / 2 - 0.4; a += 0.82) {
        if (rand() > 0.88 * full) continue; // some places are empty
        out.push({
          along: a + (rand() - 0.5) * 0.25,
          out: STAND.from + (row + 0.5) * STAND.deep + (rand() - 0.5) * 0.2,
          up: place.up + row * STAND.rise,
          turn: (rand() - 0.5) * 0.5,
        });
      }
    return out;
  }
  for (let row = 0; row < 2; row++)
    for (let a = -GROUP.long / 2 + row * 0.4; a < GROUP.long / 2; a += 0.95) {
      if (rand() > (row ? 0.6 : 0.85) * (0.4 + 0.6 * full)) continue;
      out.push({
        along: a + (rand() - 0.5) * 0.4,
        out: GROUP.from + 0.25 + row * 0.95 + (rand() - 0.5) * 0.35,
        up: null,
        turn: (rand() - 0.5) * 0.9,
      });
    }
  return out;
}
