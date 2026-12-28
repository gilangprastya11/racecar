// Pulls an outline along the edge of the road: rails, walls, blocks and snow banks.
import * as THREE from 'three';

/** outline: [[outwards, up], ...] from the barrier line. uv: x = metres across the outline, y = metres along the road. */
export function sweep(track, outline, side, { from = 0, to = track.count, wobble = null, every = 1 } = {}) {
  const pos = [],
    uv = [],
    index = [],
    w = outline.length,
    across = [0];
  for (let k = 1; k < w; k++)
    across.push(across[k - 1] + Math.hypot(outline[k][0] - outline[k - 1][0], outline[k][1] - outline[k - 1][1]));
  let rows = 0;
  for (let i = from; i <= to; i += every, rows++) {
    const s = i * track.step,
      p = track.at(s),
      y = track.height(s, side * track.edge),
      cos = Math.cos(p.yaw),
      sin = Math.sin(p.yaw);
    outline.forEach(([out, up], k) => {
      const [a, b] = wobble ? wobble(s, k, out, up) : [out, up],
        lat = side * (track.edge + a);
      pos.push(p.x + cos * lat, y + b, p.z - sin * lat);
      uv.push(across[k], s);
    });
  }
  for (let r = 0; r < rows - 1; r++)
    for (let k = 0; k < w - 1; k++) {
      const a = r * w + k,
        b = a + w;
      side > 0 ? index.push(a, b, a + 1, a + 1, b, b + 1) : index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** Both sides in pieces, so that pieces out of sight are skipped. */
export function sweepAll(
  world,
  outline,
  material,
  { sides = [1, -1], where = null, piece = 120, shadow = true, ...more } = {},
) {
  const { track } = world;
  for (const side of sides)
    for (let from = 0; from < track.count; from += piece) {
      const to = Math.min(track.count, from + piece);
      if (where && !where((from + to) * 0.5 * track.step, side)) continue;
      const m = new THREE.Mesh(sweep(track, outline, side, { from, to, ...more }), material);
      m.castShadow = shadow;
      m.receiveShadow = true;
      world.add(m);
      world.onFree(() => m.geometry.dispose());
    }
  world.onFree(() => material.dispose());
}
/** Copies of one shape along the road. put(i, s, side) may return null to leave a gap, or { lat, up, turn, scale }. */
export function alongEdge(world, geometry, material, gap, put, { shadow = true, sides = [1, -1] } = {}) {
  const { track } = world,
    all = [],
    n = Math.floor(track.length / gap);
  for (const side of sides)
    for (let i = 0; i < n; i++) {
      const s = (i / n) * track.length,
        o = put(i, s, side);
      if (!o) continue;
      const p = track.place(o.s ?? s, o.lat ?? side * track.edge, 0);
      p.y =
        track.height(o.s ?? s, Math.sign(o.lat ?? side) * Math.min(Math.abs(o.lat ?? track.edge), track.edge)) +
        (o.up ?? 0);
      if (o.ground) p.y = world.land.height(p.x, p.z) + (o.up ?? 0);
      all.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(p.x, p.y, p.z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.yaw + (o.turn ?? 0), 0)),
          new THREE.Vector3(1, 1, 1).multiplyScalar(o.scale ?? 1),
        ),
      );
    }
  if (!all.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, all.length);
  all.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.computeBoundingSphere();
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  world.add(mesh);
  world.onFree(() => {
    mesh.dispose();
    geometry.dispose();
    material.dispose();
  });
  return mesh;
}
