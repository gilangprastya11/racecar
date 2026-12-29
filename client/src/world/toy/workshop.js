// What makes a room a toy workshop at night: hanging lamps, race posters, a neon sign and the dusk outside.
import * as THREE from 'three';
import { solid, things } from './things.js';

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Lamps on a cord with a pool of light below each. list: [{ x, z }]. ceiling: its height. */
export async function hangingLamps(world, list, { ceiling, color = [1, 0.74, 0.42], power = 3.4 }) {
  const low = world.quality.id === 'low',
    y = ceiling - 30;
  await things(
    world,
    'pendant',
    list.map((p) => ({ ...p, y, scale: 1.05 })),
    {
      whole: true,
      change: (m) => {
        m.emissive.set(...color).multiplyScalar(2.4);
        m.emissiveMap = m.map; // the cord stays dark
      },
    },
  );
  // a phone can pay for two real lights, the others are only seen
  for (const p of low ? list.slice(0, 2) : list) {
    const lamp = new THREE.SpotLight(new THREE.Color(...color), power, 125, 0.66, 0.75, 0);
    lamp.position.set(p.x, y + 4, p.z);
    lamp.target.position.set(p.x, 0, p.z);
    world.add(lamp);
    world.add(lamp.target);
  }
  for (const p of list) {
    const bulb = new THREE.Vector3(p.x, y + 3, p.z);
    world.beams.cone(bulb, new THREE.Vector3(0, -1, 0), {
      color: color.map((v) => v * 1.1),
      angle: 0.62,
      reach: 70,
      airOnly: true,
    });
    world.beams.glow(bulb, color, 1.6);
  }
}

const POSTERS = [
  ['TURBO', 'NIGHT', '#14213d', '#fca311'],
  ['POCKET', 'CUP', '#b3201a', '#fff3dc'],
  ['FULL', 'SPEED', '#0b6e6e', '#ffe45c'],
  ['CLUB', 'RACE 7', '#efe6d0', '#c1272d'],
];
/** Printed posters of races that never were. list: [{ at, turn, kind, size }]. */
export function posters(world, list) {
  for (const { at, turn = 0, kind = 0, size = 22 } of list) {
    const [a, b, back, ink] = POSTERS[kind % POSTERS.length];
    const map = canvas(512, 724, (g, w, h) => {
      g.fillStyle = back;
      g.fillRect(0, 0, w, h);
      // rays, a wedge of a car that rushes past, and a chequered band
      g.fillStyle = ink;
      g.globalAlpha = 0.16;
      for (let i = 0; i < 14; i++) {
        g.beginPath();
        g.moveTo(w * 0.5, h * 0.62);
        g.lineTo(w * 0.5 + Math.cos(i * 0.449) * 900, h * 0.62 + Math.sin(i * 0.449) * 900);
        g.lineTo(w * 0.5 + Math.cos(i * 0.449 + 0.2) * 900, h * 0.62 + Math.sin(i * 0.449 + 0.2) * 900);
        g.fill();
      }
      g.globalAlpha = 1;
      g.beginPath();
      g.moveTo(40, h * 0.68);
      g.bezierCurveTo(130, h * 0.6, 190, h * 0.52, 290, h * 0.52);
      g.bezierCurveTo(390, h * 0.52, 430, h * 0.6, 480, h * 0.63);
      g.lineTo(474, h * 0.7);
      g.lineTo(50, h * 0.71);
      g.fill();
      for (const x of [140, 392]) {
        g.fillStyle = back;
        g.beginPath();
        g.arc(x, h * 0.7, 50, 0, 7);
        g.fill();
        g.fillStyle = ink;
        g.beginPath();
        g.arc(x, h * 0.7, 38, 0, 7);
        g.fill();
        g.fillStyle = back;
        g.beginPath();
        g.arc(x, h * 0.7, 17, 0, 7);
        g.fill();
      }
      g.fillStyle = ink;
      for (let i = 0; i < 32; i++) if ((i + (i >> 4)) % 2) g.fillRect((i % 16) * 32, h - 90 + (i >> 4) * 32, 32, 32);
      g.font = 'italic 800 150px "Saira Variable", "Arial Narrow", sans-serif';
      g.textAlign = 'center';
      g.fillText(a, w / 2, 160, w - 50);
      g.fillText(b, w / 2, 300, w - 50);
    });
    solid(world, new THREE.PlaneGeometry(size, size * 1.414), new THREE.MeshStandardMaterial({ map, roughness: 0.6 }), {
      at,
      turn,
      shadow: false,
      name: 'poster',
    });
    world.onFree(() => map.dispose());
  }
}

/** Letters of glass tube that shine on the wall behind them. */
export function neonSign(world, { at, turn = 0, text, color, w = 70 }) {
  const map = canvas(1024, 256, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 1024, 256);
    g.font = 'italic 800 170px "Saira Variable", "Arial Narrow", sans-serif';
    g.textAlign = 'center';
    g.lineJoin = 'round';
    g.strokeStyle = color;
    g.shadowColor = color;
    for (const [wide, blur, alpha] of [
      [16, 60, 0.5],
      [11, 24, 0.9],
    ]) {
      g.lineWidth = wide;
      g.shadowBlur = blur;
      g.globalAlpha = alpha;
      g.strokeText(text, 512, 186, 900);
    }
    g.shadowBlur = 0;
    g.lineWidth = 4;
    g.strokeStyle = '#fff';
    g.strokeText(text, 512, 186, 900);
  });
  const m = new THREE.MeshBasicMaterial({
    map,
    color: new THREE.Color(2.6, 2.6, 2.6),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  solid(world, new THREE.PlaneGeometry(w, w / 4), m, { at, turn, shadow: false, name: 'sign' });
  world.onFree(() => map.dispose());
}

/** Dusk over a town, for viewOutside: a sky that fades and lit windows far away. */
export function duskPicture(rand) {
  return canvas(1024, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    for (const [u, c] of [
      [0, '#0b1230'],
      [0.45, '#27306b'],
      [0.72, '#8a4a78'],
      [0.88, '#e5834e'],
      [1, '#f0a860'],
    ])
      sky.addColorStop(u, c);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    for (let x = -20; x < w;) {
      const wide = 50 + rand() * 90,
        high = 60 + rand() * 150;
      g.fillStyle = '#0c0e1c';
      g.fillRect(x, h - high, wide, high);
      for (let i = 10; i < wide - 12; i += 18)
        for (let j = 14; j < high - 10; j += 24)
          if (rand() < 0.45) {
            g.fillStyle = rand() < 0.75 ? '#ffc873' : '#9fd0ff';
            g.fillRect(x + i, h - high + j, 9, 12);
          }
      x += wide + 3;
    }
  });
}
