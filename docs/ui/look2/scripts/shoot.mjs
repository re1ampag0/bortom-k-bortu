// Shoots the look 2 styles. Needs a static server at the repo root: python3 -m http.server 8765 --bind 127.0.0.1
//   node docs/ui/look2/scripts/shoot.mjs <style,style|all> [--screens my,enemy,card,menu,win] [--dev phone,pc] [--out dir] [--dpr 1]
// Also: --strip (5 phone screens in one row), --sheet (the icon and component sheet).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const BASE = 'http://127.0.0.1:8765/docs/ui/look2/';
const ALL = fs.readdirSync(new URL('../styles/', import.meta.url)).filter(d => !d.startsWith('.'));
const styles = (args[0] || 'all') === 'all' ? ALL : args[0].split(',');
const screens = opt('--screens', 'my').split(','), devs = opt('--dev', 'phone,pc').split(',');
const out = opt('--out', 'report/stil-i-animacii/shots'), dpr = +opt('--dpr', 1);
const SIZE = { phone: [390, 844], pc: [1440, 900] };
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const errs = [];
async function shot(url, w, h, path, full = false) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  p.on('pageerror', e => errs.push(`${url}: ${e.message}`));
  p.on('requestfailed', r => errs.push(`${url}: 404 ${r.url()}`));
  p.on('console', m => { if (m.type() === 'error') errs.push(`${url}: ${m.text()}`); });
  await p.goto(BASE + url, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150);
  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  if (sw > w) errs.push(`${url}: horizontal scroll ${sw} > ${w}`);
  await p.screenshot({ path, fullPage: full }); await p.close(); console.log(path);
}
for (const s of styles) {
  for (const sc of screens) for (const d of devs) await shot(`table.html?style=${s}&screen=${sc}`, ...SIZE[d], `${out}/${s}-${sc}-${d}.png`);
  if (args.includes('--sheet')) await shot(`sheet.html?style=${s}`, 1500, 1000, `${out}/${s}-sheet.png`, true);
}
await b.close();
if (args.includes('--strip')) {
  const { execFileSync } = await import('node:child_process');
  for (const s of styles) execFileSync('python3', ['-c', `
import sys
from PIL import Image
ims=[Image.open(f'${out}/${s}-{k}-phone.png') for k in ${JSON.stringify(screens)}]
W,H=ims[0].size;g=24
sheet=Image.new('RGB',(len(ims)*W+(len(ims)+1)*g,H+2*g),(28,27,25))
for i,im in enumerate(ims): sheet.paste(im.convert('RGB'),(g+i*(W+g),g))
sheet.save('${out}/${s}-strip.png')`]);
}
if (errs.length) console.log('ERRORS:\n' + errs.join('\n'));
