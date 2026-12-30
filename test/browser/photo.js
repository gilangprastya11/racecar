// Photo mode: from the pause menu, look round the car, change the colours, save the picture, and the race goes on as before.
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { click, kit, pause, racing, reachable } from './kit.js';

const k = await kit();
await Promise.all(
  [
    ['pc', 'cliffs', 'medium'],
    ['landscape', 'lounge', 'low'],
  ].map(async ([size, arena, quality]) => {
    const page = await k.device(size, { name: 'Kim', arena, quality });
    await click(page, 'Race alone');
    await click(page, 'Start the race');
    await racing(page);
    await page.waitForFunction(() => window.__game.T.play.clock.t > 3, null, { timeout: 25000 });
    const state = () =>
      page.evaluate(() => {
        const { play, stage } = window.__game.T,
          { saturation, exposure, lights } = stage.screen.look;
        return {
          t: play.clock.t,
          s: play.own.body.s,
          look: [saturation.value, exposure.value, ...lights.value.toArray()],
          eye: stage.camera.position.toArray(),
          fov: stage.camera.fov,
        };
      });
    await page.locator('.hud button[aria-label="Menu"]').click();
    const before = await state();
    await click(page, 'Take a photo');
    await page.waitForSelector('.photo-page');
    assert.equal(await page.locator('.hud').isVisible(), false);
    await pause(300);
    const first = await state();
    await page.mouse.move(400, 120);
    await page.mouse.down();
    await page.mouse.move(520, 150, { steps: 4 });
    await page.mouse.up();
    await page.mouse.wheel(0, 200);
    await pause(200);
    assert.notDeepEqual((await state()).eye, first.eye, 'the camera moves');
    await page.getByRole('radio', { name: 'Vivid' }).click();
    assert.deepEqual(
      (await reachable(page)).filter((b) => !b.startsWith('Zoom') && !b.startsWith('Tilt') && !b.startsWith('Height')),
      [],
    );
    assert.notDeepEqual((await state()).look, before.look, 'the colours change');
    await page.screenshot({ path: `shots/photo-${size}.jpg`, type: 'jpeg', quality: 88 });
    await page.evaluate(() => (navigator.canShare = undefined)); // a test can not press the buttons of the phone
    const [file] = await Promise.all([page.waitForEvent('download'), click(page, 'Save photo')]);
    await file.saveAs(`shots/photo-${size}-saved.jpg`);
    assert.ok(statSync(`shots/photo-${size}-saved.jpg`).size > 60000, 'the file holds a picture');
    const during = await state();
    assert.equal(during.t, before.t, 'the race stands still');
    await click(page, 'Drive on');
    await pause(900);
    const after = await state();
    assert.deepEqual(after.look, before.look, 'the colours are back');
    assert.ok(after.t > before.t + 0.4 && after.s !== before.s, 'the race goes on');
    assert.ok(await page.locator('.hud').isVisible());
  }),
);
await k.close();
assert.deepEqual(k.errors, []);
console.log('photo mode works');
