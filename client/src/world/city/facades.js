// Real parts on the houses along the street: ledges, sills, awnings, balconies, pipes, air conditioners, water tanks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ground } from '../ground-textures.js';
import { many } from '../many.js';
import { acFront, stripes } from './pictures.js';

const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const rod = (r, h, x = 0, y = 0, z = 0, n = 6) => new THREE.CylinderGeometry(r, r, h, n).translate(x, y, z);

/** Everything stands with its back to the wall: x is away from the wall, z along it. */
const PARTS = {
  balcony: () => {
    const bars = Array.from({ length: 11 }, (_, i) => box(0.025, 0.95, 0.025, 1.1, 0.55, -1.15 + i * 0.23));
    const ends = [-1.18, 1.18].flatMap((z) => [0.35, 0.72, 1.1].map((x) => box(0.025, 0.95, 0.025, x, 0.55, z)));
    return mergeGeometries([
      box(1.2, 0.14, 2.46, 0.6, 0, 0),
      box(0.05, 0.05, 2.42, 1.1, 1.04, 0),
      box(1.1, 0.05, 0.05, 0.56, 1.04, 1.18),
      box(1.1, 0.05, 0.05, 0.56, 1.04, -1.18),
      ...bars,
      ...ends,
    ]);
  },
  tank: () =>
    mergeGeometries([
      rod(1.3, 2.4, 0, 3, 0, 14),
      new THREE.ConeGeometry(1.45, 0.8, 14).translate(0, 4.6, 0),
      ...[-0.8, 0.8].flatMap((x) => [-0.8, 0.8].map((z) => box(0.14, 1.9, 0.14, x, 0.95, z))),
      box(2, 0.1, 0.1, 0, 1, 0.8),
      box(2, 0.1, 0.1, 0, 1, -0.8),
    ]),
  mast: () =>
    mergeGeometries([
      rod(0.05, 9, 0, 4.5, 0),
      box(1.6, 0.04, 0.04, 0, 7, 0),
      box(0.04, 0.04, 1.2, 0, 6, 0),
      box(1, 0.04, 0.04, 0, 5, 0),
    ]),
};
const CLOTH = ['#b3202a', '#17607d', '#c7802a', '#2c6b45', '#6b2c74', '#1e2a52', '#a83a62'];

/** fronts: houses with x, z, yaw, side of the road, wide (along the road), deep, h, style. */
export function makeFacades(world, fronts) {
  const { rand } = world,
    full = world.quality.id !== 'low',
    all = { stone: [], cloth: [], ac: [], pipe: [], balcony: [], tank: [], mast: [], lamp: [] };
  for (const b of fronts) {
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.yaw + (b.side > 0 ? Math.PI : 0), 0)),
      floor = b.style < 0.35 ? 3.5 : b.style < 0.7 ? 3.3 : 3.7,
      cell = b.style < 0.35 ? 1.6 : b.style < 0.7 ? 3 : 4.2,
      tone = new THREE.Color().setHSL(0.08, 0.06, 0.16 + b.tone * 0.3);
    /** out: from the wall, up: from the pavement, along: from the middle of the front. */
    const put = (kind, out, up, along, size = [1, 1, 1], color = null) => {
      const at = new THREE.Vector3(b.deep / 2 + out, up, along).applyQuaternion(turn);
      at.x += b.x;
      at.z += b.z;
      all[kind].push({ matrix: new THREE.Matrix4().compose(at, turn, new THREE.Vector3(...size)), color });
    };
    const ledge = (up, out, tall) => put('stone', 0, up, 0, [out * 2, tall, b.wide + out * 0.6], tone);
    ledge(4.75, 0.38, 0.3);
    ledge(b.h - 0.25, 0.45, 0.7);
    if (b.h > 16) ledge(floor * 3, 0.22, 0.22);
    // posts between the shops, a cloth roof over some of them
    const shops = Math.floor(b.wide / 5.2 / 2);
    for (let k = -shops; k <= shops; k++) put('stone', 0, 2.35, k * 5.2, [0.44, 4.7, 0.36], tone);
    for (let k = -shops; k < shops; k++)
      if (rand() < 0.42)
        put(
          'cloth',
          0.05,
          3.85,
          (k + 0.5) * 5.2,
          [1, 1, 4.5 / 5],
          new THREE.Color(CLOTH[Math.floor(rand() * CLOTH.length)]),
        );
    if (!full) continue;
    // sills and lintels on the lower floors, where you look
    const n = Math.floor(b.wide / cell / 2),
      floors = Math.min(Math.floor(b.h / floor) - 1, 6);
    const homes = b.style >= 0.35 && b.style < 0.7;
    for (let f = 2; f <= floors; f++) {
      if (!homes) ledge(f * floor + 0.06, b.style < 0.35 ? 0.1 : 0.2, b.style < 0.35 ? 0.16 : 0.3);
      for (let k = -n; k < n; k++) {
        const along = (k + 0.5) * cell,
          up = f * floor;
        if (homes) {
          put('stone', 0, up + 0.72, along, [0.36, 0.1, 2.1], tone);
          put('stone', 0, up + 2.58, along, [0.2, 0.16, 2.1], tone);
          if (k % 3 === 0 && fractOf(b.seed * 7) > 0.45) put('balcony', 0, up + 0.1, along);
          else if (rand() < 0.2) put('ac', 0.28, up + 0.3, along + (rand() - 0.5) * 0.8);
        } else if (b.style >= 0.7 && rand() < 0.1) put('ac', 0.28, up + 0.42, along);
      }
    }
    for (const end of [-1, 1])
      if (rand() < 0.55) put('pipe', 0.16, b.h / 2, end * (b.wide / 2 - 0.35 - rand() * 0.3), [1, b.h - 1, 1]);
    if (b.h < 40 && rand() < 0.5) put('tank', -b.deep * 0.35, b.h, (rand() - 0.5) * b.wide * 0.5);
    if (rand() < 0.5) {
      const along = (rand() - 0.5) * b.wide * 0.6;
      put('mast', -b.deep * 0.3, b.h, along);
      put('lamp', -b.deep * 0.3, b.h + 9.1, along);
    }
  }
  const concrete = ground('concrete'),
    std = (o) => new THREE.MeshStandardMaterial(o);
  many(world, new THREE.BoxGeometry(1, 1, 1), wrapped(concrete), all.stone, { small: true });
  const roof = new THREE.PlaneGeometry(1.5, 5, 1, 1)
      .rotateX(-Math.PI / 2)
      .rotateZ(-0.42)
      .translate(0.7, 0, 0),
    edge = new THREE.PlaneGeometry(5, 0.32).rotateY(Math.PI / 2).translate(1.385, -0.45, 0);
  many(
    world,
    mergeGeometries([turned(roof), edge]),
    std({ map: stripes(world), roughness: 0.7, side: THREE.DoubleSide }),
    all.cloth,
  );
  many(world, new THREE.BoxGeometry(0.42, 0.62, 0.9), std({ map: acFront(world), roughness: 0.5 }), all.ac, {
    small: true,
  });
  many(world, rod(0.07, 1), std({ color: '#2b2e33', roughness: 0.4, metalness: 0.6 }), all.pipe, { small: true });
  many(world, PARTS.balcony(), std({ color: '#33363c', roughness: 0.45, metalness: 0.4 }), all.balcony);
  many(world, PARTS.tank(), std({ color: '#2c2521', roughness: 0.8 }), all.tank, { small: true });
  many(world, PARTS.mast(), std({ color: '#1d1f24', roughness: 0.5, metalness: 0.7 }), all.mast, { small: true });
  many(
    world,
    new THREE.SphereGeometry(0.16, 8, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 0.35, 0.2) }),
    all.lamp,
  );
}
const fractOf = (v) => v - Math.floor(v);
/** The stripes of the cloth run away from the wall. */
function turned(g) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  return g;
}
/** Concrete whose pattern keeps its size however the box is stretched. */
function wrapped({ color, detail }) {
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.55 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { wrapMap: { value: color }, wrapDetail: { value: detail } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt3; varying vec3 vWay3;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvAt3 = (instanceMatrix * vec4(position, 1.0)).xyz; vWay3 = mat3(instanceMatrix) * normal;',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vAt3; varying vec3 vWay3; uniform sampler2D wrapMap, wrapDetail; float roughW = 0.6;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        { vec3 w = abs(normalize(vWay3)); vec2 q = (w.y > 0.6 ? vAt3.xz : vec2(vAt3.x * step(w.x, w.z) + vAt3.z * step(w.z, w.x), vAt3.y)) / 2.2;
          diffuseColor.rgb *= texture2D(wrapMap, q).rgb * 1.9; roughW = texture2D(wrapDetail, q).b * 0.6; }`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughW;');
  };
  return m;
}
