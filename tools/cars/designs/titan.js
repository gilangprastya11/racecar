// Ravager W16: a heavy, round hypercar. A bright arc runs round the door, a spine down the roof.
import { diffuser, exhaust, floor, glass, lamp, lip, mirrors, numberPlate } from '../fittings.js';
import { cockpit } from '../cockpit.js';
import { box, plate } from '../parts.js';
import { front, poly, rear, side, stroke, top } from '../shapes.js';

export const titan = {
  id: 'titan',
  axles: [[1.355, 0.355], [-1.355, 0.37]],
  arch: 0.042,
  wheels: [
    { r: 0.355, width: 0.285, rim: 0.272, style: 'blade', x: 0.855 },
    { r: 0.37, width: 0.355, rim: 0.28, style: 'blade', x: 0.84, dish: 0.05 },
  ],
  bow: [0.56, 0.3],
  soft: 1,
  tuck: 0.03,
  bulge: 0.045,
  screenBow: 0.34,
  body: [
    [2.32, 0.6, 0.18, 0.78, 0.42, 0.6, 0.58, 0.62],
    [2.08, 0.84, 0.14, 0.94, 0.5, 0.74, 0.69, 0.68],
    [1.72, 0.9, 0.14, 0.99, 0.56, 0.82, 0.79, 0.735],
    [1.355, 0.91, 0.14, 1.01, 0.61, 0.85, 0.85, 0.79],
    [0.9, 0.9, 0.13, 0.985, 0.61, 0.84, 0.835, 0.84],
    [0.3, 0.9, 0.13, 0.95, 0.6, 0.83, 0.825, 0.865],
    [-0.4, 0.92, 0.13, 0.965, 0.63, 0.84, 0.86, 0.89],
    [-1, 0.93, 0.14, 1.01, 0.68, 0.86, 0.93, 0.93],
    [-1.355, 0.92, 0.16, 1.025, 0.7, 0.86, 0.955, 0.93],
    [-1.9, 0.88, 0.27, 0.99, 0.71, 0.82, 0.925, 0.915],
    [-2.26, 0.8, 0.38, 0.93, 0.71, 0.76, 0.88, 0.9],
  ],
  cabin: [
    [1.0, 0.68, 0.79, 0.46, 0.805, 0.82],
    [0.52, 0.76, 0.83, 0.53, 1.01, 1.045],
    [0.1, 0.79, 0.84, 0.54, 1.145, 1.18],
    [-0.3, 0.79, 0.86, 0.52, 1.175, 1.215],
    [-0.85, 0.74, 0.89, 0.46, 1.11, 1.15],
    [-1.4, 0.6, 0.92, 0.35, 0.995, 1.03],
    [-2.0, 0.4, 0.91, 0.18, 0.92, 0.93],
  ],
  muscle: [[-0.5, 0.45, 0.6, 0.12, -0.05], [-1.4, 0.76, 0.6, 0.18, 0.02], [1.4, 0.74, 0.55, 0.16, 0.014]],
  swell: [[1.7, 0.0, 0.7, 0.13, 0.02]],
  dress(kit) {
    kit.drop('body', top(poly([[-1, 0.9], [0.6, 0.8], [0.7, 0.1], [0.68, -0.55], [-1, -0.6]], 0.08)));
    glass(kit, front(poly([[-1, 0.835], [0.63, 0.825], [0.48, 1.13], [-1, 1.17]], 0.07)));
    glass(kit, side(poly([[0.7, 0.875], [0.1, 1.105], [-0.32, 1.13], [-0.62, 1.05], [-0.7, 0.93], [-0.5, 0.9]], 0.06)));
    // the arc round the door: a scoop with a bright edge
    const arc = [[0.42, 1.24], [-0.4, 1.3], [-0.86, 1.05], [-0.93, 0.7], [-0.74, 0.36], [-0.3, 0.25], [0.55, 0.23]];
    kit.recess('body', side(poly([[-0.7, 0.78], [-0.63, 0.42], [-0.9, 0.36], [-0.96, 0.56], [-0.92, 0.8]], 0.05)), [-0.13, 0, -0.03], { floor: 'grille' });
    for (const shell of ['body', 'cabin']) {
      const line = kit.take(shell, side(stroke(arc, 0.026)), 0.026);
      const up = (p) => [p[0] + p[3] * 0.012, p[1] + p[4] * 0.012, p[2] + p[5] * 0.012, ...p.slice(3)];
      if (line.tri.length) {
        const top2 = line.map(up);
        kit.put('chrome', top2).put('chrome', top2.walls((p) => [p[0] - p[3] * 0.016, p[1] - p[4] * 0.016, p[2] - p[5] * 0.016, ...p.slice(3)]));
      }
    }
    // spine
    kit.put('chrome', plate([[-0.1, 1.165], [0.3, 1.228], [0.85, 1.164], [1.4, 1.044], [2.0, 0.944], [2.0, 0.9], [1.4, 1.0], [0.85, 1.12], [0.3, 1.18]], 0.012, { bevel: 0.004, turn: [0, Math.PI / 2, 0] }), { mirror: false });
    // engine openings on both sides of the spine
    for (let i = 0; i < 3; i++) kit.recess('cabin', top(poly([[0.05, -0.92 - i * 0.24], [0.27 - i * 0.04, -0.95 - i * 0.24], [0.24 - i * 0.04, -1.09 - i * 0.24], [0.05, -1.08 - i * 0.24]], 0.02)), 0.05, { floor: 'grille' });
    // face: a tall oval mouth, wide intakes, four square lights in a row
    kit.recess('body', front(poly([[-1, 0.21], [0.17, 0.21], [0.215, 0.4], [0.16, 0.585], [-1, 0.6]], 0.07)), [0, 0, -0.15], { floor: 'grille' });
    kit.recess('body', front(poly([[0.29, 0.2], [0.78, 0.22], [0.84, 0.42], [0.36, 0.42]], 0.05)), [0, 0, -0.15], { floor: 'grille' });
    lamp(kit, front, poly([[0.4, 0.575], [0.84, 0.645], [0.88, 0.755], [0.42, 0.655]], 0.012), {
      lights: [0, 1, 2, 3].map((i) => ({ solid: poly([[0.445 + i * 0.1, 0.596 + i * 0.019], [0.525 + i * 0.1, 0.612 + i * 0.019], [0.528 + i * 0.1, 0.66 + i * 0.022], [0.448 + i * 0.1, 0.643 + i * 0.022]], 0.008), material: 'lamp', at: 0.03 })),
    });
    kit.gap('body', top(poly([[0.24, 2.0], [0.56, 1.8], [0.68, 1.05], [0.3, 1.2]], 0.05)));
    kit.gap('body', side(poly([[0.86, 0.8], [0.76, 0.24], [-0.3, 0.22], [-0.52, 0.5], [-0.46, 1], [0.8, 1]], 0.07)));
    // tail: one bar of light from side to side
    lamp(kit, rear, poly([[-1, 0.8], [0.82, 0.8], [0.88, 0.755], [0.8, 0.7], [-1, 0.715]], 0.015), { lens: 'redlens', deep: 0.05, lights: [{ path: [[-1, 0.76], [0.8, 0.757]], wide: 0.02, material: 'tail' }] });
    kit.recess('body', rear(poly([[-1, 0.64], [0.8, 0.63], [0.78, 0.42], [-1, 0.4]], 0.05)), [0, 0, 0.1], { floor: 'grille' });
    exhaust(kit, [[0.075, 0.5, -2.26], [0.2, 0.5, -2.25]], { r: 0.055, material: 'chrome' });
    numberPlate(kit, 0.665, -2.285);
    diffuser(kit, { z: -2.16, wide: 0.78, low: 0.13, high: 0.38, fins: 4 });
    lip(kit, [[0, 2.36], [0.4, 2.29], [0.7, 2.08], [0.92, 1.8]], { y: 0.115, inner: 0.45 });
    lip(kit, [[0.96, 0.96], [0.965, 0.3], [0.975, -0.4], [0.98, -0.94]], { y: 0.11, inner: 0.12 });
    // a wide blade that lies on the tail
    kit.put('trim', box(1.5, 0.018, 0.26, 0.008, [0, 0.945, -2.06], [0.1, 0, 0]), { mirror: false });
    mirrors(kit, { at: [0.8, 0.88, 0.62], out: 0.18, material: 'trim' });
    floor(kit, { front: 2.25, rear: -1.8, wide: 0.9 });
    cockpit(kit, { z: 0, y: 0.22, wide: 0.7, dash: 0.71, low: 0.03 });
  },
};
