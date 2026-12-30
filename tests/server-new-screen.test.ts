// The new screen is a heavy folder beside the site, public/novyy-boy/ (docs/tasks/novyy-boy.md). Every server opens its
// own page, not the old menu, and nobody who came for the old site downloads or keeps it.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { build, createServer, preview, type InlineConfig } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer } from '../server/index';
import { NEW_SCREEN, newScreen, withServer } from '../scripts/new-screen';
import { siteFiles } from '../scripts/site-files';
import siteConfig from '../vite.config';

const BASE = '/bortom-k-bortu/';
let root = '';
let config: InlineConfig;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'bortom-new-screen-'));
  const put = (path: string, text: string) => {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put('index.html', '<!doctype html><title>old menu</title><script type="module" src="/main.js"></script>');
  put('main.js', 'document.title = "old";');
  put('public/sfx/horn.mp3', 'horn');
  put(`public/${NEW_SCREEN}/index.html`, '<!doctype html><title>new screen</title>');
  put(`public/${NEW_SCREEN}/assets/app.js`, 'void 0;');
  put(`public/${NEW_SCREEN}/art/sea.webp`, 'sea');
  config = { configFile: false, logLevel: 'silent', root, base: BASE, plugins: [siteFiles(), newScreen()] };
  await build(config);
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** Its page by the address with the slash, the same page (with what was asked) by the one without, the old menu as before. */
async function opens(site: string) {
  const at = async (path: string) => {
    const r = await fetch(`${site}${path}`);
    return { url: r.url.slice(site.length), title: /<title>(.*?)<\/title>/.exec(await r.text())?.[1] };
  };
  expect(await at(`${NEW_SCREEN}/?show=29`)).toEqual({ url: `${NEW_SCREEN}/?show=29`, title: 'new screen' });
  expect(await at(`${NEW_SCREEN}?show=29`)).toEqual({ url: `${NEW_SCREEN}/?show=29`, title: 'new screen' });
  expect(await at('')).toEqual({ url: '', title: 'old menu' });
  expect(await at('?show=29')).toEqual({ url: '?show=29', title: 'old menu' });
}

/** A missing file of the folder is missing, as on GitHub Pages, not the old menu. */
async function misses(site: string) {
  expect((await fetch(`${site}${NEW_SCREEN}/art/none.webp`)).status).toBe(404);
  expect((await fetch(`${site}${NEW_SCREEN}/art/sea.webp`)).status).toBe(200);
}

describe('public/novyy-boy/ opens', () => {
  it('on the game server; its files are asked for anew, those of our build are kept for long', async () => {
    const srv = await startServer({ port: 0, host: '127.0.0.1', dataDir: join(root, 'data'), staticDir: join(root, 'dist') });
    try {
      const site = `http://127.0.0.1:${srv.port}${BASE}`;
      await opens(site);
      await misses(site);
      // names without the content in them: a new version of the folder must reach the players
      expect((await fetch(`${site}${NEW_SCREEN}/assets/app.js`)).headers.get('cache-control')).toBe('no-cache');
      const ours = /assets\/[^"]+\.js/.exec(readFileSync(join(root, 'dist/index.html'), 'utf8'))![0];
      expect((await fetch(`${site}${ours}`)).headers.get('cache-control')).toContain('immutable');
      expect((await fetch(`${site}sfx/horn.mp3`)).headers.get('content-type')).toBe('audio/mpeg');
    } finally {
      await srv.close();
    }
  });

  it('in «npm run dev» and «vite preview»', async () => {
    const plugins = (siteConfig.plugins ?? []).flat().map((p) => p && 'name' in p && p.name);
    expect(plugins).toEqual(expect.arrayContaining(['site-files', 'new-screen']));
    const dev = await createServer({ ...config, server: { host: '127.0.0.1', port: 0 } });
    const built = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } });
    try {
      await dev.listen();
      for (const s of [dev, built]) {
        await opens(s.resolvedUrls!.local[0]);
        await misses(s.resolvedUrls!.local[0]);
      }
    } finally {
      await dev.close();
      await built.close();
    }
  });
});

const scope = `https://example.test${BASE}`;
/** public/sw.js in a browser of its own, with these files kept. */
function worker(kept: string[] = []) {
  const listeners: Record<string, (e: unknown) => void> = {};
  const files = new Set(kept.map((f) => scope + f));
  const cache = { match: async () => undefined, put: async () => undefined, keys: async () => [...files].map((url) => ({ url })), delete: async (r: { url: string }) => files.delete(r.url) };
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    self: { registration: { scope }, addEventListener: (type: string, f: (e: unknown) => void) => (listeners[type] = f), clients: { claim: async () => undefined } },
    caches: { open: async () => cache, match: async () => undefined, keys: async () => ['bkb-files-v1'], delete: async () => true },
    fetch: async () => new Response(''),
    URL,
    Promise,
    setTimeout: () => 0,
  });
  return { listeners, files };
}

describe('the old site does not carry it', () => {
  it('«Витрина» does not download it (files.json)', () => {
    const files = JSON.parse(readFileSync(join(root, 'dist/files.json'), 'utf8')) as string[];
    expect(files).toContain('sfx/horn.mp3');
    expect(files.filter((f) => f.startsWith(NEW_SCREEN))).toEqual([]);
  });

  it('what the worker before kept of it goes away, the rest stays (sw.js)', async () => {
    const { listeners, files } = worker([`${NEW_SCREEN}/art/sea.webp`, 'assets/old.js']);
    let done: Promise<unknown> = Promise.resolve();
    listeners.activate({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
    expect([...files]).toEqual([`${scope}assets/old.js`]);
  });

  it('the installed site neither keeps its files nor takes its page for the menu (sw.js)', () => {
    const { listeners } = worker();
    const takes = (path: string, mode = 'no-cors') => {
      let taken = false;
      listeners.fetch({ request: { method: 'GET', url: scope + path, mode }, respondWith: () => (taken = true), waitUntil: () => undefined });
      return taken;
    };
    expect(takes('', 'navigate')).toBe(true);
    expect(takes('?show=29', 'navigate')).toBe(true);
    expect(takes('sfx/horn.mp3')).toBe(true);
    expect(takes(`${NEW_SCREEN}/?show=29`, 'navigate')).toBe(false);
    expect(takes(NEW_SCREEN, 'navigate')).toBe(false);
    expect(takes(`${NEW_SCREEN}/art/sea.webp`)).toBe(false);
  });
});

it('the page of the new screen gets the address of the game server from the build, and only then', () => {
  const page = readFileSync(`public/${NEW_SCREEN}/index.html`, 'utf8');
  expect(withServer(page, 'wss://game.example.ru')).toContain('<meta name="server-igry" content="wss://game.example.ru">');
  expect(withServer(page, '')).toBe(page);
});
