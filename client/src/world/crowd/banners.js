// Tall flags in threes beside the road, in the colours of the arena, bent by the wind.
import * as THREE from 'three';
import { wrap } from '../../../../shared/maths.js';

const HIGH = 4.6,
  WIDE = 0.95;
/** A flag shaped like a feather: straight at its pole, round at the top. */
function feather() {
  const g = new THREE.PlaneGeometry(1, 1, 5, 12).translate(0.5, 0.5, 0),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      round = y > 0.72 ? Math.sqrt(Math.max(0, 1 - ((y - 0.72) / 0.28) ** 2)) : 0.82 + 0.18 * (y / 0.72);
    p.setXYZ(i, x * WIDE * round, 0.7 + y * (HIGH - 0.7), 0);
  }
  return g;
}
const MOVE = `
  float high1 = position.y / ${HIGH.toFixed(1)}, own1 = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z;
  float gust = sin(time * 1.3 + own1) * 0.5 + 0.7;
  transformed.x += high1 * high1 * 0.55 * gust; transformed.y -= high1 * high1 * 0.12 * gust;
  transformed.z += sin(position.x * 5.0 - time * 8.0 + position.y * 1.4 + own1) * 0.075 * position.x * flutter;`;

/** colors: [cloth, letters]. every: metres between groups. */
export function featherFlags(world, colors, { every = 210 } = {}) {
  const { track, land, quality } = world,
    list = [],
    step = quality.id === 'low' ? every * 1.6 : every;
  let side = 1;
  for (let s = 95; s < track.length - 80; s += step) {
    side = -side;
    if (track.deck(s)) continue;
    for (let i = 0; i < 3; i++) {
      const at = wrap(s + i * 3.4, track.length),
        p = track.place(at, side * (track.edge + 1.5)),
        y = land.height(p.x, p.z);
      if (
        Math.abs(track.locate(p.x, p.z).lat) < track.edge + 1 ||
        Math.abs(y - track.height(at, side * track.edge)) > 1.4
      )
        continue;
      if (world.kept.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < k.r + 1)) continue;
      world.kept.push({ kind: 'flag', s: at, x: p.x, z: p.z, r: 2.2 });
      // the cloth points along the road, so that both ways see it a little from the side
      list.push(
        new THREE.Matrix4().makeRotationY(track.at(at).yaw - Math.PI / 2 - side * 0.75).setPosition(p.x, y - 0.1, p.z),
      );
    }
  }
  if (!list.length) return;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = colors[0];
  g.fillRect(0, 0, 128, 512);
  g.fillStyle = colors[1];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) g.fillRect(i * 22, 440 + j * 22, 22, 22);
  g.translate(66, 262);
  g.rotate(-Math.PI / 2);
  g.font = 'italic 800 84px "Saira Variable", "Arial Narrow", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('APEX FIVE', 0, 4, 320);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const cloth = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8 }),
    pole = new THREE.MeshStandardMaterial({ color: '#d9dce0', roughness: 0.4, metalness: 0.6 });
  if (world.look.night)
    Object.assign(cloth, { emissive: new THREE.Color('#ffffff'), emissiveMap: map, emissiveIntensity: 0.22 });
  for (const [m, flutter] of [
    [cloth, '1.0'],
    [pole, '0.0'],
  ]) {
    m.onBeforeCompile = (s) => {
      s.uniforms.time = world.time;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float time;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${MOVE.replace('flutter', flutter)}`);
      // the letters can be read from both sides
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `vec3 print1 = vec3(1.0);
          #ifdef USE_MAP
            print1 = texture2D(map, gl_FrontFacing ? vMapUv : vec2(1.0 - vMapUv.x, vMapUv.y)).rgb;
          #endif
          diffuseColor.rgb *= print1;`,
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= print1;');
    };
    m.customProgramCacheKey = () => `feather${flutter}`;
  }
  const stick = new THREE.CylinderGeometry(0.018, 0.035, HIGH + 0.05, 6, 8, true).translate(0, HIGH / 2, 0);
  for (const [shape, m] of [
    [feather(), cloth],
    [stick, pole],
  ]) {
    const mesh = new THREE.InstancedMesh(shape, m, list.length);
    list.forEach((o, i) => mesh.setMatrixAt(i, o));
    mesh.computeBoundingSphere();
    mesh.castShadow = m === cloth && quality.id !== 'low';
    mesh.receiveShadow = true;
    world.add(mesh);
    world.unseen.push(mesh);
    world.onFree(() => (shape.dispose(), m.dispose(), mesh.dispose()));
  }
  world.onFree(() => map.dispose());
}
