// Remembers a race so that it can go back in time. Only what changes is kept: numbers, words and yes or no.
const LEAVE = new Set(['spec', 'track', 'car', 'ends', 'ratios', 'level', 'line', 'want']);
const plain = (v) =>
  v !== null && typeof v === 'object' && !ArrayBuffer.isView(v) && !(v instanceof Map) && !(v instanceof Set);

/** Everything in o that changes, as a copy. */
export function keep(o) {
  const out = {};
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (LEAVE.has(k) || typeof v === 'function' || v === undefined) continue;
    if (plain(v)) out[k] = keep(v);
    else if (v === null || typeof v !== 'object') out[k] = v;
  }
  return out;
}
/** Puts a copy back into o. */
export function put(o, kept) {
  for (const [k, v] of Object.entries(kept)) {
    if (plain(v)) {
      if (plain(o[k])) put(o[k], v);
      else o[k] = structuredClone(v);
    } else o[k] = v;
  }
}

const CAR = ['far', 's', 'lat', 'speed', 'lap', 'since', 'best', 'done', 'at', 'rest', 'state', 'awayAt'];
export const keepRace = (race) => ({
  t: race.t,
  cars: [...race.cars].map(([id, c]) => ({
    id,
    own: Object.fromEntries(CAR.map((k) => [k, c[k]])), // a state is never changed, only replaced
    body: c.pilot ? keep(c.body) : null,
    pilot: c.pilot ? keep(c.pilot) : null,
  })),
});
export function putRace(race, { t, cars }) {
  race.t = t;
  race.events = [];
  for (const { id, own, body, pilot } of cars) {
    const c = race.cars.get(id);
    if (!c) continue;
    Object.assign(c, own);
    if (body) put(c.body, body);
    if (pilot && c.pilot) put(c.pilot, pilot);
  }
}
