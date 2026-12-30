// Loads the people that tools/people/build.js made, and draws many of them at once.
// The graphics card blends between two poses, so that everybody moves in their own time.
import * as THREE from 'three';
import { ROOT } from '../../app/root.js';

export const NAMES = ['tom', 'eva', 'ade', 'mei', 'ken', 'ama', 'bert', 'ruth'];
/** What they do: two poses, how fast (a second), how far the feet leave the ground. */
export const MOVES = {
  cheer: { poses: ['cheerLow', 'cheerUp'], fast: 2.1, jump: 0.16 },
  clap: { poses: ['clapOpen', 'clapShut'], fast: 3.4, jump: 0 },
  wave: { poses: ['waveOut', 'waveIn'], fast: 1.7, jump: 0 },
  film: { poses: ['phoneA', 'phoneB'], fast: 0.25, jump: 0 },
};
const files = new Map();
export function person(name) {
  if (!files.has(name)) {
    const wait = Promise.all([
      fetch(`${ROOT}assets/people/${name}.bin`).then((r) => {
        if (!r.ok) throw new Error(`person ${name}: ${r.status}`);
        return r.arrayBuffer();
      }),
      new THREE.TextureLoader().loadAsync(`${ROOT}assets/people/${name}.webp`),
    ]).then(([b, map]) => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.flipY = false;
      map.anisotropy = 4;
      return { ...read(b), map };
    });
    wait.catch(() => files.delete(name));
    files.set(name, wait);
  }
  return files.get(name);
}
function read(b) {
  const long = new Uint32Array(b, 0, 1)[0],
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, long))),
    { points: n, poses } = head;
  let at = 4 + long;
  const take = (Type, count) => {
    const a = new Type(b, at, count);
    at += Math.ceil(a.byteLength / 4) * 4;
    return a;
  };
  const place = take(Int16Array, poses.length * n * 4),
    way = take(Int8Array, poses.length * n * 4);
  return {
    head,
    place: (p) => place.subarray(poses.indexOf(p) * n * 4, (poses.indexOf(p) + 1) * n * 4),
    way: (p) => way.subarray(poses.indexOf(p) * n * 4, (poses.indexOf(p) + 1) * n * 4),
    uv: take(Uint16Array, n * 2),
    dye: take(Uint8Array, n),
    near: take(Uint16Array, head.near),
    far: take(Uint16Array, head.far),
  };
}

/** The look of one person. toy: painted plastic. now, glad: shared numbers (their time, which runs faster when they are excited, and how excited they are). */
export function clothesFor(p, { night, toy, now, glad }) {
  const m = new THREE.MeshStandardMaterial({
    map: p.map,
    roughness: toy ? 0.38 : 0.85,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });
  if (night) {
    m.emissive.set('#fff');
    m.emissiveMap = p.map;
    m.emissiveIntensity = 0.34; // lamps that light the people from the road
  }
  const change = (shader) => {
    Object.assign(shader.uniforms, { now, glad, size: { value: p.head.scale * 32767 } });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 place1, way1; attribute vec3 way0; attribute float dye;
        attribute vec4 beat; attribute vec3 cloth; // beat: its own time, how fast, how high, how tall
        uniform float now, glad, size; varying vec3 vCloth; float swing;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `swing = 0.5 - 0.5 * cos((now * beat.y + beat.x) * 6.2832);
        vec3 objectNormal = normalize(mix(way0, way1.xyz, swing));`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = mix(position, place1.xyz, swing) * size * beat.w;
        transformed.y += beat.z * swing * swing * (0.35 + 0.65 * glad);
        transformed.x += sin(now * 0.9 + beat.x * 40.0) * 0.012 * transformed.y;
        vCloth = mix(vec3(1.0), cloth, dye);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec3 vCloth;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vCloth;');
    if (night)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vCloth;',
      );
  };
  m.onBeforeCompile = change;
  m.customProgramCacheKey = () => `person${night}`;
  // the shadow has to move the same way
  const shade = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: p.map,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });
  shade.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { now, glad, size: { value: p.head.scale * 32767 } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n attribute vec4 place1, beat; uniform float now, glad, size;')
      .replace(
        '#include <begin_vertex>',
        `float swing = 0.5 - 0.5 * cos((now * beat.y + beat.x) * 6.2832);
        vec3 transformed = mix(position, place1.xyz, swing) * size * beat.w; transformed.y += beat.z * swing * swing * (0.35 + 0.65 * glad);`,
      );
  };
  shade.customProgramCacheKey = () => 'person-shade';
  return { m, shade };
}

/** A geometry for `many` people who make the same move. far: with few triangles. */
export function bodies(p, move, many, far) {
  const g = new THREE.InstancedBufferGeometry(),
    [a, b] = MOVES[move].poses;
  g.setAttribute('position', new THREE.BufferAttribute(p.place(a), 4, true));
  g.setAttribute('place1', new THREE.BufferAttribute(p.place(b), 4, true));
  g.setAttribute('way0', new THREE.BufferAttribute(p.way(a), 4, true));
  g.setAttribute('way1', new THREE.BufferAttribute(p.way(b), 4, true));
  g.setAttribute('normal', new THREE.BufferAttribute(p.way(a), 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2, true));
  g.setAttribute('dye', new THREE.BufferAttribute(p.dye, 1, true));
  g.setIndex(new THREE.BufferAttribute(far ? p.far : p.near, 1));
  g.setAttribute('beat', new THREE.InstancedBufferAttribute(new Float32Array(many * 4), 4));
  g.setAttribute('cloth', new THREE.InstancedBufferAttribute(new Float32Array(many * 3), 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.5);
  return g;
}
