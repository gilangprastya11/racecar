// Rocks and street things as light 3D models: node tools/assets/props.js
import { mkdirSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, flatten, join, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { model } from './polyhaven.js';
import { PROPS } from './sources.js';

const OUT = 'client/public/assets/props';
mkdirSync(OUT, { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await Promise.all(
  Object.entries(PROPS).map(async ([name, [id, want]]) => {
    const doc = await io.read(await model(id));
    const count = () => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + p.getIndices().getCount() / 3, 0);
    await doc.transform(dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: want / count(), error: 0.05 }), prune());
    await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 78 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    await io.write(`${OUT}/${name}.glb`, doc);
    console.log(name, count(), 'triangles', Math.round(statSync(`${OUT}/${name}.glb`).size / 1024), 'kB', doc.getRoot().listNodes().filter((n) => n.getMesh()).map((n) => n.getName()).join(' '));
  }),
);
void [flatten, join];
