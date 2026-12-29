// The shell of a room: floor that reflects, walls with windows, skirting, ceiling, curtains and the view outside.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MIRROR } from '../road.js';
import { skin } from './skin.js';
import { solid } from './things.js';

const THICK = 6; // of the walls

/** Dark floor under and beside things: a picture seen from above. boxes: [{ x, z, w, d, turn, gap (air below it), power }]. */
export function floorShade(world, { w, d }, boxes) {
  const nx = 384,
    nz = Math.round((nx * d) / w),
    data = new Uint8Array(nx * nz * 4),
    { track } = world;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = ((i + 0.5) / nx - 0.5) * w,
        z = ((j + 0.5) / nz - 0.5) * d;
      let light = 1;
      for (const b of boxes) {
        const c = Math.cos(b.turn ?? 0),
          s = Math.sin(b.turn ?? 0),
          dx = x - b.x,
          dz = z - b.z,
          a = Math.abs(dx * c - dz * s) - b.w / 2,
          e = Math.abs(dx * s + dz * c) - b.d / 2;
        const out = Math.hypot(Math.max(a, 0), Math.max(e, 0)),
          deep = Math.max(0, -Math.max(a, e)),
          gap = b.gap ?? 0;
        const near = out > 0 ? Math.exp(-out / (2.2 + gap * 0.5)) * 0.5 : 0.5 + 0.5 * Math.min(1, deep / (1.5 + gap));
        light *= 1 - (b.power ?? 0.85) * near * (1 / (1 + gap * 0.06));
      }
      const at = track.locate(x, z, -1, 0),
        up = track.at(at.s).y,
        off = Math.max(0, Math.abs(at.lat) - track.edge);
      light *= 1 - (0.6 / (1 + up * 0.16)) * Math.exp(-off / (0.9 + up * 0.35));
      const wall = Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z));
      light *= 1 - 0.4 * Math.exp(-Math.max(0, wall) / 7);
      data.fill(Math.round(255 * light), (j * nx + i) * 4, (j * nx + i) * 4 + 4);
    }
  const t = new THREE.DataTexture(data, nx, nz);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  world.onFree(() => t.dispose());
  return t;
}

/** look: { map, size, tint, rough, shine, color (GLSL) }. shade: from floorShade. */
export function makeFloor(world, { w, d }, look, shade) {
  const { mirror } = world;
  const m = skin({
    map: look.map,
    size: look.size,
    tint: look.tint,
    by: 'top',
    bumpy: look.bumpy ?? 0.6,
    roughness: look.rough ?? 0.5,
    color: `float dark1 = texture2D(shade1, at1.xz / room1 + 0.5).r; float pool = 0.0, shine = shineAll;\n${look.color ?? ''}`,
    uniforms: {
      shade1: { value: shade },
      room1: { value: new THREE.Vector2(w, d) },
      shineAll: { value: look.shine ?? 0.6 },
      mirrorPower: { value: look.mirrorPower ?? 1 },
      mirrorFar: { value: 900 },
      ...(mirror ? { mirror: { value: mirror.texture }, view: { value: mirror.view } } : {}),
    },
    shader: (s) => {
      if (mirror) s.fragmentShader = `#define MIRROR\n${s.fragmentShader}`;
      s.fragmentShader = s.fragmentShader.replace(
        '#include <aomap_fragment>',
        `${MIRROR}\nreflectedLight.indirectDiffuse *= dark1; reflectedLight.indirectSpecular *= mix(1.0, dark1, 0.8);`,
      );
    },
  });
  const floor = solid(world, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m, { shadow: false, name: 'floor' });
  world.unseen.push(floor);
  return floor;
}

const box = (x0, x1, y0, y1, z0, z1) =>
  new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** One wall along x at z = 0, its room side towards +z, with holes: [{ x, w, y, h }]. */
function wallBoxes(long, high, holes) {
  const list = [],
    cuts = [...holes].sort((a, b) => a.x - b.x);
  let x = -long / 2;
  for (const o of cuts) {
    const a = o.x - o.w / 2,
      b = o.x + o.w / 2;
    if (a > x) list.push(box(x, a, 0, high, -THICK, 0));
    if (o.y > 0) list.push(box(a, b, 0, o.y, -THICK, 0));
    list.push(box(a, b, o.y + o.h, high, -THICK, 0));
    x = b;
  }
  list.push(box(x, long / 2, 0, high, -THICK, 0));
  return mergeGeometries(list);
}
/** A window frame with bars, in the wall. */
function frame({ x, y, w, h, bars = [2, 2] }) {
  const t = 1.6,
    z = [-4.2, -1.8],
    list = [
      box(x - w / 2, x + w / 2, y, y + t, ...z),
      box(x - w / 2, x + w / 2, y + h - t, y + h, ...z),
      box(x - w / 2, x - w / 2 + t, y, y + h, ...z),
      box(x + w / 2 - t, x + w / 2, y, y + h, ...z),
    ];
  for (let i = 1; i < bars[0]; i++)
    list.push(box(x - w / 2 + (w * i) / bars[0] - 0.7, x - w / 2 + (w * i) / bars[0] + 0.7, y, y + h, -3.8, -2.2));
  for (let i = 1; i < bars[1]; i++)
    list.push(box(x - w / 2, x + w / 2, y + (h * i) / bars[1] - 0.6, y + (h * i) / bars[1] + 0.6, -3.8, -2.2));
  if (y > 4) list.push(box(x - w / 2 - 2.5, x + w / 2 + 2.5, y - 1.2, y, -THICK, 3)); // the sill
  return mergeGeometries(list);
}
/** Cloth that hangs in folds. */
function curtain(x, w, y0, y1) {
  const g = new THREE.PlaneGeometry(w, y1 - y0, 60, 10).translate(x, (y0 + y1) / 2, 3.2),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) - x,
      down = 1 - (p.getY(i) - y0) / (y1 - y0);
    p.setZ(i, 3.2 + Math.sin(u * 1.35 + Math.sin(u * 0.4)) * (0.7 + down * 0.6));
    p.setX(i, x + u * (0.86 + 0.14 * down));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * size: { w, d, h }. look: { wall: skin options, trim: colour, ceiling: colour, curtains: colour, ceilingShadow }.
 * windows: { south, north, east, west: [{ x, w, y, h, bars }] }; x runs along the wall, seen from inside from right to left.
 */
export function makeRoom(world, { w, d, h }, look, windows = {}) {
  const sides = {
    south: [w, [0, 0, -d / 2], 0],
    north: [w, [0, 0, d / 2], Math.PI],
    west: [d, [-w / 2, 0, 0], Math.PI / 2],
    east: [d, [w / 2, 0, 0], -Math.PI / 2],
  };
  const paint = () => new THREE.MeshStandardMaterial({ color: new THREE.Color(...look.trim), roughness: 0.42 });
  for (const [side, [long, at, turn]] of Object.entries(sides)) {
    const holes = windows[side] ?? [],
      place = { at, turn };
    solid(world, wallBoxes(long + THICK * 2, h, holes), skin({ by: 'sides', roughness: 0.9, ...look.wall }), {
      ...place,
      name: 'wall',
    });
    // skirting along the floor, not in front of doors
    const doors = holes.filter((o) => o.y < 4),
      board = [];
    let x = -long / 2;
    for (const o of [...doors].sort((a, b) => a.x - b.x)) {
      board.push(box(x, o.x - o.w / 2, 0, 3.4, 0, 0.7), box(x, o.x - o.w / 2, 3.4, 3.9, 0, 0.4));
      x = o.x + o.w / 2;
    }
    board.push(box(x, long / 2, 0, 3.4, 0, 0.7), box(x, long / 2, 3.4, 3.9, 0, 0.4));
    solid(world, mergeGeometries(board), paint(), { ...place, name: 'skirting' });
    for (const o of holes) {
      solid(world, frame(o), paint(), { ...place, name: 'window' });
      if (look.curtains && !o.bare)
        for (const s of [-1, 1])
          solid(
            world,
            curtain(o.x + s * (o.w / 2 + 3), 15, 1, o.y + o.h + 5),
            skin({
              map: 'weave',
              size: 9,
              by: 'uv',
              roughness: 0.95,
              side: THREE.DoubleSide,
              tint: look.curtains,
              color: 'q1 *= 14.0; glow1 = c * curtainLight;',
              uniforms: { curtainLight: { value: look.curtainLight ?? 0.25 } },
            }),
            { ...place, name: 'curtain' },
          );
    }
  }
  const roof = solid(
    world,
    new THREE.BoxGeometry(w + THICK * 2, 2, d + THICK * 2).translate(0, h + 1, 0),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(...look.ceiling), roughness: 0.95 }),
    { name: 'ceiling' },
  );
  roof.castShadow = look.ceilingShadow !== false;
}
/** What you see through a window: a bright picture far outside. It throws no shadow. */
export function viewOutside(world, texture, { at, turn, w, h, power = 2, tint = [1, 1, 1] }) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color(...tint).multiplyScalar(power), fog: false }),
  );
  m.position.set(...at);
  m.rotation.y = turn;
  m.name = 'outside';
  world.add(m);
  world.onFree(() => (m.geometry.dispose(), m.material.dispose(), texture.dispose()));
  return m;
}
