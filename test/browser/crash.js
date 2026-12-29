// Drives into the barrier and into another car, and listens to what the game plays: at once, the right kind, and not as a row of hits.
import assert from 'node:assert/strict';
import { click, kit, pause, racing } from './kit.js';

const k = await kit();
const run = async (arena, made) => {
  const page = await k.device('pc', { name: 'Kim', arena, car: 'strada', feel: '2' });
  await click(page, 'Race alone');
  await click(page, 'Start the race');
  await racing(page);
  await page.waitForFunction(() => window.__game.T.play.clock.t > 3 && window.__game.T.play.sound.ready, null, {
    timeout: 25000,
  });
  await page.evaluate(() => {
    const { sound, own } = window.__game.T.play,
      was = sound.crashes._pick.bind(sound.crashes);
    window.__heard = [];
    window.__hits = 0;
    sound.crashes._pick = (kind) => {
      window.__heard.push(kind);
      return was(kind);
    };
    const bumped = own._bumped.bind(own);
    own._bumped = (...a) => {
      window.__hits++;
      bumped(...a);
    };
  });
  /** Does something, waits, and says what was heard. */
  const hear = async (what, job, arg) => {
    await page.evaluate(() => {
      window.__heard.length = window.__hits = 0;
    });
    let scrape = 0;
    await page.evaluate(job, arg);
    for (let i = 0; i < 8; i++) {
      await pause(60);
      scrape = Math.max(
        scrape,
        await page.evaluate(() =>
          Math.max(...['grind', 'groan', 'mush'].map((k) => window.__game.T.play.sound.tyres[k].g.value)),
        ),
      );
    }
    const r = await page.evaluate(() => ({ kinds: window.__heard, hits: window.__hits }));
    console.log(arena, what, r.kinds.join(' ') || '-', `contacts ${r.hits}, scrape ${scrape.toFixed(2)}`);
    return { ...r, scrape };
  };
  /** Puts the car next to the barrier, going along the road and towards the barrier. */
  const aside = ([along, out, gap, aim]) => {
    const { own, track } = window.__game.T.play,
      b = own.body,
      p = track.place(b.s, track.edge - gap);
    b.put({ ...p, yaw: p.yaw + aim, s: b.s, lat: track.edge - gap }, along);
    b.vx += Math.cos(p.yaw) * out;
    b.vz -= Math.sin(p.yaw) * out;
  };
  const hard = await hear('hard into the barrier', aside, [20, 14, 1.6, 0]);
  assert.ok(
    ['thump', 'crunch', made].every((x) => hard.kinds.includes(x)),
    'the car and what it hit',
  );
  assert.ok(!hard.kinds.includes('car'));
  assert.ok(hard.kinds.filter((x) => x === made).length === 1, 'one crash, not a row of them');
  await pause(900);
  const soft = await hear('along the barrier', aside, [40, 0, 1.3, 0.09]);
  assert.ok(soft.kinds.includes('knock') && soft.kinds.includes(made) && !soft.kinds.includes('bits'), 'a knock');
  await pause(900);
  const car = await hear('into a car', () => {
    const { own, rivals } = window.__game.T.play,
      b = own.body,
      p = [...rivals.values()].map((r) => r.body).find((r) => r.solid);
    b.put({ x: p.x - Math.sin(p.yaw) * 5.2, z: p.z - Math.cos(p.yaw) * 5.2, yaw: p.yaw }, 1);
    own.ghost = 0;
    b.vx = p.vx + Math.sin(p.yaw) * 14;
    b.vz = p.vz + Math.cos(p.yaw) * 14;
  });
  assert.ok(car.kinds.includes('car') && !car.kinds.includes(made), 'metal on metal');
  assert.ok(Math.max(hard.scrape, soft.scrape) > 0.02, 'rubbing is heard');
  await page.context().close();
};
for (const pair of [
  [
    ['lounge', 'plastic'],
    ['alps', 'snow'],
  ],
  [
    ['touge', 'rail'],
    ['neon', 'concrete'],
  ],
])
  await Promise.all(pair.map((x) => run(...x)));
await k.close();
