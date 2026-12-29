// Things in the street: lanterns on wires, cables from house to house, drink machines, posts, bins.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { many } from '../many.js';
import { drinks, lantern } from './pictures.js';

const UP = new THREE.Vector3(0, 1, 0);
/** Points of a wire that hangs between two places. */
const hang = (a, b, low, n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      p = a.clone().lerp(b, t);
    p.y -= low * 4 * t * (1 - t);
    return p;
  });

export function streetThings(world) {
  const { track, rand } = world,
    out = track.edge + 6.3,
    wires = [],
    lanterns = [],
    machines = [],
    glass = [],
    posts = [],
    bins = [];
  const spot = (s, lat, up = 0) => {
    const p = track.place(s, lat);
    return new THREE.Vector3(p.x, up, p.z);
  };
  // rows of lanterns over the road, one group after the other
  for (let s = 230; s < track.length - 60; s += 150 + rand() * 170)
    for (let k = 0; k < 4; k++) {
      const at = s + k * 9,
        line = hang(spot(at, out, 9.4), spot(at + 3, -out, 9.4), 1.1);
      wires.push(line);
      const curve = new THREE.CatmullRomCurve3(line),
        n = 11;
      for (let i = 1; i < n; i++) {
        const p = curve.getPointAt(i / n);
        p.y -= 0.42;
        lanterns.push({ matrix: new THREE.Matrix4().makeRotationY(rand() * 6.28).setPosition(p) });
      }
      world.beams.glow(spot(at + 1.5, 3.5, 7.8), [0.36, 0.11, 0.05], 3);
      world.beams.glow(spot(at + 1.5, -3.5, 7.8), [0.36, 0.11, 0.05], 3);
    }
  // cables, higher up and never quite straight
  for (let s = 20; s < track.length; s += 24 + rand() * 40) {
    const a = 10 + rand() * 8;
    wires.push(hang(spot(s, out, a), spot(s + rand() * 24 - 12, -out, a + rand() * 5 - 2), 0.8 + rand() * 1.4));
  }
  for (const side of [1, -1]) {
    const turn = (s) => new THREE.Quaternion().setFromAxisAngle(UP, track.at(s).yaw + (side > 0 ? Math.PI : 0));
    const put = (list, s, lat, up = 0) =>
      list.push({ matrix: new THREE.Matrix4().compose(spot(s, side * lat, up), turn(s), new THREE.Vector3(1, 1, 1)) });
    for (let s = 14; s < track.length; s += 26 + rand() * 50) {
      const pair = rand() < 0.6 ? 2 : 1;
      for (let k = 0; k < pair; k++) {
        put(machines, s + k * 1.25, track.edge + 5.75);
        put(glass, s + k * 1.25, track.edge + 5.75);
      }
      world.beams.glow(spot(s + 0.6, side * (track.edge + 5), 1.3), [0.32, 0.42, 0.5], 1.1);
      if (rand() < 0.7) put(bins, s - 1.6, track.edge + 5.6);
    }
    for (let s = 4; s < track.length; s += 4) put(posts, s, track.edge + 1.7);
  }
  const std = (o) => new THREE.MeshStandardMaterial(o),
    add = (g, m) => {
      const mesh = new THREE.Mesh(g, m);
      world.add(mesh);
      world.unseen.push(mesh);
      world.onFree(() => g.dispose());
    };
  const black = std({ color: '#0b0c0f', roughness: 0.7 });
  // wires in pieces of twenty, so that far ones are skipped
  for (let i = 0; i < wires.length; i += 8)
    add(
      mergeGeometries(
        wires.slice(i, i + 8).map((w) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(w), 14, 0.022, 3)),
      ),
      black,
    );
  world.onFree(() => black.dispose());
  const paper = new THREE.LatheGeometry(
    [
      [0.1, -0.36],
      [0.2, -0.33],
      [0.3, -0.18],
      [0.33, 0],
      [0.3, 0.18],
      [0.2, 0.33],
      [0.1, 0.36],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    12,
  );
  many(
    world,
    paper,
    new THREE.MeshBasicMaterial({ map: lantern(world), color: new THREE.Color(3.4, 2.6, 2.2) }),
    lanterns,
  );
  many(
    world,
    new THREE.BoxGeometry(0.8, 1.9, 1.1).translate(0, 0.95, 0),
    std({ color: '#c8ccd2', roughness: 0.35 }),
    machines,
  );
  many(
    world,
    new THREE.PlaneGeometry(1, 1.78).rotateY(Math.PI / 2).translate(0.405, 0.96, 0),
    new THREE.MeshBasicMaterial({ map: drinks(world), color: new THREE.Color(1.5, 1.6, 1.75) }),
    glass,
  );
  many(
    world,
    mergeGeometries([
      new THREE.CylinderGeometry(0.05, 0.05, 0.9, 7).translate(0, 0.45, 0),
      new THREE.SphereGeometry(0.075, 8, 6).translate(0, 0.92, 0),
    ]),
    std({ color: '#3b3e45', roughness: 0.35, metalness: 0.7 }),
    posts,
    { small: true },
  );
  many(
    world,
    new THREE.CylinderGeometry(0.26, 0.22, 0.85, 10).translate(0, 0.43, 0),
    std({ color: '#27433a', roughness: 0.5 }),
    bins,
    { small: true },
  );
}
