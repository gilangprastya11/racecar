// A track of plastic pieces that click together: raised edges, joints, legs, and a print on the surface.
import * as THREE from 'three';
import { racingLine } from '../../../../shared/bots.js';
import { many } from '../many.js';
import { skin } from './skin.js';

const CHUNK = 60,
  PIECE = 24; // metres: length of one plastic piece

/** One piece of track between two samples. rim: height of the edge. thick: of the floor. */
function section(track, from, to, { rim, wall, thick }) {
  const { edge, step } = track,
    line = racingLine(track).lat;
  // outlines across the road, each with its own normals so that corners stay crisp: [lat, up from the road, part]
  const inner = [];
  for (let k = 0; k <= 16; k++) inner.push([-edge + (2 * edge * k) / 16, 0, 0]);
  const side = (w) => [
    [
      [w * edge, 0, 1],
      [w * edge, rim - 0.12, 1],
      [w * (edge + 0.1), rim, 1],
    ],
    [
      [w * (edge + 0.1), rim, 1],
      [w * (edge + wall - 0.1), rim, 1],
    ],
    [
      [w * (edge + wall - 0.1), rim, 1],
      [w * (edge + wall), rim - 0.12, 1],
      [w * (edge + wall), -thick, 1],
    ],
  ];
  const strips = [
    inner,
    ...side(1).map((o) => o),
    ...side(-1).map((o) => [...o].reverse()),
    [
      [edge + wall, -thick, 2],
      [-edge - wall, -thick, 2],
    ],
  ];
  const pos = [],
    uv = [],
    more = [],
    index = [];
  for (const o of strips) {
    const base = pos.length / 3,
      w = o.length;
    for (let i = from; i <= to; i++) {
      const s = i * step,
        p = track.at(s),
        cos = Math.cos(p.yaw),
        sin = Math.sin(p.yaw);
      for (const [lat, up, part] of o) {
        const y = track.height(s, Math.max(-edge, Math.min(edge, lat))) + up;
        pos.push(p.x + cos * lat, y, p.z - sin * lat);
        uv.push(lat, s);
        more.push(part, line[i % track.count], Math.min(1, Math.abs(p.curve) * 40));
      }
    }
    for (let i = 0; i < to - from; i++)
      for (let k = 0; k < w - 1; k++) {
        const a = base + i * w + k,
          b = a + w;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('more', new THREE.Float32BufferAttribute(more, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The surface: moulded plastic with joints, rubber from the wheels, a start line and what the arena prints on it. */
const PLASTIC = /* glsl */ `
  float lat = uv1.x, s = uv1.y, wide = abs(lat), part = more1.x;
  float aa = max(fwidth(lat), 0.003), as1 = max(fwidth(s), 0.003), near1 = smoothstep(0.35, 0.05, as1);
  #define BAR(v, at, w, e) (1.0 - smoothstep((w) - (e), (w) + (e), abs((v) - (at))))
  float n = floor(s / PIECE), fine = hills(uv1 * vec2(1.7, 0.6)), big = hills(uv1 * vec2(0.12, 0.05));
  vec3 rimC = rimA; vec3 floorC = floorA;
  PRINT
  float isTop = step(part, 0.5), isRim = step(0.5, part) * step(part, 1.5);
  c = mix(rimC, floorC, isTop); rough = mix(0.24, 0.34, isTop) + 0.14 * (fine - 0.45);
  // rubber where everybody drives, and scratches along the way
  float rubber = exp(-pow((lat - more1.y) / 1.9, 2.0)) * (0.1 + 0.26 * more1.z) * isTop;
  c *= 1.0 - rubber * (0.5 + 0.7 * fine); rough += rubber * 0.2;
  float scratch = smoothstep(0.72, 0.8, soft(vec2(lat * 9.0, s * 0.16))) * isTop; rough += scratch * 0.16; c *= 1.0 - scratch * 0.06;
  // the pieces click together
  float from = abs(mod(s + PIECE * 0.5, PIECE) - PIECE * 0.5), joint = BAR(from, 0.0, 0.07, as1);
  c *= 1.0 - joint * 0.72; bump1.y += (smoothstep(0.3, 0.0, from) * sign(mod(s + PIECE * 0.5, PIECE) - PIECE * 0.5)) * 0.5 * near1;
  // fine ribs in the floor, as moulds make them
  bump1.x += sin(lat * 14.0) * 0.035 * isTop * smoothstep(0.12, 0.02, aa);
  // start line and grid
  float fromLine = s > roadLength * 0.5 ? s - roadLength : s;
  if (isTop > 0.5 && abs(fromLine) < 1.5) { vec2 sq = floor(vec2(lat, fromLine + 1.5)); c = vec3(mod(sq.x + sq.y, 2.0) > 0.5 ? 0.86 : 0.02); }
  if (isTop > 0.5 && fromLine < -3.0 && fromLine > -48.0) {
    float k = floor((-fromLine - 4.0) / 8.5), row = -4.0 - k * 8.5 - 2.6, cl = (mod(k, 2.0) > 0.5 ? -1.0 : 1.0) * half1 * 0.42;
    float box = BAR(fromLine, row - 0.2, 0.12, as1) * step(abs(lat - cl), 1.35);
    box = max(box, step(abs(abs(lat - cl) - 1.35), 0.09) * step(row - 1.8, fromLine) * step(fromLine, row - 0.1));
    if (k < 5.0) c = mix(c, vec3(0.88), box);
  }
  c *= mix(1.0, 0.45, step(1.5, part));
  glow1 += c * thin * (1.0 - step(1.5, part)); // light that gets through the plastic`;

/** look: { rimA, rimB, floorA, floorB: colours, print: GLSL, rim, thin }. where(s): only here. under(x, z): what the legs stand on. */
export function plasticTrack(world, look, { where = () => true, under = () => 0, legs = true } = {}) {
  const { track } = world,
    shape = { rim: look.rim ?? 1, wall: look.wall ?? 0.42, thick: look.thick ?? 0.45 };
  const color = (c) => ({ value: new THREE.Vector3(...c) });
  const material = skin({
    by: 'uv',
    color: PLASTIC.replaceAll('PIECE', PIECE.toFixed(1)).replace('PRINT', look.print ?? ''),
    uniforms: {
      rimA: color(look.rimA),
      rimB: color(look.rimB ?? look.rimA),
      floorA: color(look.floorA),
      floorB: color(look.floorB ?? look.floorA),
      roadLength: { value: track.length },
      half1: { value: track.half },
      thin: { value: look.thin ?? 0.03 },
      roof: { value: new THREE.Vector4(...(look.roof ?? [0, 0, -99, -99])) },
    },
    shader: (s) => {
      // dark below furniture. roof: middle and half size of it
      s.fragmentShader = s.fragmentShader.replace(
        '#include <aomap_fragment>',
        `{ vec2 in1 = abs(at1.xz - roof.xy) - roof.zw; float open1 = mix(0.3, 1.0, smoothstep(-9.0, 5.0, max(in1.x, in1.y)));
          reflectedLight.indirectDiffuse *= open1; reflectedLight.indirectSpecular *= open1; }`,
      );
      s.vertexShader = s.vertexShader
        .replace('varying vec2 uv1;', 'varying vec2 uv1; attribute vec3 more; varying vec3 more1;')
        .replace('uv1 = uv;', 'uv1 = uv; more1 = more;');
      s.fragmentShader = s.fragmentShader.replace('varying vec2 uv1;', 'varying vec2 uv1; varying vec3 more1;');
    },
  });
  for (let from = 0; from < track.count;) {
    if (!where((from + 0.5) * track.step)) {
      from++;
      continue;
    }
    let to = from;
    while (to < track.count && to - from < CHUNK && where((to + 0.5) * track.step)) to++;
    const m = new THREE.Mesh(section(track, from, to, shape), material);
    m.castShadow = m.receiveShadow = true;
    m.name = 'track';
    world.add(m);
    world.onFree(() => m.geometry.dispose());
    from = to;
  }
  world.onFree(() => material.dispose());
  if (legs) makeLegs(world, look, where, under, shape);
}

/** Pairs of legs under every joint, wherever there is room below. */
function makeLegs(world, look, where, under, shape) {
  const { track } = world,
    legs = [],
    feet = [];
  for (let s = PIECE / 2; s < track.length; s += PIECE / 2) {
    if (!where(s)) continue;
    for (const side of [1, -1]) {
      const p = track.place(s, side * (track.edge - 0.9)),
        low = under(p.x, p.z),
        tall = p.y - shape.thick - low;
      if (tall < 0.35 || onRoad(track, p, s)) continue;
      const at = new THREE.Vector3(p.x, low, p.z),
        turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.yaw, 0));
      legs.push({ matrix: new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, tall, 1)) });
      feet.push({ matrix: new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1, 1)) });
    }
  }
  if (!legs.length) return;
  const plastic = () =>
    new THREE.MeshStandardMaterial({ color: new THREE.Color(...(look.leg ?? look.rimA)), roughness: 0.32 });
  many(world, new THREE.BoxGeometry(0.7, 1, 1.5).translate(0, 0.5, 0), plastic(), legs, { shadow: true });
  many(world, new THREE.BoxGeometry(2, 0.3, 2.6).translate(0, 0.15, 0), plastic(), feet, { shadow: true });
}
/** Whether a leg would stand on a lower piece of the road. */
function onRoad(track, p, s) {
  for (let i = 0; i < track.count; i++) {
    if (track.y[i] > p.y - 4 || Math.abs(i * track.step - s) < 30) continue;
    if (Math.hypot(track.x[i] - p.x, track.z[i] - p.z) < track.edge + 2.5) return true;
  }
  return false;
}
