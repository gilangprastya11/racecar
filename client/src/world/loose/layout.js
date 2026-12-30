// Where the loose things stand: groups on the verge, away from the start, the same on every device.
import { random, wrap } from '../../../../shared/maths.js';
import { KINDS } from './kinds.js';

/** What each arena has: [kind, how it stands, how often]. row: one behind the other. pile: a pyramid. pair: two. */
const SETS = {
  neon: [
    ['cone', 'row', 4],
    ['wetsign', 'pair', 2],
    ['bin', 'pair', 2],
    ['trashbag', 'heap', 2],
    ['keg', 'pile', 2],
    ['basket', 'pile', 2],
  ],
  touge: [
    ['cone', 'row', 4],
    ['crate', 'pile', 3],
    ['menu', 'pair', 2],
    ['cask', 'row', 2],
  ],
  cliffs: [
    ['cone', 'row', 3],
    ['cask', 'pile', 3],
    ['cafe', 'one', 3],
    ['crate', 'pile', 2],
    ['hay', 'pile', 2],
    ['menu', 'pair', 2],
  ],
  canyon: [
    ['cone', 'row', 3],
    ['drum', 'pile', 3],
    ['tyre', 'stack', 4],
    ['hay', 'pile', 4],
  ],
  alps: [
    ['gate', 'row', 5],
    ['hay', 'pile', 3],
    ['cone', 'row', 2],
    ['crate', 'pile', 2],
  ],
  garden: [
    ['pot', 'row', 5],
    ['ball', 'row', 2],
    ['block', 'pile', 2],
    ['cone', 'row', 1],
  ],
  lounge: [
    ['domino', 'row', 5],
    ['pawn', 'row', 4],
    ['block', 'pile', 3],
    ['knight', 'pair', 1],
    ['king', 'one', 1],
  ],
  circuit: [
    ['can', 'row', 4],
    ['domino', 'row', 2],
    ['cone', 'row', 4],
    ['ball', 'row', 1],
  ],
};
const FREE = 70, // metres before and after the line without anything
  ROW = 6;
/** Places inside a group: [along, across, up, turn] in sizes of the thing. */
const FORMS = {
  one: () => [[0, 0, 0]],
  pair: () => [
    [0, 0, 0],
    [2.6, 0.25, 0],
  ],
  row: (toy) => Array.from({ length: ROW }, (_, i) => [i * (toy ? 1.9 : 3.4), 0, 0]),
  pile: () => [
    [-1.04, 0, 0],
    [0, 0, 0],
    [1.04, 0, 0],
    [-0.52, 0, 1],
    [0.52, 0, 1],
    [0, 0, 2],
  ],
  stack: () => [
    [0, 0, 0],
    [0, 0, 1],
    [0, 0, 2],
    [1.5, 0, 0],
    [1.5, 0, 1],
    [3, 0, 0],
  ],
  heap: () => [
    [0, 0, 0],
    [1.1, 0.5, 0],
    [0.9, -0.5, 0],
    [2, 0.1, 0],
  ],
};

/** size(kind): [wide, high, long]. Returns [{ kind, s, lat, up, turn, group }]. */
export function layout(track, size, seed = 5) {
  const { arena } = track,
    { id, toy, verge } = arena,
    rand = random(id.length * 131 + id.charCodeAt(1) + seed),
    bag = SETS[id].flatMap(([kind, form, often]) => Array(often).fill([kind, form])),
    out = [];
  let group = 0,
    last = null;
  const add = (kind, form, s, side) => {
    const [wide, high, long] = size(kind),
      flat = KINDS[kind].flat,
      // beside the road where there is a verge; on a toy track at the edge, where the other cars do not drive
      lat = verge > 1 ? track.half + Math.max(0.45 + wide / 2, verge * 0.45) : track.edge - wide / 2 - 0.12;
    const room = verge > 1 ? verge - 0.3 : 3,
      across = Math.min(lat, track.half + room - wide / 2);
    for (const [a, b, up] of FORMS[form](toy)) {
      const step =
        form === 'row' && toy
          ? Math.max(long, 0.9)
          : form === 'row'
            ? 1
            : Math.max(long, wide) * (form === 'pile' ? 1 : 0.95);
      out.push({
        kind,
        s: wrap(s + a * step, track.length),
        lat: side * (across + b * 0.8),
        up: up * high,
        turn:
          form === 'pile' || form === 'row'
            ? kind === 'ball' || kind === 'tyre'
              ? rand() * 6
              : (rand() - 0.5) * 0.12
            : (rand() - 0.5) * 0.9,
        flat: !!flat,
        group,
      });
    }
    group++;
  };
  // groups all round the lap; in a bend on the outside, where you slide to
  for (let s = FREE; s < track.length - FREE; s += (toy ? 46 : 78) + rand() * (toy ? 50 : 85)) {
    let pick = bag[Math.floor(rand() * bag.length)];
    if (pick[0] === last) pick = bag[Math.floor(rand() * bag.length)];
    last = pick[0];
    const curve = track.at(s + 6).curve,
      side = Math.abs(curve) > 0.004 ? -Math.sign(curve) : rand() < 0.5 ? 1 : -1;
    if (arena.boosts?.some(([at]) => Math.abs(at - s) < 16)) continue;
    add(...pick, s, side);
  }
  if (!toy) boards(track, out, group);
  return out;
}
/** Boards that count down to every slow corner, on its outside. */
function boards(track, out, group) {
  const { length } = track;
  let quiet = 0;
  for (let s = 0; s < length; s += 4) {
    const sharp = Math.abs(track.at(s).curve) > 0.014;
    if (!sharp) {
      quiet += 4;
      continue;
    }
    if (quiet > 190) {
      const side = -Math.sign(track.at(s + 8).curve);
      for (const far of [150, 100, 50]) {
        const at = wrap(s - far, length);
        if (at < FREE || at > length - FREE) continue;
        // nothing else may stand there
        for (let i = out.length - 1; i >= 0; i--)
          if (Math.abs(out[i].s - at) < 5 && Math.sign(out[i].lat) === side) out.splice(i, 1);
        out.push({
          kind: 'marker',
          s: at,
          lat: side * (track.half + Math.min(1.1, track.arena.verge * 0.6)),
          up: 0,
          turn: 0,
          far,
          group: group++,
        });
      }
    }
    quiet = 0;
  }
}
