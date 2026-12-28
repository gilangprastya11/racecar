// Pictures of trees and bushes for the arenas: node tools/assets/plants.js [name ...]
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';
import sirv from 'sirv';
import { createServer } from 'vite';
import { launchChrome } from '../chrome.js';
import { model } from './polyhaven.js';
import { PLANTS } from './sources.js';

const KINDS = { fir: 2, bush: 2, shrub: 2, fern: 2 },
  OUT = 'client/public/assets/plants',
  LIST = 'client/src/world/plants.json';
mkdirSync(OUT, { recursive: true });
const about = existsSync(LIST) ? JSON.parse(readFileSync(LIST)) : {};
// the page fetches the models from here; they are too big to pass through Playwright
const models = { name: 'models', configureServer: (s) => void s.middlewares.use('/cache', sirv('.cache/polyhaven', { dev: true })) };
const vite = await createServer({ plugins: [models], configFile: 'vite.config.js', server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await vite.listen();
const browser = await launchChrome(),
  wanted = process.argv.slice(2);

async function photo(name, id) {
  await model(id);
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log(name, e.message));
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/dev/plant.html?id=${id}&kinds=${KINDS[name] ?? 1}`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 110000 });
  const r = await page.evaluate(() => window.result);
  await page.close();
  const png = (u) => Buffer.from(u.split(',')[1], 'base64');
  // fill the empty parts with the mean colour, so that edges do not get a dark line
  const { data, info } = await sharp(png(r.color)).resize(2048, 1024, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  const mean = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) for (let k = (n++, 0); k < 3; k++) mean[k] += data[i + k];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 200) for (let k = 0; k < 3; k++) data[i + k] = data[i + 3] < 30 ? mean[k] / n : (data[i + k] + mean[k] / n) / 2;
  await sharp(data, { raw: info }).webp({ quality: 80, alphaQuality: 80, exact: true }).toFile(`${OUT}/${name}.webp`);
  await sharp(png(r.shape)).flatten({ background: '#8080ff' }).resize(1024, 512).webp({ quality: 80 }).toFile(`${OUT}/${name}-n.webp`);
  about[name] = { size: +r.frame.toFixed(3), kinds: r.kinds };
  console.log(name, about[name], `of ${r.all}`);
}
const jobs = Object.entries(PLANTS).filter(([n]) => !wanted.length || wanted.includes(n));
// one at a time: the biggest have millions of triangles
for (const [name, id] of jobs) await photo(name, id).catch((e) => console.log(name, e.message));
writeFileSync(LIST, JSON.stringify(about, null, 2));
await browser.close();
await vite.close();
