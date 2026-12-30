// Loose things we make ourselves: cones, marker boards, hay bales, slalom gates, dominoes and toy blocks.
// Each function returns its looks: [[{ geometry, material }, ...], ...]. All stand on the ground in the middle.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hills } from '../../../../shared/maths.js';
import { blockShape, letters } from '../toy/toys.js';

const std = (o) => new THREE.MeshStandardMaterial(o);
function picture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const round = (list, n) =>
  new THREE.LatheGeometry(
    list.map(([a, b]) => new THREE.Vector2(a, b)),
    n,
  );

export const SHAPES = {
  /** Rubber foot, orange cone, two bands that shine back. */
  cone(world) {
    const skin = picture(8, 256, (g) => {
      g.fillStyle = '#ff4a12';
      g.fillRect(0, 0, 8, 256);
      g.fillStyle = '#f7f7f2';
      g.fillRect(0, 62, 8, 46);
      g.fillRect(0, 138, 8, 34);
    });
    const outline = [
        [0.145, 0.045],
        [0.138, 0.07],
        [0.036, 0.71],
        [0.03, 0.735],
        [0.018, 0.74],
        [0.018, 0.69],
      ],
      body = round(outline, 18),
      uv = body.attributes.uv,
      at = body.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setY(i, at.getY(i) / 0.74);
    const foot = new RoundedBoxGeometry(0.42, 0.05, 0.42, 2, 0.02).translate(0, 0.025, 0);
    const lit = world.look.night ? 0.5 : 0.04;
    return [
      [
        {
          geometry: body,
          material: std({
            map: skin,
            roughness: 0.5,
            side: THREE.DoubleSide,
            emissive: '#fff',
            emissiveMap: skin,
            emissiveIntensity: lit,
          }),
        },
        { geometry: foot, material: std({ color: '#17181b', roughness: 0.8 }) },
      ],
    ];
  },
  /** White foam boards with the metres to the corner. */
  marker(world) {
    return [150, 100, 50].map((far, k) => {
      const map = picture(256, 256, (g) => {
        g.fillStyle = '#f5f4ef';
        g.fillRect(0, 0, 256, 256);
        g.fillStyle = '#d5231d';
        g.fillRect(0, 0, 256, 20);
        g.fillRect(0, 236, 256, 20);
        g.fillStyle = '#121317';
        g.font = '800 116px "Saira Variable", "Arial Narrow", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(far), 128, 106);
        for (let i = 0; i <= 2 - k; i++) {
          g.save();
          g.translate(128 + (i - (2 - k) / 2) * 62, 192);
          g.transform(1, 0, -0.35, 1, 0, 0);
          g.fillRect(-15, -26, 30, 52);
          g.restore();
        }
      });
      const board = new RoundedBoxGeometry(1.05, 0.95, 0.09, 2, 0.02).translate(0, 0.775, 0);
      // the number belongs on both faces, the edges are plain
      const n = board.attributes.normal,
        at = board.attributes.position,
        uv = board.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const z = n.getZ(i);
        if (Math.abs(z) > 0.9) uv.setXY(i, 0.5 + (at.getX(i) / 1.05) * Math.sign(z), (at.getY(i) - 0.3) / 0.95);
        else uv.setXY(i, 0.5, 0.14);
      }
      const legs = mergeGeometries(
        [-0.36, 0.36].flatMap((x) => [
          new THREE.BoxGeometry(0.05, 0.5, 0.05).translate(x, 0.25, 0),
          new THREE.BoxGeometry(0.07, 0.04, 0.42).translate(x, 0.02, 0),
        ]),
      );
      return [
        {
          geometry: board,
          material: std({
            map,
            roughness: 0.75,
            emissive: '#fff',
            emissiveMap: map,
            emissiveIntensity: world.look.night ? 0.45 : 0,
          }),
        },
        { geometry: legs, material: std({ color: '#3a3d42', roughness: 0.7 }) },
      ];
    });
  },
  /** Straw pressed into a block, held by two strings. */
  hay() {
    const map = picture(512, 512, (g) => {
      g.fillStyle = '#a8812f';
      g.fillRect(0, 0, 512, 512);
      const tones = ['#e3c163', '#caa044', '#f0d684', '#8a6826', '#b98f3a', '#6d5220', '#dcb655'];
      for (let i = 0; i < 5200; i++) {
        const x = Math.random() * 512,
          y = Math.random() * 512,
          a = (Math.random() - 0.5) * (Math.random() < 0.2 ? 3 : 0.7),
          l = 14 + Math.random() * 46;
        g.strokeStyle = tones[i % 7];
        g.lineWidth = 0.8 + Math.random() * 1.7;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.stroke();
      }
    });
    const g = new RoundedBoxGeometry(1.15, 0.8, 0.8, 7, 0.07).translate(0, 0.4, 0),
      p = g.attributes.position,
      n = g.attributes.normal,
      uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)],
        tight = Math.min(Math.abs(Math.abs(x) - 0.3) / 0.09, 1), // the strings cut in
        d = hills(x * 5 + z * 3, y * 6 - z * 4, 4, 3) * 0.05 - (1 - tight) * 0.035;
      const [a, b, c] = [n.getX(i), n.getY(i), n.getZ(i)];
      p.setXYZ(i, x + a * d, Math.max(0, y + b * d), z + c * d);
      if (Math.abs(a) > 0.7) uv.setXY(i, z * 0.9, y * 0.9);
      else if (Math.abs(b) > 0.7) uv.setXY(i, x * 0.9, z * 0.9);
      else uv.setXY(i, x * 0.9, y * 0.9);
    }
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    g.computeVertexNormals();
    const strings = mergeGeometries(
      [-0.3, 0.3].map((x) => {
        const w = 0.404;
        const path = new THREE.CatmullRomCurve3(
          [
            [0, -w],
            [0.02, w],
            [0.78, w],
            [0.79, -w],
          ].map(([y, z]) => new THREE.Vector3(x, y, z)),
          true,
          'catmullrom',
          0.02,
        );
        return new THREE.TubeGeometry(path, 28, 0.008, 4, true);
      }),
    );
    return [
      [
        { geometry: g, material: std({ map, bumpMap: map, bumpScale: 3, roughness: 0.95 }) },
        { geometry: strings, material: std({ color: '#3f6fae', roughness: 0.7 }) },
      ],
    ];
  },
  /** Two poles with a cloth between them, red or blue. */
  gate() {
    const poles = () =>
      mergeGeometries(
        [-0.34, 0.34].map((x) =>
          round(
            [
              [0.016, 0],
              [0.016, 1.46],
              [0.022, 1.47],
              [0.018, 1.5],
              [0, 1.5],
            ],
            8,
          ).translate(x, 0, 0),
        ),
      );
    return ['#d8231f', '#1c55c4'].map((color) => {
      const cloth = new THREE.PlaneGeometry(0.68, 0.52, 10, 4).translate(0, 1.14, 0),
        p = cloth.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9 + p.getY(i) * 3) * 0.022);
      cloth.computeVertexNormals();
      return [
        { geometry: poles(), material: std({ color, roughness: 0.4 }) },
        { geometry: cloth, material: std({ color, roughness: 0.85, side: THREE.DoubleSide }) },
      ];
    });
  },
  /** Ivory dominoes with black dots. */
  domino() {
    const spots = [
      [],
      [[1, 1]],
      [
        [0, 0],
        [2, 2],
      ],
      [
        [0, 0],
        [1, 1],
        [2, 2],
      ],
      [
        [0, 0],
        [2, 0],
        [0, 2],
        [2, 2],
      ],
      [
        [0, 0],
        [2, 0],
        [1, 1],
        [0, 2],
        [2, 2],
      ],
      [
        [0, 0],
        [2, 0],
        [0, 1],
        [2, 1],
        [0, 2],
        [2, 2],
      ],
    ];
    return [
      [6, 4, '#f3ead6', '#17181c'],
      [5, 2, '#17181c', '#f3ead6'],
      [3, 6, '#c9241c', '#fff4e0'],
      [1, 5, '#f3ead6', '#17181c'],
    ].map(([a, b, back, front]) => {
      const map = picture(128, 256, (g) => {
        g.fillStyle = back;
        g.fillRect(0, 0, 128, 256);
        g.fillStyle = front;
        g.fillRect(16, 126, 96, 4);
        for (const [n, y] of [
          [a, 0],
          [b, 128],
        ])
          for (const [i, j] of spots[n]) {
            g.beginPath();
            g.arc(30 + i * 34, y + 30 + j * 34, 11, 0, 7);
            g.fill();
          }
      });
      const g = new RoundedBoxGeometry(0.8, 1.6, 0.26, 3, 0.07).translate(0, 0.8, 0),
        n = g.attributes.normal,
        at = g.attributes.position,
        uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++)
        Math.abs(n.getZ(i)) > 0.8
          ? uv.setXY(i, 0.5 + (at.getX(i) / 0.8) * Math.sign(n.getZ(i)), at.getY(i) / 1.6)
          : uv.setXY(i, 0.03, 0.03);
      return [{ geometry: g, material: std({ map, roughness: 0.22 }) }];
    });
  },
  block() {
    const map = letters();
    return [0, 1, 2, 3, 4].map((k) => [
      { geometry: blockShape(k * 3 + 1, 1.35), material: std({ map, roughness: 0.55 }) },
    ]);
  },
};
