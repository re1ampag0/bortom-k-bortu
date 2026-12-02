// The game's card pictures from the PRINT scenes (scenes/portrait.cjs: the accepted print scene of a card, else its
// earlier portrait scene — exactly what tools/print puts on the printed card), without text, glass or frame.
// The printed picture is upright (200 x 280); the game shows a landscape 5:3 frame (600 x 360 box in CardArt.tsx).
//
//   node tools/card-art/export-online.mjs --out <dir> [--set decks|sea|all] [--only "Ядра,Анжелика"] [--mode a|b] [--shift 32] [--q 70] [--tq 80]
// (needs python3 with Pillow: tools/card-art/encode-webp.py packs the WebP; CHROMIUM_PATH=/opt/pw-browsers/chromium in the cloud)
//
// --mode a (default) — the top of the upright scene, where the print layout keeps what the card is about (0-45 % of the
//            height): a 200 x 120 window, 32 units (of 280) down from the top (--shift), SHIFT[name] for a card of its own.
// --mode b — more of the scene: a taller window (y 8..168) at full height in the middle of the 5:3 frame; the scenes
//            stop at their 200-unit width, so the sides are the picture's own blurred, darkened copy.
// Writes <slug>.webp 1200 x 720 and thumb/<slug>.webp 240 x 144 (the sizes the game had), and manifest.json when the
// whole set is exported. Quality 70 / 80 keeps the 81 deck pictures at the weight of the earlier set (report in the PR).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const P = require('./scenes/portrait.cjs');
const { chromium } = (() => { try { return require('playwright'); } catch { return require('@playwright/test'); } })();
const launch = () => chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i < 0 ? def : args[i + 1]; };
const out = path.resolve(opt('--out', path.join(root, 'report/print-art-online/out')));
const set = opt('--set', 'decks');
const mode = opt('--mode', 'a');
const Q = opt('--q', '70'), TQ = opt('--tq', '80');
const pngDir = path.join(out, '.png');
const SHIFT0 = Number(opt('--shift', '32'));
const only = opt('--only', '') ? new Set(opt('--only', '').split(',').map(s => s.trim())) : null;

const T = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const slug = n => n.toLowerCase().split('').map(c => T[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Units (of 280) to move the 5:3 window down from the top, where a scene's subject sits lower than the top 120. */
export const SHIFT = {
  // the review of 2.12 (one reviewer over all 98 crops): heads, hats, raised hands and the key object kept whole
  'Ловкость рук': 8, 'Право на переговоры': 16, 'Гиббс за штурвалом': 20, 'Обезьянка Джек': 18, 'Безумный план': 16,
  'Тёрнер и Суонн': 16, 'Поднять флаги!': 10, 'На абордаж!': 20, 'Ужас Карибского моря': 18, 'Пленная русалка': 12,
  'Зомби у пушек': 22, 'Зомби-офицеры': 16, 'Подкуп': 20, 'Абордаж рыболюдей': 14, 'Чёрная метка': 20,
  'Сто лет службы': 12, 'Жатва': 12, 'Тортуга': 24,
  'Кукла вуду': 24, 'Вербовка утопленников': 24, 'Норрингтон на борту': 24, 'Ответ из пучины': 18,
};

const data = JSON.parse(fs.readFileSync(path.join(root, 'data/game-data.json'), 'utf8'));
const cards = new Map();
if (set === 'decks' || set === 'all') for (const [deck, list] of Object.entries(data.decks)) for (const c of list) {
  if (only && !only.has(c.name)) continue;
  const known = cards.get(c.name);
  if (known) { if (!known.decks.includes(deck)) known.decks.push(deck); continue; }
  cards.set(c.name, { file: slug(c.name) + '.webp', type: c.type, decks: [deck] });
}
if (set === 'sea' || set === 'all') for (const c of data.sea) if (!only || only.has(c.name)) cards.set(c.name, { file: slug(c.name) + '.webp', type: 'МОРЕ', decks: ['sea'] });
if (!cards.size) { console.error('no cards matched'); process.exit(1); }
const missing = [...cards.keys()].filter(n => !P.has(n));
if (missing.length) { console.error('no print scene: ' + missing.join(', ')); process.exit(1); }

function fontFaces() {
  const css = [];
  for (const [family, pkg, w] of [['Alegreya SC', 'alegreya-sc', 400], ['Alegreya SC', 'alegreya-sc', 700], ['Alegreya', 'alegreya', 400], ['Alegreya', 'alegreya', 700]]) for (const sub of ['cyrillic', 'latin']) {
    const f = path.join(root, `node_modules/@fontsource/${pkg}/files/${pkg}-${sub}-${w}-normal.woff2`);
    if (fs.existsSync(f)) css.push(`@font-face{font-family:'${family}';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(f).toString('base64')}) format('woff2')}`);
  }
  return css.join('');
}

const B_TOP = 8, B_H = 160;
/** The SVG and its box (in picture units) for one card. */
function scene(name) {
  if (mode === 'b') {
    // the scenes stop at their 200-unit width (nothing is drawn past it), so a wider frame is made in the raster:
    // a taller window of the scene (B_TOP..B_TOP+B_H) in the middle, its own blurred, darkened copy at the sides
    const vh = B_TOP + B_H;
    return { svg: P.portrait(name, { vh }), w: 200, h: vh, crop: B_TOP, wide: true };
  }
  const dy = SHIFT[name] ?? SHIFT0;
  return { svg: P.portrait(name, { vh: 120 + dy }), w: 200, h: 120 + dy, crop: dy };
}

fs.rmSync(pngDir, { recursive: true, force: true }); fs.mkdirSync(pngDir, { recursive: true });
const browser = await launch();
const S = 6; // 200 units -> 1200 px
const page = await (await browser.newContext({ viewport: { width: 400, height: 300 }, deviceScaleFactor: S })).newPage();
await page.setContent(`<style>${fontFaces()} html,body{margin:0;background:#101010}#p>svg{display:block;width:100%;height:100%}</style><div id="p"></div>`);
const manifest = {};
let n = 0;
for (const [name, c] of cards) {
  const { svg, w, h, crop, wide } = scene(name);
  await page.evaluate(([s, w, h]) => { const p = document.getElementById('p'); p.style.width = w + 'px'; p.style.height = h + 'px'; p.innerHTML = s; }, [svg, w, h]);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...Array.from(document.querySelectorAll('image')).map(i => i.decode?.().catch(() => undefined))]));
  await page.waitForTimeout(150);
  const shot = await page.screenshot({ clip: { x: 0, y: crop, width: w, height: h - crop } });
  // to 1200 x 720 in the browser (B also builds its blurred sides here); the WebP is packed by encode-webp.py
  const enc = await page.evaluate(async ({ b64, wide }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const w = 1200, h = 720, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
    g.fillStyle = '#101010'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
    if (wide) {
      // sides: the picture scaled to cover the frame, blurred and darkened; the sharp picture at full height in the middle
      const k = w / img.width, bh = img.height * k; g.filter = `blur(${(w / 60).toFixed(1)}px) brightness(.55)`;
      g.drawImage(img, 0, (h - bh) / 2, w, bh); g.filter = 'none';
      const sw = img.width * h / img.height, x0 = (w - sw) / 2;
      for (const [a, b] of [[x0 - w * .03, x0], [x0 + sw + w * .03, x0 + sw]]) { const sh = g.createLinearGradient(a, 0, b, 0); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = sh; g.fillRect(Math.min(a, b), 0, w * .03, h); }
      g.drawImage(img, x0, 0, sw, h);
    } else g.drawImage(img, 0, 0, w, h);
    return cv.toDataURL('image/png').split(',')[1];
  }, { b64: shot.toString('base64'), wide: !!wide });
  fs.writeFileSync(path.join(pngDir, c.file.replace(/\.webp$/, '.png')), Buffer.from(enc, 'base64'));
  manifest[name] = c; n++;
}
await browser.close();
if (!only) fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
const { execFileSync } = await import('node:child_process');
process.stdout.write(execFileSync(process.env.PYTHON || 'python3', [path.join(here, 'encode-webp.py'), pngDir, out, Q, TQ]));
if (!args.includes('--keep-png')) fs.rmSync(pngDir, { recursive: true, force: true });
console.log(`${n} pictures, mode ${mode}${mode === 'a' ? `, shift ${SHIFT0}` : ''}`);
