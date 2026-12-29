// A drift with real keys on a PC and with the button on a phone: it slides round the corner, stays off the barrier and straightens.
import assert from 'node:assert/strict';
import { click, kit, pause, racing } from './kit.js';

const k = await kit();
const run = async (size, arena, car) => {
  const touch = size !== 'pc',
    page = await k.device(size, { name: 'Kim', arena, car, feel: '2' }),
    finger = touch && (await page.context().newCDPSession(page));
  await click(page, 'Race alone');
  await click(page, 'Start the race');
  await racing(page);
  await page.waitForFunction(() => window.__game.T.play.clock.t > 0.5, null, { timeout: 25000 });
  /** Puts the car before the sharpest corner, and says to which side that goes. */
  const side = await page.evaluate(() => {
    const { own, track, controls } = window.__game.T.play,
      m = (window.__m = { angle: 0, hits: 0, whip: 0 });
    let at = 0;
    for (let i = 0; i < track.count; i++) if (Math.abs(track.curve[i]) > Math.abs(track.curve[at])) at = i;
    const s = (at * track.step - 38 + track.length) % track.length;
    own.body.put({ ...track.place(s, 0), s, lat: 0 }, 30);
    const step = own.body.step.bind(own.body);
    own.body.step = (...a) => {
      step(...a);
      m.angle = Math.max(m.angle, Math.abs(own.body.drift));
      m.whip = Math.max(m.whip, Math.abs(own.body.spin));
      if (own.body.hit > 1) m.hits++;
    };
    window.__steer = 0;
    const read = controls.read.bind(controls);
    if (window.matchMedia('(pointer: coarse)').matches)
      controls.read = (dt) => ({ ...read(dt), steer: window.__steer, throttle: 1 });
    return Math.sign(track.curve[at]);
  });
  const key = side > 0 ? 'ArrowLeft' : 'ArrowRight';
  if (!touch) await page.keyboard.down('ArrowUp');
  await pause(250);
  if (touch) {
    const b = await page.getByRole('button', { name: /Handbrake/ }).boundingBox();
    await page.evaluate((v) => (window.__steer = v), side);
    await finger.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }],
    });
  } else {
    await page.keyboard.down(key);
    await page.keyboard.down('Space');
  }
  await pause(400);
  if (touch) await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  else await page.keyboard.up('Space');
  await pause(250);
  await page.screenshot({ path: `shots/drift-${size}.png` });
  await pause(150);
  if (touch) await page.evaluate(() => (window.__steer = 0));
  else await page.keyboard.up(key);
  await pause(1600);
  const m = await page.evaluate(() => ({ ...window.__m, now: Math.abs(window.__game.T.play.own.body.drift) }));
  console.log(
    `${size} ${arena} ${car}: angle ${(m.angle * 57.3).toFixed(0)}, turning ${(m.whip * 57.3).toFixed(0)} a second, hits ${m.hits}, at the end ${(m.now * 57.3).toFixed(0)}`,
  );
  assert.ok(m.angle > 0.2 && m.angle < 0.65, 'it drifts, and not too far');
  assert.ok(m.now < 0.12, 'straight again');
  assert.equal(m.hits, 0);
  await page.context().close();
};
await Promise.all([run('pc', 'cliffs', 'strada'), run('landscape', 'lounge', 'wedge')]);
await k.close();
