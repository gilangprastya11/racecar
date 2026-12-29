// Real keys in the real page: hold the gas, brake when the line is red, tap left and right like a person who looks at the road, and stay off the barriers.
import assert from 'node:assert/strict';
import { click, kit, pause, racing } from './kit.js';

const k = await kit();
await Promise.all(
  [
    // the settings of the first version, which are made new once: only holds the gas
    ['touge', 'wedge', { help: 'off', brakes: '' }],
    ['cliffs', 'volt', { brakes: '', feel: '2' }],
  ].map(async ([arena, car, saved]) => {
    const page = await k.device('pc', { name: 'Kim', arena, car, ...saved });
    const alone = await page.evaluate(() => window.__game.prefs.brakes === '');
    assert.equal(alone, saved.feel === '2');
    assert.equal(await page.evaluate(() => window.__game.prefs.help), 'normal');
    await click(page, 'Race alone');
    await click(page, 'Start the race');
    await racing(page);
    await page.waitForFunction(() => window.__game.T.play.clock.t > 0, null, { timeout: 20000 });
    await page.evaluate(() => {
      const seen = (window.__hits = { wall: 0, cars: 0, at: [] });
      let last = -9;
      const { own } = window.__game.T.play,
        was = own._bumped.bind(own);
      own._bumped = (v, ...a) => {
        const now = window.__game.T.play.clock.t;
        if (v > 1 && now - last > 0.3) {
          seen[own.body.hit > 1 ? 'wall' : 'cars']++;
          seen.at.push(
            `${now.toFixed(1)}s ${Math.round(own.body.s)}m ${own.body.hit > 1 ? 'wall' : 'car'} ${v.toFixed(1)}`,
          );
        }
        if (v > 1) last = now;
        was(v, ...a);
      };
    });
    await page.keyboard.down('ArrowUp');
    let side = 0,
      red = false;
    for (const end = Date.now() + 25000; Date.now() < end; await pause(70)) {
      const [off, now] = await page.evaluate(() => {
        const { own, track } = window.__game.T.play,
          b = own.body,
          ahead = 7 + b.speed * 0.62,
          p = track.place(b.s + ahead, 0);
        return [
          Math.atan2(
            Math.sin(Math.atan2(p.x - b.x, p.z - b.z) - b.yaw),
            Math.cos(Math.atan2(p.x - b.x, p.z - b.z) - b.yaw),
          ) * ahead,
          window.__game.T.play.line.red,
        ];
      });
      if (alone && now !== red) {
        red = now;
        await page.keyboard[red ? 'up' : 'down']('ArrowUp');
        await page.keyboard[red ? 'down' : 'up']('ArrowDown');
      }
      const want = Math.abs(off) > (side ? 0.7 : 1.7) ? Math.sign(off) : 0;
      if (want === side) continue;
      if (side) await page.keyboard.up(side > 0 ? 'ArrowLeft' : 'ArrowRight');
      if (want) await page.keyboard.down(want > 0 ? 'ArrowLeft' : 'ArrowRight');
      side = want;
    }
    const r = await page.evaluate(() => ({ s: Math.round(window.__game.T.play.own.body.s), hits: window.__hits }));
    console.log(
      arena,
      car,
      r.s,
      'm,',
      r.hits.wall,
      'barrier hits,',
      r.hits.cars,
      'bumps with cars',
      r.hits.at.join(', '),
    );
    assert.ok(r.s > 500 && r.hits.wall <= 3, `${arena} ${car}: ${r.s} m and ${r.hits.wall} barrier hits`);
    await page.context().close();
  }),
);
await k.close();
