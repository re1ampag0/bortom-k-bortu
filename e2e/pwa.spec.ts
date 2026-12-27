// «Фичи онлайн 2», item 6: the site installed on a phone, on the production build (the e2e build has no service worker,
// src/net/pwa.ts). The test builds the site twice (A, then B with another version line) into tmp/, serves it itself and
// checks: the manifest and its icons, the service worker registered and in control, B arrives at the next opening
// after A was kept, and without the network the kept site still opens.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { expect, test } from '@playwright/test';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const BASE = '/bortom-k-bortu/';
const PORT = 4190;
const ROOT = join(process.cwd(), 'tmp');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

/** The production build of the site (mode «production»: the service worker is on), with its own version line. */
async function buildSite(outDir: string, version: string) {
  await build({
    configFile: false,
    logLevel: 'warn',
    mode: 'production',
    base: BASE,
    plugins: [react()],
    define: { __APP_COMMIT__: JSON.stringify(version), __APP_BUILT__: JSON.stringify(new Date().toISOString()) },
    build: { outDir, emptyOutDir: true },
  });
}

/** A static server of the build in `dir.now` (the folder may change: a new version of the site). */
function serve(dir: { now: string }): Promise<Server> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
    if (!url.pathname.startsWith(BASE)) return void res.writeHead(404).end();
    const root = dir.now;
    let file = normalize(join(root, decodeURIComponent(url.pathname.slice(BASE.length))));
    if (!file.startsWith(root + sep) && file !== root) return void res.writeHead(404).end();
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(PORT, '127.0.0.1', () => ok(server)));
}

/** Width and height of a PNG from its header. */
function pngSize(buf: Buffer) {
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

test('the installed site: manifest, icons, service worker, a new build arrives, opens without the network', async ({ browser }) => {
  const A = join(ROOT, 'pwa-a');
  const B = join(ROOT, 'pwa-b');
  await buildSite(A, 'pwa-a');
  await buildSite(B, 'pwa-b');
  const scriptOf = (dir: string) => /<script type="module" crossorigin src="([^"]+)"/.exec(readFileSync(join(dir, 'index.html'), 'utf8'))![1];
  expect(scriptOf(A)).not.toBe(scriptOf(B));

  const dir = { now: A };
  const server = await serve(dir);
  const site = `http://127.0.0.1:${PORT}${BASE}`;
  const context = await browser.newContext({ viewport: { width: 430, height: 932 } });
  try {
    const page = await context.newPage();
    await page.goto(site);

    // The manifest: linked from the page, its fields, its icons (192, 512, maskable) — real PNGs of those sizes.
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBe(`${BASE}manifest.webmanifest`);
    const res = await page.request.get(new URL(href!, site).href);
    expect(res.headers()['content-type']).toContain('manifest+json');
    const m = await res.json();
    expect(m).toMatchObject({ name: 'Бортом к борту', start_url: './', scope: './', display: 'standalone', lang: 'ru' });
    expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/);
    expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/);
    const want = [
      ['192x192', 'any'],
      ['512x512', 'any'],
      ['512x512', 'maskable'],
    ];
    for (const [sizes, purpose] of want) {
      const icon = m.icons.find((i: { sizes: string; purpose: string }) => i.sizes === sizes && i.purpose === purpose);
      expect(icon, `${sizes} ${purpose}`).toBeTruthy();
      const png = await page.request.get(new URL(icon.src, new URL(href!, site)).href);
      expect(png.status()).toBe(200);
      const n = Number(sizes.split('x')[0]);
      expect(pngSize(await png.body())).toEqual({ w: n, h: n });
    }
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', /^#/);
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', `${BASE}icons/apple-touch-icon.png`);

    // The service worker: registered for the site and, after a reload, in control of the page.
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(scope).toBe(site);
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    const scriptNow = () => page.evaluate(() => document.querySelector<HTMLScriptElement>('script[type="module"]')!.getAttribute('src'));
    expect(await scriptNow()).toBe(scriptOf(A));
    await expect(page.locator('#root')).not.toBeEmpty();
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).sort())).toEqual(['bkb-files-v1', 'bkb-page-v1']);

    // A new build on the server: the next opening shows it (the page — the network first), its files are kept.
    dir.now = B;
    await page.reload();
    expect(await scriptNow()).toBe(scriptOf(B));
    await expect(page.locator('#root')).not.toBeEmpty();
    const kept = await page.evaluate(async (src) => !!(await (await caches.open('bkb-files-v1')).match(new URL(src, location.href).href)), scriptOf(B));
    expect(kept).toBe(true);

    // Without the network the kept site opens (the version B).
    await context.setOffline(true);
    await page.reload();
    expect(await scriptNow()).toBe(scriptOf(B));
    await expect(page.locator('#root')).not.toBeEmpty();
    await page.screenshot({ path: 'e2e-shots/pwa/offline-430.png' });
  } finally {
    await context.close();
    await new Promise((ok) => server.close(ok));
  }
});
