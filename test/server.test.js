import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createApp } from '../server/app.js';

async function start() {
  const app = createApp({ dist: 'nowhere' });
  await new Promise((r) => app.server.listen(0, r));
  const port = app.server.address().port;
  const dial = async (first) => {
    const ws = new WebSocket(`ws://localhost:${port}/ws`, { origin: `http://localhost:${port}` }),
      got = [];
    ws.on('message', (d) => {
      const m = JSON.parse(d);
      got.push(m);
      if (m.k === 'race' || (m.k === 'welcome' && m.race)) ws.send('{"k":"ready"}'); // this device loads at once
    });
    await new Promise((r, no) => (ws.once('open', r), ws.once('error', no)));
    const send = (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
    const want = async (fn, ms = 4000) => {
      for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 8))) {
        const m = got.findLast(typeof fn === 'string' ? (x) => x.k === fn : fn);
        if (m) return m;
      }
      throw new Error(`waited for ${fn}, got ${[...new Set(got.map((g) => g.k))]}`);
    };
    if (first) send(first);
    return { ws, got, send, want };
  };
  return { app, dial };
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

test('five people fit in a room, the sixth does not', { concurrency: true }, async () => {
  const { app, dial } = await start(),
    host = await dial({ k: 'host', name: 'Gil', car: 'titan', paint: 2, cfg: { arena: 'alps', laps: 1 } });
  const { pin, room } = await host.want('welcome');
  assert.match(pin, /^\d{6}$/);
  assert.equal(room.cfg.arena, 'alps');
  assert.deepEqual([room.people[0].car, room.people[0].paint], ['titan', 2]);
  for (const name of ['Gil', 'Ana', 'Ben', 'Cy']) await (await dial({ k: 'join', pin, name })).want('welcome');
  const six = await dial({ k: 'join', pin, name: 'Dee' });
  assert.equal((await six.want('error')).code, 'full');
  const now = await host.want((m) => m.k === 'room' && m.room.people.length === 5);
  assert.equal(new Set(now.room.people.map((p) => p.name)).size, 5, 'names differ');
  const lost = await dial({ k: 'join', pin: '000000' });
  assert.equal((await lost.want('error')).code, 'no-room');
  await app.close();
});

test('bots fill the grid, cars are passed on, and nonsense changes nothing', async () => {
  const { app, dial } = await start(),
    a = await dial({ k: 'host', name: 'A', cfg: { arena: 'cliffs', laps: 1 } }),
    { pin, you } = await a.want('welcome'),
    b = await dial({ k: 'join', pin, name: 'B' });
  await b.want('welcome');
  b.send({ k: 'start' });
  await pause(80);
  assert.ok(!b.got.some((m) => m.k === 'race'), 'only the host starts');
  a.send({ k: 'start' });
  const { race } = await b.want('race');
  assert.equal(race.cars.length, 5);
  assert.equal(race.cars.filter((c) => c.bot).length, 3);
  const mine = race.cars.find((c) => c.id === you);
  app.rooms.rooms.get(pin).race.t = -0.05;
  await b.want((m) => m.k === 's' && m.ev?.some((e) => e.e === 'go'));
  const s = [...mine.state];
  s[2] += 1.5;
  a.send({ k: 'st', s });
  const seen = await b.want((m) => m.k === 's' && m.c.some((c) => c[0] === you && c[3 + 2] === s[2]));
  assert.ok(seen.t < 3);
  for (const bad of [
    '{',
    '[]',
    'null',
    '{"k":"st"}',
    '{"k":"st","s":[1,2]}',
    '{"k":"cfg","arena":"__proto__"}',
    '{"k":"me","car":"constructor","paint":-4}',
    { k: 'st', s: s.map(() => 1e9) },
  ])
    a.send(bad);
  await pause(150);
  const last = await b.want('s');
  assert.equal(last.c.find((c) => c[0] === you)[5], s[2]);
  assert.equal(app.rooms.rooms.size, 1);
  await app.close();
});

test('somebody who drops out gets the same car back, and the race goes on without the host', async () => {
  const { app, dial } = await start(),
    a = await dial({ k: 'host', name: 'A', cfg: { arena: 'touge', laps: 1, bots: false } }),
    { pin } = await a.want('welcome'),
    b = await dial({ k: 'join', pin, name: 'B', car: 'volt', paint: 3 }),
    { token, you } = await b.want('welcome');
  a.send({ k: 'start' });
  await b.want('race');
  const room = app.rooms.rooms.get(pin);
  room.race.t = -0.05;
  b.ws.close();
  await a.want((m) => m.k === 'room' && m.room.people.some((p) => p.id === you && p.away));
  room.race.t += 4; // long enough for the autopilot
  await pause(700);
  const again = await dial({ k: 'join', pin, token }),
    w = await again.want('welcome');
  assert.equal(w.you, you);
  const car = w.race.cars.find((c) => c.id === you);
  assert.deepEqual([car.car, car.paint], ['volt', 3]);
  assert.equal(room.race.cars.get(you).pilot, null, 'the autopilot let go');
  a.send({ k: 'leave' });
  const now = await again.want((m) => m.k === 'room' && m.room.people.length === 1);
  assert.equal(now.room.host, you, 'the other one runs the room now');
  assert.equal(now.room.stage, 'race');
  // the race still ends
  room.race.cars.get(you).far = 1e5;
  room.race.cars.get(you).lap = 1;
  room.race._moved(room.race.cars.get(you), room.race.cars.get(you));
  await pause(100);
  assert.equal(room.race.over, false, 'the race stays on the screen after the finish');
  again.send({ k: 'skip' });
  const { result } = await again.want('result');
  assert.equal(result.rows[0].id, you);
  again.send({ k: 'start' });
  await again.want((m) => m.k === 'room' && m.room.stage === 'race');
  await app.close();
});

test('after too many wrong PINs even the right one waits, but people already in the room can come back', async (t) => {
  const { app, dial } = await start();
  t.after(() => app.close());
  const host = await dial({ k: 'host', name: 'Gil' });
  const { pin, token } = await host.want('welcome'),
    wrong = pin === '111111' ? '222222' : '111111',
    thief = await dial();
  for (let i = 0; i < 21; i++) thief.send({ k: 'join', pin: wrong, name: 'X' });
  await thief.want((m) => m.code === 'slow-down');
  const again = await dial({ k: 'join', pin, name: 'X' });
  assert.equal((await again.want((m) => m.k === 'error' || m.k === 'welcome')).code, 'slow-down');
  const back = await dial({ k: 'join', pin, name: 'Gil', token });
  await back.want('welcome');
});
