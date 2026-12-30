// Every screen on every size: node test/browser/screens.js [sizes]. Pictures go to shots/screen-<size>-<name>.jpg
import assert from 'node:assert/strict';
import { SIZES, click, kit, pause, racing, reachable } from './kit.js';

const k = await kit(),
  bad = [];
async function look(page, size, name) {
  await pause(350);
  await page.screenshot({ path: `shots/screen-${size}-${name}.jpg`, type: 'jpeg', quality: 80 });
  for (const b of await reachable(page)) bad.push(`${size} ${name}: ${b}`);
}
async function visit(size) {
  const page = await k.device(size, { name: 'Mika', arena: 'cliffs' });
  await pause(900);
  await look(page, size, 'home');
  await click(page, 'Settings');
  await look(page, size, 'settings');
  await click(page, 'Close');
  await click(page, 'Race alone');
  await look(page, size, 'alone');
  await click(page, 'Close');
  await click(page, 'Create a room');
  await page.waitForSelector('.panel');
  await pause(700);
  await look(page, size, 'lobby');
  await click(page, 'Start the race');
  await racing(page);
  await page.waitForFunction(() => window.__game.T.play.clock.t > 2, null, { timeout: 25000 });
  await look(page, size, 'race');
  await click(page, 'Menu');
  await look(page, size, 'menu');
  await click(page, 'Leave the room');
  await page.waitForSelector('.start');
  await page.context().close();
}
const todo = process.argv[2]?.split(',') ?? Object.keys(SIZES);
await Promise.all(
  [1, 2, 3].map(async () => {
    while (todo.length) await visit(todo.shift());
  }),
);
console.log(bad.length ? bad.join('\n') : 'all screens are fine');
await k.close();
assert.equal(bad.length, 0);
