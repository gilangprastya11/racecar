// Pictures of arenas into shots/: node tools/world-photo.js neon,alps 40,700 [quality=low] [size=932x430] [name=x] [side=..] [up=..] [back=..]
// places can be 'crowd': before every group of people beside the road.
// Or from one place to another, several with a semicolon: node tools/world-photo.js lounge - gaze='20,5,-60>50,8,-55'
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { launchChrome } from './chrome.js';

const [arenas = 'neon', places = '40', ...rest] = process.argv.slice(2),
  o = Object.fromEntries(rest.map((r) => r.split('='))),
  [width, height] = (o.size ?? '1600x900').split('x').map(Number);
mkdirSync('shots', { recursive: true });
const vite = await createServer({ configFile: 'vite.config.js', server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await vite.listen();
const browser = await launchChrome();
const view = Object.fromEntries(['back', 'side', 'up', 'look', 'lat', 'fov', 'speed'].filter((k) => o[k]).map((k) => [k, Number(o[k])]));
async function visit(arena) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/favicon|GPU stall/.test(m.text() + m.location().url) && console.log(arena, m.text().slice(0, 1500)));
  page.on('pageerror', (e) => console.log(arena, e.stack.slice(0, 900)));
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/dev/world.html?arena=${arena}&quality=${o.quality ?? 'high'}`);
  const ok = await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 }).then(() => true, () => false);
  if (!ok) console.log(arena, 'did not get ready');
  else if (o.gaze)
    for (const [i, g] of o.gaze.split(';').entries()) {
      const [eye, to] = g.split('>').map((p) => p.split(',').map(Number));
      await page.evaluate(([a, b, fov]) => window.gaze(a, b, { fov, frames: 40 }), [eye, to, Number(o.fov ?? 45)]);
      await page.screenshot({ path: `shots/${o.name ?? arena}-g${i}.jpg`, quality: 90, type: 'jpeg' });
    }
  else
    for (const s of places === 'crowd' ? await page.evaluate(() => window.world.people.filter((k) => Math.min(k.s, window.world.track.length - k.s) > 60).map((k) => Math.round(k.s - 16))) : places.split(',')) {
      const info = await page.evaluate(([s, v]) => window.shoot(s, v), [Number(s), view]);
      await page.screenshot({ path: `shots/${o.name ?? arena}-${s}.jpg`, quality: 88, type: 'jpeg' });
      console.log(arena, s, JSON.stringify(info), 'ms per frame', o.pace ? await page.evaluate(() => window.pace()) : '-');
    }
  await page.close();
}
// three at a time; one at a time when speed is measured
const todo = arenas.split(',');
await Promise.all(Array.from({ length: o.pace ? 1 : 3 }, async () => { while (todo.length) await visit(todo.shift()); }));
await browser.close();
await vite.close();
