// Music on the home page: quiet until a press, then audible, gone during a race, back afterwards. node test/browser/music.js
import assert from 'node:assert/strict';
import { click, kit, pause, racing } from './kit.js';

const k = await kit(),
  page = await k.device('pc', { name: 'Mika', arena: 'cliffs' });
/** How loud the music really is behind its volume, measured in the browser. */
const loud = () =>
  page.evaluate(async () => {
    const { music, sound } = window.__game;
    if (!music.gain) return 0;
    const ear = sound.ctx.createAnalyser(),
      wave = new Float32Array(ear.fftSize);
    music.gain.connect(ear);
    let most = 0;
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 50));
      ear.getFloatTimeDomainData(wave);
      most = Math.max(most, ...wave.map(Math.abs));
    }
    music.gain.disconnect(ear);
    return most;
  });
const playing = (want) => page.waitForFunction((w) => window.__game.music.playing === w, want);
const track = () => page.evaluate(() => window.__game.music.track.id);

await pause(700);
assert.equal(await loud(), 0, 'no sound before a press');
await page.screenshot({ path: 'shots/music-home.jpg', type: 'jpeg', quality: 85 });
await page.mouse.click(700, 300); // anywhere
await playing(true);
await pause(2500);
const first = await loud();
assert.ok(first > 0.03, `the music can be heard: ${first}`);

const one = await track();
await click(page, 'Next track');
await playing(true);
assert.notEqual(await track(), one);
await click(page, 'Music off');
await playing(false);
await click(page, 'Music on');
await playing(true);

await click(page, 'Race alone');
await click(page, 'Start the race');
await racing(page);
await playing(false);
assert.ok((await loud()) < 0.002, 'no music during a race');
await click(page, 'Menu');
await click(page, 'To the garage');
await playing(true);
await pause(2500);
assert.ok((await loud()) > 0.02, 'the music is back after the race');

await click(page, 'Settings');
await page.getByLabel('Music', { exact: true }).last().fill('0');
await playing(false);
await page.reload();
await page.waitForSelector('.start');
await pause(500);
await page.mouse.click(700, 300);
await pause(600);
assert.equal(await page.evaluate(() => window.__game.music.playing), false, 'off stays off');
assert.deepEqual(k.errors ?? [], []);
console.log('music: quiet, audible, gone in the race, back again; loudness', first.toFixed(2));
await k.close();
