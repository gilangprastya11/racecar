// Shows one car from several sides on one picture, for tools/cars/photo.js. Not part of the game.
import * as THREE from 'three';
import { CarModel, loadCar } from '../src/cars/model.js';
import { CARS } from '../../shared/cars.js';

const q = new URLSearchParams(location.search),
  id = q.get('car') ?? 'strada',
  low = q.has('low');
const W = 1800,
  H = 1500;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.append(renderer.domElement);

/** A photo studio: grey room, long soft lamps above and at the sides. */
function studio() {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(30, 12, 30),
    new THREE.MeshBasicMaterial({ color: '#4c4f55', side: THREE.BackSide }),
  );
  room.position.y = 5.9;
  s.add(room);
  const lamp = (w, h, x, y, z, k) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  lamp(3, 16, 0, 10, 0, 9);
  lamp(16, 1.4, 12, 5, 0, 7);
  lamp(16, 1.4, -12, 5, 0, 5);
  lamp(10, 1.5, 0, 5, 13, 6);
  lamp(10, 1.2, 0, 5, -13, 6);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: '#1f2023' }));
  floor.rotation.x = -Math.PI / 2;
  s.add(floor);
  return new THREE.PMREMGenerator(renderer).fromScene(s, 0.01).texture;
}
const scene = new THREE.Scene();
scene.background = new THREE.Color('#8b9097');
scene.environment = studio();
const sun = new THREE.DirectionalLight('#fff', 1.4);
sun.position.set(4, 8, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = sun.shadow.camera.bottom = -4;
sun.shadow.camera.right = sun.shadow.camera.top = 4;
sun.shadow.bias = -0.0004;
scene.add(sun);
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.MeshStandardMaterial({ color: '#4a4c50', roughness: 0.6 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const car = new CarModel(id, await loadCar(id, low), {
  paint: q.get('paint') ?? CARS[id].paints[0],
  simple: low,
  plate: q.get('name') ?? 'Mika',
});
car.pose({ steer: 0 });
scene.add(car);
if (q.has('stop')) car.lights(true, 1);

// [x, y, w, h] on the picture, camera, what it looks at, lens
const VIEWS = {
  sheet: [
    [0, 0, 1800, 700, [5.2, 1.9, 5.4], [0, 0.45, 0.1], 27],
    [0, 700, 900, 400, [9, 0.75, 0], [0, 0.5, 0], 29],
    [900, 700, 900, 400, [-4.6, 2, -5.2], [0, 0.5, -0.1], 28],
    [0, 1100, 600, 400, [0, 0.8, 8], [0, 0.55, 0], 24],
    [600, 1100, 600, 400, [0, 1, -8], [0, 0.55, 0], 24],
    [1200, 1100, 600, 400, [0.01, 9, 0], [0, 0, 0], 32],
  ],
  side: [
    [0, 0, 1800, 750, [6, 0.7, -0.2], [0, 0.5, -0.4], 14],
    [0, 750, 1800, 750, [3, 1.2, 1.2], [0.8, 0.45, -0.6], 26],
  ],
  close: [
    [0, 0, 900, 750, [2.2, 0.9, 3.4], [0.5, 0.45, 1.6], 30],
    [900, 0, 900, 750, [-1.8, 1.1, -3.7], [-0.4, 0.55, -1.7], 32],
    [0, 750, 900, 750, [3.2, 0.6, 1.3], [0.8, 0.4, 1.3], 22],
    [900, 750, 900, 750, [2.4, 1.7, 1.3], [0.2, 0.8, 0], 28],
  ],
};
renderer.setScissorTest(true);
for (const [x, y, w, h, from, at, lens] of VIEWS[q.get('view') ?? 'sheet']) {
  const cam = new THREE.PerspectiveCamera(lens * (w / h > 2 ? 0.85 : 1), w / h, 0.05, 100);
  cam.position.set(...from);
  if (from[0] < 0.1 && from[1] > 8) cam.up.set(1, 0, 0);
  cam.lookAt(...at);
  renderer.setViewport(x, H - y - h, w, h);
  renderer.setScissor(x, H - y - h, w, h);
  renderer.render(scene, cam);
}
document.title = 'ready';
