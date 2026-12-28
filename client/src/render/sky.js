// The sky dome, made from a photographed sky, and the light it gives.
import * as THREE from 'three';
import SKIES from '../world/skies.json';
import { ROOT } from '../app/root.js';

const VERT = `varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`;
const FRAG = /* glsl */ `
  uniform sampler2D map; uniform float top, turn, gain, time, aurora, haze, stars;
  uniform vec3 sun, sunColor, tint, horizon, city;
  uniform float disc;
  varying vec3 way;
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(vec3(i, 1.0)), hash(vec3(i + vec2(1, 0), 1.0)), f.x), mix(hash(vec3(i + vec2(0, 1), 1.0)), hash(vec3(i + vec2(1, 1), 1.0)), f.x), f.y); }
  // curtains of light: rays through a few thin layers, folded by noise
  vec3 curtains(vec3 d) {
    if (d.y < 0.03) return vec3(0.0);
    vec3 sum = vec3(0.0);
    float jump = hash(vec3(gl_FragCoord.xy, 1.0));
    for (int i = 0; i < 26; i++) {
      float h = 0.55 + (float(i) + jump) * 0.0237;
      vec2 p = d.xz / (d.y + 0.12) * h * 1.15;
      float fold = p.x * 0.8 + sin(p.y * 1.1 + time * 0.05) * 0.8 + noise(p * 1.4 + time * 0.03) * 1.3;
      float band = pow(1.0 - abs(sin(fold * 1.55)), 14.0);
      float rays = 0.45 + 0.55 * noise(vec2(fold * 13.0 + time * 0.25, p.y * 0.6));
      float t = (float(i) + jump) / 26.0;
      vec3 c = mix(vec3(0.05, 1.0, 0.42), vec3(0.42, 0.16, 0.95), smoothstep(0.25, 1.0, t));
      sum += c * band * rays * (1.0 - t) * smoothstep(0.0, 0.12, t);
    }
    return sum * 0.17 * smoothstep(0.03, 0.3, d.y);
  }
  void main() {
    vec3 d = normalize(way);
    float u = atan(d.z, d.x) * 0.15915494 + 0.5 + turn, v = asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5;
    vec3 c = texture2D(map, vec2(u, clamp((v - 0.48) / 0.52, 0.002, 0.998))).rgb;
    c = c * c * top * gain * tint;
    #ifdef NIGHT
      vec3 cell = floor(d * 210.0), rnd = vec3(hash(cell), hash(cell + 7.0), hash(cell + 13.0));
      float star = smoothstep(0.35, 0.0, length(fract(d * 210.0) - 0.25 - rnd * 0.5)) * step(0.988, rnd.x) * (0.4 + rnd.y);
      c += star * stars * smoothstep(0.02, 0.3, d.y) * mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.85, 0.7), rnd.z);
      if (aurora > 0.0) c += curtains(d) * aurora;
      c += city * exp(-max(d.y, 0.0) * 5.0) * (0.7 + 0.5 * noise(vec2(u * 40.0, d.y * 6.0)));
    #endif
    float s = max(dot(d, sun), 0.0);
    c += sunColor * ((disc > 0.0 ? smoothstep(1.0 - disc, 1.0 - disc * 0.6, s) * 40.0 + pow(s, 900.0) * 3.0 : 0.0) + pow(s, 60.0) * 0.12);
    c = mix(horizon, c, smoothstep(-0.02, haze, d.y));
    gl_FragColor = vec4(c, 1.0);
  }`;

export class Sky {
  constructor(renderer, id, low, look) {
    const about = SKIES[id],
      high = (0.5 - about.sun[1]) * Math.PI,
      from = (about.sun[0] - 0.5) * 2 * Math.PI, // where the sun is in the picture
      to = Math.PI / 2 - look.heading; // where the arena wants it: heading 0 is along +z
    const up = look.sunUp ?? high;
    this.sun = new THREE.Vector3(Math.cos(up) * Math.cos(to), Math.sin(up), Math.cos(up) * Math.sin(to));
    this.map = new THREE.TextureLoader().load(`${ROOT}assets/sky/${id}${low}.webp`);
    this.map.wrapS = THREE.RepeatWrapping;
    this.map.generateMipmaps = false;
    this.map.minFilter = THREE.LinearFilter;
    this.renderer = renderer;
    const color = (c) => new THREE.Color(...(c ?? [0, 0, 0]));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
      defines: look.night ? { NIGHT: 1 } : {},
      uniforms: {
        map: { value: this.map },
        top: { value: about.top },
        turn: { value: (from - to) / (2 * Math.PI) },
        gain: { value: look.gain ?? 1 },
        time: { value: 0 },
        aurora: { value: look.aurora ?? 0 },
        stars: { value: look.stars ?? 0 },
        haze: { value: look.haze ?? 0.06 },
        sun: { value: this.sun },
        sunColor: { value: color(look.sunColor) },
        disc: { value: look.disc ?? 0.00018 },
        tint: { value: color(look.tint ?? [1, 1, 1]) },
        horizon: { value: color(look.horizon) },
        city: { value: color(look.city) },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.ground = color(look.ground);
  }
  ready() {
    return new Promise((ok) => {
      const look = () => (this.map.image?.width ? ok() : setTimeout(look, 20));
      look();
    });
  }
  /** Soft light and reflections from the whole sky, for materials. */
  light() {
    const s = new THREE.Scene(),
      dome = new THREE.Mesh(this.mesh.geometry, this.material),
      floor = new THREE.Mesh(new THREE.CircleGeometry(60, 24), new THREE.MeshBasicMaterial({ color: this.ground }));
    dome.frustumCulled = false;
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.2;
    s.add(dome, floor);
    const make = new THREE.PMREMGenerator(this.renderer),
      disc = this.material.uniforms.disc.value;
    this.material.uniforms.disc.value = 0; // the sun itself is a lamp of its own
    const out = make.fromScene(s, 0, 0.1, 100);
    this.material.uniforms.disc.value = disc;
    make.dispose();
    floor.geometry.dispose();
    floor.material.dispose();
    this.env = out;
    return out.texture;
  }
  dispose() {
    this.map.dispose();
    this.material.dispose();
    this.mesh.geometry.dispose();
    this.env?.dispose();
  }
}
