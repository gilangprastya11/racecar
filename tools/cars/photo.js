// Takes pictures of the cars into shots/: node tools/cars/photo.js strada [sheet|close] [extra=1 ...]
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { launchChrome } from '../chrome.js';

const [cars = 'strada', view = 'sheet', ...extra] = process.argv.slice(2);
mkdirSync('shots', { recursive: true });
const vite = await createServer({ configFile: 'vite.config.js', server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await vite.listen();
const { port } = vite.httpServer.address(),
  browser = await launchChrome();
await Promise.all(
  cars.split(',').map(async (car) => {
    const page = await browser.newPage({ viewport: { width: 1800, height: 1500 } });
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 600)));
    page.route('**/favicon.ico', (r) => r.fulfill({ body: '' }));
    page.on('pageerror', (e) => console.log(e.message));
    await page.goto(`http://127.0.0.1:${port}/dev/car.html?car=${car}&view=${view}&${extra.join('&')}`);
    await page.waitForFunction(() => document.title === 'ready', null, { timeout: 20000 });
    await page.screenshot({ path: `shots/${car}-${view}.jpg`, quality: 88, type: 'jpeg' });
  }),
);
await browser.close();
await vite.close();
