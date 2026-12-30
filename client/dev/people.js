// Shows every person in every pose, for looking at them. Not part of the game.
import * as THREE from 'three';
import { bodies, clothesFor, MOVES, NAMES, person } from '../src/world/crowd/people.js';

const r = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true });
r.setSize(innerWidth, innerHeight, false);
r.toneMapping = THREE.ACESFilmicToneMapping;
r.shadowMap.enabled = true;
const s = new THREE.Scene();
s.background = new THREE.Color('#8fa3b5');
s.add(new THREE.HemisphereLight('#dfe9ff', '#7a6a55', 2.4));
const sun = new THREE.DirectionalLight('#fff2dd', 3);
sun.position.set(4, 8, 10);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.03;
s.add(sun);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: '#8d9388' }),
);
floor.receiveShadow = true;
s.add(floor);
const now = { value: 0 },
  glad = { value: 1 },
  q = new URLSearchParams(location.search),
  moves = Object.keys(MOVES);
let x = 0;
for (const name of (q.get('who') ?? NAMES.join()).split(',')) {
  const p = await person(name),
    { m, shade } = clothesFor(p, { night: false, toy: false, now, glad });
  moves.forEach((move, k) => {
    for (const far of q.has('far') ? [true] : [false]) {
      const g = bodies(p, move, 2, far),
        mesh = new THREE.InstancedMesh(g, m, 2);
      for (let i = 0; i < 2; i++) {
        mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation((x - 3.5) * 1.05, 0, -k * 1.9 + i * 0));
        g.attributes.beat.setXYZW(i, i ? 9 : Number(q.get('at') ?? 0.5), 0, 0, i ? 0 : 1);
        g.attributes.cloth.setXYZ(
          i,
          ...new THREE.Color(['#d33', '#36c', '#fff', '#fb0', '#2a6', '#e6b', '#fff', '#fff'][x % 8]).toArray(),
        );
      }
      mesh.customDepthMaterial = shade;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      s.add(mesh);
    }
  });
  x++;
}
const cam = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 38), innerWidth / innerHeight, 0.1, 100);
cam.position.set(0, Number(q.get('up') ?? 5.2), Number(q.get('back') ?? 10));
cam.lookAt(0, 0.9, Number(q.get('look') ?? -2.4));
r.render(s, cam);
document.title = 'ready';
