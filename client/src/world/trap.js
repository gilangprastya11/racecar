// The speed trap: a camera on a post beside the longest straight, and its line across the road.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { trapAt } from '../../../shared/trap.js';

const ACROSS = 14;

/** The stripe follows the road, also where that is not flat. */
function stripe(track, s) {
  const pos = [],
    uv = [],
    index = [];
  for (let i = 0; i <= ACROSS; i++)
    for (const [k, ds] of [-0.45, 0.45].entries()) {
      const lat = (i / ACROSS - 0.5) * 2 * (track.half - 0.15),
        p = track.place(s + ds, lat, 0.012);
      pos.push(p.x, p.y, p.z);
      uv.push(i / ACROSS, k);
      if (i < ACROSS && k === 0) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
function teeth() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  for (let i = 0; i < 26; i++) g.fillRect(i * 20, i % 2 ? 0 : 16, 20, 16);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function makeTrap(world) {
  const { track, look } = world,
    s = trapAt(track),
    side = 1,
    group = new THREE.Group();
  // the line
  const map = teeth(),
    paint = new THREE.MeshStandardMaterial({
      map,
      alphaMap: map,
      transparent: true,
      opacity: 0.8,
      roughness: 0.6,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      side: THREE.DoubleSide,
    });
  const line = new THREE.Mesh(stripe(track, s), paint);
  line.receiveShadow = true;
  // the post, just behind the barrier, with two cameras that look at the cars coming
  const p = track.place(s + 5, side * (track.edge + 0.75)),
    post = mergeGeometries([
      new THREE.CylinderGeometry(0.07, 0.09, 3.3, 12).translate(0, 1.65, 0),
      new THREE.CylinderGeometry(0.17, 0.2, 0.12, 12).translate(0, 0.06, 0),
      new THREE.CylinderGeometry(0.045, 0.045, 0.9, 10).rotateZ(Math.PI / 2).translate(-0.4, 3.2, 0),
    ]),
    boxes = mergeGeometries(
      [-0.15, -0.72].map((x) => new RoundedBoxGeometry(0.42, 0.52, 0.62, 3, 0.06).translate(x, 3.5, 0)),
    ),
    glass = mergeGeometries(
      [-0.15, -0.72].map((x) => new THREE.CircleGeometry(0.13, 20).rotateY(Math.PI).translate(x, 3.58, -0.315)),
    );
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const lamp = std({ color: '#0b0d10', roughness: 0.1, emissive: '#cfe4ff', emissiveIntensity: 0 });
  for (const [g, m] of [
    [post, std({ color: '#3c4046', metalness: 0.6, roughness: 0.45 })],
    [boxes, std({ color: '#f2b705', roughness: 0.42, emissive: '#f2b705', emissiveIntensity: look.night ? 0.25 : 0 })],
    [glass, lamp],
  ]) {
    const m3 = new THREE.Mesh(g, m);
    m3.castShadow = true;
    group.add(m3);
  }
  group.position.set(p.x, p.y, p.z);
  group.rotation.y = p.yaw;
  if (side < 0) group.scale.x = -1;
  world.add(line);
  world.add(group);
  let left = 0;
  world.onUpdate((dt) => {
    if (left <= 0) return;
    left -= dt;
    lamp.emissiveIntensity = left > 0 ? 60 * (left / 0.35) ** 2 : 0;
  });
  return { s, flash: () => (left = 0.35) };
}
