// The small arena pictures in the menu: node tools/arena-cards.js [garden,lounge]. Uses the pictures that world-photo.js made (name=card).
import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { promisify } from 'node:util';
import sharp from 'sharp';

// where each arena looks best: distance along the road
const SPOTS = { neon: 700, touge: 1450, cliffs: 1200, canyon: 700, alps: 700, garden: 20, lounge: 23, circuit: 673 },
  only = process.argv[2]?.split(',');
mkdirSync('client/public/assets/arenas', { recursive: true });
const run = promisify(execFile),
  todo = Object.entries(SPOTS).filter(([id]) => !only || only.includes(id));
// two at a time, to be gentle with the graphics card
await Promise.all(
  [1, 2].map(async () => {
    while (todo.length) {
      const [id, s] = todo.shift();
      await run('node', ['tools/world-photo.js', id, String(s), 'size=1280x720', `name=card-${id}`]);
      await sharp(`shots/card-${id}-${s}.jpg`).resize(480, 270).webp({ quality: 74 }).toFile(`client/public/assets/arenas/${id}.webp`);
    }
  }),
);
