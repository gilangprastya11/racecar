// Writes a car as a small .glb file, with the shade of every corner worked out beforehand.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const CLEAR = new Set(['glass', 'lens', 'redlens', 'visor']);
/** How open every corner is to the sky and the ground, from 0 (hidden) to 1. pieces: [{ mesh, at }] that cast shade. */
export function shade(meshes, casters, rays = 40) {
  const pos = [];
  for (const { mesh, at = [0, 0, 0] } of casters)
    for (const t of mesh.tri) for (const i of t) pos.push(mesh.v[i][0] + at[0], mesh.v[i][1] + at[1], mesh.v[i][2] + at[2]);
  // the ground
  const G = 6;
  pos.push(-G, 0, -G, -G, 0, G, G, 0, G, -G, 0, -G, G, 0, G, G, 0, -G);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)),
    bvh = new MeshBVH(g),
    dirs = Array.from({ length: rays }, (_, i) => {
      const u = (i + 0.5) / rays,
        a = i * 2.399963,
        r = Math.sqrt(u);
      return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)];
    }),
    ray = new THREE.Ray(),
    n = new THREE.Vector3(),
    a = new THREE.Vector3(),
    b = new THREE.Vector3();
  for (const { name, mesh, at = [0, 0, 0] } of meshes) {
    const seen = new Map();
    mesh.ao = mesh.v.map((p) => {
      const key = p.slice(0, 6).map((q) => Math.round(q * 400)).join();
      if (seen.has(key)) return seen.get(key);
      n.set(p[3], p[4], p[5]).normalize();
      a.set(Math.abs(n.x) > 0.8 ? 0 : 1, Math.abs(n.x) > 0.8 ? 1 : 0, 0).cross(n).normalize();
      b.crossVectors(n, a);
      ray.origin.set(p[0] + at[0], p[1] + at[1], p[2] + at[2]).addScaledVector(n, 0.004);
      let open = 0;
      for (const [x, y, z] of dirs) {
        ray.direction.set(0, 0, 0).addScaledVector(a, x).addScaledVector(b, y).addScaledVector(n, z).normalize();
        const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
        open += !hit ? 1 : ray.direction.y < 0 && ray.origin.y + ray.direction.y * hit.distance < 0.01 ? Math.min(1, 0.25 + hit.distance * 0.5) : Math.min(1, hit.distance / 1.6) ** 1.5;
      }
      const v = Math.max(open / dirs.length, name === 'trim' ? 0.85 : 0);
      seen.set(key, v);
      return v;
    });
  }
}

/** Fewer triangles where the surface is nearly flat. error: how far it may move, in metres. */
function lighter(mesh, slack) {
  if (mesh.tri.length < 200) return mesh;
  const m = mesh.weld(),
    pos = new Float32Array(m.v.flatMap((p) => p.slice(0, 3))),
    nor = new Float32Array(m.v.flatMap((p) => p.slice(3, 6)));
  const scale = MeshoptSimplifier.getScale(pos, 3),
    w = 0.15 / scale; // a bend in a reflection is worse than a bend in the surface
  const [index] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(m.tri.flat()), pos, 3, nor, 3, [w, w, w], null, 0, slack / scale, ['LockBorder']);
  const tri = [];
  for (let i = 0; i < index.length; i += 3) tri.push([index[i], index[i + 1], index[i + 2]]);
  m.tri = tri;
  return m.tidy();
}

/** nodes: [{ name, at, parts: Map(material → Mesh) }] */
export async function writeCar(file, nodes, rays, error) {
  await MeshoptSimplifier.ready;
  for (const { parts } of nodes) for (const [name, mesh] of parts) if (name !== 'plate') parts.set(name, lighter(mesh, name === 'paint' ? error * 0.3 : error));
  const list = (some) => some.flatMap(({ parts, at }) => [...parts].map(([name, mesh]) => ({ name, mesh, at })));
  const solid = (l) => l.filter((o) => !CLEAR.has(o.name)),
    all = list(nodes);
  // wheels turn, so the shade of the body must not be baked into them
  shade(list(nodes.filter((n) => !n.alone)), solid(all), rays);
  for (const n of nodes) if (n.alone) shade(list([{ ...n, at: [0, 3, 0] }]), solid(list([{ ...n, at: [0, 3, 0] }])), rays);
  const doc = new Document(),
    buffer = doc.createBuffer(),
    scene = doc.createScene(),
    mats = new Map();
  const mat = (name) => mats.get(name) ?? mats.set(name, doc.createMaterial(name)).get(name);
  let count = 0;
  for (const { name, at = [0, 0, 0], parts } of nodes) {
    const m = doc.createMesh(name);
    for (const [k, { v, tri, ao }] of parts) {
      if (!tri.length) continue;
      const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
      const col = new Uint8Array(v.length * 4);
      ao.forEach((q, i) => col.set([Math.round(q * 255), 255, 255, 255], i * 4));
      const prim = doc.createPrimitive();
      if (k === 'plate') prim.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(v.flatMap((p) => p.slice(6, 8)))));
      m.addPrimitive(
        prim
          .setMaterial(mat(k))
          .setAttribute('POSITION', acc('VEC3', new Float32Array(v.flatMap((p) => p.slice(0, 3)))))
          .setAttribute('NORMAL', acc('VEC3', new Float32Array(v.flatMap((p) => p.slice(3, 6)))))
          .setAttribute('COLOR_0', acc('VEC4', col).setNormalized(true))
          .setIndices(acc('SCALAR', new Uint32Array(tri.flat()))),
      );
      count += tri.length;
    }
    scene.addChild(doc.createNode(name).setTranslation(at).setMesh(m));
  }
  await MeshoptEncoder.ready;
  await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 15, quantizeNormal: 10 }));
  await new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).write(file, doc);
  return count;
}
