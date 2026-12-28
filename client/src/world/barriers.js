// What stops you from leaving the road.
import * as THREE from 'three';
import { hills } from '../../../shared/maths.js';
import { ground, NOISE } from './ground-textures.js';
import { alongEdge, sweepAll } from './sweep.js';

const RAIL = [
  [0.0, 0.44],
  [-0.055, 0.47],
  [-0.055, 0.53],
  [-0.01, 0.565],
  [-0.01, 0.6],
  [-0.055, 0.635],
  [-0.055, 0.695],
  [0.0, 0.725],
];
/** Steel guard rail on posts, with small reflectors. */
export function guardRail(world, { color = '#a9adb0', post = '#7d8184', sides } = {}) {
  sweepAll(
    world,
    RAIL,
    new THREE.MeshStandardMaterial({ color, metalness: 0.85, roughness: 0.42, side: THREE.DoubleSide }),
    { sides },
  );
  alongEdge(
    world,
    new THREE.BoxGeometry(0.1, 1.1, 0.14).translate(0, 0.2, 0),
    new THREE.MeshStandardMaterial({ color: post, metalness: 0.7, roughness: 0.55 }),
    4,
    (i, s, side) => ({ lat: side * (world.track.edge + 0.07) }),
    { sides },
  );
  const spot = new THREE.MeshStandardMaterial({
    color: '#ff7a1a',
    emissive: '#ff6a10',
    emissiveIntensity: world.look.night ? 1.6 : 0.15,
    roughness: 0.3,
  });
  alongEdge(
    world,
    new THREE.BoxGeometry(0.02, 0.09, 0.09).translate(0, 0.82, 0),
    spot,
    16,
    (i, s, side) => ({ lat: side * (world.track.edge - 0.02) }),
    { shadow: false, sides },
  );
}

const surface = (name, { tint = [1, 1, 1], size = 2.5, code = '', uniforms = {}, rough = 1 } = {}) => {
  const t = ground(name),
    m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(
      s.uniforms,
      { faceMap: { value: t.color }, faceDetail: { value: t.detail }, faceTint: { value: new THREE.Vector3(...tint) } },
      uniforms,
    );
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFace; varying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = uv; vAt = position;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec2 vFace; varying vec3 vAt; uniform sampler2D faceMap, faceDetail; uniform vec3 faceTint; uniform float time;\n${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `vec2 fu = vFace.yx / ${size.toFixed(2)}; vec3 glow1 = vec3(0.0); diffuseColor.rgb = texture2D(faceMap, fu).rgb * faceTint * (0.7 + 0.6 * hills(vFace.yx * 0.7)); vec4 fd = texture2D(faceDetail, fu);\n${code}`,
      )
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = fd.b * ${rough.toFixed(2)};`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow1;');
  };
  m.customProgramCacheKey = () => name + code + size;
  return m;
};
const BLOCK = [
  [-0.32, 0],
  [-0.3, 0.08],
  [-0.16, 0.34],
  [-0.1, 0.92],
  [0.1, 0.92],
  [0.16, 0.34],
  [0.32, 0],
];
/** Concrete blocks. stripes: red and white. light: a strip of moving light along the top. */
export function blocks(world, { tint = [1, 1, 1], stripes = null, light = null } = {}) {
  const paint = stripes
    ? `float red = step(0.5, fract(vFace.y / 4.0)); diffuseColor.rgb = mix(vec3(0.62), vec3(0.5, 0.025, 0.02), red) * (0.5 + 0.7 * hills(vFace.yx * 1.7)); diffuseColor.rgb = mix(diffuseColor.rgb, ${stripes}, smoothstep(0.55, 0.0, vFace.x) * 0.65);`
    : '';
  sweepAll(
    world,
    BLOCK,
    surface('concrete', {
      tint,
      rough: world.look.wet ? 0.45 : 1,
      uniforms: { time: world.time },
      code: `${paint}\nfloat joint = abs(fract(vFace.y / 4.0 + 0.5) - 0.5) * 4.0; diffuseColor.rgb *= smoothstep(0.01, 0.05, joint);`,
    }),
  );
  if (!light) return;
  const strip = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide });
  strip.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      time: world.time,
      colA: { value: new THREE.Vector3(...light[0]) },
      colB: { value: new THREE.Vector3(...light[1]) },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = uv;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vFace; uniform float time; uniform vec3 colA, colB;',
      )
      .replace(
        '#include <color_fragment>',
        'float zone = smoothstep(-0.2, 0.2, sin(vFace.y * 0.021)); float run = pow(0.5 + 0.5 * sin(vFace.y * 0.16 - time * 5.0), 6.0); float gap = step(0.06, fract(vFace.y / 2.0)); diffuseColor.rgb = mix(colA, colB, zone) * (0.55 + run * 1.6) * gap;',
      );
  };

  const outline = [
    [-0.125, 0.8],
    [-0.115, 0.86],
  ];
  sweepAll(world, outline, strip, { shadow: false });
}
/** A low wall of old stone, painted white. */
export function stoneWall(world, { tint = [1.5, 1.45, 1.35], sides } = {}) {
  const outline = [
    [-0.02, -0.1],
    [0, 0.62],
    [-0.05, 0.64],
    [-0.05, 0.76],
    [0.5, 0.76],
    [0.5, 0.64],
    [0.45, 0.62],
    [0.45, -1.5],
  ];
  sweepAll(
    world,
    outline,
    surface('concrete', {
      tint,
      size: 3,
      code: 'float dirt = smoothstep(0.5, 0.0, vFace.x) * hills(vFace.yx * vec2(0.6, 2.0)); diffuseColor.rgb *= 1.0 - dirt * 0.75; float crack = smoothstep(0.03, 0.0, abs(soft(vFace.yx * 1.6) - 0.5)); diffuseColor.rgb *= 1.0 - crack * 0.35;',
    }),
    { sides },
  );
}
/** Snow that the plough pushed aside. */
export function snowBank(world) {
  const outline = [
    [-0.75, -0.1],
    [-0.35, 0.3],
    [0.05, 0.62],
    [0.5, 0.86],
    [1.1, 0.85],
    [1.8, 0.55],
    [2.7, 0.05],
    [3.6, -0.6],
  ];
  const wobble = (s, k, out, up) => {
    const n = hills(s * 0.35, k * 0.8, 3, 3),
      big = hills(s * 0.04, 5, 9, 2);
    return [out + n * 0.35, up > 0 ? up * (0.85 + big * 0.7) + n * 0.28 : up];
  };
  sweepAll(world, outline, surface('snow', { tint: [1.02, 1.06, 1.15], size: 3 }), { wobble });
}
/** Boards with arrows on the outside of sharp corners. */
export function cornerBoards(world, { back = '#0b0c10', front = '#ffd21f', glow = 0, lift = 0.95 } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = back;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = front;
  g.lineWidth = 24;
  g.beginPath();
  g.moveTo(42, 16);
  g.lineTo(86, 64);
  g.lineTo(42, 112);
  g.stroke();
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const { track } = world;
  for (const way of [1, -1]) {
    // way 1: the road turns left, so the boards stand on the right
    const board = new THREE.PlaneGeometry(1.25, 1.25).translate(0, lift + 0.7, 0);
    if (way > 0) for (let i = 0; i < 4; i++) board.attributes.uv.setX(i, 1 - board.attributes.uv.getX(i));
    const m = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.4,
      emissive: '#fff',
      emissiveMap: map,
      emissiveIntensity: glow,
      side: THREE.DoubleSide,
    });
    alongEdge(world, board, m, 9, (i, s, side) => {
      const k = track.at(s).curve,
        next = track.at(s + 6).curve;
      if (side !== -way || k * way < 0.011 || next * way < 0.008) return null;
      return { lat: side * (track.edge + 0.55), turn: Math.PI - side * 0.35 };
    });
    alongEdge(
      world,
      new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6).translate(0, 0.8, 0),
      new THREE.MeshStandardMaterial({ color: '#70757a', metalness: 0.8, roughness: 0.5 }),
      9,
      (i, s, side) => {
        const k = track.at(s).curve,
          next = track.at(s + 6).curve;
        return side !== -way || k * way < 0.011 || next * way < 0.008 ? null : { lat: side * (track.edge + 0.6) };
      },
    );
  }
  world.onFree(() => map.dispose());
}
