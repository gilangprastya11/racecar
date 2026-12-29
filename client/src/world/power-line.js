// Wooden poles with wires along one side of a country road.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { many } from './many.js';

const ARMS = [
  [-1.05, 8.32],
  [-0.4, 8.32],
  [0.4, 8.32],
  [1.05, 8.32],
  [0.75, 7.42],
];
function pole() {
  const cup = ([x, y]) => new THREE.CylinderGeometry(0.045, 0.06, 0.18, 6).translate(x, y - 0.08, 0),
    parts = [
      new THREE.CylinderGeometry(0.12, 0.17, 10, 8).translate(0, 3.9, 0),
      new THREE.BoxGeometry(2.4, 0.14, 0.12).translate(0, 8.15, 0.1),
      new THREE.BoxGeometry(1.7, 0.12, 0.1).translate(0, 7.25, 0.1),
      new THREE.CylinderGeometry(0.26, 0.26, 0.8, 10).translate(-0.42, 6.4, 0),
    ];
  return mergeGeometries([...parts, ...ARMS.map(cup)].map((g) => g.toNonIndexed()));
}
/** from, to: parts of the road in metres. */
export function powerLine(
  world,
  { side = 1, gap = 38, out = 5, from = 0, to = world.track.length, color = '#3f3226' } = {},
) {
  const { track, land } = world,
    places = [];
  for (let s = from; s < to - gap / 2; s += gap) {
    const p = track.place(s, side * (track.edge + out));
    // not where another piece of road is near, and not on a cliff
    if (land.near(p.x, p.z).d < out - 1.5 || land.slope(p.x, p.z) > 1.1) {
      places.push(null);
      continue;
    }
    places.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(p.x, land.height(p.x, p.z) - 0.2, p.z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw),
        new THREE.Vector3(1, 1, 1),
      ),
    );
  }
  many(
    world,
    pole(),
    new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
    places.filter(Boolean).map((matrix) => ({ matrix })),
    { shadow: true },
  );
  const wire = new THREE.LineBasicMaterial({ color: '#15130f', transparent: true, opacity: 0.75 }),
    pos = [];
  for (let i = 1; i < places.length; i++) {
    const [a, b] = [places[i - 1], places[i]];
    if (!a || !b) continue;
    for (const arm of ARMS) {
      const p = new THREE.Vector3(...arm, 0).applyMatrix4(a),
        q = new THREE.Vector3(...arm, 0).applyMatrix4(b);
      for (let k = 0; k < 10; k++)
        for (const t of [k / 10, (k + 1) / 10]) {
          const w = p.clone().lerp(q, t);
          pos.push(w.x, w.y - 0.7 * 4 * t * (1 - t), w.z);
        }
    }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  world.add(new THREE.LineSegments(g, wire));
  world.onFree(() => (g.dispose(), wire.dispose()));
}
