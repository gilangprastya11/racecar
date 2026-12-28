// Ground textures: node tools/assets/ground.js
// <name>.webp holds the colour. <name>-n.webp holds the normal in red and green, the roughness in blue.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { texture } from './polyhaven.js';
import { GROUND } from './sources.js';

const OUT = 'client/public/assets/ground',
  SIZE = 1024;
mkdirSync(OUT, { recursive: true });
await Promise.all(
  Object.entries(GROUND).map(async ([name, id]) => {
    const f = await texture(id),
      ao = f.AO ? await sharp(f.AO).resize(SIZE).greyscale().raw().toBuffer() : null;
    const color = await sharp(f.Diffuse).resize(SIZE).removeAlpha().raw().toBuffer();
    if (ao) for (let i = 0; i < ao.length; i++) for (let k = 0; k < 3; k++) color[i * 3 + k] *= 0.45 + (0.55 * ao[i]) / 255;
    await sharp(color, { raw: { width: SIZE, height: SIZE, channels: 3 } }).webp({ quality: 80 }).toFile(`${OUT}/${name}.webp`);
    const n = await sharp(f.nor_gl).resize(SIZE).removeAlpha().raw().toBuffer(),
      r = await sharp(f.Rough).resize(SIZE).greyscale().raw().toBuffer();
    for (let i = 0; i < r.length; i++) n[i * 3 + 2] = r[i];
    await sharp(n, { raw: { width: SIZE, height: SIZE, channels: 3 } }).webp({ quality: 84 }).toFile(`${OUT}/${name}-n.webp`);
  }),
);
