// «Витрина для экзамена» (?vitrina): the laid-out table of the show, «Сначала», larger words, the saved game untouched,
// and — on the production build with its service worker — the whole show without the internet.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import react from '@vitejs/plugin-react';
import { build } from 'vite';
import { siteFiles } from '../scripts/site-files';

const BASE = '/bortom-k-bortu/';
const PORT = 4191;
const SAVE = 'bortom-k-bortu.save';

const hull = (page: Page, code: string) => page.getByTestId(`plank-${code}`).locator('[data-fx-track="hull"] .track-num, .t-hull .track-num').first();

/** Fires the Pearl's Volley at the ship opposite. */
async function volley(page: Page) {
  await page.locator('[data-testid="volley-Ж"]:visible').click();
  await page.getByTestId('plate-И').click();
  await page.getByTestId('fire').click();
  await page.locator('[data-testid="skip-reaction"]:visible').click();
  await expect(hull(page, 'И')).not.toHaveText('5/12');
}

for (const [name, width, height] of [['pc', 1366, 768], ['phone', 390, 844]] as const) {
  test(`the table of the show, «Сначала» (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await page.evaluate((k) => localStorage.setItem(k, 'my game'), SAVE);
    await page.goto('./?vitrina&speed=fast');
    await expect(page.getByTestId('exam-bar')).toBeVisible();
    for (const [code, n] of [['Ж', '4/9'], ['М', '8/11'], ['И', '5/12'], ['Г', '6/11']]) await expect(hull(page, code)).toHaveText(n);
    // nothing has been played: no question
    await expect(page.getByTestId('exam-again')).toHaveText('Сначала');
    await page.screenshot({ path: `e2e-shots/vitrina/${name}-start.png` });
    await volley(page);
    await expect(page.getByTestId('exam-again')).toBeVisible({ timeout: 20_000 });
    await expect(async () => {
      if ((await page.getByTestId('exam-again').textContent()) === 'Сначала') await page.getByTestId('exam-again').click();
      await expect(page.getByTestId('exam-again')).toHaveText('Точно сначала?', { timeout: 500 });
    }).toPass({ timeout: 15_000 });
    await page.screenshot({ path: `e2e-shots/vitrina/${name}-ask.png` });
    await page.getByTestId('exam-again').click();
    await expect(page.getByTestId('exam-again')).toHaveText('Сначала');
    await expect(hull(page, 'И')).toHaveText('5/12');
    // the game saved on this device is the person's own
    expect(await page.evaluate((k) => localStorage.getItem(k), SAVE)).toBe('my game');
  });
}

test('the words are larger than on the usual table', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('./?vitrina');
  const size = await hull(page, 'Ж').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(size).toBeGreaterThanOrEqual(22);
});

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
function serve(root: string): Promise<Server> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
    let file = normalize(join(root, decodeURIComponent(url.pathname.slice(BASE.length))));
    if (!file.startsWith(root + sep) && file !== root && file !== root + sep) return void res.writeHead(404).end();
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(PORT, '127.0.0.1', () => ok(server)));
}

test('the show goes on without the internet', async ({ browser }) => {
  test.setTimeout(240_000);
  const root = join(process.cwd(), 'tmp', 'vitrina');
  await build({
    configFile: false,
    logLevel: 'warn',
    mode: 'production',
    base: BASE,
    plugins: [react(), siteFiles()],
    define: { __APP_COMMIT__: JSON.stringify('vitrina'), __APP_BUILT__: JSON.stringify(new Date().toISOString()) },
    build: { outDir: root, emptyOutDir: true },
  });
  const server = await serve(root);
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  try {
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${PORT}${BASE}?vitrina&speed=fast`);
    await expect(page.getByTestId('exam-bar')).toHaveAttribute('data-offline', 'ready', { timeout: 120_000 });
    await expect(page.getByTestId('exam-bar')).toContainText('Интернет не нужен');
    // the wire is out and the server is gone: the first opening was enough
    await context.setOffline(true);
    await new Promise((ok) => {
      server.closeAllConnections();
      server.close(ok);
    });
    const lost: string[] = [];
    page.on('requestfailed', (r) => lost.push(r.url()));
    await page.reload();
    await expect(hull(page, 'И')).toHaveText('5/12');
    await expect(page.getByTestId('exam-bar')).toHaveAttribute('data-offline', 'ready');
    await volley(page);
    await expect(page.getByTestId('exam-again')).toBeVisible();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: 'e2e-shots/vitrina/offline.png' });
    await page.getByTestId('exam-again').click();
    await page.getByTestId('exam-again').click();
    await expect(hull(page, 'И')).toHaveText('5/12');
    // «?pokaz», never opened before, is the same show with another table
    await page.goto(`http://127.0.0.1:${PORT}${BASE}?pokaz&speed=fast`);
    await expect(hull(page, 'И')).toHaveText('6/12');
    expect(lost.filter((u) => !u.endsWith('files.json') && !u.endsWith('sw.js'))).toEqual([]);
  } finally {
    await context.close();
    server.close();
  }
});
