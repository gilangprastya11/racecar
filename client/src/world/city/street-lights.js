// Street lamps, and frames of light over the road.
import * as THREE from 'three';
import { plainCones } from './plain-cones.js';

/** Street lamps on alternating sides; the road shader paints the light below them. */
export function streetLamps(world, { color }) {
  const { track } = world,
    gap = world.lampGap(),
    n = Math.round(track.length / gap),
    lat = track.edge + 0.9,
    poles = [],
    heads = [];
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1,
      p = track.place((i + 0.5) * gap, side * lat);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(p.x, p.y, p.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.yaw + (side > 0 ? Math.PI : 0), 0)),
      new THREE.Vector3(1, 1, 1),
    );
    poles.push(m);
    world.beams.cone(
      new THREE.Vector3(3.4, 9.2, 0).applyMatrix4(m),
      new THREE.Vector3(0.12, -1, 0).transformDirection(m),
      {
        color: color.map((v) => v * 1.5),
        angle: 1.05,
        reach: 14,
      },
    );
    heads.push(m);
  }
  if (world.quality.id === 'low') plainCones(world, poles, new THREE.Vector3(3.4, 9.2, 0), color);
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 6, 0),
    new THREE.Vector3(0.15, 8.2, 0),
    new THREE.Vector3(1.2, 9.1, 0),
    new THREE.Vector3(3.2, 9.35, 0),
  ]);
  const metal = new THREE.MeshStandardMaterial({ color: '#23262b', metalness: 0.7, roughness: 0.45 }),
    light = new THREE.MeshBasicMaterial({ color: new THREE.Color(...color).multiplyScalar(9) });
  const put = (g, m, all) => {
    const mesh = new THREE.InstancedMesh(g, m, all.length);
    all.forEach((k, i) => mesh.setMatrixAt(i, k));
    mesh.computeBoundingSphere();
    world.add(mesh);
    world.onFree(() => (g.dispose(), m.dispose(), mesh.dispose()));
  };
  put(new THREE.TubeGeometry(path, 14, 0.075, 6), metal, poles);
  put(new THREE.BoxGeometry(1.1, 0.07, 0.3).translate(3.4, 9.28, 0), light, heads);
}

/** Frames of light over a straight. */
export function lightArches(world, from, count, gap, colors) {
  const { track } = world,
    w = track.edge + 0.4,
    h = 8.6,
    r = 0.09;
  const shape = new THREE.CatmullRomCurve3(
    [
      [-w, 0],
      [-w, h - 2],
      [-w + 0.5, h - 0.6],
      [-w + 2, h],
      [w - 2, h],
      [w - 0.5, h - 0.6],
      [w, h - 2],
      [w, 0],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
    false,
    'catmullrom',
    0.12,
  );
  const g = new THREE.TubeGeometry(shape, 60, r, 6),
    m = new THREE.MeshBasicMaterial({ color: '#fff' }),
    mesh = new THREE.InstancedMesh(g, m, count);
  for (let i = 0; i < count; i++) {
    const p = track.at(from + i * gap),
      c = new THREE.Color(...colors[0]).lerp(new THREE.Color(...colors[1]), i / Math.max(1, count - 1));
    mesh.setMatrixAt(
      i,
      new THREE.Matrix4().compose(
        new THREE.Vector3(p.x, p.y, p.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.yaw, 0)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    mesh.setColorAt(i, c);
  }
  mesh.computeBoundingSphere();
  world.add(mesh);
  world.onFree(() => (g.dispose(), m.dispose(), mesh.dispose()));
}
