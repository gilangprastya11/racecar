// Makes the people beside the road: node tools/people/build.js [names]. Needs .cache/people (see docs/CREDITS.md).
// Each becomes client/public/assets/people/<name>.bin (points of every pose) and <name>.webp (one picture for skin, clothes, hair, shoes).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { CAST, POSES, WEAR } from './cast.js';
import { Bones, clothesSkin, fit, HOME, readClothes, readObj, shape, sub } from './human.js';

await MeshoptSimplifier.ready;
const OUT = 'client/public/assets/people/',
  SIZE = 1024;
mkdirSync(OUT, { recursive: true });
const base = readObj('base.obj'),
  bones = new Bones(),
  bodySkin = bones.skin(base.points.length);
// where each picture goes on the common one: [x, y, w, h]
const CELLS = { skin: [0, 0, 512, 512], wear: [512, 0, 512, 512], hair: [0, 512, 512, 384], shoes: [512, 512, 256, 256], eyes: [768, 512, 64, 64], phone: [832, 512, 64, 64] };
const TRIANGLES = { head: 700, skin: 260, wear: 560, hair: 520, shoes: 130, eyes: 64 },
  FEW = 0.36; // for people far away

/** For the faces around the mouth: from how many sides something is in the way (0 to 1). The inside of the mouth and the nose: 1. */
function covered() {
  const p = base.points,
    teeth = base.groups['helper-upper-teeth'].flat().map(([i]) => p[i]),
    mid = [0, 1, 2].map((k) => teeth.reduce((s, t) => s + t[k], 0) / teeth.length),
    centre = (f) => [0, 1, 2].map((k) => f.reduce((s, [i]) => s + p[i][k], 0) / f.length),
    near = base.groups.body.filter((f) => Math.hypot(...sub(centre(f), mid)) < 1.3);
  // every triangle: one corner and its two sides
  const walls = near.flatMap((f, n) =>
    (f[3] ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]).map((c) => {
      const [q, r, s] = c.map((k) => p[f[k][0]]);
      return [n, ...q, ...sub(r, q), ...sub(s, q)];
    }),
  );
  const ways = [];
  for (let a = -75; a <= 75; a += 25)
    for (let b = -50; b <= 50; b += 25) {
      const [u, v] = [(a * Math.PI) / 180, (b * Math.PI) / 180];
      ways.push([Math.sin(u) * Math.cos(v), Math.sin(v), Math.cos(u) * Math.cos(v)]);
    }
  /** Does a ray from (ox, oy, oz) meet a triangle that is not face n? */
  const stopped = (n, [ox, oy, oz], [dx, dy, dz]) => {
    for (const [m, ax, ay, az, ux, uy, uz, vx, vy, vz] of walls) {
      if (m === n) continue;
      const hx = dy * vz - dz * vy,
        hy = dz * vx - dx * vz,
        hz = dx * vy - dy * vx,
        d = ux * hx + uy * hy + uz * hz;
      if (d < 1e-9 && d > -1e-9) continue;
      const sx = ox - ax,
        sy = oy - ay,
        sz = oz - az,
        i = (sx * hx + sy * hy + sz * hz) / d;
      if (i < 0 || i > 1) continue;
      const qx = sy * uz - sz * uy,
        qy = sz * ux - sx * uz,
        qz = sx * uy - sy * ux,
        j = (dx * qx + dy * qy + dz * qz) / d;
      if (j >= 0 && i + j <= 1 && (vx * qx + vy * qy + vz * qz) / d > 0.01) return true;
    }
    return false;
  };
  return near.map((f, n) => [f, ways.filter((w) => stopped(n, centre(f), w)).length / ways.length]);
}
const kitPicture = (dir) => HOME + 'kit/' + dir + '/' + readdirSync(HOME + 'kit/' + dir).find((f) => /diffuse\d?\.png$/.test(f));

/** faces of an obj -> points of their own for every pair of point and uv. cut: points of the body under the clothes. */
function unfold(faces, uvs, cut = new Set()) {
  const key = new Map(),
    from = [],
    uv = [],
    index = [];
  for (const f of faces) {
    if (f.some(([p]) => cut.has(p))) continue;
    const at = f.map(([p, t]) => {
      const k = `${p}/${t}`;
      if (!key.has(k)) {
        key.set(k, from.length);
        from.push(p);
        uv.push(uvs[t]);
      }
      return key.get(k);
    });
    for (let i = 2; i < at.length; i++) index.push(at[0], at[i - 1], at[i]);
  }
  return { from, uv, index };
}
/** For every point of the full model, so that the small one looks just as round. faces: lists of [point, uv]. */
function normals(points, faces) {
  const sum = points.map(() => [0, 0, 0]);
  for (const f of faces)
    for (let i = 2; i < f.length; i++) {
      const at = [f[0][0], f[i - 1][0], f[i][0]],
        [a, b, c] = at.map((k) => points[k]),
        u = b.map((v, k) => v - a[k]),
        w = c.map((v, k) => v - a[k]),
        n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      for (const k of at) n.forEach((v, j) => (sum[k][j] += v));
    }
  return sum.map((n) => {
    const l = Math.hypot(...n) || 1;
    return n.map((v) => v / l);
  });
}
/** Fewer triangles. The points stay the same, some are no longer used. */
function fewer(points, uv, index, want) {
  if (index.length / 3 <= want) return index;
  // turned back to front the picture may bend a little, but a point must not cross to another part of it
  const p = Float32Array.from(points.flat()),
    a = Float32Array.from(uv.flat());
  const [out] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(index), p, 3, a, 2, [1.2, 1.2], null, want * 3, 0.5, ['Prune']);
  const done = out.length / 3 > want * 2.2 ? MeshoptSimplifier.simplifySloppy(Uint32Array.from(index), p, 3, null, want * 3, 0.3)[0] : out;
  return [...(done.length ? done : out)];
}

async function picture(who, name) {
  const cells = [];
  const put = async (cell, file, change = (s) => s) => {
    const [left, top, w, h] = CELLS[cell];
    cells.push({ input: await change(sharp(file).resize(w, h, { fit: 'fill' }).ensureAlpha()).png().toBuffer(), left, top });
  };
  await put('skin', await closedMouth(kitPicture(`skins/${who.skin}`)), (s) => s.removeAlpha().ensureAlpha());
  const tone = who.hairTone ?? [1, 1, 1];
  await put('hair', kitPicture(`hair/${who.hair}`), (s) => s.linear([...tone, 1.6], [0, 0, 0, 0]));
  await put('shoes', kitPicture(`shoes/${who.shoes}`.replace('shoes/', 'clothes/')), (s) => s.removeAlpha().ensureAlpha());
  await put('eyes', HOME + 'kit/eyes/materials/brown_eye.png', (s) => s.flatten({ background: '#fff' }).ensureAlpha());
  const { shirt, logo } = WEAR[who.wear],
    [cx, cy, cw, ch] = CELLS.wear,
    raw = await sharp(kitPicture(`clothes/${who.wear}`)).resize(cw, ch, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  const at = (u, v) => (Math.min(ch - 1, Math.floor(v)) * cw + Math.min(cw - 1, Math.floor(u))) * 4;
  // the cloth beside a logo is laid over it
  for (const [x0, y0, x1, y1] of logo) {
    const [a, b, l, r] = [y0 * ch, y1 * ch, x0 * cw, x1 * cw].map(Math.round);
    for (let v = a; v < b; v++)
      for (let u = l; u < r; u++) {
        const f = (v - a) / (b - a),
          g = (u - l) / (r - l);
        for (let k = 0; k < 3; k++) {
          // from the four edges, the nearer the more
          const edges = [[at(u, a - 1), 1 / (f + 0.02)], [at(u, b), 1 / (1.02 - f)], [at(l - 1, v), 1 / (g + 0.02)], [at(r, v), 1 / (1.02 - g)]];
          raw[at(u, v) + k] = edges.reduce((s, [i, w]) => s + raw[i + k] * w, 0) / edges.reduce((s, [, w]) => s + w, 0);
        }
      }
  }
  let sum = 0,
    n = 0;
  const inShirt = (u, v) => shirt.some(([x0, y0, x1, y1]) => u >= x0 * cw && u < x1 * cw && v >= y0 * ch && v < y1 * ch);
  const light = (i) => Math.max(raw[i], raw[i + 1], raw[i + 2]);
  for (let v = 0; v < ch; v++) for (let u = 0; u < cw; u++) if (inShirt(u, v)) ((sum += light(at(u, v))), n++);
  const k = n ? 205 / (sum / n) : 1;
  for (let v = 0; v < ch; v++)
    for (let u = 0; u < cw; u++) {
      const i = at(u, v);
      raw[i + 3] = 255;
      if (inShirt(u, v)) raw[i] = raw[i + 1] = raw[i + 2] = Math.min(255, light(i) * k);
    }
  cells.push({ input: await sharp(raw, { raw: { width: cw, height: ch, channels: 4 } }).png().toBuffer(), left: cx, top: cy });
  const [px, py, pw, ph] = CELLS.phone;
  cells.push({ input: Buffer.from(`<svg width="${pw}" height="${ph}"><rect width="${pw}" height="${ph}" fill="#111318"/><circle cx="14" cy="12" r="6" fill="#3a4150"/></svg>`), left: px, top: py });
  await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: { r: 60, g: 50, b: 45, alpha: 0 } } })
    .composite(cells)
    .webp({ quality: 80, alphaQuality: 70 })
    .toFile(`${OUT}${name}.webp`);
}

// takes most of a minute, and is the same for everybody: kept as [number of the face, how much]
const KEPT = HOME + 'mouth.json';
if (!existsSync(KEPT)) {
  const number = new Map(base.groups.body.map((f, i) => [f, i]));
  writeFileSync(KEPT, JSON.stringify(covered().map(([f, much]) => [number.get(f), much])));
}
const mouth = JSON.parse(readFileSync(KEPT)).map(([i, much]) => [base.groups.body[i], much]),
  inside = new Set(mouth.filter(([, much]) => much === 1).map(([f]) => f)),
  dark = mouth.filter(([, much]) => much > 0.8).map(([f]) => f);

/** The inside of the mouth gets the colour of the skin: with fewer triangles a bit of it can come out between the lips. */
async function closedMouth(file) {
  const [, , w, h] = CELLS.skin,
    raw = await sharp(file).resize(w, h, { fit: 'fill' }).removeAlpha().raw().toBuffer(),
    shapes = dark.map((f) => f.map(([, k]) => [base.uvs[k][0] * w, (1 - base.uvs[k][1]) * h]));
  // the lips: the most red of what lies around it
  const around = shapes.flat().map(([x, y]) => (Math.min(h - 1, y | 0) * w + Math.min(w - 1, x | 0)) * 3),
    light = (i) => raw[i] + raw[i + 1] + raw[i + 2],
    best = around.sort((i, j) => light(j) - light(i)).slice(0, Math.ceil(around.length / 4)),
    [r, g, b] = [0, 1, 2].map((k) => Math.round((best.reduce((s, i) => s + raw[i + k], 0) / best.length) * [0.86, 0.72, 0.72][k])),
    fill = `rgb(${r},${g},${b})`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${shapes
    .map((s) => `<polygon points="${s.map((p) => p.join()).join(' ')}" fill="${fill}" stroke="${fill}" stroke-width="1.5"/>`)
    .join('')}</svg>`;
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).png().toBuffer();
}

async function build(name) {
  const who = CAST[name],
    body = shape(base.points, who.shape),
    piece = (dir) => {
      const file = `kit/${dir}/${readdirSync(HOME + 'kit/' + dir).find((f) => f.endsWith('.mhclo'))}`,
        c = readClothes(file);
      return { c, obj: readObj(file.replace(/[^/]+$/, c.obj)) };
    };
  const wear = piece(`clothes/${who.wear}`),
    shoes = piece(`clothes/${who.shoes}`),
    hair = piece(`hair/${who.hair}`),
    eyes = piece('eyes/low-poly');
  const cut = new Set([...wear.c.cut, ...shoes.c.cut]);
  const { shirt } = WEAR[who.wear];
  // the head keeps more triangles than the hands; what is inside the mouth nobody sees
  const chin = Math.max(...bones.joints['neck03____head'].map((i) => body[i][1])),
    middle = (f, k) => f.reduce((s, [i]) => s + body[i][k], 0) / f.length,
    face = base.groups.body.filter((f) => middle(f, 1) > chin && !inside.has(f)),
    rest = base.groups.body.filter((f) => middle(f, 1) <= chin),
    bare = { uvs: base.uvs, points: body, skin: bodySkin, cut, whole: base.groups.body };
  const parts = [
    { cell: 'skin', want: TRIANGLES.head, faces: face, ...bare },
    { cell: 'skin', want: TRIANGLES.skin, faces: rest, ...bare },
    ...[['wear', wear], ['shoes', shoes], ['hair', hair], ['eyes', eyes]].map(([cell, { c, obj }]) => ({
      cell,
      faces: Object.values(obj.groups).flat(),
      uvs: obj.uvs,
      points: fit(c, body),
      skin: clothesSkin(c, bodySkin),
    })),
  ];
  // every part: fewer triangles, one common list of points
  const all = { from: [], uv: [], dye: [], near: [], far: [] };
  for (const p of parts) {
    const { from, uv, index } = unfold(p.faces, p.uvs, p.cut),
      pts = from.map((i) => p.points[i]),
      want = p.want ?? TRIANGLES[p.cell],
      near = fewer(pts, uv, index, want),
      far = fewer(pts, uv, near, Math.round(want * FEW)),
      used = [...new Set([...near, ...far])],
      at = new Map(used.map((v, i) => [v, all.from.length + i])),
      [x, y, w, h] = CELLS[p.cell];
    for (const v of used) {
      const [a, b] = uv[v],
        u1 = Math.min(0.997, Math.max(0.003, a)),
        v1 = Math.min(0.997, Math.max(0.003, 1 - b));
      all.from.push([p, from[v]]);
      all.uv.push([(x + u1 * w) / SIZE, (y + v1 * h) / SIZE]);
      all.dye.push(p.cell === 'wear' && shirt.some(([x0, y0, x1, y1]) => u1 >= x0 && u1 < x1 && v1 >= y0 && v1 < y1) ? 1 : 0);
    }
    all.near.push(...near.map((v) => at.get(v)));
    all.far.push(...far.map((v) => at.get(v)));
  }
  // a phone, held in both hands
  const phoneAt = all.from.length,
    [fx, fy, fw, fh] = CELLS.phone;
  for (let i = 0; i < 8; i++) {
    all.uv.push([(fx + (i & 1 ? 0.95 : 0.05) * fw) / SIZE, (fy + (i & 2 ? 0.95 : 0.05) * fh) / SIZE]);
    all.dye.push(0);
  }
  const box = [[0, 1, 3, 2], [5, 4, 6, 7], [4, 0, 2, 6], [1, 5, 7, 3], [4, 5, 1, 0], [2, 3, 7, 6]].flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  for (const l of [all.near, all.far]) l.push(...box.map((i) => i + phoneAt));

  const mirror = ([x, y, z]) => [-x, y, z],
    poses = [];
  let low = 1e9;
  for (const [pose, { left, right, lean = [0, 1, 0] }] of Object.entries(POSES)) {
    const want = { spine03: lean, spine02: lean, spine01: lean };
    for (const [side, [upper, fore], m] of [['L', left, (v) => v], ['R', right, mirror]]) {
      const rise = Math.max(0, upper[1]);
      if (rise > 0.1) want[`shoulder01.${side}`] = m([1, rise * 0.9, 0.05]);
      Object.assign(want, { [`upperarm01.${side}`]: m(upper), [`upperarm02.${side}`]: m(upper), [`lowerarm01.${side}`]: m(fore), [`lowerarm02.${side}`]: m(fore) });
    }
    const move = bones.pose(body, want),
      moved = new Map(parts.map((p) => [p, move(p.points, p.skin)])),
      ways = new Map(parts.map((p) => [p, normals(moved.get(p), p.whole ?? p.faces)])),
      points = all.from.map(([p, i]) => moved.get(p)[i]),
      turned = all.from.map(([p, i]) => ways.get(p)[i]);
    // only the two with a phone show it; for the others it is folded into nothing inside the body
    const a = move.at('wrist.L'),
      b = move.at('wrist.R'),
      hands = a.map((v, k) => (v + b[k]) / 2),
      size = pose.startsWith('phone') ? [0.75, 0.37, 0.05] : [0, 0, 0],
      hold = pose.startsWith('phone') ? [hands[0], hands[1] + 1.35, hands[2] + 0.3] : move.at('spine02');
    for (let i = 0; i < 8; i++) points.push([hold[0] + (i & 1 ? 1 : -1) * size[0], hold[1] + (i & 2 ? 1 : -1) * size[1], hold[2] + (i & 4 ? -1 : 1) * size[2]]);
    for (let i = 0; i < 8; i++) turned.push([0, 0, i & 4 ? -1 : 1]);
    low = Math.min(low, ...points.map((p) => p[1]));
    poses.push({ points, normals: turned });
  }
  const n = all.uv.length,
    head = { points: n, poses: Object.keys(POSES), near: all.near.length, far: all.far.length, scale: 2.6 / 32767 };
  const place = new Int16Array(poses.length * n * 4),
    way = new Int8Array(poses.length * n * 4);
  poses.forEach(({ points, normals: ns }, k) =>
    points.forEach((p, i) => {
      const o = (k * n + i) * 4;
      place.set([p[0] / 10, (p[1] - low) / 10, p[2] / 10].map((v) => Math.round(v / head.scale)), o);
      way.set(ns[i].map((v) => Math.round(v * 127)), o);
    }),
  );
  const uv = Uint16Array.from(all.uv.flat(), (v) => Math.round(v * 65535)),
    dye = Uint8Array.from(all.dye, (v) => v * 255);
  const json = Buffer.from(JSON.stringify(head).padEnd(252, ' ')),
    pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]),
    bin = (a) => pad(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  writeFileSync(`${OUT}${name}.bin`, Buffer.concat([Buffer.from(Uint32Array.of(json.length).buffer), json, bin(place), bin(way), bin(uv), bin(dye), bin(Uint16Array.from(all.near)), bin(Uint16Array.from(all.far))]));
  await picture(who, name);
  const tall = Math.max(...poses[2].points.map((p) => p[1])) - low;
  console.log(name, n, 'points', head.near / 3, 'and', head.far / 3, 'triangles', (tall / 10).toFixed(2), 'm tall');
}
const names = process.argv.slice(2);
await Promise.all((names.length ? names : Object.keys(CAST)).map(build));
