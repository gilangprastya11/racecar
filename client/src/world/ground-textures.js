// Loads ground textures: a colour picture and one with normal (red, green) and roughness (blue).
import * as THREE from 'three';
import { ROOT } from '../app/root.js';

const loader = new THREE.TextureLoader();
const kept = new Map();
export function ground(name) {
  if (!kept.has(name)) {
    const get = (file, space) => {
      const t = loader.load(`${ROOT}assets/ground/${file}.webp`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.colorSpace = space;
      return t;
    };
    kept.set(name, { color: get(name, THREE.SRGBColorSpace), detail: get(`${name}-n`, THREE.NoColorSpace) });
  }
  return kept.get(name);
}
/** Resolves when all textures asked for so far have arrived. */
export function groundReady() {
  const all = [...kept.values()].flatMap((t) => [t.color, t.detail]);
  return new Promise((ok) => {
    const until = Date.now() + 25000;
    const look = () => (all.every((t) => t.image?.width) || Date.now() > until ? ok() : setTimeout(look, 30));
    look();
  });
}
/** Noise for shaders. */
export const NOISE = /* glsl */ `
  float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
  float hills(vec2 p) { return soft(p) * 0.5 + soft(p * 2.03 + 11.0) * 0.25 + soft(p * 4.1 + 23.0) * 0.125 + soft(p * 8.3 + 5.0) * 0.0625; }`;
