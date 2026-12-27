// Frames of a look 2 animation at given moments (real time), glued in one row.
//   node docs/ui/look2/scripts/frames.mjs <style> <volley|sink|legend> <ms,ms,...> [phone|pc] [out.png]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [style, kind, list, dev = 'phone', out = `report/stil-i-animacii/frames/${process.argv[2]}-${process.argv[3]}-${process.argv[5] || 'phone'}.png`] = process.argv.slice(2);
const [w, h] = dev === 'pc' ? [1440, 900] : [390, 844];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: w, height: h } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`http://127.0.0.1:8765/docs/ui/look2/table.html?style=${style}&screen=my&anim=${kind}`, { waitUntil: 'networkidle' });
await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
const ms = list.split(',').map(Number), files = [];
await p.evaluate(k => { window.__t0 = performance.now(); window.ANIM.play(k); }, kind);
for (const [i, t] of ms.entries()) {
  const now = await p.evaluate(() => performance.now() - window.__t0); if (t > now) await p.waitForTimeout(t - now);
  const f = `/tmp/fr-${i}.png`; await p.screenshot({ path: f }); files.push(f);
}
await b.close();
execFileSync('mkdir', ['-p', out.replace(/\/[^/]*$/, '')]);
execFileSync('python3', ['-c', `
from PIL import Image
ims=[Image.open(f) for f in ${JSON.stringify(files)}];W,H=ims[0].size;g=12
s=Image.new('RGB',(len(ims)*W+(len(ims)+1)*g,H+2*g),(28,27,25))
for i,im in enumerate(ims): s.paste(im.convert('RGB'),(g+i*(W+g),g))
s.save('${out}')`]);
console.log(out); if (errs.length) console.log('ERRORS', errs);
