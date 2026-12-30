// Loads the car files and puts a car together: body, turning wheels, lamps.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CARS } from '../../../shared/cars.js';
import { carMaterials } from './materials.js';
import { newWear } from './wear.js';
import { ROOT } from '../app/root.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const files = new Map();

const LOOK = {
  wedge: { caliper: '#c9c9c4', rim: '#c9a24a' },
  strada: { caliper: '#e9c400', rim: '#3a3c41' },
  granturo: { caliper: '#d8a400', rim: '#a9acb1' },
  titan: { caliper: '#2b62d9', rim: '#55585e' },
  volt: { caliper: '#00c2b2', rim: '#23252a' },
};

export function loadCar(id, low = false) {
  const url = `${ROOT}assets/cars/${id}${low ? '-low' : ''}.glb`;
  if (!files.has(url)) {
    const wait = loader.loadAsync(url).then(({ scene }) => {
      scene.traverse((o) => {
        if (!o.isMesh || !o.geometry.attributes.color) return; // equal parts share one geometry
        o.geometry.setAttribute('ao', o.geometry.attributes.color);
        o.geometry.deleteAttribute('color');
      });
      return scene;
    });
    wait.catch(() => files.delete(url)); // try again next time
    files.set(url, wait);
  }
  return files.get(url);
}

const SEE_THROUGH = new Set(['glass', 'lens', 'redlens']);

/** One car on the road. Its origin is on the ground below the centre of mass, the nose looks to +z. */
export class CarModel extends THREE.Group {
  constructor(id, scene, { paint, simple = false, driver, plate } = {}) {
    super();
    this.spec = CARS[id];
    this.materials = carMaterials({
      paint,
      simple,
      driver,
      plate,
      caliper: LOOK[id].caliper,
      wear: (this.wear = newWear()),
    });
    this.materials.rim.color.set(LOOK[id].rim);
    this.body = new THREE.Group(); // leans on its springs
    this.add(this.body);
    this.wheels = [];
    for (const node of scene.children) {
      if (node.name === 'body') this.body.add(this._dress(node.clone()));
    }
    for (const [i, name, side] of [
      [0, 'front', 1],
      [1, 'front', -1],
      [2, 'rear', 1],
      [3, 'rear', -1],
    ]) {
      const spin = this._dress(scene.getObjectByName(`${name}-spin`).clone()),
        still = this._dress(scene.getObjectByName(`${name}-still`).clone());
      const hub = new THREE.Group(),
        flip = new THREE.Group();
      hub.position.copy(spin.position);
      hub.position.x *= side;
      flip.scale.x = side;
      spin.position.set(0, 0, 0);
      still.position.set(0, 0, 0);
      flip.add(spin, still);
      hub.add(flip);
      this.add(hub);
      this.wheels[i] = { hub, spin, rest: hub.position.y, turn: 0 };
    }
    this.brake = 0;
    this.lights(true);
  }
  _dress(node) {
    node.traverse((o) => {
      if (!o.isMesh) return;
      const name = o.material.name;
      o.material = this.materials[name] ?? this.materials.black;
      o.castShadow = !SEE_THROUGH.has(name);
      o.receiveShadow = !SEE_THROUGH.has(name);
      if (SEE_THROUGH.has(name)) o.renderOrder = 5;
    });
    return node;
  }
  paint(color) {
    this.materials.paint.color.set(color);
  }
  /** on: head and tail lamps. brake: 0 to 1. */
  lights(on, brake = 0) {
    this.materials.lamp.emissiveIntensity = on ? 7 : 0.6;
    this.materials.tail.emissiveIntensity = (on ? 1.6 : 0.25) + brake * 7;
  }
  /** steer: angle of the front wheels. turn: how far the wheels have rolled, in radians. drop: how much each spring gives. */
  pose({ steer = 0, turn = [0, 0, 0, 0], drop = [0, 0, 0, 0] }) {
    this.wheels.forEach((w, i) => {
      w.hub.rotation.y = i < 2 ? steer : 0;
      w.spin.rotation.x = turn[i];
      w.hub.position.y = w.rest + drop[i];
    });
  }
  dispose() {
    this.materials.plate.map.dispose();
    for (const m of Object.values(this.materials)) m.dispose();
  }
}
