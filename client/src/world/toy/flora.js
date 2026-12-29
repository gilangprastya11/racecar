// Flowers, leaves and pebbles as large as they look to a toy car.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hills } from '../../../../shared/maths.js';
import { many } from '../many.js';
import { skin } from './skin.js';

/** Colours a shape: every point gets the colour that pick(x, y, z) says. */
function paint(g, pick) {
  const p = g.attributes.position,
    col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) col.set(pick(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** A bent strip: petals and long leaves. wide(u) and at(u) give its width and its line. */
function strip(n, wide, at, cup = 0.15) {
  const pos = [],
    uv = [],
    index = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      [out, up] = at(u),
      w = wide(u);
    for (const k of [-1, 0, 1]) {
      pos.push(k * w, up + Math.abs(k) * w * cup, out);
      uv.push(k * 0.5 + 0.5, u);
    }
    if (i < n)
      for (let k = 0; k < 2; k++) {
        const a = i * 3 + k;
        index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const GREEN = [0.085, 0.2, 0.035],
  stem = (tall, bend, r = 0.09) =>
    paint(
      new THREE.TubeGeometry(
        new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(),
          new THREE.Vector3(0, tall * 0.6, 0),
          new THREE.Vector3(bend, tall, 0),
        ),
        8,
        r,
        6,
      ),
      () => GREEN,
    );
const leaf = (long, w, turn, y = 0) =>
  paint(
    strip(
      6,
      (u) => w * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.06)),
      (u) => [u * long, Math.sin(u * 2.4) * long * 0.45],
    )
      .rotateY(turn)
      .translate(0, y, 0),
    (x, h) => [0.07 + h * 0.012, 0.19 + h * 0.03, 0.035],
  );

/** One flower of a kind, one unit = one metre here. */
const FLOWERS = {
  daisy() {
    const tall = 9,
      bend = 1.3,
      parts = [stem(tall, bend), leaf(3.4, 0.5, 0.4), leaf(3, 0.45, 2.6), leaf(2.6, 0.4, 4.4)];
    for (let i = 0; i < 21; i++)
      parts.push(
        paint(
          strip(
            4,
            (u) => 0.27 * Math.sin(Math.PI * Math.min(0.94, u * 0.8 + 0.16)) ** 0.6,
            (u) => [0.4 + u * 1.75, 0.12 - u * u * 0.4 + (i % 3) * 0.05],
          )
            .rotateY((i / 21) * Math.PI * 2 + (i % 2) * 0.06)
            .rotateZ(-0.35)
            .translate(bend, tall, 0),
          () => [0.9, 0.9, 0.86],
        ),
      );
    parts.push(
      paint(
        new THREE.SphereGeometry(0.62, 16, 10)
          .scale(1, 0.55, 1)
          .rotateZ(-0.35)
          .translate(bend + 0.05, tall + 0.12, 0),
        (x, y, z) => [0.85, 0.42 + 0.12 * Math.sin(x * 40) * Math.sin(z * 40), 0.02],
      ),
    );
    return parts;
  },
  poppy() {
    const tall = 8,
      bend = -1,
      parts = [stem(tall, bend, 0.075), leaf(3, 0.42, 1), leaf(2.6, 0.4, 3.9)];
    for (let i = 0; i < 5; i++)
      parts.push(
        paint(
          strip(
            6,
            (u) => 1.05 * Math.sin(Math.PI * Math.min(0.8, u * 0.66 + 0.1)),
            (u) => [0.1 + u * 1.5, Math.sin(u * 1.5) * 1.05],
            0.35,
          )
            .rotateY((i / 5) * Math.PI * 2)
            .translate(bend, tall, 0),
          (x, y, z) => (Math.hypot(x - bend, z) < 0.42 ? [0.03, 0.01, 0.02] : [0.86, 0.075, 0.02]),
        ),
      );
    parts.push(paint(new THREE.SphereGeometry(0.32, 12, 8).translate(bend, tall + 0.25, 0), () => [0.12, 0.16, 0.05]));
    return parts;
  },
  lavender() {
    const parts = [];
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05,
        bend = 1.1 + (k % 3) * 0.5,
        tall = 7.5 + (k % 4) * 0.8,
        turn = (g) => g.rotateY(a);
      parts.push(turn(stem(tall, bend, 0.05)));
      for (let i = 0; i < 11; i++)
        for (let j = 0; j < 4; j++) {
          const u = 1 - i * 0.03 - (i > 7 ? 0.05 : 0),
            out = 0.15 * (0.5 + i * 0.06),
            b = (j / 4) * 6.283 + i * 0.8;
          parts.push(
            turn(
              paint(
                new THREE.OctahedronGeometry(0.15)
                  .scale(0.8, 1.5, 0.8)
                  .rotateZ(-Math.cos(b) * 0.7)
                  .rotateX(Math.sin(b) * 0.7)
                  .translate(bend * u * u + Math.cos(b) * out, tall * u + 0.1, Math.sin(b) * out),
                () => [0.24 + (j % 2) * 0.1, 0.13 + (i % 3) * 0.02, 0.44],
              ),
            ),
          );
        }
    }
    return parts;
  },
};
/** Light shines through petals and leaves. */
export const thinLeaf = (more = {}) =>
  skin({
    by: 'uv',
    vertexColors: true,
    roughness: 0.62,
    side: THREE.DoubleSide,
    color: 'c *= 0.86 + 0.24 * hills(at1.xz * 1.6);',
    shader: (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          { float back = max(-dot(normal, directionalLights[0].direction), 0.0); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * back * 0.24; }
        #endif`,
      );
    },
    ...more,
  });
/** list: from scatter.js, with scale. */
export function flowers(world, kind, list) {
  const parts = FLOWERS[kind]().map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of parts)
    for (const k of Object.keys(g.attributes))
      if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
  many(
    world,
    mergeGeometries(parts),
    thinLeaf(),
    list.map((p) => ({ matrix: place(p) })),
    { shadow: true, tile: 170 },
  );
}
const place = (p) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(p.x, p.y, p.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(p.tip ?? 0, p.turn ?? 0, p.roll ?? 0, 'YXZ')),
    new THREE.Vector3(1, 1, 1).multiplyScalar(p.scale ?? 1),
  );

/** Maple leaves that have fallen, curled a little. */
export function fallenLeaves(world, list) {
  const tips = [0, 0.62, -0.62, 1.32, -1.32, 2.2, -2.2],
    long = [1.5, 1.3, 1.3, 0.95, 0.95, 0.55, 0.55],
    edge = [];
  const order = tips.map((a, i) => [a, long[i]]).sort((a, b) => a[0] - b[0]);
  order.forEach(([a, l], i) => {
    const next = order[i + 1],
      at = (b, r) => edge.push([Math.sin(b) * r, Math.cos(b) * r]);
    at(a - 0.13, l * 0.66);
    at(a - 0.07, l * 0.7);
    at(a, l);
    at(a + 0.07, l * 0.7);
    at(a + 0.13, l * 0.66);
    if (next) at((a + next[0]) / 2, 0.42);
  });
  edge.push([0.05, -0.5], [0.03, -1.35], [-0.03, -1.35], [-0.05, -0.5]);
  const pos = [0, 0.05, 0],
    index = [];
  for (const [x, z] of edge) pos.push(x, 0.05 + (x * x + z * z) * 0.16 * (0.6 + 0.4 * Math.sin(x * 4 + z * 3)), z);
  for (let i = 1; i <= edge.length; i++) index.push(0, i, (i % edge.length) + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(
      pos.filter((_, i) => i % 3 !== 1),
      2,
    ),
  );
  g.setIndex(index);
  g.computeVertexNormals();
  const tones = ['#b8430c', '#d4720f', '#d99a1c', '#8f2a0c', '#a3551a'].map((c) => new THREE.Color(c));
  const m = thinLeaf({
    vertexColors: false,
    color: `float a2 = atan(uv1.x, uv1.y); float vein = min(min(abs(a2), abs(abs(a2) - 0.62)), abs(abs(a2) - 1.32)) * length(uv1);
      c *= (0.72 + 0.5 * hills(uv1 * 3.0 + at1.xz)) * mix(1.35, 1.0, smoothstep(0.015, 0.045, vein));`,
  });
  many(
    world,
    g,
    m,
    list.map((p) => ({ matrix: place(p), color: tones[Math.floor((p.tone ?? 0) * 4.99)] })),
    { shadow: true, tile: 220, small: true },
  );
}
/** Round river stones in several shapes and colours. */
export function pebbles(world, list) {
  const tones = [
    [0.42, 0.4, 0.37],
    [0.3, 0.29, 0.28],
    [0.55, 0.5, 0.43],
    [0.36, 0.3, 0.25],
    [0.62, 0.6, 0.57],
  ];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.IcosahedronGeometry(1, 3),
      p = g.attributes.position,
      v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const lump = 1 + (hills(v.x * 1.1 + k * 9, v.z * 1.1 + v.y, k + 3, 2) - 0.1) * 0.55;
      p.setXYZ(i, v.x * lump, v.y * lump * (0.56 + k * 0.07), v.z * lump * (0.72 + k * 0.08));
    }
    g.computeVertexNormals();
    const m = skin({
      by: 'sides',
      map: 'gravel',
      size: 9,
      bumpy: 0.25,
      roughness: 0.62,
      tint: [2.6, 2.6, 2.6],
      color:
        'c = mix(vec3(dot(c, vec3(0.333))), c, 0.3); rough = 0.5 + 0.25 * hills(q1); c *= 0.75 + 0.5 * hills(q1 * 1.3); c = mix(c, vec3(0.05, 0.085, 0.02), smoothstep(0.52, 0.68, hills(at1.xz * 0.5 + 3.0)) * smoothstep(0.3, 0.9, up1.y) * 0.75);',
    });
    many(
      world,
      g,
      m,
      list
        .filter((_, i) => i % 3 === k)
        .map((q) => ({
          matrix: place({ ...q, y: q.y + (q.scale ?? 1) * 0.28 }),
          color: new THREE.Color(...tones[Math.floor((q.tone ?? 0) * 4.99)]),
        })),
      { shadow: true, tile: 220, small: true },
    );
  }
}
