// Downloads the open recordings that tools/sounds.js cuts: node tools/sounds-get.js. They stay in .cache/sounds.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { SOURCES } from './sound-sources.js';

export const CACHE = '.cache/sounds/';
mkdirSync(CACHE, { recursive: true });
const todo = Object.entries(SOURCES).filter(([k]) => !existsSync(`${CACHE}${k}.mp3`));
if (process.argv[1]?.endsWith("sounds-get.js")) await Promise.all(
  Array.from({ length: 3 }, async () => {
    while (todo.length) {
      const [key, [item, file]] = todo.shift(),
        url = !file ? item : `https://archive.org/download/${item}/${file.split('/').map(encodeURIComponent).join('/')}.mp3`;
      const load = () =>
        fetch(url, { signal: AbortSignal.timeout(45000) })
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .catch(() => null);
      const data = (await load()) ?? (await load()); // the site sometimes drops a connection
      if (!data) {
        console.log('missing', key, url);
        continue;
      }
      writeFileSync(`${CACHE}${key}.mp3`, Buffer.from(data));
      console.log(key, Math.round(statSync(`${CACHE}${key}.mp3`).size / 1024), 'KB');
    }
  }),
);
