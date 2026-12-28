// Somebody joins while a race is on: they watch it, with every camera, also when the car they watch leaves.
import assert from 'node:assert/strict';
import { click, kit, pause, racing } from './kit.js';

const k = await kit(),
  host = await k.device('pc', { name: 'Ana', arena: 'cliffs' });
await click(host, 'Create a room');
await host.waitForSelector('.panel strong');
const pin = (await host.locator('.panel strong').textContent()).replace(/\s/g, '');
await click(host, 'Start the race');
await racing(host);
await host.evaluate(() => window.__game.drive('hard'));
await host.waitForFunction(() => window.__game.T.play.clock.t > 1, null, { timeout: 30000 });

const late = await k.device('phone', { name: 'Ben' }, `?pin=${pin}`);
await click(late, 'Join');
await racing(late);
const seen = () =>
  late.evaluate(() => {
    const { play } = window.__game.T,
      c = play.stage.camera.position,
      p = play.pose;
    return { own: !!play.own, id: play.seen, view: play.cam.view, near: Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) };
  });
assert.equal((await seen()).own, false, 'only watches');
const views = new Set();
for (let i = 0; i < 3; i++) {
  await pause(500);
  const s = await seen();
  views.add(s.view);
  assert.ok(s.near < 14, `${s.view} camera stays with the car, not ${s.near.toFixed(1)} m away`);
  await late.screenshot({ path: `shots/watch-${s.view}.jpg`, type: 'jpeg', quality: 80 });
  await late.keyboard.press('KeyC');
}
assert.equal(views.size, 3, 'three cameras');

assert.equal(await late.getByRole('button', { name: 'Brake' }).count(), 0, 'no pedals for somebody who watches');
const first = (await seen()).id;
await late.getByRole('button', { name: 'Watch the next driver' }).click();
await pause(300);
assert.notEqual((await seen()).id, first, 'another driver');

// the watched car disappears while its bonnet camera is on
await late.evaluate(() => (window.__game.T.play.cam.view = 'bonnet'));
await pause(200);
const before = await seen();
await late.evaluate((id) => window.__game.T.play._gone(id), before.id);
await pause(300);
const after = await seen();
assert.notEqual(after.id, before.id);
assert.ok(after.near < 14);
console.log('watching a race is fine');
await k.close();
