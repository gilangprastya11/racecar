// A picture of every loose thing where it stands: node tools/loose-photo.js [arenas] -> shots/loose-<arena>.jpg
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { createServer } from 'vite';
import { launchChrome } from './chrome.js';

const arenas = (process.argv[2] ?? 'neon,touge,cliffs,canyon,alps,garden,lounge,circuit').split(','),
  W = 480,
  H = 300;
mkdirSync('shots', { recursive: true });
const vite = await createServer({ configFile: 'vite.config.js', server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await vite.listen();
const browser = await launchChrome();
async function visit(arena) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/favicon|GPU stall/.test(m.text() + m.location().url) && console.log(arena, m.text().slice(0, 900)));
  page.on('pageerror', (e) => console.log(arena, e.stack.slice(0, 900)));
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/dev/world.html?arena=${arena}&quality=high`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 });
  const kinds = await page.evaluate(() => window.kinds()),
    pictures = [];
  for (const [eye, to] of Object.values(kinds)) {
    await page.evaluate(([a, b]) => window.gaze(a, b, { fov: 48, frames: 20 }), [eye, to]);
    pictures.push(await page.screenshot({ type: 'jpeg', quality: 90 }));
  }
  const cols = 5,
    rows = Math.ceil(pictures.length / cols);
  await sharp({ create: { width: W * cols, height: H * rows, channels: 3, background: '#222' } })
    .composite(pictures.map((input, i) => ({ input, left: (i % cols) * W, top: Math.floor(i / cols) * H })))
    .jpeg({ quality: 88 })
    .toFile(`shots/loose-${arena}.jpg`);
  console.log(arena, Object.keys(kinds).join(' '));
  await page.close();
}
await Promise.all([0, 1].map(async () => { while (arenas.length) await visit(arenas.shift()); }));
await browser.close();
await vite.close();
