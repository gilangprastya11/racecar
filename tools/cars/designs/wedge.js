// Vantora GT-S: a wedge from the eighties. Flat planes, flared arches, louvres and a huge wing.
import { diffuser, exhaust, floor, glass, lamp, lip, mirrors, numberPlate, projectors, rearWing, slats } from '../fittings.js';
import { cockpit } from '../cockpit.js';
import { box } from '../parts.js';
import { circle, front, poly, rear, side, top } from '../shapes.js';

export const wedge = {
  id: 'wedge',
  axles: [[1.25, 0.318], [-1.25, 0.345]],
  arch: 0.035,
  wheels: [
    { r: 0.318, width: 0.24, rim: 0.225, style: 'dial', x: 0.85 },
    { r: 0.345, width: 0.36, rim: 0.225, style: 'dial', x: 0.83, dish: 0.07 },
  ],
  bow: [0.22, 0.04],
  soft: 0.3,
  cabinSoft: 0.35,
  tuck: 0,
  bulge: 0.012,
  screenBow: 0.12,
  body: [
    [2.24, 0.78, 0.2, 0.87, 0.29, 0.83, 0.325, 0.33],
    [1.95, 0.85, 0.16, 0.92, 0.37, 0.8, 0.43, 0.45],
    [1.6, 0.86, 0.15, 0.93, 0.44, 0.79, 0.61, 0.605],
    [1.25, 0.86, 0.15, 0.93, 0.48, 0.79, 0.735, 0.715],
    [0.8, 0.86, 0.15, 0.925, 0.49, 0.8, 0.765, 0.77],
    [0.1, 0.88, 0.15, 0.94, 0.5, 0.82, 0.8, 0.81],
    [-0.6, 0.9, 0.15, 0.96, 0.53, 0.84, 0.88, 0.885],
    [-1.25, 0.9, 0.16, 0.97, 0.56, 0.85, 0.94, 0.945],
    [-1.75, 0.88, 0.28, 0.965, 0.6, 0.85, 0.94, 0.95],
    [-2.12, 0.86, 0.36, 0.94, 0.62, 0.84, 0.92, 0.93],
  ],
  cabin: [
    [1.06, 0.68, 0.725, 0.55, 0.735, 0.74],
    [0.64, 0.73, 0.76, 0.55, 0.9, 0.91],
    [0.2, 0.77, 0.8, 0.52, 1.075, 1.085],
    [0.1, 0.77, 0.81, 0.52, 1.092, 1.1],
    [-0.55, 0.76, 0.87, 0.5, 1.09, 1.1],
    [-0.66, 0.75, 0.88, 0.5, 1.075, 1.085],
    [-1.75, 0.64, 0.93, 0.46, 0.955, 0.96],
  ],
  muscle: [[1.25, 0.5, 0.42, 0.34, 0.052], [-1.25, 0.54, 0.5, 0.36, 0.055]],
  dress(kit) {
    kit.drop('body', top(poly([[-1, 1.0], [0.66, 0.92], [0.72, 0.2], [0.7, -0.58], [-1, -0.6]], 0.04)));
    glass(kit, front(poly([[-1, 0.752], [0.655, 0.75], [0.505, 1.055], [-1, 1.065]], 0.015)));
    glass(kit, side(poly([[0.8, 0.795], [0.16, 1.055], [-0.44, 1.065], [-0.6, 0.905]], 0.012)));
    // black louvres down the back
    kit.drop('cabin', top(poly([[-1, -0.7], [0.42, -0.72], [0.38, -1.66], [-1, -1.66]], 0.01)));
    kit.put('black', box(0.9, 0.02, 1.02, 0.005, [0, 0.945, -1.2], [0.11, 0, 0]), { mirror: false });
    for (let i = 0; i < 7; i++) slats(kit, [{ w: 0.86 - i * 0.012, h: 0.012, l: 0.15, at: [0, 1.085 - i * 0.0185, -0.78 - i * 0.14], turn: [-0.12, 0, 0] }]);
    // nose: thin bumper intake, square lamps, covers of the pop-up lamps
    kit.recess('body', front(poly([[-1, 0.2], [0.5, 0.2], [0.5, 0.268], [-1, 0.268]], 0.008)), [0, 0, -0.12], { floor: 'grille' });
    lamp(kit, front, poly([[0.55, 0.2], [0.83, 0.205], [0.83, 0.272], [0.55, 0.268]], 0.006), {
      lights: [
        { path: [[0.585, 0.236], [0.68, 0.236]], wide: 0.042, material: 'lamp' },
        { path: [[0.745, 0.238], [0.795, 0.239]], wide: 0.04, material: 'amber' },
      ],
    });
    kit.gap('body', top(poly([[0.34, 1.66], [0.72, 1.62], [0.71, 1.38], [0.34, 1.42]], 0.01)));
    kit.gap('body', top(poly([[-1, 1.98], [0.29, 1.96], [0.29, 1.2], [-1, 1.2]], 0.02)));
    // doors, side intakes with slats
    kit.gap('body', side(poly([[0.84, 0.68], [0.8, 0.2], [-0.42, 0.2], [-0.62, 0.86], [-0.6, 0.95], [0.86, 0.95]], 0.02)));
    kit.recess('body', side(poly([[0.62, 0.52], [-0.72, 0.6], [-0.78, 0.42], [0.42, 0.43]], 0.01)), [-0.07, 0, 0], { floor: 'black' });
    for (let i = 0; i < 3; i++) kit.put('paint', box(0.03, 0.013, 1.12 - i * 0.12, 0.004, [0.925, 0.468 + i * 0.036, -0.16 - i * 0.05], [0.055 - i * 0.012, 0, 0]));
    kit.recess('cabin', side(poly([[-0.68, 1.02], [-0.62, 0.925], [-1.2, 0.955], [-1.1, 0.98]], 0.01)), [-0.06, 0, 0], { floor: 'grille' });
    // tail: wide grille with round lamps behind bars
    kit.recess('body', rear(poly([[-1, 0.84], [0.84, 0.84], [0.86, 0.63], [-1, 0.63]], 0.012)), [0, 0, 0.04], { floor: 'housing' });
    for (const x of [0.52, 0.7]) kit.put('tail', box(0.125, 0.125, 0.016, 0.03, [x, 0.735, -2.075]));
    kit.put('amber', box(0.05, 0.12, 0.014, 0.01, [0.81, 0.735, -2.06], [0, 0.1, 0]));
    for (let i = 0; i < 4; i++) slats(kit, [{ w: 1.7, h: 0.012, l: 0.03, at: [0, 0.66 + i * 0.05, -2.105] }]);
    kit.recess('body', rear(poly([[-1, 0.56], [0.7, 0.56], [0.76, 0.4], [-1, 0.4]], 0.02)), [0, 0, 0.06]);
    exhaust(kit, [[0.2, 0.47, -2.17], [0.31, 0.47, -2.17]], { r: 0.042 });
    numberPlate(kit, 0.735, -2.125);
    diffuser(kit, { z: -2.06, wide: 0.78, low: 0.15, high: 0.36, fins: 2, material: 'trim' });
    lip(kit, [[0, 2.27], [0.5, 2.21], [0.86, 2.03], [0.9, 1.72]], { y: 0.135, inner: 0.4, material: 'trim' });
    lip(kit, [[0.95, 0.86], [0.96, 0.2], [0.965, -0.4], [0.97, -0.85]], { y: 0.125, inner: 0.12, material: 'trim' });
    // the wing
    rearWing(kit, {
      wide: 0.96, y: 1.27, z: -1.93, chord: 0.36, tilt: 0.1, thick: 0.13, sweep: 0.12, dip: -0.02, ends: 0.1, material: 'paint',
      post: { x: 0.6, thick: 0.03, shape: [[1.62, 0.92], [1.9, 0.92], [2.06, 1.25], [1.86, 1.25]] },
    });
    mirrors(kit, { at: [0.8, 0.8, 0.66], out: 0.13, size: [0.17, 0.11, 0.09], rise: 0.07, material: 'trim' });
    floor(kit, { front: 2.18, rear: -1.75, wide: 0.88, y: 0.15 });
    cockpit(kit, { z: -0.02, y: 0.17, wide: 0.7, dash: 0.63, low: 0.06 });
    void circle;
    void projectors;
  },
};
