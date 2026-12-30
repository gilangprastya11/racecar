// Things from a house and a garden for the toy arenas, and loose things beside the road, as light 3D models: node tools/assets/things.js [names]
// They keep their real size in metres. A model with several kinds (such as five ferns) keeps one node for each.
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { model } from './polyhaven.js';
import { LOOSE, THINGS } from './sources.js';

const OUT = 'client/public/assets/',
  only = process.argv[2]?.split(',');
for (const d of ['things', 'loose']) mkdirSync(OUT + d, { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const all = [...Object.entries(THINGS).map(([k, v]) => [`things/${k}`, v]), ...Object.entries(LOOSE).map(([k, v]) => [`loose/${k}`, v])],
  todo = all.filter(([name]) => (only ? only.includes(name.split('/')[1]) : !existsSync(`${OUT}${name}.glb`)));
/** A few at a time: some of the originals are large. */
await Promise.all(Array.from({ length: 5 }, async () => {
  while (todo.length) {
    const [name, [id, want, size = 1024]] = todo.shift(),
      doc = await io.read(await model(id)),
      count = () => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + p.getIndices().getCount() / 3, 0),
      before = count();
    await doc.transform(dedup(), weld());
    if (want < before) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: want / before, error: 0.03 }));
    await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 76 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    const file = `${OUT}${name}.glb`;
    await io.write(file, doc);
    console.log(name, before, '->', count(), Math.round(statSync(file).size / 1024), 'kB', doc.getRoot().listNodes().filter((n) => n.getMesh()).length, 'nodes');
  }
}));
