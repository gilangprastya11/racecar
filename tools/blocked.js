// Finds furniture that stands in the road, which cars would drive through: node tools/blocked.js [garden,lounge,circuit]
import { createServer } from 'vite';
import { launchChrome } from './chrome.js';

const vite = await createServer({
  configFile: 'vite.config.js',
  server: { port: 0, host: '127.0.0.1', hmr: false },
  logLevel: 'error',
});
await vite.listen();
const browser = await launchChrome();
let bad = 0;
for (const arena of (process.argv[2] ?? 'garden,lounge,circuit').split(',')) {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/dev/world.html?arena=${arena}&quality=medium`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 });
  const found = await page.evaluate(() => window.blocked());
  bad += Object.keys(found).length;
  console.log(arena, Object.keys(found).length ? found : 'road is free');
  await page.close();
}
await browser.close();
await vite.close();
process.exitCode = bad ? 1 : 0;
