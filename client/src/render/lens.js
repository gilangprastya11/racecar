// Water on the camera lens: standing drops that dry, and big ones that run. Speed pushes them outwards.
import * as THREE from 'three';

const FRAG = /* glsl */ `
  uniform float time, aspect, amount, run; varying vec2 uv0;
  vec3 h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
  float still(vec2 p, float size, float t) {
    vec2 g = p * size, id = floor(g), f = fract(g) - 0.5; vec3 r = h3(id);
    float life = fract(r.z + t * (0.05 + 0.1 * r.x)); vec3 r2 = h3(id + floor(r.z + t * (0.05 + 0.1 * r.x)) * 17.0);
    float w = 0.12 + 0.17 * r2.z * r2.z; f -= (r2.xy - 0.5) * (0.9 - 2.0 * w); f.x += f.y * (r2.z - 0.5) * 0.3; // whole drops stay inside their square
    float clear = mix(0.22, 0.85, smoothstep(0.2, 0.75, length((id + 0.5) / size * vec2(0.8, 1.0)))); // few in the middle, where you look
    float on = step(1.0 - amount * 0.26 * clear, r2.x) * smoothstep(0.0, 0.03, life) * smoothstep(1.0, 0.35, life);
    float q = length(f) / w; return sqrt(max(0.0, 1.0 - q * q)) * on * w * 3.0 / size * 9.0;
  }
  float running(vec2 p, float t) {
    vec2 a = vec2(7.0, 1.6), g = p * a; float col = floor(g.x), n = h3(vec2(col, 3.0)).x;
    g.y += t * (0.25 + n * 0.5) * (1.0 + run) + n * 9.0; vec2 id = floor(g), f = fract(g); vec3 r = h3(id + 5.0);
    if (r.z > amount * 0.3 * smoothstep(0.1, 0.7, abs(p.x))) return 0.0;
    float x = 0.5 + (r.x - 0.5) * 0.5 + sin(f.y * 11.0 + r.y * 6.0) * 0.05;
    vec2 d = (f - vec2(x, 0.18)) / a * 7.0; float head = smoothstep(0.17, 0.03, length(d * vec2(1.0, 0.8)));
    float trail = smoothstep(0.07, 0.0, abs(f.x - x)) * smoothstep(0.16, 0.3, f.y) * smoothstep(0.95, 0.4, f.y);
    float beads = smoothstep(0.42, 0.1, length(vec2((f.x - x) * 5.0, fract(f.y * 13.0) - 0.5))) * smoothstep(0.2, 0.3, f.y) * smoothstep(0.9, 0.5, f.y);
    return max(head, max(trail * 0.12, beads * 0.4));
  }
  float water(vec2 p) { return max(max(still(p, 6.0, time), still(p + 3.7, 11.0, time * 1.3)), max(still(p + 9.1, 21.0, time * 1.7), running(p, time) * 0.75)); }
  void main() {
    vec2 p = (uv0 - 0.5) * vec2(aspect, 1.0); float e = 0.0018, h = water(p);
    vec2 s = h > 0.0 ? vec2(water(p + vec2(e, 0.0)) - h, water(p + vec2(0.0, e)) - h) * 10.0 : vec2(0.0); // steep at the rim, flat in the middle, like a small lens
    gl_FragColor = vec4(clamp(s * 0.5 + 0.5, 0.0, 1.0), 0.0, smoothstep(0.0, 0.12, h));
  }`;

export class Lens {
  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader:
        'varying vec2 uv0; void main() { uv0 = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FRAG,
      uniforms: { time: { value: 0 }, aspect: { value: 1 }, amount: { value: 0 }, run: { value: 0 } },
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      toneMapped: false,
    });
    this.target = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.quad = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
      ),
      this.material,
    );
    this.quad.frustumCulled = false;
    this.eye = new THREE.Camera();
    this.water = 0;
  }
  setSize(w, h) {
    this.target.setSize(w >> 1, h >> 1);
    this.material.uniforms.aspect.value = w / h;
  }
  /** rain: 0 to 1, how much water hits the lens. speed: 0 to 1. */
  render(renderer, dt, rain, speed) {
    this.water += (rain - this.water) * Math.min(1, dt * (rain > this.water ? 1.2 : 0.35));
    const u = this.material.uniforms;
    u.time.value += dt * (0.6 + speed);
    u.amount.value = this.water;
    u.run.value = speed;
    renderer.setRenderTarget(this.target);
    renderer.render(this.quad, this.eye);
  }
  dispose() {
    this.target.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
