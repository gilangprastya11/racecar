// Five devices in one room: join by link and by PIN, race a whole lap, lose the connection, open the page again, host leaves, result.
// Takes as long as one lap (about two minutes), because the server does not accept cars that are too fast.
import assert from 'node:assert/strict';
import { click, kit, pause, racing, report } from './kit.js';

const k = await kit(),
  say = (...a) => console.log(((performance.now() / 1000) | 0) + 's', ...a);
const host = await k.device('pc', { name: 'Ana', car: 'wedge', arena: 'touge' });
await click(host, 'Create a room');
await host.waitForSelector('.panel strong');
const pin = (await host.locator('.panel strong').textContent()).replace(/\s/g, '');
say('room', pin);
// two by link, two by typing the PIN
const others = await Promise.all([
  k.device('phone', { name: 'Ben', car: 'strada' }, `?pin=${pin}`),
  k.device('landscape', { name: 'Cleo', car: 'granturo' }),
  k.device('tablet', { name: 'Dao', car: 'titan' }),
  k.device('pc', { name: 'Eli', car: 'volt' }, `?pin=${pin}`),
]);
for (const [i, p] of others.entries()) {
  if (i === 1 || i === 2) await p.getByLabel('Room PIN, six digits').fill(pin);
  await click(p, 'Join');
  await p.waitForSelector('.panel strong');
}
const [ben, cleo, dao, eli] = others,
  all = [host, ...others];
await host.waitForFunction(() => window.__game.S.room.people.length === 5);
assert.equal(await host.locator('.people li:not(.free)').count(), 5);
// a sixth person is told that the room is full
const six = await k.device('pc', { name: 'Fay' }, `?pin=${pin}`);
await click(six, 'Join');
await six.waitForFunction(() => /full/.test(document.querySelector('.toast')?.textContent));
await six.context().close();
// guests see the host's choice, and only the host can start
await host.getByRole('radio', { name: /Costa Alta/ }).click();
await ben.waitForFunction(() => window.__game.S.room.cfg.arena === 'cliffs');
assert.equal(await ben.getByRole('button', { name: 'Start the race' }).count(), 0);
await dao.getByRole('button', { name: 'Next car' }).click();
await host.waitForFunction(() => window.__game.S.room.people.some((p) => p.name === 'Dao' && p.car === 'volt'));
await ben.screenshot({ path: 'shots/room-guest.jpg', type: 'jpeg', quality: 80 });
say('five people in the room');

await click(host, 'Start the race');
await Promise.all(all.map(racing));
await Promise.all(all.map((p) => p.evaluate(() => window.__game.drive('hard'))));
const start = await Promise.all(all.map((p) => p.evaluate(() => window.__game.T.play.clock.t)));
say('loaded; race clocks', start.map((t) => t.toFixed(2)).join(' '));
await host.waitForFunction(() => window.__game.T.play.clock.t > 12, null, { timeout: 30000 });

/** Where every device sees every car, at the same moment. */
async function compare() {
  const seen = await Promise.all(
    all.map((p) =>
      p.evaluate(() => {
        const { play } = window.__game.T,
          cars = Object.fromEntries(
            [...play.rivals].map(([id, r]) => [id, { x: r.now.x, z: r.now.z, v: Math.hypot(r.now.vx, r.now.vz) }]),
          );
        return { you: play.you, t: play.clock.t, own: { x: play.own.body.x, z: play.own.body.z }, cars };
      }),
    ),
  );
  let worst = 0;
  for (const a of seen)
    for (const b of seen) {
      if (a === b) continue;
      const c = b.cars[a.you],
        late = Math.abs(b.t - a.t) * c.v; // the devices are not asked at exactly the same time
      worst = Math.max(worst, Math.hypot(c.x - a.own.x, c.z - a.own.z) - late);
    }
  return worst;
}
const apart = [];
for (let i = 0; i < 6; i++) {
  apart.push(await compare());
  await pause(300);
}
say('largest distance between a car and its picture on another device:', apart.map((v) => v.toFixed(1)).join(' '), 'm');
assert.ok(apart.sort((a, b) => a - b)[3] < 3.5, 'everybody sees the same race');
await Promise.all(all.map((p, i) => p.screenshot({ path: `shots/room-${i}.jpg`, type: 'jpeg', quality: 80 })));

// Ben opens the page again in the middle of the race and keeps the same car
const before = await report(ben),
  id = await ben.evaluate(() => window.__game.S.you);
await ben.reload();
await racing(ben);
await ben.evaluate(() => window.__game.drive('hard'));
const after = await report(ben);
assert.equal(await ben.evaluate(() => window.__game.S.you), id, 'same place');
assert.ok(after.s >= before.s - 5 && after.lap >= 1, `goes on where it was: ${before.s} -> ${after.s}`);
say('opened the page again and drove on', before.s, '->', after.s);

// Cleo's connection breaks; it comes back by itself
await cleo.evaluate(() => window.__game.net.ws.close());
await cleo.waitForSelector('.offline');
await cleo.waitForFunction(
  () => window.__game.net.open && !document.querySelector('.offline') && window.__game.T.play,
  null,
  { timeout: 15000 },
);
await racing(cleo);
await cleo.evaluate(() => window.__game.drive('hard'));
say('connection lost and found');

// the host leaves: the race goes on, and somebody else is host
await click(host, 'Menu');
await click(host, 'Leave the room');
await host.waitForSelector('.start');
await eli.waitForFunction(() => window.__game.S.room.people.length === 4);
const rest = [ben, cleo, dao, eli];
say(
  'host left;',
  await eli.evaluate(() => window.__game.S.room.people.find((p) => p.id === window.__game.S.room.host).name),
  'is host',
);

await Promise.all(
  rest.map((p) =>
    p.waitForFunction(() => window.__game.S.screen === 'podium', null, { timeout: 170000, polling: 500 }),
  ),
);
await pause(800);
const rows = await Promise.all(rest.map((p) => p.locator('tbody tr').allTextContents()));
assert.equal(rows[0].length, 4, 'somebody who left is not ranked');
assert.deepEqual(rows[1], rows[0], 'everybody sees the same result');
say('result\n' + rows[0].map((r) => r.replace(/\s+/g, ' ')).join('\n'));
await Promise.all(rest.map((p, i) => p.screenshot({ path: `shots/room-end-${i}.jpg`, type: 'jpeg', quality: 80 })));
// once more, by whoever is host now
const starters = [];
for (const p of rest) if (await p.getByRole('button', { name: 'Race again' }).count()) starters.push(p);
assert.equal(starters.length, 1, 'one host');
await click(starters[0], 'Race again');
await Promise.all(rest.map(racing));
say('a second race starts');
await k.close();
