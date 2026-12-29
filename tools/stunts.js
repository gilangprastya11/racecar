// Pictures of effects: a drift, a scrape along the wall and the bonnet camera: node tools/stunts.js cliffs,alps [car=wedge] [quality=high]
import { kit, click, pause, racing } from '../test/browser/kit.js';

const [arenas = 'cliffs', ...rest] = process.argv.slice(2),
  o = Object.fromEntries(rest.map((r) => r.split('='))),
  k = await kit();
await Promise.all(
  arenas.split(',').map(async (arena) => {
    const page = await k.device('pc', { name: 'Vera', arena, car: o.car ?? 'wedge', quality: o.quality ?? 'high' });
    await click(page, 'Race alone');
    await click(page, 'Start the race');
    await racing(page);
    await page.waitForFunction(() => window.__game.T.play.clock.t > 0.2, null, { timeout: 20000 });
    /** Puts the car somewhere at a speed and holds the controls. */
    const go = (at, speed, input) =>
      page.evaluate(([s, v, i]) => {
        const { own, track, cam, controls } = window.__game.T.play,
          p = track.place(s, -2);
        own.body.put({ x: p.x, z: p.z, yaw: track.at(s).yaw, s, lat: -2 }, v);
        cam.jump();
        own.help.set('off');
        controls.read = () => ({ steer: 0, throttle: 0, brake: 0, hand: 0, ...i });
      }, [at, speed, input]);
    const shot = (n) => page.screenshot({ path: `shots/stunt-${arena}-${n}.jpg`, type: 'jpeg', quality: 85 });
    await go(90, 30, { steer: 1, throttle: 0.5, hand: 1 });
    await pause(700);
    await page.evaluate(() => (window.__game.T.play.controls.read = () => ({ steer: -0.2, throttle: 1, brake: 0, hand: 0 })));
    await pause(350);
    await shot('drift');
    await page.evaluate(() => {
      const { own, track, cam } = window.__game.T.play,
        p = track.place(120, track.edge - 2.4);
      own.body.put({ x: p.x, z: p.z, yaw: track.at(120).yaw + 0.3 }, 34);
      own.ghost = 0;
      cam.jump();
    });
    for (let i = 0; i < 60; i++) {
      await pause(12);
      if (await page.evaluate(() => window.__game.T.play.sparks.next > 0)) break;
    }
    await pause(40);
    await shot('wall');
    await page.evaluate(() => (window.__game.T.play.cam.view = 'bonnet'));
    await go(60, 45, { throttle: 1 });
    await pause(500);
    await shot('bonnet');
    await page.context().close();
  }),
);
await k.close();
