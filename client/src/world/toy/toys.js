// Toys and small things we shape ourselves: alphabet blocks, balls, books, crayons and a loop of spare track.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { many } from '../many.js';
import { skin } from './skin.js';
import { solid } from './things.js';

const BRIGHT = ['#d8382c', '#f0a81c', '#2b72c4', '#3c9a4c', '#e8702a', '#7d4fb0'];

/** Letters in a picture of 4 x 4 tiles, for the faces of the blocks. */
export function letters() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  [...'ABCDKMRSTU123478'].forEach((l, i) => {
    const x = (i % 4) * 256,
      y = Math.floor(i / 4) * 256,
      color = BRIGHT[i % BRIGHT.length];
    g.fillStyle = '#e8cf9f';
    g.fillRect(x, y, 256, 256);
    g.strokeStyle = color;
    g.lineWidth = 16;
    g.strokeRect(x + 26, y + 26, 204, 204);
    g.fillStyle = color;
    g.font = '800 170px "Saira Variable", Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(l, x + 128, y + 138);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** A block that stands on the ground, with other letters for every k. */
export function blockShape(k, size) {
  const g = new RoundedBoxGeometry(size, size, size, 3, size * 0.07).translate(0, size / 2, 0),
    n = g.attributes.normal,
    at = g.attributes.position,
    uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const a = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))],
      axis = a.indexOf(Math.max(...a)),
      x = at.getX(i) / size + 0.5,
      y = at.getY(i) / size,
      z = at.getZ(i) / size + 0.5,
      sign = [n.getX(i), n.getY(i), n.getZ(i)][axis] > 0;
    const [u, v] = axis === 0 ? [sign ? 1 - z : z, y] : axis === 1 ? [x, sign ? 1 - z : z] : [sign ? x : 1 - x, y],
      tile = (k * 5 + axis * 3 + (sign ? 1 : 0)) % 16;
    uv.setXY(
      i,
      ((tile % 4) + Math.min(0.995, Math.max(0.005, u))) / 4,
      1 - (Math.floor(tile / 4) + 1 - Math.min(0.995, Math.max(0.005, v))) / 4,
    );
  }
  return g;
}
/** list: [{ x, y, z, turn }]. y: height of the underside. */
export function alphabetBlocks(world, list, size = 1.35) {
  const map = letters();
  list.forEach((p, k) => {
    solid(world, blockShape(k, size), new THREE.MeshStandardMaterial({ map, roughness: 0.55 }), {
      at: [p.x, p.y ?? 0, p.z],
      turn: p.turn ?? 0,
      name: 'block',
    });
  });
  world.onFree(() => map.dispose());
}
/** kind: 'tennis' has felt and a seam, 'beach' has coloured segments, 'plain' is one colour. */
export function ball(world, { x, y = 0, z, r, kind = 'plain', color = [0.8, 0.1, 0.08] }) {
  const code = {
    tennis: `vec3 d = normalize(up1); float seam = abs(d.y * 0.94 - 0.62 * sin(atan(d.z, d.x) * 2.0) * sqrt(max(0.0, 1.0 - d.y * d.y)));
      float fuzz = hash12(floor(vec2(atan(d.z, d.x), d.y) * 160.0)); c = vec3(0.62, 0.78, 0.06) * (0.72 + 0.4 * fuzz); c = mix(vec3(0.85), c, smoothstep(0.035, 0.06, seam)); rough = 0.95;`,
    beach: `vec3 d = normalize(up1); float k = floor((atan(d.z, d.x) / 6.2831853 + 0.5) * 6.0);
      c = mod(k, 2.0) < 0.5 ? vec3(0.86) : k < 2.0 ? vec3(0.78, 0.05, 0.04) : k < 4.0 ? vec3(0.04, 0.22, 0.72) : vec3(0.95, 0.62, 0.03); if (abs(d.y) > 0.965) c = vec3(0.86); rough = 0.22;`,
    plain: '',
  }[kind];
  const m = skin({ by: 'uv', local: true, color: code, roughness: 0.28, tint: kind === 'plain' ? color : [1, 1, 1] });
  const o = solid(world, new THREE.SphereGeometry(r, 48, 32), m, { at: [x, y + r, z], turn: x * 3.7, name: 'ball' });
  return o;
}
/** A pile of books, each turned a little. */
export function bookPile(world, { x, y = 0, z, turn = 0, books }) {
  let up = y;
  books.forEach(({ w = 5.2, d = 7.4, h = 0.9, color, turn: more = 0 }) => {
    const cover = new THREE.MeshStandardMaterial({ color, roughness: 0.55 }),
      paper = skin({
        by: 'sides',
        roughness: 0.9,
        tint: [0.82, 0.76, 0.62],
        color: 'c *= 0.82 + 0.18 * step(0.5, fract(at1.y * 14.0));',
      }),
      at = [x, up, z],
      place = { at, turn: turn + more, name: 'book' };
    const t = Math.min(0.12, h * 0.16);
    solid(world, new RoundedBoxGeometry(w, t, d, 2, 0.05).translate(0, t / 2, 0), cover, place);
    solid(world, new RoundedBoxGeometry(w, t, d, 2, 0.05).translate(0, h - t / 2, 0), cover.clone(), place);
    solid(world, new RoundedBoxGeometry(t, h, d, 2, 0.05).translate(-w / 2 + t / 2, h / 2, 0), cover.clone(), place);
    solid(world, new THREE.BoxGeometry(w - 0.4, h - t * 2, d - 0.4).translate(0.05, h / 2, 0), paper, place);
    up += h;
  });
  return up;
}
/** Crayons and pencils lying about. */
export function crayons(world, list) {
  const g = new THREE.LatheGeometry(
    [
      [0, 0],
      [0.13, 0],
      [0.14, 0.02],
      [0.14, 2.1],
      [0.1, 2.16],
      [0.045, 2.5],
      [0, 2.52],
    ].map(([a, b]) => new THREE.Vector2(a, b)),
    14,
  ).rotateX(Math.PI / 2);
  many(
    world,
    g,
    new THREE.MeshStandardMaterial({ roughness: 0.5 }),
    list.map((p, i) => ({
      matrix: new THREE.Matrix4().makeRotationY(p.turn).setPosition(p.x, (p.y ?? 0) + 0.15, p.z),
      color: new THREE.Color(BRIGHT[i % BRIGHT.length]),
    })),
    { shadow: true },
  );
}
/** A loop of plastic track that stands on its own, for show. */
export function showLoop(
  world,
  { x, y = 0, z, turn = 0, r = 9, w = 4.6, color = [0.95, 0.24, 0.02], base = [0.03, 0.2, 0.75] },
) {
  const pts = [],
    n = 90;
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      a = u * Math.PI * 2;
    pts.push([(u - 0.5) * w * 1.7, r - Math.cos(a) * r + 0.3, Math.sin(a) * r]);
  }
  for (let k = 1; k <= 8; k++) {
    pts.unshift([-w * 0.85, 0.3, -k * 2.4]);
    pts.push([w * 0.85, 0.3, k * 2.4]);
  }
  const rim = [
      [-w / 2, 0.7],
      [-w / 2 + 0.25, 0.7],
      [-w / 2 + 0.25, 0.1],
      [w / 2 - 0.25, 0.1],
      [w / 2 - 0.25, 0.7],
      [w / 2, 0.7],
      [w / 2, -0.15],
      [-w / 2, -0.15],
      [-w / 2, 0.7],
    ],
    pos = [],
    index = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(pts.length - 1, i + 1)],
      way = new THREE.Vector3(0, b[1] - a[1], b[2] - a[2]).normalize(),
      up = new THREE.Vector3(1, 0, 0).cross(way).negate();
    for (const [q, h] of rim) pos.push(p[0] + q, p[1] + up.y * h, p[2] + up.z * h);
    if (i)
      for (let k = 0; k < rim.length - 1; k++) {
        const c = (i - 1) * rim.length + k,
          d = c + rim.length;
        index.push(c, c + 1, d, c + 1, d + 1, d);
      }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  solid(
    world,
    flat,
    new THREE.MeshStandardMaterial({ color: new THREE.Color(...color), roughness: 0.3, side: THREE.DoubleSide }),
    { at: [x, y, z], turn, name: 'loop' },
  );
  for (const s of [-1, 1])
    solid(
      world,
      new RoundedBoxGeometry(0.8, r * 1.1, 2.2, 2, 0.1).translate(s * (w * 0.85 + w / 2 + 0.5), r * 0.55, 0),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(...base), roughness: 0.35 }),
      { at: [x, y, z], turn, name: 'loop' },
    );
}
