// What the people stand on. Outside: a scaffold with planks, a cloth at the back and flags. On toy tracks: painted steps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { STAND } from './places.js';

const { long, rows, deep, rise, from } = STAND;
const paint = (g, color, metal = 0) => {
  const c = new THREE.Color(color),
    n = g.attributes.position.count,
    col = new Float32Array(n * 3),
    m = new Float32Array(n).fill(metal);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('metal', new THREE.BufferAttribute(m, 1));
  return g.index ? g.toNonIndexed() : g;
};
/** A pipe between two points. */
function pipe(a, b, r = 0.03) {
  const A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    d = B.clone().sub(A);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 7, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return paint(g.translate(...A.add(B).multiplyScalar(0.5).toArray()), '#b9bec4', 1);
}

/** x: along the road, z: away from it, 0 at the barrier. low: how deep the ground is. */
function scaffold(low, up) {
  const parts = [],
    top = up + (rows - 1) * rise,
    back = from + rows * deep,
    xs = [0, 1, 2, 3, 4].map((i) => (i / 4 - 0.5) * long);
  for (let row = 0; row < rows; row++) {
    const y = up + row * rise,
      z = from + row * deep;
    // three planks with gaps, each a little different
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 2; i++) {
        const tone = 0.8 + ((row * 5 + k * 3 + i * 7) % 5) * 0.06,
          g = new THREE.BoxGeometry(long / 2 - 0.03, 0.045, deep / 3 - 0.025);
        g.translate((i - 0.5) * (long / 2), y - 0.024, z + (k + 0.5) * (deep / 3));
        parts.push(paint(g, new THREE.Color('#b08c5f').multiplyScalar(tone)));
      }
    parts.push(paint(new THREE.BoxGeometry(long, 0.14, 0.03).translate(0, y - 0.1, z - 0.02), '#d8dbe0', 0.6));
    for (const x of xs) parts.push(pipe([x, y - 0.09, z], [x, y - 0.09, back]));
  }
  for (const x of xs) {
    parts.push(pipe([x, low - 0.3, from + 0.06], [x, up, from + 0.06], 0.035));
    parts.push(pipe([x, low - 0.3, back], [x, top + 1.15, back], 0.035));
    parts.push(pipe([x, low, back], [x, up, from + 0.06], 0.024));
  }
  for (let i = 0; i < 4; i++) parts.push(pipe([xs[i], low, back], [xs[i + 1], top, back], 0.024));
  for (const h of [0.55, 1.1]) parts.push(pipe([-long / 2, top + h, back], [long / 2, top + h, back]));
  for (const x of [-long / 2, long / 2])
    for (const h of [0.55, 1.05]) parts.push(pipe([x, up + h, from + 0.06], [x, top + h, back]));
  for (const x of [-long / 2, 0, long / 2]) parts.push(pipe([x, up - 0.1, from + 0.06], [x, up + 0.9, from + 0.06]));
  for (const h of [0.45, 0.9])
    parts.push(pipe([-long / 2, up + h, from + 0.06], [long / 2, up + h, from + 0.06], 0.025));
  for (const x of [-long / 2, long / 2]) parts.push(pipe([x, top, back], [x, top + 4.2, back], 0.028)); // flags
  return mergeGeometries(parts);
}
function steps(low, up, colors) {
  const parts = [];
  for (let row = 0; row < rows; row++) {
    const y = up + row * rise,
      high = y - low,
      n = 3;
    for (let i = 0; i < n; i++)
      parts.push(
        paint(
          new RoundedBoxGeometry(long / n - 0.04, high, deep - 0.03, 3, 0.09).translate(
            ((i + 0.5) / n - 0.5) * long,
            low + high / 2,
            from + (row + 0.5) * deep,
          ),
          colors[(row + i) % colors.length],
        ),
      );
  }
  const back = from + rows * deep;
  for (const x of [-long / 2 + 0.1, long / 2 - 0.1])
    parts.push(
      paint(new THREE.CylinderGeometry(0.07, 0.07, 6, 12).translate(x, up + 2.6, back), '#f4efe2'),
      paint(new THREE.SphereGeometry(0.17, 14, 10).translate(x, up + 5.65, back), colors[0]),
    );
  return mergeGeometries(parts);
}
export const standShape = ({ low, up }, toy, colors) => (toy ? steps(low, up, colors) : scaffold(low, up));
export const standSkin = (toy) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: toy ? 0.35 : 0.7 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float metal; varying float vMetal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = metal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vMetal;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMetal * 0.8;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.42, vMetal);');
  };
  m.customProgramCacheKey = () => 'stand';
  return m;
};

/** The cloth behind the people: the name of the game and of the arena. */
export function backCloth(name, back, front) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = back;
  g.fillRect(0, 0, 1024, 96);
  g.fillStyle = front;
  g.fillRect(0, 84, 1024, 5);
  g.font = 'italic 800 56px "Saira Variable", "Arial Narrow", sans-serif';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillText('APEX FIVE', 34, 44);
  g.textAlign = 'right';
  g.fillText(name.toUpperCase(), 990, 44, 600);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export const clothShape = (up) => {
  const back = from + rows * deep,
    top = up + (rows - 1) * rise;
  return new THREE.PlaneGeometry(long, 0.94).rotateY(Math.PI).translate(0, top + 0.6, back - 0.05);
};
/** Two flags that wave. */
export function flagShape(up, toy) {
  const back = from + rows * deep,
    top = toy ? up + 5.4 : up + (rows - 1) * rise + 4.15;
  return mergeGeometries(
    [-1, 1].map((k) => {
      const g = new THREE.PlaneGeometry(1.5, 0.95, 10, 1).translate(0.75, -0.48, 0);
      const x = k * (toy ? long / 2 - 0.1 : long / 2);
      return g.translate(x, top, back);
    }),
  );
}
export function flagSkin(time, colors) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      time,
      one: { value: new THREE.Color(colors[0]) },
      two: { value: new THREE.Color(colors[1]) },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float time; varying vec2 vFlag;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vFlag = uv; float far1 = uv.x * uv.x; float wave = uv.x * 7.0 - time * 7.5 + position.x;
        transformed.z += sin(wave) * 0.17 * uv.x; transformed.y += sin(wave * 0.6 + 1.0) * 0.06 * far1 - far1 * 0.12; transformed.x -= far1 * 0.1;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFlag; uniform vec3 one, two;')
      .replace(
        '#include <color_fragment>',
        `vec2 sq = floor(vFlag * vec2(5.0, 3.0)); float band = step(0.68, vFlag.x);
        diffuseColor.rgb = mix(one, mix(vec3(0.02), vec3(0.92), mod(sq.x * 2.0 + floor(vFlag.y * 4.0) + floor(vFlag.x * 12.0), 2.0)), band); diffuseColor.rgb = mix(diffuseColor.rgb, two, step(abs(vFlag.y - 0.5), 0.11) * (1.0 - band));`,
      );
  };
  return m;
}
