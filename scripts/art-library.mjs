#!/usr/bin/env node
// art-library: builds src/ui/art/library/ — the best drawings that are not in integration yet, taken from other branches
// with `git show` (nothing of those branches is edited):
//   ships/  — the four ships of the game from the print kit's parametric ship (claude/fervent-fermat-pzvh53, PR #100:
//             tools/card-art/scenes/kit/ship.cjs): shrouds with ratlines and stays, yards and sails in light and shade,
//             planking, gun ports, the stern with lit lanterns, flags in the wind; light from the upper left (RULES.md 3.2).
//             <ship>.svg — the ship alone on a transparent ground (the source, 0.5–1.1 MB; integration has this ship only
//             as rasters: docs/ui/look/assets/ships/*.webp, so a plain WebP of it is not made here); <ship>-sea.webp — with
//             sky, water, wake and reflection, 800 px wide (the SVG of the sea view is 0.7–1.6 MB, so only its raster is
//             kept); <ship>-silhouette.svg — one flat tone, for the 64 px blind check.
//             WebP is encoded by the browser's own canvas (as tools/card-art/export.mjs does), no image library.
//   icons/  — the engraved icons of the print kit (#100: tools/print/parts/icons.ts, icons-story.ts), sepia, 100×100,
//             ONLY those that integration does not have yet: the same drawings are already there as
//             docs/ui/proto/assets/svg/icon-<name>.svg (checked against the integration tree on every run);
//   types/  — the Soul flask of the print cards (#100: docs/mockups/print/icons/soul-flask.svg, byte for byte; integration
//             has it only as rasters docs/ui/proto/assets/icons/flask*.webp; the four type medals of that folder are
//             already there as docs/mockups/menus/assets/icons/ic_t_*.svg, so they are not copied).
//   Files of the library that the run no longer makes are removed (the folder is generated, nothing in it is hand-made).
//
//   node scripts/art-library.mjs            # rebuild everything (same output every time: the kit is seeded)
//   node scripts/art-library.mjs --check    # only report what would change
//
// The source commit is pinned (SOURCE below) so a later push to #100 does not change the library silently.

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = '99b54b1f'; // claude/fervent-fermat-pzvh53 (PR #100), 08.12
const out = join(root, 'src/ui/art/library');
const check = process.argv.includes('--check');
const BASE = 'origin/integration/2026-12'; // what the library must not repeat

const git = (...a) => execFileSync('git', a, { cwd: root, maxBuffer: 256 << 20, stdio: ['pipe', 'pipe', 'ignore'] });
try { git('cat-file', '-e', SOURCE + '^{commit}'); } catch {
  git('fetch', '-q', 'origin', 'claude/fervent-fermat-pzvh53:refs/remotes/origin/claude/fervent-fermat-pzvh53');
}
const tmp = join(tmpdir(), 'art-library-' + process.pid);
mkdirSync(tmp, { recursive: true });
const paths = ['tools/card-art/scenes/kit', 'tools/print/parts/icons.ts', 'tools/print/parts/icons-kit.ts', 'tools/print/parts/icons-story.ts', 'tools/print/strokes.ts', 'docs/mockups/print/icons'];
execFileSync('tar', ['-x', '-C', tmp], { input: git('archive', SOURCE, ...paths) });

const files = {}; // relative path → text or Buffer
const rasters = []; // [rel, svg, width]
const put = (rel, text) => { files[rel] = text; };
const clean = (svg) => svg.replace(/\s+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim() + '\n';

// ---------- ships ----------
const K = createRequire(import.meta.url)(join(tmp, 'tools/card-art/scenes/kit/index.cjs'));
const LIGHT = { time: 'day', haze: .3, key: { type: 'sun', az: 230, el: 45, color: '#fff3d6', power: 1 }, fill: { color: '#8fb4d8', power: .5 } };
const SHIPS = { pearl: 'Чёрная жемчужина', revenge: 'Месть королевы Анны', endeavour: 'Индевор', dutch: 'Летучий голландец' };
for (const kind of Object.keys(SHIPS)) {
  const b0 = K.shipBox(kind, { x: 0, y: 0, scale: 1 });
  const sc = Math.min(180 / b0.w, 150 / b0.h);
  const b = K.shipBox(kind, { x: 0, y: 0, scale: sc });
  const x = 100 - (b.x0 + b.x1) / 2, y = 170;
  const L = K.makeLight(LIGHT, { horizon: 120 });
  const u = 'lib' + kind[0];
  const top = Math.floor(y + b.top - 4), h = Math.ceil(b.h + 8); // the hull is cut at the waterline (y)
  const ship = K.ship(u, L, { kind, x, y, scale: sc, detail: 'near', lights: true });
  put(`ships/${kind}.svg`, clean(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${top} 200 ${h}">${ship}</svg>`));
  const sea = K.sky(u + 's', L, { horizon: 120 }) + K.sunMoon(u + 's', L) + K.cloudBank(u + 's', L, { y: 106, h: 16, x0: 0, x1: 200, n: 4, seed: 5, far: .6 })
    + K.water(u + 's', L, { horizon: 120, bottom: 200 }) + K.ship(u + 's', L, { kind, x, y, scale: sc, detail: 'near', lights: true, wake: true, reflect: true });
  rasters.push([`ships/${kind}-sea.webp`, (`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${Math.min(top, 40)} 200 ${200 - Math.min(top, 40)}">${sea}</svg>`), 800]);
  put(`ships/${kind}-silhouette.svg`, clean(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${top} 200 ${h}">${K.shipSilhouette(kind, { x, y, scale: sc, u: u + 'k' })}</svg>`));
}

// ---------- engraved icons ----------
const { build } = await import('esbuild');
const bundle = join(tmp, 'icons.mjs');
await build({ entryPoints: [join(tmp, 'tools/print/parts/icons.ts')], bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'silent', external: ['@playwright/test'] });
const I = await import(pathToFileURL(bundle).href);
// If the prototype folder leaves integration (docs/integration/docs-diet.md proposes moving docs/ui/proto to a release
// archive), the icons are nowhere in the repository any more, and the library takes all of them.
let inBase = new Set();
try { inBase = new Set(git('ls-tree', '--name-only', BASE + ':docs/ui/proto/assets/svg').toString().split('\n')); }
catch { console.log('art-library: docs/ui/proto/assets/svg нет в ' + BASE + ' — беру все значки'); }
const NEW_ICONS = I.ICON_NAMES.filter((n) => !inBase.has(`icon-${n}.svg`));
for (const name of NEW_ICONS) put(`icons/${name}.svg`, clean(I.iconSvg(name, 100, I.TONE.sepia).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"').replace(/xmlns="[^"]+" xmlns=/, 'xmlns=')));
const titles = Object.fromEntries(NEW_ICONS.map((n) => [n, I.ICON_TITLES[n] || n]));
// The four type medals (ic_t_*.svg) are already in main as docs/mockups/menus/assets/icons/ (same bytes): not copied.
for (const f of ['soul-flask'])
  put(`types/${f}.svg`, readFileSync(join(tmp, 'docs/mockups/print/icons', f + '.svg'), 'utf8'));

// ---------- index.ts ----------
const q = (s) => JSON.stringify(s);
put('index.ts', `// The art library (window «Свод рисунка», scripts/art-library.mjs — do not edit by hand, rebuild instead).
// The best drawings that are not on the site yet, from other branches; nothing here is used by the game until a window
// that owns a screen imports it (behind ?look=v3). Where each piece comes from and its status: docs/art/MAP.md.
// Source: claude/fervent-fermat-pzvh53 (PR #100) @ ${SOURCE}.

/** './ships/pearl-sea.webp' → 'pearl-sea.webp' (ships keep the extension: the same ship comes as SVG and WebP). */
const url = (m: Record<string, string>, dir: string, ext = false): Record<string, string> =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => { const n = k.slice(dir.length + 3); return [ext ? n : n.replace(/\.svg$/, ''), v]; }));

/** The four ships, light from the upper left: the SVG source, at sea 800 px WebP, a flat silhouette.
 *  A plain raster of the ship alone is in integration: docs/ui/look/assets/ships/<ship>-day.webp. */
export const LIBRARY_SHIPS = url(import.meta.glob<string>('./ships/*.{svg,webp}', { eager: true, query: '?url', import: 'default' }), 'ships', true);
export type LibraryShip = ${Object.keys(SHIPS).map(q).join(' | ')};
export const SHIP_NAMES: Record<LibraryShip, string> = ${JSON.stringify(SHIPS)};
export const shipArt = (kind: LibraryShip, view: 'svg' | 'sea' | 'silhouette' = 'svg'): string =>
  LIBRARY_SHIPS[{ svg: \`\${kind}.svg\`, sea: \`\${kind}-sea.webp\`, silhouette: \`\${kind}-silhouette.svg\` }[view]];

/** The engraved icons of the print kit that integration lacks, 100×100, sepia
 *  (the other ${I.ICON_NAMES.length - NEW_ICONS.length} are in docs/ui/proto/assets/svg/icon-<name>.svg). */
export const LIBRARY_ICONS = url(import.meta.glob<string>('./icons/*.svg', { eager: true, query: '?url', import: 'default' }), 'icons');
export type LibraryIcon = ${NEW_ICONS.map(q).join(' | ')};
export const ICON_TITLES: Record<LibraryIcon, string> = ${JSON.stringify(titles)};

/** The Soul flask of the print cards (the type medals are in docs/mockups/menus/assets/icons/). */
export const LIBRARY_TYPES = url(import.meta.glob<string>('./types/*.svg', { eager: true, query: '?url', import: 'default' }), 'types');
`);

// ---------- rasters (browser canvas → WebP) ----------
{
  const { chromium } = await import('playwright');
  const browser = await chromium.launch(existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = await browser.newPage();
  for (const [rel, svg, w] of rasters) {
    const b64 = await page.evaluate(async ([svg, w]) => {
      const img = new Image(); img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg))); await img.decode();
      const vb = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number), h = Math.round(w * vb[3] / vb[2]);
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
      return c.toDataURL('image/webp', 0.82).split(',')[1];
    }, [svg, w]);
    files[rel] = Buffer.from(b64 || '', 'base64');
    if (!files[rel].length) throw new Error('empty raster: ' + rel);
  }
  await browser.close();
}

// ---------- write ----------
let changed = 0;
const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);
const OWN = /^(ships|icons|types)\/|^index\.ts$/; // the *-v3 folders belong to their own generators (scripts/art-ships-v3.py …)
for (const p of walk(out)) {
  const rel = relative(out, p).split('\\').join('/');
  if (rel in files || !OWN.test(rel)) continue;
  changed++;
  console.log('  убрать: ' + rel);
  if (!check) rmSync(p);
}
for (const [rel, text] of Object.entries(files)) {
  const p = join(out, rel);
  const old = existsSync(p) ? readFileSync(p) : null;
  if (old && Buffer.compare(old, Buffer.from(text)) === 0) continue;
  changed++;
  if (!check) { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); }
}
rmSync(tmp, { recursive: true, force: true });
const kb = (n) => (n / 1024).toFixed(1) + ' КБ';
const size = (t) => (typeof t === 'string' ? Buffer.byteLength(t) : t.length);
const total = Object.values(files).reduce((s, t) => s + size(t), 0);
console.log(`art-library: ${Object.keys(files).length} файлов, ${kb(total)}; изменено: ${changed}${check ? ' (только проверка)' : ''}`);
for (const dir of ['ships', 'icons', 'types']) {
  const fs = Object.entries(files).filter(([r]) => r.startsWith(dir + '/'));
  console.log(`  ${dir}: ${fs.length} файлов, ${kb(fs.reduce((s, [, t]) => s + size(t), 0))}, самый большой ${kb(Math.max(...fs.map(([, t]) => size(t))))}`);
}
if (check && changed) process.exit(1);
