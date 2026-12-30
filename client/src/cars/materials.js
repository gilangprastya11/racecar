// What every part of a car is made of. The names come from tools/cars.
import * as THREE from 'three';
import { newWear, wearing } from './wear.js';

const std = (o) => new THREE.MeshStandardMaterial(o);

/** Uses the shade that tools/cars/glb.js worked out for every corner. */
function shaded(m, { flakes = false, pattern = '', wear = null } = {}) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 ao;\nvarying float vOpen;\nvarying vec3 vOwn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOpen = ao.r;\nvOwn = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vOpen;\nvarying vec3 vOwn;')
      .replace(
        '#include <aomap_fragment>',
        `float open = vOpen;
        reflectedLight.indirectDiffuse *= open;
        reflectedLight.indirectSpecular *= smoothstep(0.0, 0.75, open + 0.12);
        reflectedLight.directDiffuse *= 0.35 + 0.65 * open;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= smoothstep(0.0, 0.7, open + 0.12);
        #endif`,
      );
    if (pattern)
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${pattern}`);
    if (flakes)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // metal flakes: tiny mirrors under the clear coat, too small to see far away
        vec3 cell = floor(vOwn * 900.0);
        vec3 h = fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5);
        float near = clamp(1.0 - length(vViewPosition) / 9.0, 0.0, 1.0);
        normal = normalize(normal + (h - 0.5) * 0.05 * near);`,
      );
    if (wear) wearing(s, wear);
  };
  m.customProgramCacheKey = () => `car${flakes}${pattern.length}${!!wear}`;
  return m;
}
const HEX = `
  // honeycomb: the distance to the nearest of two shifted grids of hexagons
  vec2 q = vOwn.xy * 46.0 + vec2(500.0), r = vec2(1.0, 1.732), half2 = r * 0.5;
  vec2 a = mod(q, r) - half2, b = mod(q - half2, r) - half2;
  vec2 g = abs(dot(a, a) < dot(b, b) ? a : b);
  float wire = smoothstep(0.38, 0.45, max(dot(g, normalize(r)), g.x));
  diffuseColor.rgb *= 0.05 + wire * 1.9;`;
const WEAVE = `
  vec3 w = vOwn * 150.0;
  float twill = step(0.5, fract((floor(w.x) + floor(w.z + w.y)) * 0.25));
  diffuseColor.rgb *= 0.65 + 0.7 * twill;`;

/** Clear panes that darken what is behind them but keep their full shine. */
function pane(color, dark, rough = 0.02) {
  const m = new THREE.MeshPhysicalMaterial({
    color,
    roughness: rough,
    metalness: 0,
    ior: 1.6,
    specularIntensity: 1,
    transparent: true,
    opacity: dark,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
  });
  return m;
}

/** The number plate shows the driver's name. */
function plateText(name) {
  const c = document.createElement('canvas');
  c.width = 336;
  c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = '#e9e8e2';
  g.fillRect(0, 0, 336, 80);
  g.strokeStyle = '#222';
  g.lineWidth = 5;
  g.strokeRect(5, 5, 326, 70);
  g.fillStyle = '#15161a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 50px "Saira Variable", Arial, sans-serif';
  g.fillText(name.toUpperCase(), 168, 43, 300);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}

/** A fresh set for one car, so that every car has its own colour and lamps. */
export function carMaterials({
  paint,
  caliper = '#d8a400',
  driver = '#e8e8e8',
  plate = '',
  simple = false,
  wear = newWear(),
}) {
  const coat = simple
    ? std({ color: paint, roughness: 0.22, metalness: 0.25 })
    : new THREE.MeshPhysicalMaterial({
        color: paint,
        roughness: 0.42,
        metalness: 0.55,
        clearcoat: 1,
        clearcoatRoughness: 0.025,
      });
  const glow = (color, strength) =>
    std({ color: '#111', emissive: color, emissiveIntensity: strength, roughness: 0.3 });
  const set = {
    paint: shaded(coat, { flakes: !simple, wear }),
    trim: shaded(std({ color: '#0b0c0e', roughness: 0.3, metalness: 0.1 }), { wear }),
    black: shaded(std({ color: '#050506', roughness: 0.8 })),
    seam: shaded(std({ color: '#020202', roughness: 1 })),
    under: shaded(std({ color: '#0a0a0b', roughness: 0.92 })),
    grille: shaded(std({ color: '#26282c', roughness: 0.5, metalness: 0.5 }), { pattern: HEX }),
    carbon: shaded(std({ color: '#1b1c1f', roughness: 0.32, metalness: 0.35 }), { pattern: WEAVE }),
    glass: pane('#04070a', 0.62),
    lens: pane('#0b0d10', 0.12),
    redlens: pane('#3a0204', 0.55, 0.08),
    housing: shaded(std({ color: '#15171a', roughness: 0.35, metalness: 0.7 })),
    chrome: shaded(std({ color: '#d4d7da', roughness: 0.12, metalness: 1 })),
    projector: std({ color: '#c8d6e6', roughness: 0.05, metalness: 0.9 }),
    lamp: glow('#eaf3ff', 3),
    tail: glow('#ff1a12', 2),
    accent: glow('#5ff2ff', 2.5),
    amber: std({ color: '#e07b12', roughness: 0.35 }),
    mirror: std({ color: '#dfe6ec', roughness: 0.03, metalness: 1 }),
    pipe: shaded(std({ color: '#8d8f94', roughness: 0.28, metalness: 1 })),
    plate: std({ map: plateText(plate), roughness: 0.5 }),
    tyre: shaded(std({ color: '#141415', roughness: 0.88 })),
    rim: shaded(std({ color: '#4b4e54', roughness: 0.3, metalness: 0.95 })),
    cap: shaded(std({ color: '#c7cacf', roughness: 0.25, metalness: 1 })),
    disc: shaded(std({ color: '#77797c', roughness: 0.4, metalness: 0.85 })),
    slots: std({ color: '#1a1b1c', roughness: 0.9 }),
    caliper: shaded(std({ color: caliper, roughness: 0.35 })),
    inside: shaded(std({ color: '#141518', roughness: 0.85 })),
    seat: shaded(std({ color: '#1d1f24', roughness: 0.7 })),
    screen: std({ color: '#05070a', emissive: '#5fb7ff', emissiveIntensity: 0.35, roughness: 0.2 }),
    helmet: std({ color: driver, roughness: 0.2, metalness: 0.1 }),
    visor: std({ color: '#0a0c12', roughness: 0.05, metalness: 0.8 }),
    suit: std({ color: '#23262d', roughness: 0.9 }),
    glove: std({ color: '#0f1012', roughness: 0.9 }),
  };
  for (const [name, m] of Object.entries(set)) m.name = name;
  return set;
}
