// What costs time in an arena: draws it again and again with one thing left out. node tools/world-cost.js lounge 20
import { createServer } from 'vite';
import { launchChrome } from './chrome.js';

const [arena = 'lounge', place = '20'] = process.argv.slice(2);
const vite = await createServer({ configFile: 'vite.config.js', server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await vite.listen();
const browser = await launchChrome(),
  page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/dev/world.html?arena=${arena}`);
await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 });
const rows = await page.evaluate((s) => {
  window.shoot(s);
  const { stage, world } = window,
    { screen } = stage,
    out = [],
    time = (name, off, on) => {
      off();
      window.pace(6);
      out.push([name, window.pace(40), stage.renderer.info.render.calls]);
      on();
    };
  const nothing = () => {};
  time('everything', nothing, nothing);
  const mirror = world.mirror, probe = stage.probe, closeup = screen.closeup, volume = screen.volume;
  time('no mirror', () => (world.mirror = null), () => (world.mirror = mirror));
  time('no probe', () => (stage.probe = null), () => (stage.probe = probe));
  if (closeup.on) time('no close-up', () => (closeup.on = false), () => (closeup.on = true));
  if (volume.on) time('no light in the air', () => (volume.on = false), () => (volume.on = true));
  time('no shadow', () => (world.sun.castShadow = false), () => (world.sun.castShadow = true));
  const names = new Map();
  for (const o of world.scene.children) names.set(o.name || o.type, [...(names.get(o.name || o.type) ?? []), o]);
  for (const [n, list] of names) time(`no ${n} (${list.length})`, () => list.forEach((o) => (o.visible = false)), () => list.forEach((o) => (o.visible = true)));
  return out;
}, Number(place));
const all = rows[0];
console.log('everything', all[1], 'ms', all[2], 'calls');
for (const [n, ms, calls] of rows.slice(1).sort((a, b) => a[1] - b[1]).slice(0, 16)) console.log(n.padEnd(34), ms, 'ms', calls, 'calls');
await browser.close();
await vite.close();
