// Builds the cars: node tools/cars/make.js [car ...] [--quick]
import { mkdirSync, statSync } from 'node:fs';
import { CARS } from '../../shared/cars.js';
import { Kit } from './build.js';
import { DESIGNS } from './designs/index.js';
import { writeCar } from './glb.js';
import { buildWheel } from './wheel.js';

const args = process.argv.slice(2),
  quick = args.includes('--quick'),
  wanted = args.filter((a) => !a.startsWith('--'));
const OUT = 'client/public/assets/cars';
mkdirSync(OUT, { recursive: true });

function nodes(design, low) {
  const spec = CARS[design.id],
    shift = spec.base * (0.5 - spec.front); // the game measures from the centre of mass
  const kit = new Kit(design, low ? 0.45 : 1);
  kit.low = low;
  design.dress(kit);
  kit.arches();
  const body = kit.finish();
  for (const m of body.values()) for (const p of m.v) p[2] += shift;
  const list = [{ name: 'body', parts: body }];
  design.wheels.forEach((w, i) => {
    const { spin, still } = buildWheel(w, low),
      at = [w.x, w.r, design.axles[i][0] + shift],
      name = i ? 'rear' : 'front';
    list.push({ name: `${name}-spin`, at, parts: spin, alone: true }, { name: `${name}-still`, at, parts: still, alone: true });
  });
  return list;
}

for (const design of Object.values(DESIGNS)) {
  if (wanted.length && !wanted.includes(design.id)) continue;
  for (const low of quick ? [false] : [false, true]) {
    const list = nodes(design, low),
      file = `${OUT}/${design.id}${low ? '-low' : ''}.glb`,
      tris = await writeCar(file, list, quick ? 10 : 40, low ? 0.004 : 0.0004);
    if (args.includes('--parts')) for (const n of list) console.log(' ', n.name, [...n.parts].map(([k, m]) => `${k} ${m.tri.length}`).join(', '));
    console.log(file, `${(tris / 1000).toFixed(1)}k triangles`, `${(statSync(file).size / 1024).toFixed(0)} kB`);
  }
}
