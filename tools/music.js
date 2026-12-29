// Fetches the music and makes all tracks equally loud: node tools/music.js. The originals stay in .cache/music.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { MUSIC } from './music-sources.js';

const run = promisify(execFile),
  CACHE = '.cache/music/',
  OUT = 'client/public/assets/music/';
mkdirSync(CACHE, { recursive: true });
mkdirSync(OUT, { recursive: true });
await Promise.all(
  Object.entries(MUSIC).map(async ([name, file]) => {
    const from = `${CACHE}${name}.${file.split('.').at(-1)}`;
    if (!existsSync(from)) {
      const r = await fetch(`https://opengameart.org/sites/default/files/${file}`, { headers: { 'User-Agent': 'Mozilla/5.0 asset-fetch' } });
      if (!r.ok) throw new Error(`${r.status} ${file}`);
      writeFileSync(from, Buffer.from(await r.arrayBuffer()));
    }
    const to = `${OUT}${name}.mp3`;
    // -16 LUFS: quiet enough to talk over; a short fade at both ends
    const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', from]);
    const end = Number(stdout) - 2.5,
      sound = `loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:d=0.4,afade=t=out:st=${end.toFixed(2)}:d=2.5`;
    await run('ffmpeg', ['-y', '-v', 'error', '-i', from, '-map', '0:a', '-map_metadata', '-1', '-af', sound, '-ar', '44100', '-ac', '2', '-b:a', '128k', to]);
    console.log(name, (statSync(to).size / 1e6).toFixed(1), 'MB');
  }),
);
