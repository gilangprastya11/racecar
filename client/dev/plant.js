// Photographs one plant from eight sides, for tools/assets/plants.js. Not part of the game.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const q = new URLSearchParams(location.search),
  CELL = 1024; // twice the final size
const renderer = new THREE.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true, antialias: false });
renderer.setSize(CELL * 4, CELL * 2);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // colours pass through as they are
document.body.append(renderer.domElement);
const { scene: model } = await new GLTFLoader().loadAsync(`/cache/${q.get('id')}/${q.get('id')}.gltf`);
model.updateMatrixWorld(true);

// kinds of the same plant stand side by side in one file
const kinds = model.children.filter((c) => {
  let mesh = false;
  c.traverse((o) => (mesh ||= o.isMesh));
  return mesh;
});
const want = Math.min(kinds.length, Number(q.get('kinds') ?? 1)),
  turns = 8 / want;
const mode = { value: 0 },
  centre = { value: new THREE.Vector3() },
  size = { value: new THREE.Vector3(1, 1, 1) };
const paint = (m) => {
  const leaf = m.alphaTest > 0 || m.transparent || /leaf|leaves|twig|needle|foliage|branch/i.test(m.name);
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      map: { value: m.map },
      cut: { value: m.alphaMap ?? m.map },
      mode,
      centre,
      size,
      leaf: { value: leaf ? 1 : 0 },
    },
    vertexShader: `varying vec2 u; varying vec3 n, p; void main() { u = uv; n = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D map, cut; uniform float mode, leaf; uniform vec3 centre, size; varying vec2 u; varying vec3 n, p;
      void main() {
        vec4 c = texture2D(map, u); if (leaf > 0.5 && c.a < 0.4) discard;
        vec3 o = (p - centre) / size; float deep = length(o * vec3(1.0, 0.9, 1.0));
        if (mode < 0.5) { // colour, darker inside the crown
          vec3 col = pow(c.rgb, vec3(1.0 / 2.2)); col *= mix(1.0, mix(0.42, 1.08, smoothstep(0.1, 0.95, deep + o.y * 0.25)), leaf); gl_FragColor = vec4(col, 1.0);
        } else { // the way it looks, softened to the way the crown bulges; blue: is it a leaf
          vec3 k = normalize(n); if (!gl_FrontFacing) k = -k;
          k = normalize(mix(k, normalize(o + vec3(0.0, 0.25, 0.0)), 0.6 * leaf)); vec3 v = (viewMatrix * vec4(k, 0.0)).xyz;
          gl_FragColor = vec4(v.xy * 0.5 + 0.5, leaf, 1.0);
        }
      }`,
  });
};
model.traverse((o) => {
  if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(paint) : paint(o.material);
});
const scene = new THREE.Scene();
scene.add(model);
// pictures of every kind share one scale, so sizes stay right
const boxes = kinds.slice(0, want).map((k) => new THREE.Box3().setFromObject(k, true));
const wide = Math.max(...boxes.map((b) => Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 1.08)),
  tall = Math.max(...boxes.map((b) => b.max.y - b.min.y)) * 1.02,
  frame = Math.max(wide, tall);
renderer.setScissorTest(true);
const draw = (m) => {
  mode.value = m;
  renderer.setClearColor(0, 0);
  renderer.clear();
  for (let i = 0; i < 8; i++) {
    const k = Math.floor(i / turns),
      b = boxes[k],
      c = b.getCenter(new THREE.Vector3()),
      a = ((i % turns) / turns) * Math.PI * 2;
    kinds.forEach((o, j) => (o.visible = j === k));
    centre.value.set(c.x, b.min.y + (b.max.y - b.min.y) * 0.62, c.z);
    size.value.set((b.max.x - b.min.x) / 2, (b.max.y - b.min.y) * 0.42, (b.max.z - b.min.z) / 2);
    const cam = new THREE.OrthographicCamera(-frame / 2, frame / 2, frame, 0, 0.1, frame * 6);
    cam.position.set(c.x + Math.sin(a) * frame * 3, b.min.y, c.z + Math.cos(a) * frame * 3);
    cam.lookAt(c.x, b.min.y, c.z);
    const x = (i % 4) * CELL,
      y = (1 - Math.floor(i / 4)) * CELL;
    renderer.setViewport(x, y, CELL, CELL);
    renderer.setScissor(x, y, CELL, CELL);
    renderer.render(scene, cam);
  }
  return renderer.domElement.toDataURL('image/png');
};
window.result = { color: draw(0), shape: draw(1), frame, kinds: want, all: kinds.length };
document.title = 'ready';
