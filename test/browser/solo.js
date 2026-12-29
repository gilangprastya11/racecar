// A race alone in every arena, each with another car; then real keys, a car stuck in a wall, wrong way, pause, and slow frames.
import assert from 'node:assert/strict';
import { click, kit, pause, racing, report } from './kit.js';

const k = await kit();
async function start(size, o) {
  const page = await k.device(size, { name: 'Uma', ...o });
  await click(page, 'Race alone');
  await click(page, 'Start the race');
  await racing(page);
  return page;
}
const time = (page, t) => page.waitForFunction((x) => window.__game.T.play.clock.t > x, t, { timeout: 40000 });

async function tour([arena, car, size, quality]) {
  const page = await start(size, { arena, car, quality });
  await page.evaluate(() => window.__game.drive('hard'));
  await time(page, 15);
  const r = await report(page);
  assert.ok(r.s > 250 && r.s < 1500, `${arena}: went ${r.s} m ${JSON.stringify(r)}`);
  assert.equal(r.lap, 1);
  await page.screenshot({ path: `shots/solo-${arena}.jpg`, type: 'jpeg', quality: 82 });
  console.log(arena, car, size, quality, `${r.s} m`, `${r.kmh} km/h`, `frame ${r.ms} ms, slowest ${r.slow} ms`);
  await page.context().close();
}
async function keys() {
  const page = await start('pc', { arena: 'canyon', car: 'strada' });
  await page.keyboard.down('ArrowUp');
  await time(page, 3);
  const go = await report(page);
  assert.ok(go.kmh > 60, `gas key: ${go.kmh}`);
  await page.keyboard.down('KeyA');
  await pause(350);
  assert.ok(await page.evaluate(() => window.__game.T.play.own.body.steer > 0.02), 'A steers left');
  await page.keyboard.up('KeyA');
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('Space');
  await pause(150);
  assert.ok(await page.evaluate(() => window.__game.T.play.own.input.hand === 1), 'space is the handbrake');
  await page.keyboard.up('Space');
  await page.keyboard.press('KeyC');
  assert.equal(await page.evaluate(() => window.__game.T.play.cam.view), 'far');
  // pause: the race stands still while the menu is open
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog');
  const t = () => page.evaluate(() => window.__game.net.solo.room.race.t);
  const a = await t();
  await pause(700);
  assert.equal(await t(), a, 'paused');
  await click(page, 'Drive on');
  await pause(300);
  assert.ok((await t()) > a, 'goes on');
  const clock = await page.evaluate(() => window.__game.T.play.clock.t - window.__game.net.solo.room.race.t);
  assert.ok(Math.abs(clock) < 0.1, `the clock follows after a pause: ${clock}`);
  // nose in the wall with the gas down: back on the road within about two seconds
  await page.evaluate(() => {
    const { own, track } = window.__game.T.play,
      p = track.place(400, track.edge - 1.2);
    own.body.put({ x: p.x, z: p.z, yaw: track.at(400).yaw + Math.PI / 2 }, 0);
  });
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => window.__game.T.play.own.ghost > 0, null, { timeout: 3200 });
  assert.ok(
    await page.evaluate(() => Math.abs(window.__game.T.play.own.body.lat) < 3),
    'in the middle of the road again',
  );
  // wrong way
  await page.evaluate(() => {
    const { own, track } = window.__game.T.play,
      p = track.place(600, 0);
    own.body.put({ x: p.x, z: p.z, yaw: track.at(600).yaw + Math.PI }, 15);
  });
  await page.waitForFunction(() => /Wrong way/.test(document.querySelector('.note').textContent), null, {
    timeout: 4000,
  });
  await page.keyboard.up('ArrowUp');
  await page.context().close();
  console.log('keys, pause, stuck car and wrong way are fine');
}
/** An old phone that shows only 12 pictures a second must drive as fast as others. */
async function slow() {
  const page = await start('phone', { arena: 'touge', car: 'volt' });
  await page.evaluate(() => {
    const { play } = window.__game.T,
      real = play.frame.bind(play);
    let owed = 0;
    play.frame = (dt) => {
      owed += dt;
      if (owed < 0.083) return;
      real(Math.min(0.1, owed));
      owed = 0;
    };
    window.__game.drive('medium');
  });
  await time(page, 13);
  const r = await report(page);
  assert.ok(r.s > 220 && r.s < 1500, `at 12 pictures a second: ${r.s} m`);
  console.log('slow phone fine', r.s, 'm');
  await page.context().close();
}
const jobs = [
  () => tour(['neon', 'strada', 'pc', 'high']),
  () => tour(['touge', 'wedge', 'phone', 'low']),
  () => tour(['cliffs', 'granturo', 'pc', 'medium']),
  () => tour(['canyon', 'titan', 'landscape', 'low']),
  () => tour(['alps', 'volt', 'pc', 'high']),
  () => tour(['garden', 'wedge', 'pc', 'high']),
  () => tour(['lounge', 'granturo', 'phone', 'low']),
  () => tour(['circuit', 'strada', 'pc', 'high']),
  () => tour(['garden', 'titan', 'landscape', 'low']),
  keys,
  slow,
];
await Promise.all(
  [1, 2].map(async () => {
    while (jobs.length) await jobs.shift()();
  }),
);
await k.close();
