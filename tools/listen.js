// Records what the game plays during a race into shots/sound-<arena>.webm and prints its loudness: node tools/listen.js arena=neon car=strada [seconds=16]
// Claude cannot hear, but silence, distortion and jumps show in numbers and in a picture.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { launchChrome } from './chrome.js';

const o = Object.fromEntries(process.argv.slice(2).map((r) => r.split('='))),
  arena = o.arena ?? 'neon',
  car = o.car ?? 'strada';
mkdirSync('shots', { recursive: true });
const vite = await createServer({ configFile: 'vite.config.js', server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await vite.listen();
const browser = await launchChrome(),
  page = await browser.newPage({ viewport: { width: 800, height: 450 } });
page.on('pageerror', (e) => console.log('pageerror', e.stack.slice(0, 700)));
page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 500)));
await page.addInitScript((s) => Object.entries(s).forEach(([k, v]) => localStorage.setItem(`apex.${k}`, v)), { name: 'Mika', arena, car, quality: 'low', laps: '1' });
await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/`);
await page.waitForFunction(() => window.__game?.T.garage.car && !document.querySelector('.loading'), null, { timeout: 30000 });
await page.getByRole('button', { name: 'Race alone' }).click();
await page.getByRole('button', { name: 'Start the race' }).click();
await page.waitForFunction(() => window.__game.sound.ready, null, { timeout: 60000 });
const data = await page.evaluate(async (seconds) => {
  const { sound, drive } = window.__game;
  drive('hard');
  const out = sound.ctx.createMediaStreamDestination();
  sound.master.connect(out);
  const rec = new MediaRecorder(out.stream, { audioBitsPerSecond: 192000 }),
    parts = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  rec.start();
  await new Promise((r) => setTimeout(r, seconds * 1000));
  await new Promise((r) => ((rec.onstop = r), rec.stop()));
  const b = new Uint8Array(await new Blob(parts).arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}, Number(o.seconds ?? 18));
writeFileSync(`shots/sound-${arena}-${car}.webm`, Buffer.from(data, 'base64'));
console.log(arena, car, JSON.stringify(await page.evaluate(() => window.__game.sound.probe())));
await browser.close();
await vite.close();
