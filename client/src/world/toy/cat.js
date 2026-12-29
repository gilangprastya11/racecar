// The cat: a real sitting shape with fur in many thin layers, open eyes and whiskers. It breathes, blinks and watches the cars.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clamp, ease, turn } from '../../../../shared/maths.js';
import { ROOT } from '../../app/root.js';
import { NOISE } from '../ground-textures.js';
import { SCALE } from './things.js';

const NECK = new THREE.Vector3(0.008, 0.183, 0.035), // the head turns round this point
  LOOKS = -0.42, // which way the head of the model points
  EYES = [
    [-0.0268, 0.2192],
    [0.0105, 0.2192],
  ];
/** Moves a point of the skin: breathing, the turning head, ears and the tip of the tail. */
const POSE = /* glsl */ `
  uniform vec4 pose; uniform vec3 neck; uniform float time; // pose: turn of the head, nod, ears, tail
  vec3 posed(vec3 p, inout vec3 n) {
    float chest = smoothstep(0.0, 0.07, p.y) * smoothstep(0.2, 0.14, p.y); p += n * chest * 0.0016 * sin(time * 2.1);
    float tail = smoothstep(0.028, 0.012, p.y) * smoothstep(-0.02, 0.06, p.x) * smoothstep(0.02, -0.06, p.z); p.y += tail * 0.006 * max(0.0, sin(pose.w + p.z * 30.0));
    float ear = smoothstep(0.255, 0.283, p.y) * step(0.0, p.x); p.z -= ear * pose.z * 0.012; p.x += ear * pose.z * 0.006;
    float w = smoothstep(0.165, 0.207, p.y + (p.z - neck.z) * 0.18); float a = pose.x * w, b = pose.y * w;
    p -= neck; mat2 r1 = mat2(cos(b), sin(b), -sin(b), cos(b)), r2 = mat2(cos(a), -sin(a), sin(a), cos(a));
    p.yz = r1 * p.yz; n.yz = r1 * n.yz; p.xz = r2 * p.xz; n.xz = r2 * n.xz;
    return p + neck;
  }`;
/** Ginger with darker bands, white at the throat, the muzzle and the paws. skin1: place on the body before it moves. */
const COAT = /* glsl */ `
  vec3 coat(vec3 p) {
    float w1 = hills(p.xy * 38.0 + p.z * 19.0), w2 = hills(p.zy * 26.0 + 7.0);
    float along = p.y * 74.0 - p.z * 46.0 + (w1 - 0.47) * 9.0, body = sin(along) * 0.5 + 0.5;
    float head = smoothstep(0.185, 0.205, p.y);
    float marks = sin((p.x - 0.008 + (p.z - 0.05) * 0.45) * 290.0 + (w2 - 0.47) * 5.0) * 0.5 + 0.5; marks *= smoothstep(0.222, 0.24, p.y);
    float cheeks = sin(p.y * 330.0 + (w1 - 0.47) * 6.0) * 0.5 + 0.5; cheeks *= smoothstep(0.07, 0.03, p.z);
    float band = mix(smoothstep(0.5, 0.86, body), max(smoothstep(0.52, 0.8, marks), smoothstep(0.6, 0.9, cheeks) * 0.8), head);
    vec3 c = mix(vec3(0.72, 0.33, 0.1), vec3(0.36, 0.115, 0.022), band * 0.9);
    c = mix(c, vec3(0.86, 0.55, 0.26), smoothstep(0.45, 0.62, w2) * 0.35);
    vec3 cream = vec3(0.92, 0.85, 0.74); float edge = (w1 - 0.47) * 0.03;
    float throat = smoothstep(0.034, 0.02, abs(p.x - 0.006 + edge)) * smoothstep(0.03, 0.048, p.z) * smoothstep(0.195, 0.18, p.y) * smoothstep(0.05, 0.085, p.y);
    float muzzle = smoothstep(0.03, 0.018, distance(p, vec3(-0.0145, 0.192, 0.089)) + edge * 0.5);
    float paws = smoothstep(0.052, 0.036, p.y + edge) * smoothstep(0.035, 0.055, p.z);
    c = mix(c, cream, clamp(throat + muzzle + paws, 0.0, 1.0));
    float in1 = smoothstep(0.248, 0.262, p.y) * smoothstep(0.052, 0.06, p.z); c = mix(c, vec3(0.8, 0.42, 0.33), in1 * 0.6);
    return c;
  }`;

function furMaterial(own, layers, long) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78, side: THREE.FrontSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${POSE}\nattribute float layer; varying float up2; varying vec3 skin1; varying vec3 nor1;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        'vec3 objectNormal = normalize(vec3(mat3(flat1) * normal)); vec3 body1 = (flat1 * vec4(position, 1.0)).xyz; skin1 = body1; nor1 = objectNormal; vec3 moved1 = posed(body1, objectNormal);',
      )
      .replace('#include <common>', '#include <common>\nuniform mat4 flat1;')
      .replace(
        '#include <begin_vertex>',
        `up2 = layer; float head2 = smoothstep(0.18, 0.21, body1.y);
        // short on the face and the paws, long on the chest and the back
        float len = ${long.toFixed(5)} * mix(1.0, 0.42, head2 * smoothstep(0.03, 0.07, body1.z)) * mix(0.4, 1.0, smoothstep(0.02, 0.06, body1.y)) * mix(1.0, 0.35, smoothstep(0.252, 0.268, body1.y));
        vec3 comb = mix(vec3(0.0, -1.0, -0.35), normalize(body1 - vec3(-0.0145, 0.2, 0.1)), head2);
        comb = comb - objectNormal * dot(comb, objectNormal);
        vec3 transformed = moved1 + (objectNormal * layer + comb * layer * layer * 0.95) * len;`,
      )
      // the shape is already unpacked
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying float up2; varying vec3 skin1; varying vec3 nor1;\n${NOISE}\n${COAT}\nfloat hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }`,
      )
      .replace(
        '#include <color_fragment>',
        `vec3 cells = skin1 * 1150.0; vec3 id = floor(cells); vec3 in2 = fract(cells) - 0.5;
        float r1 = hash13(id), tall = 0.45 + 0.55 * hash13(id + 7.0);
        vec3 off2 = (vec3(hash13(id + 1.0), hash13(id + 2.0), hash13(id + 3.0)) - 0.5) * 0.36;
        if (up2 > 0.01 && (up2 > tall || length(in2 - off2) > mix(0.72, 0.2, up2 / tall))) discard;
        vec3 fur = coat(skin1 + (vec3(r1, hash13(id + 5.0), hash13(id + 6.0)) - 0.5) * 0.004) * (0.78 + 0.44 * r1);
        // lids round the eyes, nose and mouth
        float nose = distance(skin1 * vec3(1.0, 1.25, 1.0), vec3(-0.0165, 0.2462, 0.0975)); fur = mix(fur, vec3(0.5, 0.17, 0.14), smoothstep(0.0068, 0.0048, nose));
        diffuseColor.rgb = fur * mix(0.34, 1.12, pow(up2, 0.7));`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        { vec3 v = normalize(vViewPosition); float rim = pow(1.0 - clamp(dot(v, normal), 0.0, 1.0), 2.5) * up2;
          reflectedLight.directDiffuse += diffuseColor.rgb * rim * rimLight; reflectedLight.directSpecular *= 0.35; }`,
      )
      .replace('#include <common>', '#include <common>\nuniform vec3 rimLight;');
  };
  m.customProgramCacheKey = () => `fur${layers}${long}`;
  return m;
}
const EYE = /* glsl */ `
  varying vec3 p1, n1, seen2; uniform float lid, wide; uniform vec3 light1, sky1, sun1;
  void main() {
    vec3 d = normalize(p1); float r = length(d.xy) / max(d.z, 0.01); if (d.z < 0.0) r = 9.0;
    float a = atan(d.y, d.x); float ray = sin(a * 26.0) * 0.5 + sin(a * 61.0 + 2.0) * 0.5;
    vec3 iris = mix(vec3(0.62, 0.5, 0.05), vec3(0.2, 0.42, 0.07), smoothstep(0.25, 0.85, r)) * (0.85 + 0.22 * ray); iris *= 1.0 - smoothstep(0.78, 1.02, r) * 0.9;
    float slit = length(vec2(d.x / mix(0.1, 0.46, wide), d.y / 0.62)); vec3 c = mix(vec3(0.004), iris, smoothstep(0.86, 1.04, slit));
    c = mix(c, vec3(0.012, 0.008, 0.006), smoothstep(0.95, 1.12, r));
    // the lids close from above and a little from below
    float up = d.y + abs(d.x) * abs(d.x) * 0.35; vec3 v = normalize(seen2), n = normalize(n1);
    vec3 half1 = normalize(v + sun1); float shine = pow(max(dot(n, half1), 0.0), 380.0) * 16.0 + pow(max(dot(n, normalize(v + vec3(0.35, 0.9, 0.2))), 0.0), 120.0) * 0.9;
    vec3 col = c * (light1 * 0.32 + sky1 * 1.15) + shine * light1 * 0.25 + sky1 * 0.12 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
    float shut = smoothstep(lid - 0.04, lid + 0.04, up) + smoothstep(-0.74, -0.82, d.y);
    col = mix(col, vec3(0.5, 0.21, 0.06) * (light1 * 0.18 + sky1 * 0.6) * (0.75 + 0.25 * sin(d.x * 90.0)), clamp(shut, 0.0, 1.0));
    col *= mix(0.35, 1.0, smoothstep(0.0, 0.3, lid - up + 0.05) + shut);
    gl_FragColor = vec4(col, 1.0);
  }`;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** at: [x, y, z]. turn: which way it sits. size: 1 is a grown cat. awake: how much it looks at the cars. */
export async function makeCat(world, { at, turn: face = 0, size = 1 }) {
  const file = await loader.loadAsync(`${ROOT}assets/things/cat.glb`);
  file.scene.updateMatrixWorld(true);
  let body = null;
  file.scene.traverse((o) => o.isMesh && (body = o));
  const group = new THREE.Group(),
    big = SCALE * 1.5 * size,
    low = world.quality.id === 'low',
    most = low ? 9 : world.quality.id === 'high' ? 26 : 18;
  group.position.set(...at);
  group.rotation.y = face;
  group.scale.setScalar(big);
  group.userData.moves = true;
  group.name = 'cat';
  const light = world.look.light,
    own = {
      flat1: { value: body.matrixWorld.clone() },
      pose: { value: new THREE.Vector4() },
      neck: { value: NECK },
      time: world.time,
      rimLight: { value: new THREE.Vector3(...light.color).multiplyScalar(0.22) },
    };
  const g = new THREE.InstancedBufferGeometry();
  g.index = body.geometry.index;
  for (const k of ['position', 'normal']) g.setAttribute(k, body.geometry.attributes[k]);
  g.setAttribute(
    'layer',
    new THREE.InstancedBufferAttribute(
      Float32Array.from({ length: most }, (_, i) => i / (most - 1)),
      1,
    ),
  );
  g.instanceCount = most;
  const fur = new THREE.Mesh(g, furMaterial(own, most, 0.0125));
  fur.frustumCulled = false;
  fur.receiveShadow = true;
  // a plain body for the shadow, which does not need fur
  const shade = new THREE.Mesh(body.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  shade.applyMatrix4(body.matrixWorld);
  shade.castShadow = true;
  group.add(fur, shade);
  // eyes and whiskers sit on the head
  const head = new THREE.Group(),
    look = new THREE.Vector3(Math.sin(LOOKS), 0, Math.cos(LOOKS)),
    ray = new THREE.Raycaster();
  head.position.copy(NECK);
  const probe = new THREE.Mesh(body.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  probe.applyMatrix4(body.matrixWorld);
  probe.updateMatrixWorld(true);
  const surface = (x, y) => {
    ray.set(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));
    return ray.intersectObject(probe)[0]?.point ?? new THREE.Vector3(x, y, 0.085);
  };
  const seeing = { lid: { value: 0.6 }, wide: { value: 0.4 } };
  const eyes = new THREE.ShaderMaterial({
    vertexShader: `varying vec3 p1, n1, seen2; void main() { p1 = position; n1 = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); seen2 = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: EYE,
    uniforms: {
      ...seeing,
      light1: { value: new THREE.Vector3(...light.color).multiplyScalar(Math.min(light.power, 4)) },
      sky1: { value: new THREE.Vector3(...light.above) },
      sun1: { value: world.sky.sun },
    },
  });
  const round = new THREE.SphereGeometry(1, 28, 20);
  EYES.forEach(([x, y], i) => {
    const e = new THREE.Mesh(round, eyes),
      out = i ? 0.3 : -0.3; // each eye looks a little to its own side
    e.position.copy(surface(x, y)).sub(NECK).addScaledVector(look, -0.0082);
    e.rotation.set(-0.04, LOOKS + out, 0, 'YXZ');
    e.scale.set(0.0132, 0.0122, 0.0124);
    head.add(e);
  });
  const hair = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.4 });
  for (const side of [-1, 1])
    for (let k = 0; k < 6; k++) {
      const from = new THREE.Vector3(side * 0.0125, 0.011 - (k % 3) * 0.0035, 0.061 - (k > 2 ? 0.005 : 0)),
        way = new THREE.Vector3(side * (0.055 + (k % 2) * 0.008), (1 - (k % 3)) * 0.013 - 0.004, -0.012 - k * 0.002),
        mid = from
          .clone()
          .addScaledVector(way, 0.5)
          .add(new THREE.Vector3(0, 0.005, 0.004));
      const line = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, from.clone().add(way)), 10, 0.00028, 4),
          hair,
        ),
        aim = new THREE.Group();
      aim.rotation.y = LOOKS;
      aim.add(line);
      head.add(aim);
    }
  group.add(head);
  world.add(group);
  world.onFree(() => {
    group.traverse((o) => o.geometry?.dispose());
    for (const m of [fur.material, shade.material, eyes, hair, probe.material]) m.dispose();
  });
  live(world, group, { own, head, seeing, fur: g, most, face });
  return group;
}

/** Looks at the car that is close, blinks, moves an ear now and then. */
function live(world, group, { own, head, seeing, fur, most, face }) {
  const p = own.pose.value,
    here = group.position;
  let yaw = 0,
    nod = 0,
    blink = 3,
    ear = 2,
    earing = 0;
  world.watched ??= new THREE.Vector3();
  world.onUpdate((dt, camera) => {
    const { x, y, z } = world.watched,
      far = Math.hypot(x - here.x, z - here.z),
      want = clamp(turn(face + LOOKS, Math.atan2(x - here.x, z - here.z)), -0.95, 0.95),
      down = clamp(Math.atan2(here.y + 11 - y, Math.max(far, 6)), -0.1, 0.42);
    yaw = ease(yaw, far < 190 ? want : 0, 3.2, dt);
    nod = ease(nod, down, 3, dt);
    blink -= dt;
    if (blink < -0.22) blink = 2 + Math.random() * 5;
    ear -= dt;
    if (ear < 0) ear = 2.5 + Math.random() * 6;
    earing = ease(earing, ear < 0.35 ? Math.sin(ear * 40) : 0, 24, dt);
    p.set(yaw, nod, earing, world.time.value * 1.7);
    head.rotation.set(nod, yaw, 0, 'YXZ');
    head.updateMatrixWorld(true);
    seeing.lid.value = blink < 0 ? -0.8 + 1.4 * Math.abs(blink + 0.11) * 9 : 0.62;
    seeing.wide.value = ease(seeing.wide.value, far < 45 ? 0.75 : 0.25, 2, dt);
    const seen = camera.position.distanceTo(here);
    fur.instanceCount = Math.max(6, Math.round(most * clamp(1.25 - seen / 170, 0.25, 1)));
  });
}
