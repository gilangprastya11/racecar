// What you see through the glass: seats, dashboard, steering wheel and a driver with a helmet.
import { ball, box, pipe, ring } from './parts.js';

export function cockpit(kit, { z = 0, y = 0.2, wide = 0.68, dash = 0.62, low = 0 }) {
  const X = 0.37;
  kit.put('inside', box(wide * 2, 0.03, 1.7, 0.01, [0, y - 0.03, z + 0.1]), { mirror: false });
  kit.put('inside', box(0.26, 0.24, 1.35, 0.04, [0, y + 0.11, z + 0.12]), { mirror: false }); // tunnel
  kit.put('inside', box(wide * 2.04, 0.5, 0.06, 0.02, [0, y + 0.28, z - 0.56], [-0.2, 0, 0]), { mirror: false }); // behind the seats
  kit.put('inside', box(wide * 2, 0.17, 0.42, 0.06, [0, dash, z + 0.72], [0.12, 0, 0]), { mirror: false });
  kit.put('inside', box(0.4, 0.09, 0.2, 0.035, [X, dash + 0.095, z + 0.62], [0.2, 0, 0]), { mirror: false });
  kit.put('screen', box(0.28, 0.085, 0.006, 0.002, [X, dash + 0.075, z + 0.505], [0.25, 0, 0]), { mirror: false });
  kit.put('screen', box(0.2, 0.12, 0.006, 0.002, [0, dash + 0.0, z + 0.495], [0.4, 0, 0]), { mirror: false });
  kit.put('inside', box(0.05, 0.34, 1.15, 0.02, [wide - 0.02, y + 0.17, z + 0.1])); // doors
  // seats
  for (const s of [X, -X]) {
    const one = { mirror: false };
    kit.put('seat', box(0.44, 0.13, 0.5, 0.05, [s, y + 0.07, z + 0.08], [-0.12, 0, 0]), one);
    kit.put('seat', box(0.42, 0.62, 0.12, 0.05, [s, y + 0.36, z - 0.3], [-0.32, 0, 0]), one);
    for (const k of [-1, 1]) kit.put('seat', box(0.07, 0.5, 0.17, 0.03, [s + k * 0.2, y + 0.34, z - 0.25], [-0.32, k * 0.3, 0]), one);
    kit.put('seat', box(0.24, 0.17, 0.09, 0.04, [s, y + 0.69 - low, z - 0.41], [-0.25, 0, 0]), one);
  }
  // steering wheel on the left
  const one = { mirror: false },
    W = [X, dash + 0.02, z + 0.4];
  kit.put('seat', ring(0.155, 0.015, W, [0.35, 0, 0]), one);
  kit.put('inside', box(0.28, 0.035, 0.02, 0.008, W, [0.35, 0, 0]), one);
  // driver
  const H = [X, y + 0.72 - low, z - 0.12];
  kit.put('helmet', ball(0.135, H, [0.92, 1.02, 1.1]), one);
  kit.put('visor', ball(0.13, [H[0], H[1] + 0.012, H[2] + 0.034], [0.88, 0.42, 1]), one);
  kit.put('suit', ball(0.2, [X, y + 0.42, z - 0.14], [1.05, 1.2, 0.68]), one);
  for (const s of [-1, 1]) {
    kit.put('suit', pipe([[X + s * 0.19, y + 0.52, z - 0.12], [X + s * 0.25, y + 0.38, z + 0.1], [X + s * 0.145, dash + 0.03, z + 0.37]], 0.048), one);
    kit.put('glove', ball(0.045, [X + s * 0.15, dash + 0.03, z + 0.39]), one);
  }
}
