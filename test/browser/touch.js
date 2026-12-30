// Driving with fingers on a phone: slide to steer, brake, handbrake, camera, reset, menu; upright and sideways.
import assert from 'node:assert/strict';
import { click, kit, pause, racing } from './kit.js';

const k = await kit();
async function drive(size, more = {}) {
  const page = await k.device(size, { name: 'Tia', arena: 'canyon', ...more });
  await click(page, 'Race alone');
  await click(page, 'Start the race');
  await racing(page);
  const cdp = await page.context().newCDPSession(page),
    finger = (type, points) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) }),
    now = () =>
      page.evaluate(() => ({
        ...window.__game.T.play.controls.touch,
        speed: window.__game.T.play.own.body.speed,
        yaw: window.__game.T.play.own.body.yaw,
        wheel: window.__game.T.play.own.body.steer,
      }));
  await page.waitForFunction(() => window.__game.T.play.clock.t > 2.2, null, { timeout: 25000 });
  const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  if (!more.arrows) {
    // left thumb slides left while the right one holds the brake: both must work together
    await finger('touchStart', [[w * 0.2, h * 0.85, 1]]);
    await finger('touchMove', [[w * 0.2 - 50, h * 0.85, 1]]);
    await pause(250);
    let s = await now();
    assert.ok(s.steer > 0.5, `slides left: ${s.steer}`);
    assert.ok(s.speed > 8, `goes by itself: ${s.speed}`);
    assert.ok(s.wheel > 0.02, 'front wheels turn left');
    const box = await page.locator('.pedal.brake').boundingBox();
    await finger('touchStart', [
      [w * 0.2 - 50, h * 0.85, 1],
      [box.x + 30, box.y + 30, 2],
    ]);
    await pause(250);
    s = await now();
    assert.ok(s.brake === 1 && s.gas === 0 && s.steer > 0.5, 'brakes while steering');
    await finger('touchEnd', [[box.x + 30, box.y + 30, 2]]); // lifts the finger that is named
    await pause(120);
    s = await now();
    assert.ok(s.brake === 0 && s.gas === 1, 'the brake lets go');
    await finger('touchMove', [[w * 0.2 + 60, h * 0.85, 1]]);
    await pause(150);
    assert.ok((await now()).steer < -0.2, 'slides right');
    await finger('touchEnd', []);
    await pause(100);
    assert.equal((await now()).steer, 0, 'the wheel comes back');
  } else {
    const box = await page.locator('.pedal.right').boundingBox();
    await finger('touchStart', [[box.x + 30, box.y + 30, 1]]);
    await pause(120);
    assert.equal((await now()).steer, -1, 'right arrow');
    assert.equal((await now()).gas, 0, 'no gas without the pedal');
    await finger('touchEnd', []);
  }
  await page.getByRole('button', { name: 'Change camera' }).tap();
  assert.equal(await page.evaluate(() => window.__game.T.play.cam.view), 'far');
  await page.getByRole('button', { name: 'Back on the road' }).tap();
  assert.ok(await page.evaluate(() => window.__game.T.play.own.ghost > 1), 'put back, and others pass through');
  // turning the phone does not start the race again
  await page.setViewportSize({ width: h, height: w });
  await pause(500);
  const t = await page.evaluate(() => ({
    t: window.__game.T.play.clock.t,
    a: window.__game.T.stage.camera.aspect,
    w: innerWidth / innerHeight,
  }));
  assert.ok(t.t > 3 && Math.abs(t.a - t.w) < 0.02, 'the picture follows the phone');
  await page.screenshot({ path: `shots/touch-${size}-turned.jpg`, type: 'jpeg', quality: 80 });
  await page.getByRole('button', { name: 'Menu' }).tap();
  await click(page, 'To the garage');
  await page.waitForSelector('.start');
  await page.context().close();
  console.log(size, more.arrows ? 'arrows' : 'slide', 'fine');
}
await Promise.all([drive('phone'), drive('landscape'), drive('low', { arrows: '1', autoGas: '' })]);
await k.close();
