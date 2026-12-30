// Your own best lap as a car of light that drives with you. You drive through it.
import * as THREE from 'three';
import { CARS } from '../../../shared/cars.js';
import { clamp, lerp, turn } from '../../../shared/maths.js';
import { ghostOf, kindOf } from '../app/records.js';
import { CarModel } from '../cars/model.js';

const EVERY = 0.1; // seconds between two points, see timing.js
const VERT = /* glsl */ `
  varying vec3 n, v;
  void main() {
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p;
  }`;
const FRAG = /* glsl */ `
  varying vec3 n, v; uniform vec3 color; uniform float power;
  void main() {
    float edge = pow(1.0 - abs(dot(normalize(n), normalize(v))), 1.8);
    gl_FragColor = vec4(color, (0.1 + edge * 0.75) * power);
  }`;

export class Ghost {
  /** scene: the loaded file of the car. */
  constructor(world, arena, car, scene) {
    Object.assign(this, { world, arena, car });
    this.spec = CARS[car];
    const bright = world.look.night ? 0.9 : 1.15;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { color: { value: new THREE.Color(0.55, 0.86, 1).multiplyScalar(bright) }, power: { value: 0 } },
      transparent: true,
      depthWrite: false,
    });
    this.model = new CarModel(car, scene, { paint: '#ffffff', simple: true, plate: '' });
    this.model.traverse((m) => {
      if (!m.isMesh) return;
      m.material = this.material;
      m.castShadow = m.receiveShadow = false;
    });
    this.model.visible = false;
    world.addCar(this.model);
    if (world.mirror) world.mirror.hide.push(this.model);
    this.turn = 0;
    this.begin(1);
  }
  begin(lap) {
    this.lap = lap;
    this.data = ghostOf(this.arena, this.car, kindOf(lap));
  }
  /** now: seconds into the lap. me: pose of your car. */
  update(dt, now, me) {
    const { data, model, material, spec } = this,
      k = now / EVERY,
      i = Math.floor(k),
      last = data ? data.path.length / 5 - 1 : 0;
    if (!data || now < 0 || i >= last) {
      model.visible = false;
      return;
    }
    const a = i * 5,
      b = a + 5,
      f = k - i,
      d = data.path;
    const yaw = d[a + 3] + turn(d[a + 3], d[b + 3]) * f;
    const x = lerp(d[a], d[b], f),
      y = lerp(d[a + 1], d[b + 1], f),
      z = lerp(d[a + 2], d[b + 2], f),
      far = Math.hypot(x - me.x, z - me.z);
    this.turn += (Math.hypot(d[b] - d[a], d[b + 2] - d[a + 2]) / EVERY / spec.radius) * dt;
    model.position.set(x, y - spec.tall, z);
    model.rotation.y = yaw;
    model.pose({ steer: d[a + 4], turn: [this.turn, this.turn, this.turn, this.turn], drop: [0, 0, 0, 0] });
    // not in the way when you are inside it, and gone when far away
    material.uniforms.power.value = clamp((far - 2.5) / 6, 0, 1) * clamp((420 - far) / 120, 0, 1);
    model.visible = material.uniforms.power.value > 0.01;
  }
  dispose() {
    this.model.removeFromParent();
    this.model.dispose();
    this.material.dispose();
  }
}
