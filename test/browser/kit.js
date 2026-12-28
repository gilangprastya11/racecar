// Shared by the browser tests: a game server on a free port, and devices of any size.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { createApp } from '../../server/app.js';
import { launchChrome } from '../../tools/chrome.js';

export const SIZES = {
  pc: { width: 1366, height: 768 },
  wide: { width: 1920, height: 1080 },
  phone: { width: 390, height: 844, touch: true },
  small: { width: 360, height: 640, touch: true },
  landscape: { width: 844, height: 390, touch: true },
  low: { width: 667, height: 375, touch: true },
  tablet: { width: 820, height: 1180, touch: true },
};
export async function kit() {
  let vite;
  const app = createApp({ middleware: (req, res) => vite.middlewares(req, res) });
  vite = await createServer({
    configFile: 'vite.config.js',
    server: { middlewareMode: true, hmr: { server: app.server }, watch: null },
    appType: 'spa',
    logLevel: 'error',
  });
  await new Promise((r) => app.server.listen(0, r));
  const url = `http://localhost:${app.server.address().port}/`,
    browser = await launchChrome(),
    errors = [];
  mkdirSync('shots', { recursive: true });
  /** A device. o: what is remembered on it (name, car, quality ...). */
  async function device(size, o = {}, query = '') {
    const { touch, ...viewport } = SIZES[size],
      context = await browser.newContext({
        viewport,
        hasTouch: !!touch,
        isMobile: !!touch,
        deviceScaleFactor: touch ? 2 : 1,
      }),
      page = await context.newPage(),
      who = `${size} ${o.name ?? ''}`;
    page.setDefaultTimeout(9000);
    page.on('pageerror', (e) => errors.push(`${who}: ${e.stack.slice(0, 600)}`));
    page.on(
      'console',
      (m) =>
        ['error', 'warning'].includes(m.type()) &&
        !/GPU stall|WebSocket connection/.test(m.text()) &&
        errors.push(`${who}: ${m.text().slice(0, 600)}`),
    );
    await page.addInitScript(
      (s) => {
        for (const [k, v] of Object.entries(s))
          if (localStorage.getItem(`apex.${k}`) === null) localStorage.setItem(`apex.${k}`, v);
      },
      { quality: 'low', laps: '1', ...o },
    );
    await page.goto(url + query);
    await ready(page);
    return page;
  }
  return {
    url,
    browser,
    device,
    errors,
    app,
    async close() {
      await browser.close();
      await vite.close();
      await app.close();
      assert.deepEqual(errors, [], 'no errors in any browser');
    },
  };
}
export const ready = (page) =>
  page.waitForFunction(() => window.__game?.T.garage?.car && !document.querySelector('.loading'), null, {
    timeout: 40000,
  });
export const racing = (page) =>
  page.waitForFunction(() => window.__game?.T.play && !document.querySelector('.loading'), null, { timeout: 60000 });
export const report = (page) => page.evaluate(() => window.__game.report());
export const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
export const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Everything you can press must be on the screen, large enough, and not covered. */
export const reachable = (page) =>
  page.evaluate(() => {
    const bad = [],
      box = document.querySelector('dialog') ?? document;
    if (document.documentElement.scrollWidth > innerWidth)
      bad.push(`page is wider than the screen: ${document.documentElement.scrollWidth}`);
    for (const e of box.querySelectorAll('button, input, a')) {
      if (e.disabled || !e.offsetParent) continue;
      e.scrollIntoView({ block: 'nearest' });
      const r = e.getBoundingClientRect(),
        name = e.getAttribute('aria-label') || e.textContent || e.placeholder;
      if (r.width < 43.5 || r.height < 43.5)
        bad.push(`${name} is small: ${Math.round(r.width)}x${Math.round(r.height)}`);
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
        bad.push(`${name} is off the screen`);
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!top || !(e === top || e.contains(top) || top.contains(e)))
        bad.push(`${name} is covered by ${top?.className || top?.tagName}`);
    }
    return bad;
  });
