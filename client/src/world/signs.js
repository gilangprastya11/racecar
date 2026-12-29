// Neon signs with made-up names, and big screens.
import * as THREE from 'three';
import { airUniforms } from '../render/fog.js';

const UPRIGHT = [
  'ラーメン',
  'カラオケ',
  'ホテル',
  'ドリフト',
  'サウナ',
  'スシ',
  'ゲーム',
  '電気街',
  '夜市場',
  '月光',
  'タクシー',
  '居酒屋',
  'HOTEL',
  'SAUNA',
  'BAR',
  'DRIFT',
];
const FLAT = [
  'NOODLE 88',
  'CLUB VOLTA',
  'ORBIT HOTEL',
  'PIXEL ARCADE',
  'APEX TUNING',
  'MOON DINER',
  'NIGHT MARKET',
  'OPEN 24H',
  'LUCKY CRAB',
  'STATIC RADIO',
  'TOKO NEON',
  'HALO GYM',
  'CASSETTE',
  'BLUE COMET',
  'RAIN CAFE',
  'ELECTRIC TEA',
];
const COLORS = ['#ff2d78', '#19e3ff', '#ffb01f', '#8a5bff', '#2dff9b', '#ff4b2b', '#ffffff', '#ff62d4'];

function atlas() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 2048, 1024);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const glow = (draw, color) => {
    g.save();
    g.shadowColor = color;
    g.shadowBlur = 16;
    g.strokeStyle = g.fillStyle = color;
    draw();
    g.shadowBlur = 0;
    g.globalAlpha = 0.55;
    g.strokeStyle = g.fillStyle = '#fff';
    draw(true);
    g.restore();
  };
  UPRIGHT.forEach((word, i) => {
    const x = i * 128,
      color = COLORS[(i * 3) % 8],
      full = i % 3 === 0;
    if (full) {
      g.fillStyle = color;
      g.globalAlpha = 0.55;
      g.fillRect(x + 8, 8, 112, 496);
      g.globalAlpha = 1;
    }
    const letters = [...word],
      size = Math.min(104, 430 / letters.length);
    g.font = `800 ${size}px "Saira Variable", "Yu Gothic UI", "Noto Sans JP", "Hiragino Sans", sans-serif`;
    glow(
      (thin) => {
        if (!full) {
          g.lineWidth = thin ? 2 : 6;
          g.strokeRect(x + 12, 12, 104, 488);
        }
        letters.forEach((l, k) => {
          const y = 256 + (k - (letters.length - 1) / 2) * size * 1.06;
          if (l === 'ー') {
            g.fillRect(x + 61, y - size * 0.36, size * 0.11, size * 0.72);
          } else if (!thin || full) g.fillText(l, x + 64, y);
        });
      },
      full ? '#ffffff' : color,
    );
  });
  FLAT.forEach((word, i) => {
    const x = (i % 4) * 512,
      y = 512 + Math.floor(i / 4) * 128,
      color = COLORS[(i * 5 + 1) % 8];
    g.font = `italic 800 74px "Saira Variable", "Arial Narrow", sans-serif`;
    glow((thin) => {
      if (i % 2) {
        g.lineWidth = thin ? 2 : 5;
        g.strokeRect(x + 12, y + 12, 488, 104);
      }
      thin ? g.fillText(word, x + 256, y + 68, 440) : g.fillText(word, x + 256, y + 68, 440);
    }, color);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 cell; attribute float blink; varying vec4 place; varying float on; varying float kind; varying vec2 raw; uniform float time;
  void main() {
    raw = uv; place = cell; kind = step(1.5, blink);
    float b = fract(blink); on = b > 0.86 ? step(0.25, fract(sin(floor(time * 11.0) * 12.9 + b * 700.0) * 437.5)) * 0.8 + 0.2 : 1.0;
    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform sampler2D map; uniform float time, power; varying vec4 place; varying vec2 raw; varying float on, kind;
  void main() {
    vec2 u = place.xy + vec2(gl_FrontFacing ? raw.x : 1.0 - raw.x, raw.y) * place.zw; // readable from both sides
    vec3 c = texture2D(map, u).rgb;
    if (kind > 0.5) { // a big screen: colours that move, with rows of lamps
      vec2 q = raw; float t = time * 0.35 + place.x * 9.0;
      vec3 a = 0.5 + 0.5 * cos(6.283 * (vec3(0.0, 0.33, 0.67) + q.y * 0.5 + t * 0.2));
      float rings = sin(length((q - vec2(0.5 + 0.2 * sin(t), 0.45)) * vec2(1.8, 1.0)) * 22.0 - t * 7.0);
      float bars = step(q.y, 0.2 + 0.18 * sin(floor(q.x * 22.0) * 1.7 + t * 5.0));
      vec3 s = mix(vec3(0.05, 0.02, 0.12), a, smoothstep(-0.1, 0.5, rings)); s = mix(s, vec3(0.1, 0.9, 1.0), bars * 0.8);
      vec2 dots = abs(fract(q * vec2(96.0, 54.0)) - 0.5); c = s * smoothstep(0.5, 0.25, max(dots.x, dots.y)) * 0.42;
    }
    gl_FragColor = vec4(c * power * on + 0.004, 1.0);
    #include <fog_fragment>
  }`;

/** list: [{ matrix, kind: 'up' | 'flat' | 'screen', pick }]. Seen from both sides. */
export function makeSigns(world, list) {
  const map = atlas(),
    g = new THREE.PlaneGeometry(1, 1),
    n = list.length;
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    fog: true,
    uniforms: { ...airUniforms(), map: { value: map }, time: world.time, power: { value: 3.4 } },
  });
  const mesh = new THREE.InstancedMesh(g, m, n),
    cell = new Float32Array(n * 4),
    blink = new Float32Array(n);
  list.forEach((s, i) => {
    mesh.setMatrixAt(i, s.matrix);
    const k = s.pick % 16;
    cell.set(
      s.kind === 'up' ? [k / 16, 0.5, 1 / 16, 0.5] : [(k % 4) / 4, 0.375 - Math.floor(k / 4) * 0.125, 0.25, 0.125],
      i * 4,
    );
    const at = new THREE.Vector3().setFromMatrixPosition(s.matrix),
      c = new THREE.Color(COLORS[s.kind === 'up' ? (k * 3) % 8 : (k * 5 + 1) % 8]);
    world.beams.glow(
      at,
      [c.r, c.g, c.b].map((v) => v * (s.kind === 'screen' ? 1.3 : 0.7)),
      s.kind === 'screen' ? 3 : 1.6,
    );
    blink[i] = (s.kind === 'screen' ? 2 : 0) + world.rand() * 0.98;
  });
  g.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 4));
  g.setAttribute('blink', new THREE.InstancedBufferAttribute(blink, 1));
  mesh.frustumCulled = false;
  world.add(mesh);
  world.onFree(() => (map.dispose(), g.dispose(), m.dispose(), mesh.dispose()));
}
