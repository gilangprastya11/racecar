// The line on the road that shows where to drive and when to brake: blue is fine, yellow is quick, red means brake now.
import * as THREE from 'three';
import { racingLine, speeds } from '../../../shared/bots.js';

const WIDE = 0.8, // half of its width in metres
  STEP = 2; // metres between two points

export class DrivingLine {
  /** car: your CarBody. how: 'full', 'brake' (only where you must slow down) or 'off'. */
  constructor(world, car, how) {
    this.world = world;
    this.car = car;
    const { track } = car,
      { lat } = racingLine(track),
      safe = (this.safe = speeds(car, track, 0.95)),
      n = Math.floor(track.length / STEP),
      pos = [],
      data = [],
      index = [];
    for (let k = 0; k <= n; k++) {
      const s = (k / n) * track.length,
        i = Math.round(s / track.step) % track.count;
      for (const side of [1, -1]) {
        const p = track.place(s, lat[i] * 0.7 + side * WIDE); // most people do not go to the very edge
        pos.push(p.x, p.y + 0.05, p.z);
        data.push(s, side, safe[i]);
      }
      if (k < n) index.push(2 * k, 2 * k + 2, 2 * k + 1, 2 * k + 1, 2 * k + 2, 2 * k + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('point', new THREE.Float32BufferAttribute(data, 3)); // way, side, highest speed
    g.setIndex(index);
    this.look = {
      at: { value: 0 },
      speed: { value: 0 },
      whole: { value: 1 },
      lap: { value: track.length },
      power: { value: world.look.night ? 1.3 : 1.5 },
    };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.look,
        vertexShader: /* glsl */ `
          attribute vec3 point; varying vec3 vPoint;
          void main() { vPoint = point; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float at, speed, whole, lap, power; varying vec3 vPoint;
          void main() {
            float ahead = mod(vPoint.x - at, lap), far = 60.0 + speed * 2.4;
            float shown = smoothstep(3.0, 7.0, ahead) * smoothstep(far, far * 0.6, ahead);
            // arrows that point forward, 3 metres apart
            float x = fract((vPoint.x + abs(vPoint.y) * 0.9) / 3.0), soft = fwidth(vPoint.x) / 3.0 + 0.02;
            float arrow = mix(smoothstep(0.0, soft, x) * smoothstep(0.62 + soft, 0.62, x), 0.55, clamp(soft * 2.0 - 0.5, 0.0, 1.0));
            float edge = smoothstep(1.0, 0.94, abs(vPoint.y));
            // a dark rim, so that it shows on every floor
            float rim = min(smoothstep(0.94, 0.78, abs(vPoint.y)), max(smoothstep(0.02, 0.1, x) * smoothstep(0.62, 0.54, x), clamp(soft * 3.0 - 0.3, 0.0, 1.0)));
            float over = speed - vPoint.z; // metres a second too fast for that point
            vec3 color = mix(vec3(0.05, 0.42, 1.0), vec3(1.0, 0.62, 0.02), smoothstep(-4.0, 0.0, over));
            color = mix(color, vec3(1.0, 0.04, 0.02), smoothstep(0.5, 5.0, over));
            float slow = max(whole * 0.8, smoothstep(-3.0, 1.5, over) * 0.95);
            float a = shown * arrow * edge * slow;
            if (a < 0.01) discard;
            gl_FragColor = vec4(color * power * mix(0.06, 1.0, rim), a);
          }`,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        side: THREE.DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    world.scene.add(this.mesh);
    world.mirror?.hide.push(this.mesh);
    this.set(how);
  }
  set(how) {
    this.on = how !== 'off';
    this.look.whole.value = how === 'full' ? 1 : 0;
    this.mesh.visible = this.on;
  }
  /** Whether the line is red a moment ahead. For the tests, which brake then. */
  get red() {
    const { s, speed, track } = this.car;
    return speed - this.safe[Math.round((s + speed * 0.3) / track.step) % track.count] > 1.5;
  }
  /** racing: false before the start and after the finish. */
  update(racing) {
    this.mesh.visible = this.on && racing;
    this.look.at.value = this.car.s;
    this.look.speed.value = Math.max(0, this.car.speed);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
