// The show without the internet: the page puts every file of the site (files.json, scripts/site-files.ts) on the device, in a
// cache of its own; the service worker (public/sw.js) answers from it. A new build of the site replaces the old files.

/** Percent kept so far; 'ready' — the show needs no internet; 'none' — this browser or this address cannot keep it. */
export type Offline = number | 'ready' | 'none';

export const SHOW = 'bkb-show-v1';
const AT_ONCE = 6;

export async function keepOffline(onStep: (x: Offline) => void): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || typeof caches === 'undefined') return onStep('none');
  // the development and the test build have no worker (src/net/pwa.ts)
  if (!import.meta.env.PROD || import.meta.env.MODE === 'e2e') return onStep('none');
  const base = new URL(import.meta.env.BASE_URL, location.origin).href;
  const listUrl = new URL('files.json', base).href;
  const cache = await caches.open(SHOW);
  try {
    let res: Response | undefined;
    try {
      res = await fetch(listUrl, { cache: 'no-cache' });
    } catch {
      res = undefined;
    }
    if (!res?.ok) {
      // no internet now: everything was kept before, or not
      res = await cache.match(listUrl);
      if (!res) return onStep('none');
      const names = (await res.json()) as string[];
      const kept = new Set((await cache.keys()).map((r) => r.url));
      return onStep(names.every((n) => kept.has(new URL(n, base).href)) ? 'ready' : 'none');
    }
    const list = res.clone();
    const urls = ((await res.json()) as string[]).map((n) => new URL(n, base).href);
    const kept = new Set((await cache.keys()).map((r) => r.url));
    const todo = urls.filter((u) => !kept.has(u));
    let done = 0;
    const next = async (): Promise<void> => {
      for (let u = todo.shift(); u; u = todo.shift()) {
        const file = await fetch(u);
        if (!file.ok) throw new Error(`${file.status} ${u}`);
        await cache.put(u, file);
        done++;
        onStep(Math.floor((100 * done) / (done + todo.length + AT_ONCE)));
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, next));
    // the page of the same build as the files
    const index = await fetch(base, { cache: 'no-cache' });
    if (!index.ok) throw new Error(`${index.status} ${base}`);
    await cache.put(base, index);
    await cache.put(listUrl, list);
    const now = new Set([...urls, listUrl, base]);
    await Promise.all([...kept].filter((u) => !now.has(u)).map((u) => cache.delete(u)));
    await navigator.serviceWorker.ready;
    onStep('ready');
  } catch {
    onStep('none');
  }
}
