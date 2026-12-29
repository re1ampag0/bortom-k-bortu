// «Фичи онлайн 2», item 6: the static cache of the site installed on a phone. Registered by src/net/pwa.ts in the
// production build only. The page (HTML) — the network first (3 s), then the cache: a new build arrives at the next
// opening with the network. Hashed files of the build (assets/) — the cache first: their names change with the content.
// Pictures, sounds and fonts — the cache at once, refreshed behind. The game (WebSocket) and the server's /presets — never.
const PAGE = 'bkb-page-v1';
const FILES = 'bkb-files-v1';
/** Every file of the site, put there by «Витрина для экзамена» (src/net/offline.ts); only read here. */
const SHOW = 'bkb-show-v1';
const KEEP = [PAGE, FILES, SHOW];
const MAX_FILES = 400;
/** The new screen beside the site (scripts/new-screen.ts), some 85 MB: not kept, else its page would replace the kept menu and its files would push the site's out. */
const NEW_SCREEN = 'novyy-boy';
const scope = new URL(self.registration.scope);
const INDEX = new URL('./', scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PAGE)
      .then((c) => c.addAll([INDEX, new URL('manifest.webmanifest', scope).href]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('bkb-') && !KEEP.includes(n)).map((n) => caches.delete(n))))
      .then(forgetNewScreen)
      .then(() => self.clients.claim()),
  );
});

/** What the worker before this one, which did not know the folder, kept of it. */
async function forgetNewScreen() {
  const cache = await caches.open(FILES);
  for (const req of await cache.keys()) if (new URL(req.url).pathname.startsWith(`${scope.pathname}${NEW_SCREEN}/`)) await cache.delete(req);
}

const STATIC = /\.(?:webp|png|jpe?g|svg|woff2?|mp3|ogg|wav|webmanifest)$/i;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (path.startsWith('ws') || path.startsWith('presets') || path.startsWith('admin')) return;
  if (path === NEW_SCREEN || path.startsWith(`${NEW_SCREEN}/`)) return;
  if (req.mode === 'navigate') event.respondWith(page(req));
  else if (path.startsWith('assets/')) event.respondWith(cacheFirst(req));
  else if (STATIC.test(url.pathname)) event.respondWith(staleWhileRevalidate(req, event));
});

/** The page: the network (up to 3 s), kept as the one index of the site; without the network — the kept one. */
async function page(req) {
  const cache = await caches.open(PAGE);
  try {
    const res = await Promise.race([fetch(req), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 3000))]);
    if (res.ok) await cache.put(INDEX, res.clone());
    return res;
  } catch {
    // «Витрина» and «?pokaz»: the page of the same build as the files kept for the show, not a newer one without its files
    const query = new URL(req.url).searchParams;
    const show = (query.has('vitrina') || query.has('pokaz')) && (await caches.match(INDEX, { cacheName: SHOW }));
    return show || ((await cache.match(INDEX)) ?? fetch(req));
  }
}

/** The kept file, or the one kept for the show (listed by its name: «picture.webp?no-inline» of the build is the same file). */
async function kept(cache, req) {
  return (await cache.match(req)) ?? (await caches.match(req, { cacheName: SHOW, ignoreSearch: true }));
}

async function cacheFirst(req) {
  const cache = await caches.open(FILES);
  const hit = await kept(cache, req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await keep(cache, req, res.clone());
  return res;
}

async function staleWhileRevalidate(req, event) {
  const cache = await caches.open(FILES);
  const hit = await kept(cache, req);
  const fresh = fetch(req).then(async (res) => {
    if (res.ok) await keep(cache, req, res.clone());
    return res;
  });
  if (hit) {
    event.waitUntil(fresh.catch(() => undefined));
    return hit;
  }
  return fresh;
}

/** Keeps a file; past MAX_FILES the oldest go (old builds leave their hashed files behind). */
async function keep(cache, req, res) {
  await cache.put(req, res);
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_FILES))) await cache.delete(old);
}
