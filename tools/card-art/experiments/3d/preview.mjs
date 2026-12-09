// Render SVG fragments (or whole SVG files) side by side to one PNG, for looking at the hands.
//   node preview.mjs --out a.png --view "x y w h" --px 600 [--bg #30241a] frag1.svg frag2.svg …
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require('@playwright/test'); } catch { return require('playwright'); } })();
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const out = opt('--out', 'preview.png'), view = opt('--view', '0 0 200 280').split(/\s+/).map(Number), px = Number(opt('--px', '600')), bg = opt('--bg', '#3a2a1c');
const files = args;
const h = Math.round(px * view[3] / view[2]);
const cells = files.map(f => { let s = fs.readFileSync(f, 'utf8'); if (!s.trim().startsWith('<svg')) s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(' ')}" width="${px}" height="${h}"><rect x="-1000" y="-1000" width="3000" height="3000" fill="${bg}"/>${s}</svg>`;
  else s = s.replace(/viewBox="[^"]*"/, `viewBox="${view.join(' ')}"`).replace(/width="[^"]*"/, `width="${px}"`).replace(/height="[^"]*"/, `height="${h}"`);
  return `<div style="display:inline-block;margin:0 4px 0 0">${s}</div>`; }).join('');
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage({ viewport: { width: (px + 4) * files.length, height: h } });
await page.setContent(`<html><body style="margin:0;background:#fff;white-space:nowrap">${cells}</body></html>`);
await page.screenshot({ path: out });
await browser.close();
console.log(out);
