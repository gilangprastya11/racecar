// The road and the strips beside it: asphalt, lines, kerbs, rubber, water, snow and sand.
import * as THREE from 'three';
import { racingLine } from '../../../shared/bots.js';
import { smooth } from '../../../shared/maths.js';
import { ground, NOISE } from './ground-textures.js';

const CHUNK = 60; // samples in one piece, so that pieces behind the camera are skipped

/** One long strip with a corner at every lat and every sample. */
function strips(track, land) {
  const { half, edge, count, step } = track,
    lats = [-half * 0.72, -half * 0.36, 0, half * 0.36, half * 0.72];
  const out = [half - 0.01, half + 0.9, edge, edge + 1.2, edge + 3.2, edge + 6, edge + 9.5];
  const all = [...out.map((l) => -l).reverse(), ...lats, ...out],
    line = racingLine(track).lat,
    pieces = [];
  for (let from = 0; from < count; from += CHUNK) {
    const to = Math.min(count, from + CHUNK),
      pos = [],
      uv = [],
      more = [],
      index = [];
    for (let i = from; i <= to; i++) {
      const s = i * step,
        p = track.at(s),
        cos = Math.cos(p.yaw),
        sin = Math.sin(p.yaw),
        bend = Math.min(1, Math.abs(p.curve) * 55);
      const kl = track.kerb(s, 1),
        kr = track.kerb(s, -1);
      for (const lat of all) {
        const x = p.x + cos * lat,
          z = p.z - sin * lat,
          l = Math.abs(lat);
        let y = track.height(s, Math.sign(lat) * Math.min(l, edge));
        if (l > edge) {
          const q = land.near(x, z);
          y = q.d < l - edge - 1.5 ? y - 2.5 : land.real({ ...q, d: l - edge }) + 0.02 * smooth(edge + 9, edge, l);
        }
        pos.push(x, y, z);
        uv.push(lat, s);
        more.push(line[i % count], bend, lat > 0 ? kl : kr);
      }
    }
    const w = all.length;
    for (let i = 0; i < to - from; i++)
      for (let k = 0; k < w - 1; k++) {
        if (track.deck((from + i + 0.5) * step)) continue;
        const a = i * w + k,
          b = a + w;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('more', new THREE.Float32BufferAttribute(more, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    pieces.push(g);
  }
  return pieces;
}

const COLOR = /* glsl */ `
  float lat = vRoad.x, s = vRoad.y, wide = abs(lat);
  vec2 tile = vRoad / roadSize;
  vec3 road = texture2D(roadMap, tile).rgb;
  vec4 nr = texture2D(roadDetail, tile);
  float big = hills(vRoad * vec2(0.09, 0.02)), small = hills(vRoad * vec2(0.9, 0.35));
  #ifdef EARTH
    road = mix(road, texture2D(roadMap, tile * 0.31 + 0.2).rgb, 0.4); // two sizes hide that the picture repeats
  #else
    road = mix(vec3(dot(road, vec3(0.333))), road, 0.35);
  #endif
  road *= roadTint * (0.72 + 0.6 * big);
  // patches where the road was mended
  #ifndef EARTH
  float mend = step(0.83, hash12(floor(vec2(lat / 4.2 + 0.5, s / 17.0)))) * step(wide, half1 - 0.6);
  road *= mix(1.0, 0.76, mend);
  #endif
  rough = mix(0.72, 0.95, nr.b); bump = (nr.rg - 0.5) * 2.0 * 0.8;
  // rubber where everybody drives
  float rubber = exp(-pow((lat - vMore.x) / 1.7, 2.0)) * (0.16 + 0.42 * vMore.y);
  road *= 1.0 - rubber * (0.65 + 0.5 * small); rough -= rubber * 0.16;
  // paint, worn by the tyres
  float worn = smoothstep(0.2, 0.55, small + 0.16), aa = max(fwidth(lat), 0.004), as1 = max(fwidth(s), 0.004);
  #define BAR(v, at, w, e) (1.0 - smoothstep((w) - (e), (w) + (e), abs((v) - (at))))
  float paint = 0.0; vec3 paintColor = lineColor;
  float side1 = BAR(wide, half1 - 0.32, 0.075, aa);
  #if LINES > 0
    paint = side1;
  #endif
  #if LINES == 1
    float dash = BAR(mod(s, 12.0), 3.0, 2.0, as1);
    paint = max(paint, BAR(lat, 0.0, 0.06, aa) * dash);
  #elif LINES == 2
    paint = max(paint, BAR(wide, 0.16, 0.055, aa));
    if (wide < 1.0) paintColor = vec3(0.85, 0.52, 0.06);
  #elif LINES == 3
    float dash3 = BAR(mod(s, 10.0), 3.0, 2.0, as1);
    paint = max(paint, max(BAR(wide, half1 * 0.333, 0.06, aa) * dash3, 0.0));
  #endif
  // start line and grid
  float fromLine = s > roadLength * 0.5 ? s - roadLength : s;
  if (abs(fromLine) < 0.9 && wide < half1 - 0.3) { vec2 sq = floor(vec2(lat, fromLine + 0.9) / 0.6); paint = 1.0; paintColor = vec3(mod(sq.x + sq.y, 2.0) > 0.5 ? 0.85 : 0.02); worn = 1.0; }
  if (fromLine < -3.0 && fromLine > -48.0) {
    float n = floor((-fromLine - 4.0) / 8.5), row = -4.0 - n * 8.5 - 2.6, cl = (mod(n, 2.0) > 0.5 ? -1.0 : 1.0) * half1 * 0.42;
    float box = BAR(fromLine, row - 0.2, 0.09, as1) * step(abs(lat - cl), 1.25);
    box = max(box, step(abs(abs(lat - cl) - 1.25), 0.06) * step(row - 1.4, fromLine) * step(fromLine, row - 0.12));
    if (n < 5.0) paint = max(paint, box);
  }
  road = mix(road, paintColor * (0.75 + 0.5 * nr.b), paint * worn);
  rough = mix(rough, 0.6, paint * worn);
  // beside the road
  vec3 vergeC = texture2D(sideMap, vRoad / sideSize).rgb * sideTint;
  vec4 vn = texture2D(sideDetail, vRoad / sideSize);
  float ragged = (soft(vRoad * vec2(1.4, 1.1)) - 0.5) * raggedness;
  float off = smoothstep(half1 - 0.02 - aa, half1 + 0.06 + aa, wide + ragged);
  vec3 c = mix(road, vergeC, off);
  rough = mix(rough, vn.b, off); bump = mix(bump, (vn.rg - 0.5) * 2.0, off);
  // red and white kerbs
  if (vMore.z > 0.05) {
    float in1 = smoothstep(half1 - aa, half1 + aa, wide) * (1.0 - smoothstep(half1 + 0.86 - aa, half1 + 0.86 + aa, wide));
    float stripe = smoothstep(-0.03, 0.03, sin(s * 3.14159 / 1.1));
    vec3 kc = mix(kerbA, kerbB, stripe) * (0.62 + 0.5 * small + 0.1 * nr.b);
    c = mix(c, kc, in1 * step(0.45, vMore.z)); rough = mix(rough, 0.62, in1); bump *= 1.0 - in1 * 0.7; off *= 1.0 - in1;
  }
  c = mix(c, landTint * c, smoothstep(edge1 + 1.0, edge1 + 7.0, wide));
  #ifdef SAND
    float drift1 = smoothstep(0.42, 0.8, hills(vRoad * vec2(0.22, 0.05)) + smoothstep(half1 * 0.5, half1, wide) * 0.42) * (1.0 - off);
    c = mix(c, vergeC * 1.05, drift1 * 0.72); rough = mix(rough, 0.95, drift1);
  #endif
  #ifdef LEAVES
    vec2 lp = vRoad * 3.1, lc = floor(lp); vec2 lo = fract(lp) - 0.5; float lr = hash12(lc);
    float many = smoothstep(0.3, 0.75, hills(vRoad * vec2(0.2, 0.05)) + smoothstep(half1 * 0.45, half1, wide) * 0.5);
    float ang = lr * 40.0; lo = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * (lo + (vec2(hash12(lc + 3.0), hash12(lc + 9.0)) - 0.5) * 0.5);
    float leaf = (1.0 - smoothstep(0.1, 0.15, length(lo * vec2(1.0, 1.9)))) * step(1.0 - many * 0.8, hash12(lc + 17.0));
    c = mix(c, mix(vec3(0.42, 0.07, 0.02), vec3(0.62, 0.3, 0.04), hash12(lc + 31.0)) * 0.75, leaf);
  #endif
  #ifdef SNOW
    float tyres = exp(-pow((abs(lat - vMore.x * 0.7) - 0.85) / 0.55, 2.0));
    float cover = smoothstep(0.44, 0.7, hills(vRoad * vec2(0.3, 0.07)) + smoothstep(half1 * 0.25, half1 * 1.02, wide) * 0.52 - tyres * 0.3 + (small - 0.45) * 0.4);
    cover = max(cover, off);
    vec4 sn = texture2D(sideDetail, vRoad / 5.0);
    c = mix(c, vec3(0.78, 0.84, 0.95) * (0.85 + 0.2 * small), cover);
    float ice = smoothstep(0.45, 0.1, cover) * smoothstep(0.36, 0.5, big);
    pool = ice * (1.0 - cover); shine = pool;
    rough = mix(mix(rough, 0.08, ice), 0.72, cover); bump = mix(bump * (1.0 - ice), (sn.rg - 0.5) * 2.0, cover);
  #endif
  #ifdef DAMP
    // the rain has just stopped: dark patches, and puddles where the road is low
    float low1 = hills(vRoad * vec2(0.2, 0.05)) * 0.8 + small * 0.2 + smoothstep(half1 * 0.35, half1, wide) * 0.07 - rubber * 0.12;
    float damp = smoothstep(0.34, 0.5, low1) * (1.0 - off * 0.8);
    pool = smoothstep(0.525, 0.565, low1 - paint * 0.02) * (1.0 - off);
    #ifdef LEAVES
      pool *= 1.0 - leaf; damp *= 1.0 - leaf;
    #endif
    c *= mix(1.0, 0.5, damp); c *= mix(1.0, 0.6, pool);
    rough = mix(mix(rough, 0.34, damp), 0.03, pool); bump *= mix(mix(1.0, 0.5, damp), 0.02, pool); shine = mix(0.3 * damp, 1.0, pool);
  #endif
  #ifdef WET
    // water stands where the road is low
    float low = hills(vRoad * vec2(0.23, 0.06)) * 0.75 + small * 0.25;
    pool = smoothstep(0.5, 0.6, low + smoothstep(half1 * 0.55, half1, wide) * 0.09 - paint * 0.02);
    shine = mix(0.62, 1.0, pool);
    c *= mix(0.55, 0.34, pool);
    rough = mix(rough * 0.42, 0.035, pool); bump *= mix(0.42, 0.0, pool);
    // rings where drops land
    vec2 ring = vec2(0.0);
    for (int k = 0; k < 2; k++) {
      vec2 rp = vRoad * (1.9 + float(k) * 0.8) + float(k) * 7.3, rc = floor(rp); vec2 ro = fract(rp) - 0.5;
      float t = fract(time * 1.3 + hash12(rc) * 5.0); ro += (vec2(hash12(rc + floor(time * 1.3 + hash12(rc) * 5.0)), hash12(rc + 5.0)) - 0.5) * 0.4;
      float d = length(ro); ring += ro / max(d, 0.01) * sin((d - t * 0.42) * 60.0) * smoothstep(0.07, 0.0, abs(d - t * 0.42)) * (1.0 - t);
    }
    bump += ring * 0.16 * (0.35 + 0.65 * pool) * smoothstep(60.0, 10.0, length(vViewPosition));
  #endif
  diffuseColor.rgb = c;`;

export const MIRROR = /* glsl */ `
  #ifdef MIRROR
  {
    vec2 at = gl_FragCoord.xy / view; at.x = 1.0 - at.x; // the picture is turned left to right
    vec3 up1 = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    vec3 off1 = normal - up1;
    at += off1.xy * vec2(-0.22, 0.4);
    float blurry = clamp(roughnessFactor * 5.0, 0.0, 1.0);
    vec3 seen = vec3(0.0); float sumW = 0.0;
    // rough water stretches lights towards the eye
    for (int i = 0; i < 6; i++) { float k = (float(i) - 1.5 + hash12(gl_FragCoord.yx) - 0.5) / 6.0; float w1 = 1.0 - abs(k) * 0.9;
      vec2 q = at + vec2((hash12(gl_FragCoord.xy + float(i)) - 0.5) * 0.012 * blurry, -k * 0.16 * blurry);
      seen += textureLod(mirror, clamp(q, 0.002, 0.998), blurry * 3.2).rgb * w1; sumW += w1; }
    seen /= sumW;
    float facing = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
    float f = mix(0.035, 0.07, pool) + 0.95 * pow(1.0 - facing, 3.8);
    float share = f * shine * mirrorPower * smoothstep(1.0, 0.8, length(vViewPosition) / mirrorFar);
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular * (1.0 - 0.7 * shine), seen, clamp(share, 0.0, 1.0));
    reflectedLight.indirectDiffuse *= 1.0 - share * 0.5;
  }
  #endif`;

/** look: textures and colours of the arena. mirror: a Mirror, or null. */
export function makeRoad(track, land, look, { mirror = null, time, lamps = null } = {}) {
  // where the road stands on legs, plastic-track.js draws it
  const road = ground(look.road ?? 'asphalt'),
    side = ground(look.side),
    v3 = (c) => new THREE.Vector3(...c);
  const material = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1, metalness: 0 });
  material.defines = {
    ...material.defines,
    LINES: look.lines ?? 1,
    ...Object.fromEntries((look.flags ?? []).map((f) => [f, 1])),
    ...(mirror ? { MIRROR: 1 } : {}),
    ...(lamps ? { LAMPS: 1 } : {}),
  };
  const own = {
    time,
    roadMap: { value: road.color },
    roadDetail: { value: road.detail },
    sideMap: { value: side.color },
    sideDetail: { value: side.detail },
    sideSize: { value: look.sideSize ?? 4 },
    sideTint: { value: v3(look.sideTint ?? [1, 1, 1]) },
    landTint: { value: v3(look.landTint ?? [1, 1, 1]) },
    roadSize: { value: look.roadSize ?? 3.6 },
    roadTint: { value: v3(look.roadTint ?? [1, 1, 1]) },
    lineColor: { value: v3(look.lineColor ?? [0.75, 0.75, 0.72]) },
    kerbA: { value: v3(look.kerbs?.[0] ?? [0.62, 0.05, 0.04]) },
    kerbB: { value: v3(look.kerbs?.[1] ?? [0.78, 0.78, 0.75]) },
    raggedness: { value: look.ragged ?? 0.5 },
    half1: { value: track.half },
    edge1: { value: track.edge },
    roadLength: { value: track.length },
    mirror: { value: mirror?.texture ?? null },
    mirrorPower: { value: look.mirrorPower ?? 1 },
    mirrorFar: { value: look.mirrorFar ?? 9000 },
    view: { value: mirror?.view ?? new THREE.Vector2(1, 1) },
    lampGap: { value: lamps?.gap ?? 40 },
    lampLat: { value: lamps?.lat ?? 8 },
    lampColor: { value: v3(lamps?.color ?? [1, 0.7, 0.4]) },
  };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 more; varying vec2 vRoad; varying vec3 vMore; varying vec3 vAlong;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = uv; vMore = more;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vRoad; varying vec3 vMore;
        uniform sampler2D roadMap, roadDetail, sideMap, sideDetail, mirror;
        uniform vec3 sideTint, landTint, roadTint, lineColor, kerbA, kerbB, lampColor;
        uniform float roadSize, sideSize, raggedness, half1, edge1, roadLength, time, mirrorPower, mirrorFar, lampGap, lampLat; uniform vec2 view;
        ${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `float rough = 0.9, pool = 0.0, shine = 0.0; vec2 bump = vec2(0.0);\n${COLOR}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, 0.03, 1.0);')
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(vRoad), uy = dFdy(vRoad);
          vec3 a1 = cross(py, normal), b1 = cross(normal, px);
          vec3 T = a1 * ux.x + b1 * uy.x, B = a1 * ux.y + b1 * uy.y; float m = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
          normal = normalize(normal + (T * bump.x + B * bump.y) * m); }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #ifdef LAMPS
          { // pools of light under the street lamps
            float g = mod(vRoad.y, lampGap) - lampGap * 0.5; float ws = mod(floor(vRoad.y / lampGap), 2.0) > 0.5 ? 1.0 : -1.0;
            float d2 = g * g + pow(vRoad.x - ws * lampLat, 2.0); float lit = 60.0 / (d2 + 60.0); lit *= lit;
            reflectedLight.directDiffuse += diffuseColor.rgb * lampColor * lit; }
        #endif`,
      )
      .replace('#include <aomap_fragment>', MIRROR);
  };
  material.customProgramCacheKey = () => JSON.stringify(material.defines);
  const group = new THREE.Group();
  for (const g of strips(track, land)) {
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    group.add(m);
  }
  group.userData.free = () => {
    for (const m of group.children) m.geometry.dispose();
    material.dispose();
  };
  return group;
}
