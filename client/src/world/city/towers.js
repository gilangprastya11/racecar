// Towers with rooms behind the windows and shops at street level, all drawn by one shader on plain boxes.
import * as THREE from 'three';
import { ground, NOISE } from '../ground-textures.js';

const FACE = /* glsl */ `
  vec3 an = abs(vNor); vec3 mm = vLoc; vec3 glow1 = vec3(0.0); float glass = 0.0;
  vec2 fc = an.x > 0.5 ? vec2(mm.z * sign(vNor.x) * -1.0, mm.y) : vec2(mm.x * sign(vNor.z), mm.y);
  float style = vSeed.x, tone = vSeed.y; vec2 bumpW = vec2(0.0); float roughW = 0.8; vec3 wall;
  { // what the wall is made of: brick, small tiles or concrete panels
    vec2 g0 = dFdx(fc), g1 = dFdy(fc); vec4 nw; float shade = 0.55 + 0.75 * fract(vSeed.z * 5.7);
    if (style < 0.35) { wall = textureGrad(panelMap, fc / 3.5, g0 / 3.5, g1 / 3.5).rgb * 1.6; nw = textureGrad(panelDetail, fc / 3.5, g0 / 3.5, g1 / 3.5); }
    else if (tone < 0.62) { wall = textureGrad(brickMap, fc / 2.4, g0 / 2.4, g1 / 2.4).rgb * mix(vec3(0.55), vec3(0.95, 0.9, 0.86), fract(vSeed.z * 9.1)); nw = textureGrad(brickDetail, fc / 2.4, g0 / 2.4, g1 / 2.4); }
    else { wall = textureGrad(tileMap, fc / 3.0, g0 / 3.0, g1 / 3.0).rgb * 1.1; nw = textureGrad(tileDetail, fc / 3.0, g0 / 3.0, g1 / 3.0); }
    wall *= shade; bumpW = (nw.rg - 0.5) * 2.0; roughW = nw.b * 0.72;
  }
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
      if (lit < 0.5) { wall = texture2D(shutterMap, fc / 2.2).rgb * mix(vec3(0.35, 0.4, 0.45), 0.4 + 0.3 * cos(6.283 * (r.y + vec3(0.0, 0.33, 0.67))), 0.45); vec4 sh = texture2D(shutterDetail, fc / 2.2); bumpW = (sh.rg - 0.5) * 2.0; roughW = 0.45; glass = 0.0; } }
    // edges of floors, dirt running down
    float ledge = smoothstep(0.03, 0.0, abs(f.y - 0.02)); wall *= 0.45 + 1.0 * hills(fc * vec2(0.8, 0.12)); wall += ledge * 0.02;
    bumpW *= (1.0 - glass) * smoothstep(90.0, 30.0, farB);
    if (shop) { float awn = smoothstep(0.86, 0.88, f.y); vec3 ac = 0.5 + 0.5 * cos(6.283 * (r.y * 5.0 + vec3(0.1, 0.4, 0.75))); float letters = step(0.35, hash12(floor(vec2(fc.x * 5.0, 1.0)) + id)) * smoothstep(0.03, 0.05, f.y - 0.88) * step(f.y, 0.97) * step(0.12, f.x) * step(f.x, 0.88); glow1 = mix(glow1, ac * (0.35 + 2.2 * letters), awn * step(0.35, r.z) * lit); }
    // some towers have lines of light
    float line2 = step(0.72, fract(vSeed.z * 7.3)) * (1.0 - step(0.5, vSeed.w));
    float corner = min(vHalf.x - abs(mm.x), vHalf.z - abs(mm.z)); vec3 lc = 0.5 + 0.5 * cos(6.283 * (fract(vSeed.z * 3.1) + vec3(0.0, 0.33, 0.67)));
    if (corner < 0.02 && min(abs(fc.x + (an.x > 0.5 ? vHalf.z : vHalf.x)), abs(fc.x - (an.x > 0.5 ? vHalf.z : vHalf.x))) < 0.22 + farB * 0.001) glow1 += lc * line2 * (1.1 + 0.8 * sin(mm.y * 0.12 - time * 1.6)) * 1.7;
    float topE = vHalf.y * 2.0 - mm.y; glow1 += lc * line2 * smoothstep(0.5, 0.3, abs(topE - 0.8)) * 2.4;
    diffuseColor.rgb = mix(wall, vec3(0.012, 0.016, 0.022), glass);
  } else { diffuseColor.rgb = vec3(0.03); if (vNor.y < 0.0) diffuseColor.rgb *= 0.4; }`;

export function towers(world, list) {
  const n = list.length,
    g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    half = new Float32Array(n * 3),
    seed = new Float32Array(n * 4),
    turn = new Float32Array(n * 2);
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.6, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.time = world.time;
    for (const [k, name] of Object.entries({ brick: 'brick', tile: 'tiles', panel: 'panels', shutter: 'shutter' })) {
      const t = ground(name);
      s.uniforms[`${k}Map`] = { value: t.color };
      s.uniforms[`${k}Detail`] = { value: t.detail };
    }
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
        `#include <common>\nvarying vec3 vLoc; flat varying vec3 vNor, vHalf; flat varying vec4 vSeed; flat varying vec3 vTurn; uniform float time;
        uniform sampler2D brickMap, brickDetail, tileMap, tileDetail, panelMap, panelDetail, shutterMap, shutterDetail;
${NOISE}`,
      )
      .replace('#include <color_fragment>', FACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughW, 0.07, glass);')
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(fc), uy = dFdy(fc);
          vec3 a1 = cross(py, normal), b1 = cross(normal, px); vec3 T = a1 * ux.x + b1 * uy.x, B = a1 * ux.y + b1 * uy.y;
          float m = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); normal = normalize(normal + (T * bumpW.x + B * bumpW.y) * m); }`,
      )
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
