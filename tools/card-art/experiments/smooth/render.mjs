// Renders experiment copies of print scenes through the same portrait() pipeline as export.mjs --portrait, without
// touching the accepted scenes: each copy replaces its card in portrait.cjs's PRINT table in this process only.
//   node tools/card-art/experiments/smooth/render.mjs <scene.cjs> [<scene.cjs> …] [--out report/art/exp] [--scale 3] [--suffix -new]
// (PEOPLE_LIB=old makes the copies load the accepted people.cjs — a check that a copy matches its original.)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require('@playwright/test'); } catch { return require('playwright'); } })();
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const files = args.filter((a, i) => a.endsWith('.cjs') && !['--out', '--scale', '--suffix'].includes(args[i - 1]));
const out = path.resolve(opt('--out', 'report/art/exp')), scale = +opt('--scale', 3), suffix = opt('--suffix', '');
const P = require('../../scenes/portrait.cjs');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
for (const file of files) {
  const m = require(path.resolve(file)), key = m.name + (m.variant && m.variant !== 'a' ? '#' + m.variant : '');
  P.PRINT[key] = Object.assign({ file: path.basename(file) }, m, { status: 'accepted' });
  const svg = P.portrait(m.name), W = 200 * scale, H = 280 * scale;
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(`<body style="margin:0"><div style="width:${W}px;height:${H}px">${svg}</div></body>`);
  const f = path.join(out, path.basename(file, '.cjs') + suffix + '.png');
  await page.screenshot({ path: f }); await page.close();
  console.log(path.relative(process.cwd(), f), `${W}x${H}`);
}
await browser.close();
