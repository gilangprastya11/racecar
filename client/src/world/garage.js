// The room where you choose a car: dark, with long lamps above and a floor that shines.
import * as THREE from 'three';
import { CARS } from '../../../shared/cars.js';
import { ease } from '../../../shared/maths.js';
import { CarModel, loadCar } from '../cars/model.js';
import { setAir } from '../render/fog.js';
import { Mirror } from '../render/mirror.js';

export class Garage {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.quality = quality;
    this.scene = new THREE.Scene();
    this.look = { grade: { exposure: 1, saturation: 1.08, contrast: 0.32, glowPower: 0.14, vignette: 0.5 } };
    this.sky = { sun: new THREE.Vector3(0.2, 1, 0.3).normalize() };
    this.unseen = [];
    this.mirror = new Mirror(quality.mirror);
    this.turn = 0.62;
    this.drag = 0;
    this.time = 0;
    this.cars = new Map();
    this.shift = { x: 0, y: 0, far: 7.2 };
    this.eye = null;
    setAir(this.scene, { color: new THREE.Color(0.012, 0.013, 0.017), density: 0.0001, sun: this.sky.sun });
    this._room();
    this._floor();
    const lamp = new THREE.SpotLight('#fff4e4', 160, 16, 0.75, 0.9, 1.6);
    lamp.position.set(1.8, 6.2, 2.4);
    lamp.castShadow = true;
    lamp.shadow.mapSize.setScalar(1024);
    lamp.shadow.radius = 5;
    lamp.shadow.bias = -0.0005;
    lamp.shadow.normalBias = 0.03;
    this.scene.add(lamp, lamp.target);
    this.lamp = lamp;
    // large soft lamps that only the paint sees, as in a photo studio
    const studio = new THREE.Group(),
      soft = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 2.15, 2.3), side: THREE.DoubleSide });
    for (const [x, z, w, turn] of [
      [-9, 1, 11, Math.PI / 2],
      [9, -1, 11, -Math.PI / 2],
      [0, 12, 9, Math.PI],
    ]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.5), soft);
      m.position.set(x, 2.9, z);
      m.rotation.y = turn;
      studio.add(m);
    }
    this.scene.add(studio);
    const make = new THREE.PMREMGenerator(renderer);
    this.env = make.fromScene(this.scene, 0.02, 0.1, 100, { position: new THREE.Vector3(0, 1, 0) });
    make.dispose();
    studio.removeFromParent();
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 1.15;
  }
  _room() {
    const lamp = (color, power) =>
        new THREE.MeshBasicMaterial({ color: new THREE.Color(...color).multiplyScalar(power) }),
      white = lamp([1, 0.97, 0.92], 5.5),
      warm = lamp([1, 0.55, 0.16], 3.2);
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(34, 9, 30).translate(0, 4.48, 0),
      new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.85, side: THREE.BackSide }),
    );
    this.scene.add(wall);
    // panels on the walls
    const rib = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.22, 9, 0.5),
      new THREE.MeshStandardMaterial({ color: '#111215', roughness: 0.6 }),
      26,
    );
    for (let i = 0; i < 26; i++)
      rib.setMatrixAt(
        i,
        new THREE.Matrix4().setPosition(
          i < 14 ? -16 + i * 2.46 : i < 20 ? -16.8 : 16.8,
          4.5,
          i < 14 ? -14.8 : -13 + ((i - 14) % 6) * 4.6,
        ),
      );
    this.scene.add(rib);
    for (const x of [-3.1, 0, 3.1]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 10.5), white);
      m.position.set(x, 4.9, 0);
      this.mirror.hide.push(m);
      this.scene.add(m);
    }
    for (const [x, h] of [
      [-11.1, 3.4],
      [-8.65, 4.6],
      [-6.2, 5.8],
      [6.1, 5.8],
      [8.55, 4.6],
      [11, 3.4],
    ]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.09), warm);
      m.position.set(x, h / 2 + 0.3, -14.4);
      this.scene.add(m);
    }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 22), warm);
    strip.position.set(16.3, 0.35, -2);
    const other = strip.clone();
    other.position.x = -16.3;
    this.scene.add(strip, other);
  }
  _floor() {
    const m = new THREE.MeshStandardMaterial({ color: '#17181c', roughness: 0.5, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { mirror: { value: this.mirror.texture }, view: { value: this.mirror.view } });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vAt; uniform sampler2D mirror; uniform vec2 view;
          float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }`,
        )
        .replace(
          '#include <color_fragment>',
          `float worn = n1(vAt.xz * 0.7) * 0.5 + n1(vAt.xz * 2.7) * 0.3 + n1(vAt.xz * 11.0) * 0.2; diffuseColor.rgb *= 0.75 + 0.5 * worn;
          vec2 seam = abs(fract(vAt.xz / 5.0) - 0.5) * 5.0; diffuseColor.rgb *= smoothstep(0.004, 0.012, min(seam.x, seam.y));`,
        )
        .replace(
          '#include <aomap_fragment>',
          `vec2 at = gl_FragCoord.xy / view; at.x = 1.0 - at.x; float rough = 0.35 + 0.65 * worn; vec3 seen = vec3(0.0);
          for (int i = 0; i < 12; i++) { float k = (float(i) + fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 1.5) / 12.0; seen += textureLod(mirror, clamp(at + vec2((fract(float(i) * 0.618 + 0.3) - 0.5) * 0.012, -k * 0.05) * rough, 0.002, 0.998), 0.6 + rough * 2.4).rgb; }
          float facing = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0); reflectedLight.indirectSpecular = seen / 12.0 * (0.06 + 0.94 * pow(1.0 - facing, 3.2)) * (1.15 - 0.5 * worn);`,
        );
    };
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 30).rotateX(-Math.PI / 2), m);
    this.floor.receiveShadow = true;
    this.mirror.hide.push(this.floor);
    this.scene.add(this.floor);
  }
  /** Rolls a car in. */
  async show(id, paint, plate = '') {
    const key = `${id}|${plate}`;
    this.wanted = key;
    const file = await loadCar(id, this.quality.id === 'low');
    if (this.wanted !== key) return;
    const color = CARS[id].paints[paint] ?? CARS[id].paints[0];
    if (this.key === key) {
      this.goal = new THREE.Color(color);
      return;
    }
    this.car?.removeFromParent();
    this.car?.dispose();
    this.key = key;
    this.car = new CarModel(id, file, { paint: color, plate, simple: this.quality.simplePaint });
    this.goal = new THREE.Color(color);
    this.car.pose({ steer: 0.2 });
    this.scene.add(this.car);
    this.enter = 0;
  }
  /** Where the free part of the screen is: x, y from -1 to 1. */
  frameFor({ x = 0, y = 0, far = 7.2, tall = 0.44 }) {
    this.shift = { x, y, far, tall }; // tall: how high the car stands on a phone held upright
  }
  spin(dx) {
    this.turn -= dx * 0.008;
    this.drag = 1.5;
  }
  update(dt, camera) {
    this.time += dt;
    this.drag = Math.max(0, this.drag - dt);
    if (!this.drag) this.turn += dt * 0.09;
    if (this.car) {
      this.enter = Math.min(1, (this.enter ?? 0) + dt * 1.8);
      const k = 1 - (1 - this.enter) ** 3;
      this.car.position.z = (1 - k) * -1.6;
      this.car.materials.paint.color.lerp(this.goal, Math.min(1, dt * 7));
      this.car.lights(true, 0);
    }
    const tall = camera.aspect < 0.9,
      s = tall ? { x: 0, y: this.shift.tall } : this.shift,
      far = tall ? 7.2 * Math.max(1, 0.93 / camera.aspect) : this.shift.far;
    this.eye ??= { ...s, far };
    for (const [k, v] of [
      ['x', s.x],
      ['y', s.y],
      ['far', far],
    ])
      this.eye[k] = ease(this.eye[k], v, 4, dt);
    const e = this.eye,
      a = this.turn,
      reach = Math.tan((camera.fov * Math.PI) / 360) * e.far;
    camera.fov = 38;
    const side = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)),
      pos = new THREE.Vector3(Math.sin(a) * e.far, 1.75 * (e.far / 7.2) ** 0.8, Math.cos(a) * e.far),
      goal = new THREE.Vector3(0, 0.56, 0);
    const move = side.multiplyScalar(-e.x * reach * camera.aspect).add(new THREE.Vector3(0, -e.y * reach, 0));
    goal.add(move);
    pos.add(move.setY(move.y * 0.55));
    pos.y = Math.max(0.5, pos.y);
    camera.position.copy(pos);
    camera.lookAt(goal);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  dispose() {
    this.mirror.dispose();
    this.env.dispose();
  }
}
