// Opens the real game and takes pictures: node tools/play.js [size=1600x900] [touch=1] [arena=neon] [car=strada] [quality=high] [at=3,8,20] [name=play] [screens=1]
// A simple driver holds the keys: it steers along the middle of the road through window.__game (only there in development).
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { launchChrome } from './chrome.js';

const o = Object.fromEntries(process.argv.slice(2).map((r) => r.split('='))),
  [width, height] = (o.size ?? '1600x900').split('x').map(Number),
  name = o.name ?? 'play';
mkdirSync('shots', { recursive: true });
const vite = await createServer({ configFile: 'vite.config.js', server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await vite.listen();
const browser = await launchChrome(),
  context = await browser.newContext({ viewport: { width, height }, hasTouch: !!o.touch, isMobile: !!o.touch, deviceScaleFactor: o.touch ? 2 : 1 }),
  page = await context.newPage();
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall/.test(m.text()) && console.log(m.type(), m.text().slice(0, 900)));
page.on('pageerror', (e) => console.log('pageerror', e.stack.slice(0, 900)));
await page.addInitScript((s) => {
  for (const [k, v] of Object.entries(s)) localStorage.setItem(`apex.${k}`, v);
}, { name: 'Mika', arena: o.arena ?? 'neon', car: o.car ?? 'strada', quality: o.quality ?? 'high', laps: o.laps ?? '1', level: o.level ?? 'medium', camera: o.camera ?? 'chase' });
const shot = (n) => page.screenshot({ path: `shots/${name}-${n}.jpg`, quality: 88, type: 'jpeg' });
await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/`);
await page.waitForFunction(() => window.__game?.T.garage.car && !document.querySelector('.loading'), null, { timeout: 30000 });
await page.waitForTimeout(900);
if (o.screens) await shot('home');
await page.getByRole('button', { name: 'Race alone' }).click();
await page.waitForTimeout(500);
if (o.screens) await shot('alone');
await page.getByRole('button', { name: 'Start the race' }).click();
await page.waitForFunction(() => window.__game.T.play && !document.querySelector('.loading'), null, { timeout: 60000 });
await page.evaluate(() => window.__game.drive());
for (const at of (o.at ?? '-4,-1,3,10,20').split(',').map(Number)) {
  await page.waitForFunction((t) => window.__game.T.play?.clock.t >= t, at, { timeout: 90000 });
  await shot(at);
  console.log(at, JSON.stringify(await page.evaluate(() => window.__game.report())));
}
await browser.close();
await vite.close();
