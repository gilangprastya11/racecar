// Downloads files from Poly Haven (CC0) into .cache, once.
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const CACHE = '.cache/polyhaven',
  HEAD = { headers: { 'User-Agent': 'asset-fetch' } };
const lists = new Map();
const list = (id) => {
  if (!lists.has(id)) lists.set(id, fetch(`https://api.polyhaven.com/files/${id}`, HEAD).then((r) => r.json()));
  return lists.get(id);
};
export async function save(url, file) {
  if (existsSync(file)) return file;
  mkdirSync(path.dirname(file), { recursive: true });
  let data = null;
  // a download can stop half way: try again instead of waiting
  for (let k = 0; k < 5 && !data; k++)
    data = await fetch(url, { ...HEAD, signal: AbortSignal.timeout(25000 + k * 20000) })
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
  if (!data) throw new Error(`could not load ${url}`);
  writeFileSync(`${file}.part`, Buffer.from(data));
  renameSync(`${file}.part`, file);
  return file;
}
export const sky = async (id, size = '4k') => save((await list(id)).hdri[size].hdr.url, `${CACHE}/${id}_${size}.hdr`);

/** maps: such as Diffuse, nor_gl, Rough, AO, Displacement. */
export async function texture(id, maps = ['Diffuse', 'nor_gl', 'Rough', 'AO'], size = '1k') {
  const f = await list(id),
    out = {};
  await Promise.all(
    maps.map(async (m) => {
      const key = Object.keys(f).find((k) => k.toLowerCase() === m.toLowerCase()) ?? (m === 'Diffuse' ? Object.keys(f).find((k) => /diff|col/i.test(k)) : null);
      if (!key) return;
      const at = f[key][size].jpg ?? f[key][size].png;
      out[m] = await save(at.url, `${CACHE}/${id}/${path.basename(at.url)}`);
    }),
  );
  return out;
}
/** A model with its pictures. Returns the path of the .gltf file. */
export async function model(id, size = '1k') {
  const g = (await list(id)).gltf[size].gltf,
    dir = `${CACHE}/${id}`;
  const main = await save(g.url, `${dir}/${id}.gltf`);
  await Promise.all(Object.entries(g.include ?? {}).map(([rel, f]) => save(f.url, `${dir}/${rel}`)));
  return main;
}
/** Small preview pictures, to choose from. */
export const preview = (id) => save(`https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=512&height=512`, `${CACHE}/thumbs/${id}.png`);
