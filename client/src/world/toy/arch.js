// The start arch of a toy race: wooden posts or plastic pillars, a painted board, bunting and five start lamps.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { skin } from './skin.js';

function board(text, { back, front, edge }) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = back;
  g.fillRect(0, 0, 2048, 256);
  for (let i = 0; i < 64; i++)
    for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 2 ? front : edge;
      g.fillRect(i * 32, j * 24, 32, 24);
      g.fillRect(i * 32, 208 + j * 24, 32, 24);
    }
  g.fillStyle = front;
  g.font = 'italic 800 142px "Saira Variable", "Arial Narrow", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text.toUpperCase(), 1024, 134, 1900);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Little flags on a string that hangs between two points. */
function bunting(half, y, colors) {
  const n = 18,
    pos = [],
    col = [];
  for (let i = 0; i < n; i++) {
    const at = (u) => [(u * 2 - 1) * half, y - Math.sin(u * Math.PI) * 1.7],
      a = at((i + 0.08) / n),
      b = at((i + 0.92) / n),
      c = new THREE.Color(colors[i % colors.length]);
    pos.push(a[0], a[1], 0, b[0], b[1], 0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 1.35, 0.12 * (i % 2 ? 1 : -1));
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }),
  );
}

/** look.gantry: { back, front, edge, wood: true, post: colour, flags: [colours] }. */
export function makeArch(world) {
  const { track, look } = world,
    style = look.gantry,
    p = track.at(0),
    half = track.edge + 1.7,
    group = new THREE.Group(),
    top = 8.6;
  group.position.set(p.x, track.height(0, 0), p.z);
  group.rotation.y = p.yaw;
  const post = () =>
    style.wood
      ? skin({ map: 'timber', size: 5, by: 'sides', roughness: 0.8, tint: style.post })
      : new THREE.MeshStandardMaterial({ color: new THREE.Color(...style.post), roughness: 0.3 });
  const parts = [];
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(
      new RoundedBoxGeometry(1.5, top + 2.4, 1.5, 3, 0.14).translate(side * half, top / 2 - 0.4, 0),
      post(),
    );
    const foot = new THREE.Mesh(
      new RoundedBoxGeometry(2.6, 0.7, 4.2, 3, 0.14).translate(side * half, -p.y + 0.35, 0),
      post(),
    );
    if (p.y < 3) parts.push(foot);
    parts.push(m);
  }
  const map = board(track.arena.name, style),
    face = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.55,
      emissive: '#fff',
      emissiveMap: map,
      emissiveIntensity: style.glow ?? 0.06,
    });
  const plank = new THREE.Mesh(new RoundedBoxGeometry(half * 2 + 3, 2.5, 0.8, 3, 0.12).translate(0, top, 0), post());
  const front = new THREE.Mesh(
      new THREE.PlaneGeometry(half * 2 + 2.4, 2.1).rotateY(Math.PI).translate(0, top, -0.42),
      face,
    ),
    rear = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 + 2.4, 2.1).translate(0, top, 0.42), face);
  const flags = bunting(half, top - 1.3, style.flags ?? ['#e23b2e', '#f6b21b', '#2f7fd6', '#f4f1e6', '#3aa556']);
  flags.position.z = 0.6;
  parts.push(plank, front, rear, flags);
  const lampBox = new THREE.Mesh(
    new RoundedBoxGeometry(5.4, 1.1, 0.6, 3, 0.16).translate(0, top - 1.95, -0.4),
    new THREE.MeshStandardMaterial({ color: '#15161a', roughness: 0.5 }),
  );
  parts.push(lampBox);
  const lamps = Array.from({ length: 5 }, (_, i) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 18, 12).scale(1, 1, 0.5).translate((2 - i) * 1.02, top - 1.95, -0.72),
      new THREE.MeshStandardMaterial({ color: '#1a0605', roughness: 0.25, emissive: '#000' }),
    );
    group.add(m);
    return m.material;
  });
  for (const m of parts) {
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  group.name = 'arch';
  world.add(group);
  world.startLamps = (n, go = false) =>
    lamps.forEach((m, i) => m.emissive.setRGB(...(go ? [0.2, 7, 0.7] : i < n ? [9, 0.25, 0.1] : [0, 0, 0])));
  world.onFree(() => {
    group.traverse((o) => (o.geometry?.dispose(), o.material?.dispose?.()));
    map.dispose();
  });
}
