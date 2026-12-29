// Makes a small sky picture from every HDR sky: node tools/assets/skies.js
// Only the upper half is kept. Bright light is squeezed with a square root, so a .webp can hold values up to top.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { FloatType } from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import sharp from 'sharp';
import { sky } from './polyhaven.js';
import { SKIES } from './sources.js';

const OUT = 'client/public/assets/sky',
  TOPS = { neon: 1.2, alps: 1.2, cliffs: 6, touge: 10, canyon: 10, garden: 10, lounge: 8, circuit: 4 };
mkdirSync(OUT, { recursive: true });
const about = {};
await Promise.all(
  Object.entries(SKIES).map(async ([name, id]) => {
    const file = readFileSync(await sky(id));
    const { data, width: W, height: H } = new HDRLoader().setDataType(FloatType).parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
    const TOP = TOPS[name],
      h = Math.round(H * 0.52),
      out = Buffer.alloc(W * h * 3);
    let sum = 0,
      n = 0,
      best = 0,
      sun = [0, 0];
    const low = [0, 0, 0];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4,
          light = data[i] * 0.21 + data[i + 1] * 0.72 + data[i + 2] * 0.07;
        if (y < H / 2) {
          sum += Math.min(light, TOP);
          n++;
          if (light > best) [best, sun] = [light, [x / W, y / H]];
          if (y > H * 0.46) for (let k = 0; k < 3; k++) low[k] += Math.min(data[i + k], TOP);
        }
        for (let k = 0; k < 3; k++) out[(y * W + x) * 3 + k] = Math.round(255 * Math.sqrt(Math.min(1, data[i + k] / TOP)));
      }
    const total = low.reduce((a, b) => a + b, 0) / 3;
    about[name] = { top: TOP, mean: +(sum / n).toFixed(4), sun: sun.map((v) => +v.toFixed(4)), bright: Math.round(best), horizon: low.map((v) => +(v / total).toFixed(3)) };
    const raw = () => sharp(out, { raw: { width: W, height: h, channels: 3 } });
    await raw().webp({ quality: 90 }).toFile(`${OUT}/${name}.webp`);
    await raw().resize(2048).webp({ quality: 90 }).toFile(`${OUT}/${name}-low.webp`);
  }),
);
writeFileSync('client/src/world/skies.json', JSON.stringify(about, null, 2));
console.log(about);
