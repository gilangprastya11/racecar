// The end of a race: it stays on the screen after the line, the result comes in over it, and the cars never stop.
import assert from 'node:assert/strict';
import { click, kit, pause, racing, ready } from './kit.js';

const k = await kit();
const only = process.argv[2]; // one arena, for a closer look

/** Puts everybody just before the last line, as if they had driven the whole race. */
const nearTheEnd = ({ win }) => {
  const { T, S, net } = window.__game,
    race = net.solo.room.race,
    { own, track } = T.play,
    { length } = track,
    at = (c, body, back, lat, v) => {
      const s = length - back;
      body.put({ ...track.place(s, lat), s, lat }, v);
      c.far = race.laps * length - back;
      c.lap = race.laps;
      c.s = s;
    };
  window.__game.drive('medium');
  let n = 0;
  for (const c of race.cars.values()) {
    if (c.id === S.you) {
      at(c, own.body, 90, 0, 42);
      own._keep();
      c.state = own.state();
      c.at = race.t;
    } else at(c, c.body, win ? 135 + n * 45 : 12 + n * 16, n++ % 2 ? 1.6 : -1.6, 40);
  }
  T.play.cam.jump();
};
const look = (page) =>
  page.evaluate(() => {
    const { T, S } = window.__game,
      { play, stage } = T,
      p = play.pose,
      v = stage.camera.position.clone().set(p.x, p.y, p.z).project(stage.camera),
      board = document.querySelector('.results')?.getBoundingClientRect(),
      x = (v.x * 0.5 + 0.5) * innerWidth,
      y = (0.5 - v.y * 0.5) * innerHeight;
    return {
      screen: S.screen,
      shot: play.finish?.riding ? 'ride' : (play.finish?.camera.shot?.kind ?? '-'),
      kmh: Math.round(Math.hypot(p.vx, p.vz) * 3.6),
      seen: v.z < 1 && x > 0 && x < innerWidth && y > 0 && y < innerHeight,
      hidden: !!board && x > board.left && x < board.right && y > board.top && y < board.bottom,
      rivals: [...play.rivals.values()].map((r) => Math.round(Math.hypot(r.now.vx, r.now.vz) * 3.6)),
      speed: play.own.body.speed,
      eye: stage.camera.position.toArray(),
      over: !!document.querySelector('.finish-card'),
      ms: window.__game.report().slow,
    };
  });

async function run(size, arena, { win = true, skip = false, quality = 'high', calm = '' } = {}) {
  const page = await k.device(size, { name: 'Kim', arena, car: 'strada', quality, calm, feel: '2' }),
    name = `${size}-${arena}`,
    shoot = (n) => page.screenshot({ path: `shots/finish-${name}-${n}.jpg`, type: 'jpeg', quality: 82 });
  await click(page, 'Race alone');
  await click(page, 'Start the race');
  await racing(page);
  await page.waitForFunction(() => window.__game.T.play.clock.t > 0.5, null, { timeout: 25000 });
  await page.evaluate(nearTheEnd, { win });
  await page.waitForFunction(() => window.__game.T.play.finished, null, { timeout: 12000, polling: 30 });
  const began = Date.now(),
    since = () => (Date.now() - began) / 1000,
    seen = [];
  assert.equal(await page.evaluate(() => window.__game.S.screen), 'race', 'still in the race after the line');
  for (const [i, when] of [0.5, 1.6, 3, 5, 7, 8].entries()) {
    await pause(Math.max(0, when - since()) * 1000);
    const l = await look(page);
    seen.push(l);
    assert.equal(l.screen, 'race', `${name}: ${when} s after the finish`);
    assert.ok(l.seen, `${name}: the car is in the picture after ${when} s (${l.shot})`);
    await shoot(i);
    if (skip && when > 2) {
      await page.keyboard.press('Enter');
      break;
    }
  }
  await page.waitForFunction(() => window.__game.S.screen === 'podium', null, { timeout: 6000, polling: 30 });
  const wait = since();
  if (skip) assert.ok(wait < 5, `skipped after ${wait}`);
  else assert.ok(wait > 8.3, `the race stayed for ${wait} s`);
  for (let i = 0; i < 3; i++) {
    await pause(i ? 2600 : 1300);
    const l = await look(page);
    seen.push(l);
    assert.ok(l.seen && !l.hidden, `${name}: the car is beside the result`);
    assert.ok(l.speed > 5, `${name}: the car drives on behind the result`);
    assert.ok(
      l.rivals.length === 4 && l.rivals.filter((v) => v > 15).length >= 3,
      `${name}: so do the others ${l.rivals}`,
    );
    await shoot(`r${i}`);
  }
  for (const text of ['Race again', 'To the garage']) {
    const b = await page.getByRole('button', { name: text }).boundingBox(),
      { height } = page.viewportSize();
    assert.ok(b.y + b.height <= height - 4 && b.height >= 40, `${name}: ${text} is all on the screen`);
    const inside = await page.evaluate(() => {
      const p = document.querySelector('.results');
      return p.scrollHeight - p.clientHeight;
    });
    assert.ok(inside <= 1 || size === 'phone', `${name}: nothing is cut off (${inside})`);
  }
  console.log(
    name,
    win ? 'won' : 'lost',
    `result after ${wait.toFixed(1)} s,`,
    seen.map((l) => `${l.shot} ${l.kmh}`).join(', '),
    `slowest ${seen.at(-1).ms} ms`,
  );
  return page;
}
/** Two people: the first one home sees who is still driving; then both must have seen enough. */
async function together() {
  const ana = await k.device('landscape', { name: 'Ana', arena: 'garden', car: 'volt' }),
    ben = await k.device('landscape', { name: 'Ben', car: 'titan' });
  await click(ana, 'Create a room');
  await ana.waitForFunction(() => window.__game.S.pin);
  const pin = await ana.evaluate(() => window.__game.S.pin),
    room = k.app.rooms.rooms.get(pin);
  room.configure({ bots: false, laps: 1 });
  await ben.goto(`${k.url}?pin=${pin}`);
  await ready(ben);
  await click(ben, 'Join');
  await ana.waitForFunction(() => window.__game.S.room.people.length === 2);
  room.start();
  await Promise.all([racing(ana), racing(ben)]);
  await ana.waitForFunction(() => window.__game.T.play.clock.t > 0.5, null, { timeout: 25000 });
  const toEnd = async (page) => {
    const { id, state, s } = await page.evaluate(() => {
      const { T, S } = window.__game,
        { own, track } = T.play,
        s = track.length - 60;
      window.__game.drive('medium');
      own.body.put({ ...track.place(s, 0), s, lat: 0 }, 35);
      own._keep();
      return { id: S.you, state: own.state(), s };
    });
    const c = room.race.cars.get(id);
    Object.assign(c, { state, s, at: room.race.t, lap: 1, far: s });
  };
  const button = (p) => p.getByRole('button', { name: 'See the result' });
  await toEnd(ana);
  await ana.waitForFunction(() => window.__game.T.play.finished);
  await ana.waitForFunction(() => /Waiting for Ben/.test(document.querySelector('.note').textContent));
  assert.equal(await button(ana).count(), 0, 'no result while somebody is still driving');
  // who is still driving sees how long there is
  await ben.waitForFunction(() => /Race ends in\s*[0-9:.]+/.test(document.querySelector('#ui').innerText));
  await ben.screenshot({ path: 'shots/finish-late.jpg', type: 'jpeg', quality: 82 });
  await ana.screenshot({ path: 'shots/finish-waiting.jpg', type: 'jpeg', quality: 82 });
  await toEnd(ben);
  await button(ben).waitFor();
  await button(ana).click();
  await ana.getByRole('button', { name: 'Waiting for the others' }).waitFor();
  assert.equal(room.stage, 'race', 'one alone does not end it');
  await button(ben).click();
  await Promise.all(
    [ana, ben].map((p) => p.waitForFunction(() => window.__game.S.screen === 'podium', null, { timeout: 2000 })),
  );
  await pause(900);
  const l = await look(ben);
  assert.ok(l.speed > 5 && l.rivals[0] > 15, 'both cars drive on behind the result');
  await ben.screenshot({ path: 'shots/finish-together.jpg', type: 'jpeg', quality: 82 });
  console.log('two people: one waits, both skip, both see the result');
}
if (only) await run(process.argv[3] ?? 'pc', only, { win: process.argv[4] !== 'lost' });
else {
  const a = await run('pc', 'cliffs');
  // and from the result into the next race: the picture is whole again
  await click(a, 'Race again');
  await racing(a);
  assert.deepEqual(
    await a.evaluate(() => {
      const { T } = window.__game;
      return [!!T.stage.camera.view?.enabled, document.body.classList.contains('finished'), !!T.play.finish];
    }),
    [false, false, false],
  );
  await a.close();
  await (await run('phone', 'lounge', { win: false, skip: true, quality: 'low' })).close();
  const c = await run('landscape', 'neon', { quality: 'low', calm: '1' });
  await click(c, 'To the garage');
  await c.waitForSelector('.start');
  assert.equal(await c.evaluate(() => !!window.__game.T.stage.camera.view?.enabled), false);
  await c.close();
  await together();
}
await k.close();
console.log('the finish is fine');
