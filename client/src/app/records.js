// What this device remembers about your driving: best laps, speed traps, points and your level.
import { earned, levelOf } from '../../../shared/skills.js';

const KEY = 'apex.records';
const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? {};
  } catch {
    return {};
  }
};
const write = (key, v) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private window, or full */
  }
};
const change = (f) => {
  const all = read(KEY),
    r = f(all);
  write(KEY, all);
  return r;
};

/** A lap from standing still and one at full speed are two different things. */
export const kindOf = (lap) => (lap <= 1 ? 'stand' : 'fly');
const lapKey = (arena, car, kind) => `${arena}.${car}.${kind}`;

/** -> { time, splits } or null */
export const lapRecord = (arena, car, kind) => read(KEY).laps?.[lapKey(arena, car, kind)] ?? null;
export const setLapRecord = (arena, car, kind, lap) =>
  change((all) => ((all.laps ??= {})[lapKey(arena, car, kind)] = lap));
/** The fastest lap here with any car: { time, car } or null. */
export function bestLap(arena) {
  let best = null;
  for (const [k, { time }] of Object.entries(read(KEY).laps ?? {})) {
    const [a, car] = k.split('.');
    if (a === arena && (!best || time < best.time)) best = { time, car };
  }
  return best;
}
/** Returns whether it is the best speed there so far, or null the first time. */
export const trapSpeed = (arena, kmh) =>
  change((all) => {
    const traps = (all.traps ??= {}),
      old = traps[arena];
    if (!old || kmh > old) traps[arena] = kmh;
    return old ? kmh > old : null;
  });

/** Your fastest lap, for the ghost: { car, paint, time, path: [x, y, z, yaw, steer, ...] } */
export const ghostOf = (arena, car, kind) => {
  const g = read(`apex.ghost.${lapKey(arena, car, kind)}`);
  return Array.isArray(g.path) && g.path.length > 50 ? g : null;
};
export const setGhost = (arena, car, kind, ghost) => write(`apex.ghost.${lapKey(arena, car, kind)}`, ghost);

export const level = () => levelOf(read(KEY).xp);
/** After a race. Returns what to show: { skill, record (of points here), points, from, to }. */
export const scored = ({ arena, skill, place, laps }) =>
  change((all) => {
    const from = levelOf(all.xp),
      points = earned(skill, place, laps),
      skills = (all.skills ??= {}),
      record = skill > (skills[arena] ?? 0);
    if (record) skills[arena] = skill;
    all.xp = (Number(all.xp) || 0) + points;
    return { skill, record, points, from, to: levelOf(all.xp) };
  });
