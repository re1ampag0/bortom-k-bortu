// Shoots the look prototypes. Needs a static server at the repo root: python3 -m http.server 8765 --bind 127.0.0.1
//   node docs/ui/look/scripts/shoot.mjs <style,style|all> [--screens my,enemy,card,menu] [--sheet] [--out report/look] [--dpr 1]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const BASE = 'http://127.0.0.1:8765/docs/ui/look/';
const ALL = fs.readdirSync(new URL('../styles/', import.meta.url)).filter(d => !d.startsWith('.'));
const styles = (args[0] || 'all') === 'all' ? ALL : args[0].split(',');
const screens = opt('--screens', 'my').split(','), out = opt('--out', 'report/look'), dpr = +opt('--dpr', 1);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const errs = [];
for (const s of styles) {
  for (const sc of screens) for (const [dev, w, h] of [['phone', 390, 844], ['pc', 1440, 900]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    p.on('pageerror', e => errs.push(`${s}/${sc}/${dev}: ${e.message}`));
    p.on('requestfailed', r => errs.push(`${s}/${sc}/${dev}: 404 ${r.url()}`));
    await p.goto(`${BASE}table.html?style=${s}&screen=${sc}`, { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: `${out}/${s}-${sc}-${dev}.png` }); await p.close();
    console.log(`${out}/${s}-${sc}-${dev}.png`);
  }
  if (args.includes('--sheet')) {
    const p = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
    p.on('pageerror', e => errs.push(`${s}/sheet: ${e.message}`));
    await p.goto(`${BASE}sheet.html?style=${s}`, { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/${s}-sheet.png`, fullPage: true }); await p.close();
    console.log(`${out}/${s}-sheet.png`);
  }
}
await b.close();
if (errs.length) { console.log('ERRORS:\n' + errs.join('\n')); }
