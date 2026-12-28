// A city at night: towers with rooms behind the windows, shops at street level, signs.
import * as THREE from 'three';
import { NOISE } from './ground-textures.js';
import { makeSigns } from './signs.js';

const FACE = /* glsl */ `
  vec3 an = abs(vNor); vec3 mm = vLoc; vec3 glow1 = vec3(0.0); float glass = 0.0;
  vec2 fc = an.x > 0.5 ? vec2(mm.z * sign(vNor.x) * -1.0, mm.y) : vec2(mm.x * sign(vNor.z), mm.y);
  float style = vSeed.x, tone = vSeed.y; vec3 wall = mix(vec3(0.035, 0.038, 0.05), vec3(0.11, 0.1, 0.1), tone);
  float farB = length(vViewPosition);
  if (an.y < 0.5) {
    bool shop = mm.y < 4.6 && vSeed.w > 0.5;
    vec2 cell = shop ? vec2(5.2, 4.6) : style < 0.35 ? vec2(1.6, 3.5) : style < 0.7 ? vec2(3.0, 3.3) : vec2(4.2, 3.7);
    vec2 g = fc / cell, id = floor(g), f = fract(g); float side2 = an.x > 0.5 ? 3.0 : 0.0; side2 += sign(vNor.x + vNor.z);
    vec3 r = vec3(hash12(id + vSeed.z * 91.0 + side2 * 7.0), hash12(id * 1.7 + vSeed.z * 37.0 + side2), hash12(id.yy + vSeed.z * 13.0));
    vec2 frame = shop ? vec2(0.03, 0.08) : style < 0.35 ? vec2(0.05, 0.12) : style < 0.7 ? vec2(0.2, 0.24) : vec2(0.02, 0.3);
    vec2 aa = fwidth(g) * 0.7 + 0.002;
    vec2 in2 = smoothstep(frame - aa, frame + aa, f) * (1.0 - smoothstep(1.0 - frame - aa, 1.0 - frame + aa, f));
    glass = in2.x * in2.y;
    // the room behind the window: a ray into a box
    vec3 dir = normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz); dir = vec3(dot(dir, vTurn.xzy * vec3(1.0, 0.0, 1.0)), dir.y, dot(dir, vec3(-vTurn.y, 0.0, vTurn.x)));
    vec3 d = an.x > 0.5 ? vec3(dir.z * -sign(vNor.x), dir.y, dir.x * -sign(vNor.x)) : vec3(dir.x * sign(vNor.z), dir.y, -dir.z * sign(vNor.z));
    d.z = max(abs(d.z), 0.03); float deepR = shop ? 5.0 : 3.6;
    vec3 p0 = vec3(f * cell, 0.0); vec3 t3 = vec3(((d.x > 0.0 ? cell.x : 0.0) - p0.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), ((d.y > 0.0 ? cell.y : 0.0) - p0.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y), deepR / d.z);
    float tt = min(t3.x, min(t3.y, t3.z)); vec3 hit = p0 + d * tt;
    float lit = step(shop ? 0.24 : mix(0.82, 0.5, vSeed.w) + (r.z > 0.86 ? -0.4 : 0.0), r.x);
    vec3 warm = mix(vec3(1.0, 0.55, 0.22), vec3(0.75, 0.88, 1.0), step(0.6, r.y)); if (r.y > 0.975) warm = vec3(1.0, 0.25, 0.7); if (r.y < 0.02) warm = vec3(0.2, 0.9, 1.0);
    vec3 hue = 0.5 + 0.5 * cos(6.283 * (r.y * 3.0 + vec3(0.0, 0.33, 0.67))); if (shop) warm = mix(mix(vec3(1.0, 0.72, 0.42), vec3(0.8, 0.92, 1.0), step(0.5, r.z)), hue, step(0.7, r.y) * 0.7);
    float wallK = tt == t3.z ? 0.85 : tt == t3.x ? 0.55 : (d.y > 0.0 ? 1.3 : 0.4);
    vec2 onW = tt == t3.z ? hit.xy : tt == t3.x ? hit.zy : hit.xz;
    float stuff = tt == t3.z ? 0.45 + 0.75 * step(0.45, hash12(floor(hit.xy * vec2(1.4, 2.2)) + id * 3.0)) : 1.0; // shelves, people, pictures
    vec3 goods = vec3(1.0);
    if (shop) { // shelves full of small things, a dark floor, tubes of light on the ceiling
      bool upW = tt != t3.y; vec2 it = onW * vec2(3.4, 2.4), ii = floor(it), fi = fract(it); float hi = hash12(ii + id * 5.0);
      goods = upW ? mix(vec3(0.05), mix(vec3(0.55 + 0.5 * fract(hi * 7.0)), 0.5 + 0.5 * cos(6.283 * (hi + vec3(0.0, 0.33, 0.67))), 0.42), step(0.16, fi.y) * step(0.1, fi.x) * step(hash12(ii.yy + id), 0.85)) * (hit.y > 3.3 ? 0.25 : 0.8) : (d.y > 0.0 ? vec3(0.3 + 3.0 * step(0.42, fract(hit.z * 0.5)) * step(fract(hit.z * 0.5), 0.52)) : vec3(0.35));
      stuff = 1.0; }
    float lampR = exp(-length(hit - vec3(cell.x * 0.5, cell.y * 0.92, deepR * 0.5)) * 0.42);
    float curtain = shop ? 1.0 : smoothstep(0.0, 0.02, abs(f.x - 0.5) - 0.5 * r.y * 0.55 + 0.1);
    vec3 room = warm * wallK * stuff * (0.25 + 1.7 * lampR) * (shop ? 1.5 : 1.0) * goods * (shop ? 1.0 + 0.8 * smoothstep(0.0, 4.0, hit.y) : 1.0) * mix(0.55, 1.0, curtain);
    float blurB = smoothstep(120.0, 420.0, farB); room = mix(room, warm * (shop ? 0.6 : 0.42), blurB);
    glow1 = room * lit * glass * (shop ? 0.6 + 0.6 * r.z : 0.12 + 0.95 * r.z * r.z);
    if (shop) { // glass panes with bars, and a shutter where the shop is closed
      float bar = smoothstep(0.018, 0.01, abs(fract(f.x * 3.0) - 0.5) - 0.48) ; glow1 *= mix(0.12, 1.0, bar); glow1 *= smoothstep(0.1, 0.13, f.y);
      if (lit < 0.5) { wall = vec3(0.07, 0.075, 0.085) * (0.6 + 0.5 * sin(fc.y * 38.0)); glass = 0.0; } }
    // edges of floors, dirt running down
    float ledge = smoothstep(0.03, 0.0, abs(f.y - 0.02)); wall *= 0.8 + 0.5 * hills(fc * vec2(0.8, 0.12)); wall += ledge * 0.02;
    if (shop) { float awn = smoothstep(0.86, 0.88, f.y); vec3 ac = 0.5 + 0.5 * cos(6.283 * (r.y * 5.0 + vec3(0.1, 0.4, 0.75))); float letters = step(0.35, hash12(floor(vec2(fc.x * 5.0, 1.0)) + id)) * smoothstep(0.03, 0.05, f.y - 0.88) * step(f.y, 0.97) * step(0.12, f.x) * step(f.x, 0.88); glow1 = mix(glow1, ac * (0.35 + 2.2 * letters), awn * step(0.35, r.z) * lit); }
    // some towers have lines of light
    float line2 = step(0.72, fract(vSeed.z * 7.3)) * (1.0 - step(0.5, vSeed.w));
    float corner = min(vHalf.x - abs(mm.x), vHalf.z - abs(mm.z)); vec3 lc = 0.5 + 0.5 * cos(6.283 * (fract(vSeed.z * 3.1) + vec3(0.0, 0.33, 0.67)));
    if (corner < 0.02 && min(abs(fc.x + (an.x > 0.5 ? vHalf.z : vHalf.x)), abs(fc.x - (an.x > 0.5 ? vHalf.z : vHalf.x))) < 0.22 + farB * 0.001) glow1 += lc * line2 * (1.1 + 0.8 * sin(mm.y * 0.12 - time * 1.6)) * 1.7;
    float topE = vHalf.y * 2.0 - mm.y; glow1 += lc * line2 * smoothstep(0.5, 0.3, abs(topE - 0.8)) * 2.4;
    diffuseColor.rgb = mix(wall, vec3(0.012, 0.016, 0.022), glass);
  } else { diffuseColor.rgb = vec3(0.03); if (vNor.y < 0.0) diffuseColor.rgb *= 0.4; }`;

function towers(world, list) {
  const n = list.length,
    g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    half = new Float32Array(n * 3),
    seed = new Float32Array(n * 4),
    turn = new Float32Array(n * 2);
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.6, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.time = world.time;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 half3; attribute vec4 seed; attribute vec2 turn1; varying vec3 vLoc; flat varying vec3 vNor, vHalf; flat varying vec4 vSeed; flat varying vec3 vTurn;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvHalf = half3; vLoc = position * vec3(half3.x * 2.0, half3.y * 2.0, half3.z * 2.0); vNor = normal; vSeed = seed; vTurn = vec3(turn1, 0.0);',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vLoc; flat varying vec3 vNor, vHalf; flat varying vec4 vSeed; flat varying vec3 vTurn; uniform float time;\n${NOISE}`,
      )
      .replace('#include <color_fragment>', FACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.55, 0.07, glass);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow1;');
  };
  // groups by place, so that towers behind you are skipped
  const tiles = new Map();
  list.forEach((b) => {
    const key = `${Math.floor(b.x / 240)},${Math.floor(b.z / 240)}`;
    (tiles.get(key) ?? tiles.set(key, []).get(key)).push(b);
  });

  for (const some of tiles.values()) {
    const mesh = new THREE.InstancedMesh(g.clone(), m, some.length),
      a = new Float32Array(some.length * 3),
      b = new Float32Array(some.length * 4),
      c = new Float32Array(some.length * 2);
    some.forEach((t, i) => {
      mesh.setMatrixAt(
        i,
        new THREE.Matrix4().compose(
          new THREE.Vector3(t.x, t.y ?? 0, t.z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t.yaw, 0)),
          new THREE.Vector3(t.w, t.h, t.d),
        ),
      );
      a.set([t.w / 2, t.h / 2, t.d / 2], i * 3);
      b.set([t.style, t.tone, t.seed, t.street ? 1 : 0], i * 4);
      c.set([Math.cos(t.yaw), -Math.sin(t.yaw)], i * 2);
    });
    mesh.geometry.setAttribute('half3', new THREE.InstancedBufferAttribute(a, 3));
    mesh.geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(b, 4));
    mesh.geometry.setAttribute('turn1', new THREE.InstancedBufferAttribute(c, 2));
    mesh.computeBoundingSphere();
    world.add(mesh);
    world.onFree(() => (mesh.geometry.dispose(), mesh.dispose()));
  }
  world.onFree(() => m.dispose());
}

export function makeCity(world) {
  const { track, land, rand } = world,
    taken = [],
    list = [],
    signs = [];
  const free = (x, z, r) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > (t.r + r) * 0.86);
  const clear = (x, z, w, d, yaw, gap) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ])
      if (land.near(x + (c * a * w + s * b * d) / 2, z + (-s * a * w + c * b * d) / 2).d < gap) return false;
    return true;
  };
  const tower = (x, z, w, d, h, yaw, street) => {
    const seed = rand(),
      style = rand(),
      tone = rand();
    list.push({ x, z, w, d, h, yaw, style, tone, seed, street });
    if (h > 34)
      list.push({ x, z, y: h, w: w * 0.72, d: d * 0.72, h: h * (0.12 + rand() * 0.3), yaw, style, tone, seed });
    else
      for (let k = 0; k < 2; k++)
        list.push({
          x: x + (rand() - 0.5) * w * 0.5,
          z: z + (rand() - 0.5) * d * 0.5,
          y: h,
          w: 2 + rand() * 3,
          d: 2 + rand() * 2,
          h: 1.5 + rand() * 2,
          yaw,
          style: 0.99,
          tone,
          seed: 0.05,
        });
  };
  const put = (kind, pick, x, y, z, w, h, yaw) =>
    signs.push({
      kind,
      pick,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
        new THREE.Vector3(w, h, 1),
      ),
    });
  // the street front
  for (const side of [1, -1])
    for (let s = 6; s < track.length - 4;) {
      const w = 13 + rand() * 15,
        d = 14 + rand() * 12,
        h = rand() < 0.25 ? 40 + rand() * 60 : 12 + rand() * 26,
        front = track.edge + 6.5,
        p = track.place(s + w / 2, side * (front + d / 2)),
        yaw = p.yaw;
      s += w + (rand() < 0.2 ? 6 : 0.8);
      if (!clear(p.x, p.z, d, w, yaw, 5.6) || !free(p.x, p.z, Math.max(w, d) / 2)) continue;
      tower(p.x, p.z, d, w, h, yaw, true);
      taken.push({ x: p.x, z: p.z, r: Math.max(w, d) / 2 });
      // signs: blades that stick out over the pavement, boards flat on the wall
      const at = (along, out, y) => {
        const q = track.place(s - w / 2 - 0.8 + along, side * (front - out));
        return [q.x, y, q.z];
      };
      if (rand() < 0.75)
        put('up', Math.floor(rand() * 16), ...at((rand() - 0.5) * w * 0.8, 1.15, 7.5 + rand() * 7), 1.9, 7.6, yaw);
      if (rand() < 0.35)
        put('up', Math.floor(rand() * 16), ...at((rand() - 0.5) * w * 0.8, 0.95, 7 + rand() * 4), 1.5, 6, yaw);
      if (rand() < 0.7)
        put(
          'flat',
          Math.floor(rand() * 16),
          ...at(0, 0.18, 5.9 + rand() * 0.8),
          Math.min(w * 0.8, 9),
          Math.min(w * 0.8, 9) / 4,
          yaw + Math.PI / 2,
        );
      if (rand() < 0.16 && h > 20)
        put('screen', Math.floor(rand() * 16), ...at(0, 0.25, 14.5), Math.min(w * 0.85, 14), 8, yaw + Math.PI / 2);
    }
  // everything behind it
  const gap = 34;
  for (let x = land.x0 - 260; x < land.x0 + land.nx * land.cell + 260; x += gap)
    for (let z = land.z0 - 260; z < land.z0 + land.nz * land.cell + 260; z += gap) {
      const px = x + rand() * 8,
        pz = z + rand() * 8,
        w = 18 + rand() * 12,
        d = 18 + rand() * 12;
      if (!clear(px, pz, w, d, 0, 24) || !free(px, pz, Math.max(w, d) / 2) || rand() < 0.12) continue;
      tower(px, pz, w, d, 26 + rand() ** 2.2 * 150, 0, false);
    }
  towers(world, list);
  makeSigns(world, signs);
}

/** Street lamps on alternating sides; the road shader paints the light below them. */
export function streetLamps(world, { color }) {
  const { track } = world,
    gap = world.lampGap(),
    n = Math.round(track.length / gap),
    lat = track.edge + 0.9,
    poles = [],
    heads = [];
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1,
      p = track.place((i + 0.5) * gap, side * lat);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(p.x, p.y, p.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.yaw + (side > 0 ? Math.PI : 0), 0)),
      new THREE.Vector3(1, 1, 1),
    );
    poles.push(m);
    heads.push(m);
  }
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 6, 0),
    new THREE.Vector3(0.15, 8.2, 0),
    new THREE.Vector3(1.2, 9.1, 0),
    new THREE.Vector3(3.2, 9.35, 0),
  ]);
  const metal = new THREE.MeshStandardMaterial({ color: '#23262b', metalness: 0.7, roughness: 0.45 }),
    light = new THREE.MeshBasicMaterial({ color: new THREE.Color(...color).multiplyScalar(9) });
  const put = (g, m, all) => {
    const mesh = new THREE.InstancedMesh(g, m, all.length);
    all.forEach((k, i) => mesh.setMatrixAt(i, k));
    mesh.computeBoundingSphere();
    world.add(mesh);
    world.onFree(() => (g.dispose(), m.dispose(), mesh.dispose()));
  };
  put(new THREE.TubeGeometry(path, 14, 0.075, 6), metal, poles);
  put(new THREE.BoxGeometry(1.1, 0.07, 0.3).translate(3.4, 9.28, 0), light, heads);
}

/** Frames of light over a straight. */
export function lightArches(world, from, count, gap, colors) {
  const { track } = world,
    w = track.edge + 0.4,
    h = 8.6,
    r = 0.09;
  const shape = new THREE.CatmullRomCurve3(
    [
      [-w, 0],
      [-w, h - 2],
      [-w + 0.5, h - 0.6],
      [-w + 2, h],
      [w - 2, h],
      [w - 0.5, h - 0.6],
      [w, h - 2],
      [w, 0],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
    false,
    'catmullrom',
    0.12,
  );
  const g = new THREE.TubeGeometry(shape, 60, r, 6),
    m = new THREE.MeshBasicMaterial({ color: '#fff' }),
    mesh = new THREE.InstancedMesh(g, m, count);
  for (let i = 0; i < count; i++) {
    const p = track.at(from + i * gap),
      c = new THREE.Color(...colors[0]).lerp(new THREE.Color(...colors[1]), i / Math.max(1, count - 1));
    mesh.setMatrixAt(
      i,
      new THREE.Matrix4().compose(
        new THREE.Vector3(p.x, p.y, p.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.yaw, 0)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    mesh.setColorAt(i, c);
  }
  mesh.computeBoundingSphere();
  world.add(mesh);
  world.onFree(() => (g.dispose(), m.dispose(), mesh.dispose()));
}
