// Flashes of cameras in the crowd, one or two at a time.
import * as THREE from 'three';

const MANY = 5;
export class Flashes {
  /** heads: [[x, y, z]]. */
  constructor(world, heads) {
    this.heads = heads;
    this.wait = 0.5;
    this.list = Array.from({ length: MANY }, () => ({ left: 0 }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MANY * 3), 3));
    g.setAttribute('power', new THREE.BufferAttribute(new Float32Array(MANY), 1));
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        vertexShader: `attribute float power; varying float v;
          void main() { v = power; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = power > 0.0 ? clamp(900.0 / -p.z, 5.0, 90.0) : 0.0; }`,
        fragmentShader: `varying float v;
          void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = length(p), rays = max(0.0, 1.0 - abs(p.x * p.y) * 30.0) * 0.35;
            float a = (exp(-d * d * 14.0) * 2.4 + rays * (1.0 - d)) * v; if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.92, 0.96, 1.0) * a * 2.2, 1.0); }`,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    this.points.frustumCulled = false;
    this.points.name = 'crowd';
    this.points.userData.moves = true;
    world.add(this.points);
    world.unseen.push(this.points);
    world.onFree(() => (g.dispose(), this.points.material.dispose()));
  }
  /** much: 0 to 1, how close you are. */
  update(dt, much) {
    if (!this.points.visible || !this.heads.length) return;
    const { position, power } = this.points.geometry.attributes;
    this.wait -= dt * (0.15 + much * 2.2);
    const free = this.list.findIndex((f) => f.left <= 0);
    if (this.wait < 0 && free >= 0) {
      this.wait = 0.25 + Math.random() * 0.9;
      this.list[free].left = 0.13;
      const [x, y, z] = this.heads[Math.floor(Math.random() * this.heads.length)];
      position.setXYZ(free, x, y, z);
      position.needsUpdate = true;
    }
    this.list.forEach((f, i) => {
      f.left -= dt;
      power.setX(i, f.left > 0 ? f.left / 0.13 : 0);
    });
    power.needsUpdate = true;
  }
}
