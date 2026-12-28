// The arch over the start line, with the name of the arena and five start lamps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A square lattice beam between two points. */
function truss(a, b, wide = 0.5) {
  const parts = [],
    way = b.clone().sub(a),
    len = way.length(),
    turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize());
  const rod = (p, q, r) => {
    const d = q.clone().sub(p),
      g = new THREE.CylinderGeometry(r, r, d.length(), 5, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    const m = p.clone().add(q).multiplyScalar(0.5);
    parts.push(g.translate(m.x, m.y, m.z));
  };
  const c = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, z]) => new THREE.Vector3((x * wide) / 2, 0, (z * wide) / 2)),
    n = Math.max(2, Math.round(len / wide / 1.3));
  const at = (k, y) => c[k % 4].clone().setY(y).applyQuaternion(turn).add(a);
  for (let k = 0; k < 4; k++) {
    rod(at(k, 0), at(k, len), 0.035);
    for (let i = 0; i < n; i++) rod(at(k + (i % 2), (i / n) * len), at(k + ((i + 1) % 2), ((i + 1) / n) * len), 0.018);
  }
  return mergeGeometries(parts);
}
function banner(text, back, front, w, h) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = Math.round((2048 * h) / w);
  const g = c.getContext('2d'),
    H = c.height;
  g.fillStyle = back;
  g.fillRect(0, 0, 2048, H);
  // checks at both ends
  const q = H / 4;
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 4; j++)
      if ((i + j) % 2) {
        g.fillStyle = front;
        g.fillRect(i * q, j * q, q, q);
        g.fillRect(2048 - (i + 1) * q, j * q, q, q);
      }
  g.fillStyle = front;
  g.font = `italic 800 ${H * 0.66}px "Saira Variable", "Arial Narrow", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text.toUpperCase(), 1024, H * 0.54, 2048 - q * 15);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function makeGantry(world) {
  const { track, look } = world,
    p = track.at(0),
    half = track.edge + 1.1,
    y = track.height(0, track.edge),
    top = 7.2,
    style = look.gantry ?? {};
  const group = new THREE.Group();
  group.position.set(p.x, y, p.z);
  group.rotation.y = p.yaw;
  const V = (a, b, c) => new THREE.Vector3(a, b, c);
  const steel = new THREE.MeshStandardMaterial({ color: style.steel ?? '#c9ccd0', metalness: 0.85, roughness: 0.38 });
  const frame = new THREE.Mesh(
    mergeGeometries([
      truss(V(-half, -0.6, 0), V(-half, top, 0), 0.6),
      truss(V(half, -0.6, 0), V(half, top, 0), 0.6),
      truss(V(-half - 0.3, top + 0.2, 0), V(half + 0.3, top + 0.2, 0), 0.6),
    ]),
    steel,
  );
  frame.castShadow = true;
  const w = half * 2 - 1.6,
    h = 1.5,
    map = banner(world.track.arena.name, style.back ?? '#101216', style.front ?? '#ffffff', w, h);
  const cloth = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.6,
    emissive: '#fff',
    emissiveMap: map,
    emissiveIntensity: style.glow ?? 0.12,
  });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(0, top + 0.15, -0.36), cloth),
    rear = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, top + 0.15, 0.36), cloth);
  front.castShadow = true;
  // five lamps below the banner; the race switches them
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.86, 0.3).translate(0, top - 1.1, -0.3),
    new THREE.MeshStandardMaterial({ color: '#0c0d10', roughness: 0.6 }),
  );
  const lamps = Array.from({ length: 5 }, (_, i) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.29, 16, 10).scale(1, 1, 0.45).translate((2 - i) * 0.82, top - 1.1, -0.47),
      new THREE.MeshStandardMaterial({ color: '#1a0605', roughness: 0.25, emissive: '#000' }),
    );
    group.add(m);
    return m.material;
  });
  group.add(frame, front, rear, box);
  world.add(group);
  /** n lamps are red; go: all green. */
  world.startLamps = (n, go = false) =>
    lamps.forEach((m, i) => m.emissive.setRGB(...(go ? [0.2, 7, 0.7] : i < n ? [9, 0.25, 0.1] : [0, 0, 0])));
  world.onFree(() => {
    group.traverse((o) => o.geometry?.dispose());
    for (const m of [steel, cloth, box.material, ...lamps, map]) m.dispose();
  });
}
