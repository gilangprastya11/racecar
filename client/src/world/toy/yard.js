// What stands round a garden: picket fence, brick house with a teal door, patio, edging along the path and signs on sticks.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hills } from '../../../../shared/maths.js';
import { many } from '../many.js';
import { alongEdge } from '../sweep.js';
import { skin } from './skin.js';
import { solid } from './things.js';

/** lines: [[x0, z0, x1, z1]]. */
export function picketFence(world, lines) {
  const outline = new THREE.Shape();
  outline.moveTo(-1.5, 0);
  outline.lineTo(1.5, 0);
  outline.lineTo(1.5, 31);
  outline.quadraticCurveTo(1.4, 33.6, 0, 35);
  outline.quadraticCurveTo(-1.4, 33.6, -1.5, 31);
  const picket = new THREE.ExtrudeGeometry(outline, {
      depth: 0.6,
      bevelEnabled: true,
      bevelSize: 0.1,
      bevelThickness: 0.1,
      bevelSegments: 1,
      curveSegments: 5,
    }),
    pickets = [],
    rails = [],
    posts = [];
  const wood = () =>
    skin({
      map: 'timber',
      size: 16,
      by: 'sides',
      roughness: 0.75,
      tint: [2.7, 2.8, 2.9],
      color:
        'c = mix(vec3(dot(c, vec3(0.333))), c, 0.25); c *= 0.8 + 0.3 * hills(q1 * 0.5); c = mix(c, vec3(0.12, 0.17, 0.06), smoothstep(6.0, 0.0, at1.y + hills(q1) * 5.0) * 0.6);',
    });
  for (const [x0, z0, x1, z1] of lines) {
    const long = Math.hypot(x1 - x0, z1 - z0),
      turn = Math.atan2(-(z1 - z0), x1 - x0),
      n = Math.round(long / 4.6),
      q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    const at = (d) => new THREE.Vector3(x0 + ((x1 - x0) * d) / long, 0, z0 + ((z1 - z0) * d) / long);
    for (let i = 0; i <= n; i++) {
      const p = at((i / n) * long);
      p.y = world.land.height(p.x, p.z) - 0.8;
      pickets.push({ matrix: new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 0.97 + world.rand() * 0.06, 1)) });
    }
    for (let d = 0; d < long; d += 60) {
      const p = at(d + 30);
      for (const y of [9, 24]) {
        p.y = world.land.height(p.x, p.z) + y;
        rails.push({ matrix: new THREE.Matrix4().compose(p.clone(), q, new THREE.Vector3(1, 1, 1)) });
      }
      const o = at(d);
      o.y = world.land.height(o.x, o.z) - 1;
      posts.push({ matrix: new THREE.Matrix4().compose(o, q, new THREE.Vector3(1, 1, 1)) });
    }
  }
  many(world, picket, wood(), pickets, { shadow: true });
  many(world, new THREE.BoxGeometry(60, 3, 1.3).translate(0, 0, -1), wood(), rails, { shadow: true });
  many(world, new RoundedBoxGeometry(3.4, 38, 3.4, 2, 0.3).translate(0, 19, -2.2), wood(), posts, { shadow: true });
}

/** A brick house along z, its front towards -z. */
export function brickHouse(world, { x, z, w = 620, h = 175 }) {
  const wall = skin({
    map: 'brick',
    size: 30,
    by: 'sides',
    roughness: 0.9,
    bumpy: 1.4,
    tint: [1.55, 1.2, 1.05],
    color: 'c *= 0.75 + 0.5 * hills(q1 * 0.03);',
  });
  solid(world, new THREE.BoxGeometry(w, h, 30).translate(0, h / 2, 15), wall, { at: [x, 0, z], name: 'house' });
  const roof = skin({
    by: 'uv',
    roughness: 0.85,
    tint: [0.23, 0.085, 0.05],
    color:
      'vec2 t2 = uv1 * vec2(90.0, 14.0); t2.x += step(1.0, mod(t2.y, 2.0)) * 0.5; float e2 = fract(t2.y); c *= (0.55 + 0.6 * e2) * (0.8 + 0.4 * hash12(floor(t2))) * smoothstep(0.0, 0.08, abs(fract(t2.x) - 0.5));',
  });
  solid(world, new THREE.PlaneGeometry(w + 30, 130).rotateX(-0.95).translate(0, h + 45, 28), roof, { at: [x, 0, z] });
  const white = () => new THREE.MeshStandardMaterial({ color: '#e9e7e0', roughness: 0.5 }),
    glass = new THREE.MeshStandardMaterial({ color: '#141b20', roughness: 0.06, metalness: 0.2 }),
    frames = [],
    panes = [];
  const bar = (a, b, c, d, deep = 3) =>
    frames.push(new THREE.BoxGeometry(b - a, d - c, deep).translate((a + b) / 2, (c + d) / 2, -deep / 2 + 0.6));
  for (const [mid, low, wide, high] of [
    [-150, 34, 62, 50],
    [-240, 34, 50, 50],
    [128, 34, 74, 50],
    [230, 34, 50, 50],
    [-150, 112, 50, 44],
    [40, 112, 50, 44],
    [150, 112, 50, 44],
  ]) {
    const a = mid - wide / 2,
      b = mid + wide / 2;
    panes.push(new THREE.PlaneGeometry(wide, high).rotateY(Math.PI).translate(mid, low + high / 2, -0.2));
    bar(a - 2, b + 2, low - 2, low + 1);
    bar(a - 2, b + 2, low + high - 1, low + high + 2);
    for (const q of [a, mid, b]) bar(q - 1.4, q + 1.4, low, low + high);
    bar(a, b, low + high * 0.55, low + high * 0.55 + 1.6, 2);
    bar(a - 5, b + 5, low - 4, low - 2, 7);
  }
  // the door with its frame, step and letter box
  bar(-34, -30, 0, 72, 4);
  bar(2, 6, 0, 72, 4);
  bar(-34, 6, 70, 74, 5);
  solid(world, mergeGeometries(frames), white(), { at: [x, 0, z], name: 'house' });
  solid(world, mergeGeometries(panes), glass, { at: [x, 0, z], name: 'house', shadow: false });
  const door = skin({
    by: 'sides',
    roughness: 0.38,
    tint: [0.02, 0.2, 0.21],
    color:
      'vec2 d2 = vec2(at1.x - doorAt, at1.y); vec2 k2 = abs(fract(d2 / vec2(16.0, 32.0)) - 0.5); float in2 = max(k2.x, k2.y); c *= in2 > 0.4 ? 1.0 : in2 > 0.37 ? 0.45 : 0.85;',
    uniforms: { doorAt: { value: x - 30 } },
  });
  solid(world, new THREE.BoxGeometry(32, 70, 2).translate(-14, 35, -0.4), door, { at: [x, 0, z], name: 'door' });
  solid(
    world,
    new THREE.SphereGeometry(1.2, 16, 12).translate(-2.5, 33, -3),
    new THREE.MeshStandardMaterial({ color: '#c79a45', metalness: 1, roughness: 0.25 }),
    { at: [x, 0, z] },
  );
  solid(
    world,
    new RoundedBoxGeometry(48, 5, 15, 3, 0.5).translate(-14, 2.5, -7),
    skin({ map: 'concrete', size: 12, by: 'sides', tint: [1.3, 1.25, 1.15] }),
    { at: [x, 0, z], name: 'step' },
  );
}
/** Terracotta tiles in front of the house. */
export function patio(world, { x, z, w, d, y }) {
  const m = skin({
    map: 'patio',
    size: 38,
    by: 'top',
    roughness: 0.75,
    bumpy: 0.9,
    tint: [0.95, 0.9, 0.85],
    color:
      'float wet2 = smoothstep(0.45, 0.62, hills(at1.xz * 0.035)); c *= mix(1.05, 0.6, wet2); rough = mix(rough, 0.18, wet2 * 0.8); c = mix(c, vec3(0.04, 0.075, 0.015), smoothstep(0.5, 0.75, hills(at1.xz * 0.12 + 7.0)) * 0.5);',
  });
  solid(world, new RoundedBoxGeometry(w, 5, d, 3, 0.5).translate(0, y - 2.5, 0), m, { at: [x, 0, z], name: 'patio' });
}

/** What keeps the cars on the path: bricks, short logs and round stones, one after the other. */
export function pathEdge(world, stones) {
  const { track, rand } = world,
    kind = (s, side) => Math.floor(hills(s * 0.011, side * 5, 21, 1) * 2.4 + 20 + side * 0.7) % 3,
    ok = (s) => !track.deck(s) && !track.deck(s + 4) && !track.deck(s - 4);
  const brick = skin({
    map: 'brick',
    size: 40,
    by: 'sides',
    local: true,
    roughness: 0.9,
    bumpy: 0.5,
    tint: [1, 1, 1],
    color:
      'c = vec3(0.4, 0.13, 0.065) * (0.62 + 0.75 * hills(q1 * 2.1 + at1.xz)); bump1 = (vec2(hills(q1 * 4.0), hills(q1 * 4.0 + 5.0)) - 0.47) * 0.9; c = mix(c, vec3(0.05, 0.08, 0.02), smoothstep(0.45, 0.65, hills(q1 * 0.8 + 3.0)) * step(0.5, up1.y) * 0.8);',
  });
  // bricks stand on their corner and lean on each other, as people lay them round flower beds
  alongEdge(
    world,
    new RoundedBoxGeometry(3, 3.2, 6.6, 2, 0.16).rotateX(0.7).translate(0, 0.9, 0),
    brick,
    3.05,
    (i, s, side) =>
      ok(s) && kind(s, side) === 0
        ? { lat: side * (track.edge + 1.5), up: -1.35 + rand() * 0.2, turn: (rand() - 0.5) * 0.1 }
        : null,
  );
  const log = skin({
    map: 'timber',
    size: 5,
    by: 'sides',
    local: true,
    roughness: 0.9,
    tint: [0.9, 0.72, 0.52],
    color:
      'float r2 = length(at1.xz); if (up1.y > 0.7) c = vec3(0.42, 0.27, 0.13) * (0.7 + 0.35 * sin(r2 * 22.0)); c *= 0.6 + 0.6 * smoothstep(-0.5, 2.4, at1.y);',
  });
  alongEdge(world, new THREE.CylinderGeometry(0.92, 1, 4.4, 14, 1).translate(0, 0.6, 0), log, 1.95, (i, s, side) =>
    ok(s) && kind(s, side) === 1
      ? { lat: side * (track.edge + 1.05), up: -1.5 + hills(i * 0.7, side, 2, 1) * 0.8, turn: rand() * 6 }
      : null,
  );
  const list = [];
  for (const side of [1, -1])
    for (let s = 0; s < track.length; s += 2.7)
      if (ok(s) && kind(s, side) === 2) {
        const scale = 1.25 + rand() * 0.95,
          p = track.place(s, side * (track.edge + scale * 0.75 + rand() * 0.5));
        list.push({
          x: p.x,
          y: track.height(s, side * track.edge) - 0.6,
          z: p.z,
          scale,
          turn: rand() * 6.28,
          tone: rand(),
        });
      }
  stones(world, list);
}

/** Seed packets on wooden sticks. list: [{ x, z, turn, text, color, flower }]. */
export function seedSigns(world, list) {
  for (const o of list) {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#f3ead3';
    g.fillRect(0, 0, 384, 512);
    g.fillStyle = o.color;
    g.fillRect(18, 18, 348, 120);
    g.fillStyle = '#fff8e6';
    g.font = '800 62px "Saira Variable", sans-serif';
    g.textAlign = 'center';
    g.fillText(o.text, 192, 100, 320);
    for (const [fx, fy, r] of [
      [130, 330, 84],
      [262, 270, 70],
      [250, 410, 62],
    ]) {
      g.strokeStyle = '#3d6b2a';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(fx, fy);
      g.lineTo(192, 500);
      g.stroke();
      g.fillStyle = o.flower;
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.ellipse(
          fx + Math.cos(i * 0.698) * r * 0.55,
          fy + Math.sin(i * 0.698) * r * 0.55,
          r * 0.42,
          r * 0.2,
          i * 0.698,
          0,
          7,
        );
        g.fill();
      }
      g.fillStyle = '#e7a420';
      g.beginPath();
      g.arc(fx, fy, r * 0.27, 0, 7);
      g.fill();
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const y = world.land.height(o.x, o.z),
      at = { at: [o.x, y, o.z], turn: o.turn, name: 'sign' };
    solid(
      world,
      new RoundedBoxGeometry(0.7, 11, 0.35, 2, 0.08).translate(0, 4.5, 0),
      skin({ map: 'timber', size: 4, by: 'sides', local: true, tint: [1.4, 1.2, 0.9], roughness: 0.85 }),
      at,
    );
    solid(
      world,
      new THREE.BoxGeometry(5, 6.7, 0.12).translate(0, 10, 0.25),
      new THREE.MeshStandardMaterial({ map, roughness: 0.6 }),
      at,
    );
    world.onFree(() => map.dispose());
  }
}
