// How much the built game downloads for one race: node tools/weight.js [arena] [files] (after npm run build). Runs it in a folder, as behind a proxy.
import http from 'node:http';
import { createApp } from '../server/app.js';
import { launchChrome } from './chrome.js';

const arena = process.argv[2] ?? 'touge',
  app = createApp();
await new Promise((r) => app.server.listen(0, r));
const port = app.server.address().port;
// like the game page does it: /racing/ is passed on without the folder
const proxy = http.createServer((q, s) => {
  if (!q.url.startsWith('/racing/')) return s.writeHead(404).end();
  q.pipe(http.request({ port, path: q.url.slice(7), method: q.method, headers: q.headers }, (r) => (s.writeHead(r.statusCode, r.headers), r.pipe(s))));
});
proxy.on('upgrade', (q, a, head) => {
  const r = http.request({ port, path: q.url.replace('/racing', ''), headers: q.headers });
  r.on('upgrade', (res, b) => {
    a.write(`HTTP/1.1 101 Switching Protocols\r\n${Object.entries(res.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
    b.pipe(a).pipe(b);
    b.on('error', () => a.destroy());
    a.on('error', () => b.destroy());
  });
  r.end(head);
});
await new Promise((r) => proxy.listen(0, r));
const browser = await launchChrome(),
  page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }),
  cdp = await page.context().newCDPSession(page);
let sum = 0;
await cdp.send('Network.enable');
const names = new Map(),
  files = [];
cdp.on('Network.responseReceived', (e) => names.set(e.requestId, e.response.url.split('/racing/')[1]));
cdp.on('Network.loadingFinished', (e) => {
  sum += e.encodedDataLength;
  files.push([e.encodedDataLength, names.get(e.requestId)]);
});
page.on('response', (r) => r.status() >= 400 && console.log('missing', r.url()));
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => m.type() === 'error' && console.log(m.text()));
await page.addInitScript((a) => Object.entries({ name: 'Mika', arena: a, laps: '1' }).forEach(([k, v]) => localStorage.setItem(`apex.${k}`, v)), arena);
const mb = () => `${(sum / 1e6).toFixed(1)} MB`;
await page.goto(`http://localhost:${proxy.address().port}/racing/`);
await page.waitForSelector('.start');
await page.waitForTimeout(1500);
console.log('garage', mb());
await page.getByRole('button', { name: 'Create a room' }).click(); // over the socket, through the folder
await page.waitForSelector('.panel');
await page.getByRole('button', { name: 'Start the race' }).click();
await page.waitForSelector('.hud');
await page.waitForFunction(() => /^0:0[1-9]/.test(document.querySelector('.clock b').textContent), null, { timeout: 40000 });
console.log(arena, 'racing after', mb());
if (process.argv[3] === 'files')
  for (const [size, name] of files.sort((a, b) => b[0] - a[0]).slice(0, 40)) console.log(Math.round(size / 1000), 'kB', name);
await browser.close();
proxy.closeAllConnections();
proxy.close();
await app.close();
