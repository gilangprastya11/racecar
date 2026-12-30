// A MakeHuman body in numbers (all CC0): shape it, put clothes on it, and pose it. One unit is 10 cm; x left, y up, z ahead.
import { readFileSync } from 'node:fs';

export const HOME = '.cache/people/';
const text = (f) => readFileSync(HOME + f, 'utf8');
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(...a);
const unit = (a) => a.map((v) => v / (len(a) || 1));

/** -> { points, uvs, groups: { name: [[ [point, uv], ... ], ...] } } */
export function readObj(file) {
  const points = [],
    uvs = [],
    groups = {};
  let g = (groups.all = []);
  for (const line of text(file).split('\n')) {
    const [k, ...v] = line.trim().split(/\s+/);
    if (k === 'v') points.push(v.slice(0, 3).map(Number));
    else if (k === 'vt') uvs.push(v.slice(0, 2).map(Number));
    else if (k === 'g') g = groups[v[0]] ??= [];
    else if (k === 'f') g.push(v.map((c) => c.split('/').map((n) => Number(n) - 1)));
  }
  return { points, uvs, groups };
}
/** Moves the points of a body. how: { target file: how much } */
export function shape(points, how) {
  const out = points.map((p) => [...p]);
  for (const [file, much] of Object.entries(how))
    for (const line of text(`targets/${file}.target`).split('\n')) {
      if (!line || line[0] === '#') continue;
      const [i, x, y, z] = line.trim().split(/\s+/).map(Number);
      out[i][0] += x * much;
      out[i][1] += y * much;
      out[i][2] += z * much;
    }
  return out;
}
/** A .mhclo file: every point of the piece hangs on three points of the body. */
export function readClothes(file) {
  const c = { on: [], scale: [null, null, null], cut: new Set() };
  let mode = '';
  for (const raw of text(file).split('\n')) {
    const line = raw.trim(),
      v = line.split(/\s+/);
    if (!line || line[0] === '#') continue;
    if (v[0] === 'verts') mode = 'verts';
    else if (v[0] === 'delete_verts') mode = 'cut';
    else if (/^[a-z_]/i.test(v[0])) {
      if (/^[xyz]_scale$/.test(v[0])) c.scale['xyz'.indexOf(v[0][0])] = v.slice(1).map(Number);
      else if (v[0] === 'obj_file') c.obj = v[1];
      // some files write more words between 'verts 0' and the points
    } else if (mode === 'verts') {
      const n = v.map(Number);
      c.on.push(n.length === 1 ? [n[0], n[0], n[0], 1, 0, 0, 0, 0, 0] : n);
    } else if (mode === 'cut')
      for (const m of line.matchAll(/(\d+)(?:\s*-\s*(\d+))?/g))
        for (let i = +m[1]; i <= +(m[2] ?? m[1]); i++) c.cut.add(i);
  }
  return c;
}
/** Where the points of a piece are on this body. */
export function fit(c, body) {
  const k = c.scale.map((s, axis) => (s ? Math.abs(body[s[0]][axis] - body[s[1]][axis]) / s[2] : 1));
  return c.on.map(([a, b, d, wa, wb, wd, ...off]) =>
    [0, 1, 2].map((i) => body[a][i] * wa + body[b][i] * wb + body[d][i] * wd + off[i] * k[i]),
  );
}

// ------------------------------------------------------------- bones
const times = (m, v) => [0, 1, 2].map((r) => m[r][0] * v[0] + m[r][1] * v[1] + m[r][2] * v[2]);
const ONE = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** The shortest turn from direction a to direction b. */
function arc(a, b) {
  const [x, y, z] = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    k = 1 / (1 + Math.max(c, -0.999));
  return [
    [c + x * x * k, x * y * k - z, x * z * k + y],
    [x * y * k + z, c + y * y * k, y * z * k - x],
    [x * z * k - y, y * z * k + x, c + z * z * k],
  ];
}
export class Bones {
  constructor() {
    const rig = JSON.parse(text('default.mhskel'));
    this.bones = rig.bones;
    this.joints = rig.joints;
    this.weights = JSON.parse(text('default_weights.mhw')).weights;
    this.order = [];
    const add = (name) => {
      if (this.order.includes(name)) return;
      if (this.bones[name].parent) add(this.bones[name].parent);
      this.order.push(name);
    };
    Object.keys(this.bones).forEach(add);
  }
  /** Which bones move each point of the body: [[bone number, weight], ...] for every point. */
  skin(count) {
    const out = Array.from({ length: count }, () => []);
    this.order.forEach((name, b) => {
      for (const [i, w] of this.weights[name] ?? []) out[i].push([b, w]);
    });
    return out;
  }
  /** wanted: { bone: direction }. Returns a function that moves points: (points, skin) -> points. */
  pose(body, wanted) {
    const mean = (name) => {
      const l = this.joints[name];
      return [0, 1, 2].map((i) => l.reduce((a, p) => a + body[p][i], 0) / l.length);
    };
    const at = new Map();
    for (const name of this.order) {
      const b = this.bones[name],
        head = mean(b.head),
        tail = mean(b.tail),
        parent = at.get(b.parent),
        rest = unit(sub(tail, head));
      const turn = wanted[name] ? arc(rest, unit(wanted[name])) : (parent?.turn ?? ONE);
      const place = parent ? times(parent.turn, sub(head, parent.head)).map((v, i) => v + parent.place[i]) : head;
      at.set(name, { head, turn, place });
    }
    const list = this.order.map((n) => at.get(n));
    const move = (points, skin) =>
      points.map((p, i) => {
        const out = [0, 0, 0];
        let sum = 0;
        for (const [b, w] of skin[i]) {
          const { head, turn, place } = list[b],
            q = times(turn, sub(p, head));
          for (let k = 0; k < 3; k++) out[k] += (q[k] + place[k]) * w;
          sum += w;
        }
        return sum ? out.map((v) => v / sum) : p;
      });
    move.at = (name) => at.get(name).place;
    return move;
  }
}
/** The bones that move a piece of clothing: those of the skin it hangs on. */
export const clothesSkin = (c, skin) =>
  c.on.map(([a, b, d, wa, wb, wd]) => {
    const sum = new Map();
    for (const [p, w] of [[a, wa], [b, wb], [d, wd]])
      for (const [bone, v] of skin[p]) sum.set(bone, (sum.get(bone) ?? 0) + v * Math.max(0, w));
    return [...sum].filter(([, w]) => w > 0.01);
  });
