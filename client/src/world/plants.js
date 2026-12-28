// Trees and bushes as pictures that turn to you. Each was photographed from eight sides, so they change as you pass.
import * as THREE from 'three';
import ABOUT from './plants.json';
import { ROOT } from '../app/root.js';
import { airUniforms } from '../render/fog.js';

const TILE = 220; // metres: plants are grouped, so that groups out of sight are skipped
const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const loader = new THREE.TextureLoader(),
  pictures = new Map();
function picture(name) {
  if (!pictures.has(name)) {
    const get = (file, space) => {
      const t = loader.load(`${ROOT}assets/plants/${file}.webp`);
      t.colorSpace = space;
      t.anisotropy = 4;
      return t;
    };
    pictures.set(name, [get(name, THREE.SRGBColorSpace), get(`${name}-n`, THREE.NoColorSpace)]);
  }
  return pictures.get(name);
}
export const plantTextures = () => [...pictures.values()].flat();

const PLACE = /* glsl */ `
  attribute vec4 at, more; uniform float time, sides; uniform vec2 wind;
  varying vec2 u; varying vec4 cells; varying float swap1;
  vec2 cell(float i, float kind) { i = mod(i, sides) + kind * sides; return vec2(mod(i, 4.0), 1.0 - floor(i / 4.0)); }
  vec3 stand(vec3 side, float a) {
    float f = mod((a - more.x) / 6.2831853, 1.0) * sides; cells = vec4(cell(floor(f), more.y), cell(floor(f) + 1.0, more.y)); swap1 = fract(f);
    u = vec2(position.x + 0.5, position.y);
    float sway = sin(time * 1.3 + at.x * 0.13 + at.z * 0.11) * 0.5 + sin(time * 3.1 + at.x * 0.5) * 0.2 + 0.6;
    return at.xyz + side * position.x * at.w + vec3(wind.x, 0.0, wind.y) * sway * position.y * position.y * at.w * 0.012 + vec3(0.0, position.y * at.w, 0.0);
  }`;
const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  ${PLACE}
  varying vec3 sideW, frontW, seen1; varying float tone;
  void main() {
    vec3 to = cameraPosition - at.xyz; float a = atan(to.x, to.z);
    sideW = vec3(cos(a), 0.0, -sin(a)); frontW = vec3(sin(a), 0.0, cos(a)); tone = more.z;
    vec4 w = vec4(stand(sideW, a), 1.0); seen1 = w.xyz - cameraPosition;
    vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const PICK = /* glsl */ `
  varying vec2 u; varying vec4 cells; varying float swap1;
  uniform sampler2D map, shape;
  vec2 in1(vec2 c) { return (c + clamp(u, 0.004, 0.996)) * vec2(0.25, 0.5); }`;
const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  ${PICK}
  varying vec3 sideW, frontW, seen1; varying float tone;
  uniform vec3 sun, sunColor, above, below, tintA, tintB; uniform float white, through;
  void main() {
    float k = smoothstep(0.35, 0.65, swap1);
    vec4 c = mix(texture2D(map, in1(cells.xy)), texture2D(map, in1(cells.zw)), k);
    vec3 n = mix(texture2D(shape, in1(cells.xy)).rgb, texture2D(shape, in1(cells.zw)).rgb, k);
    float a = (c.a - 0.42) / max(fwidth(c.a), 0.0001) + 0.5; if (a < 0.05) discard;
    vec2 q = n.xy * 2.0 - 1.0; vec3 N = normalize(sideW * q.x + vec3(0.0, 1.0, 0.0) * q.y + frontW * sqrt(max(0.05, 1.0 - dot(q, q))));
    float leaf = n.b; vec3 base = c.rgb;
    // leaves take the colour of the season, bark keeps its own
    vec3 grey = vec3(dot(base, vec3(0.3, 0.6, 0.1)));
    base = mix(base, mix(tintA, tintB, tone) * grey * 3.2, leaf * TINT);
    base = mix(base, vec3(0.75, 0.82, 0.92), white * smoothstep(0.3, 0.85, N.y * 0.42 + 0.14 + grey.g * 2.4));
    float face = dot(N, sun), lit = clamp(face * 0.62 + 0.38, 0.0, 1.0), back = pow(max(dot(normalize(seen1), sun), 0.0), 3.0) * leaf * through;
    vec3 col = base * (sunColor * 0.3183 * (lit + back) + mix(below, above, N.y * 0.5 + 0.5));
    gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
    #include <fog_fragment>
  }`;
const SHADE_VERT = `${PLACE} uniform vec3 sun; void main() { float a = atan(sun.x, sun.z); gl_Position = projectionMatrix * viewMatrix * vec4(stand(vec3(cos(a), 0.0, -sin(a)), a), 1.0); }`;
const SHADE_FRAG = `${PICK} void main() { if (texture2D(map, in1(cells.xy)).a < 0.5) discard; gl_FragColor = vec4(1.0); }`;

/** list: [{ x, y, z, tall (metres), turn, kind, tone }]. look: { tint: [a, b], tintShare, white, through }. */
export function makePlants(world, name, list, look = {}) {
  const [map, shape] = picture(name),
    { kinds } = ABOUT[name],
    v3 = (c) => new THREE.Vector3(...c),
    l = world.look.light;
  const shared = {
    map: { value: map },
    sides: { value: 8 / kinds },
    time: world.time,
    wind: { value: new THREE.Vector2(...(world.look.wind ?? [1, 0.4])) },
    sun: { value: world.sky.sun },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    alphaToCoverage: true,
    fog: true,
    defines: { TINT: (look.tintShare ?? 0).toFixed(3) },
    uniforms: {
      ...airUniforms(),
      ...shared,
      shape: { value: shape },
      sunColor: { value: v3(l.color).multiplyScalar(l.power) },
      above: { value: v3(l.above) },
      below: { value: v3(l.below) },
      tintA: { value: v3(look.tint?.[0] ?? [1, 1, 1]) },
      tintB: { value: v3(look.tint?.[1] ?? [1, 1, 1]) },
      white: { value: look.white ?? 0 },
      through: { value: look.through ?? 0.8 },
    },
  });
  const shade = new THREE.ShaderMaterial({
    vertexShader: SHADE_VERT,
    fragmentShader: SHADE_FRAG,
    side: THREE.DoubleSide,
    uniforms: shared,
  });
  const tiles = new Map();
  for (const p of list) {
    const key = `${Math.floor(p.x / TILE)},${Math.floor(p.z / TILE)}`;
    (tiles.get(key) ?? tiles.set(key, []).get(key)).push(p);
  }
  const group = new THREE.Group();
  for (const some of tiles.values()) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute(
      'at',
      new THREE.InstancedBufferAttribute(Float32Array.from(some.flatMap((p) => [p.x, p.y, p.z, p.tall])), 4),
    );
    g.setAttribute(
      'more',
      new THREE.InstancedBufferAttribute(
        Float32Array.from(some.flatMap((p) => [p.turn, (p.kind ?? 0) % kinds, p.tone ?? 0, 0])),
        4,
      ),
    );
    g.instanceCount = some.length;
    const box = new THREE.Box3();
    for (const p of some)
      box.expandByPoint(new THREE.Vector3(p.x, p.y, p.z)).expandByPoint(new THREE.Vector3(p.x, p.y + p.tall, p.z));
    g.boundingBox = box.expandByScalar(8);
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, material);
    m.customDepthMaterial = shade;
    m.castShadow = world.quality.treeShadows && look.shadow !== false;
    group.add(m);
  }
  world.add(group);
  world.onFree(() => {
    for (const m of group.children) m.geometry.dispose();
    material.dispose();
    shade.dispose();
  });
  return group;
}
