// Numbers for the "why are hands and faces angular" question (docs/ideas/card-art-quality.md).
// Renders isolated people parts — the small hand of a card's figure (s = 2, ~19 units long, six poses) and a head in
// three quarters (r = 13) — from a library (the accepted one, print/lib/people.cjs, and the experiment,
// people-smooth.cjs), on a transparent page at PX px per unit; contour.py then traces each silhouette and counts the
// kinks (the tangent turning more than 15 degrees within 0.3 units, about one printed pixel at 300 dpi).
//   node tools/card-art/experiments/smooth/measure.mjs [--out report/art/measure] [--px 40]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require('@playwright/test'); } catch { return require('playwright'); } })();
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const out = path.resolve(opt('--out', 'report/art/measure')), PX = +opt('--px', 40);
const LIBS = { old: require('../../scenes/print/lib/people.cjs'), new: require('./people-smooth.cjs') };
fs.mkdirSync(out, { recursive: true });

const parts = H => {
  const tone = H.skinTone('tan'), light = [-.5, -.86], R = [];
  const hand = (name, o) => { const h = H.hand3('m' + name, Object.assign({ at: [20, 20], a: -20, s: 2, tone, light, sw: .36 }, o));
    R.push({ name: 'hand-' + name, box: [6, 2, 34, 34], svg: h.back + h.front }); };
  hand('relaxed', { pose: 'relaxed' });
  hand('open', { pose: 'open' });
  hand('point', { pose: 'point' });
  hand('pinch', { pose: 'pinch' });
  hand('fist', { pose: 'wrap', r: .8, roll: 30 });
  hand('hold', { pose: 'hold', roll: -40 });
  const hd = H.head34('mh', { c: [20, 20], r: 13, turn: .45, skin: 'tan', light, hair: { style: 'short', color: '#2a1c12' } });
  R.push({ name: 'head', box: [2, 2, 36, 40], svg: hd.svg });
  return R;
};

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const list = [];
for (const [lib, H] of Object.entries(LIBS)) for (const p of parts(H)) {
  const [x, y, w, h] = p.box, W = w * PX, Hh = h * PX;
  for (const mode of ['sil', 'col']) {
    const page = await browser.newPage({ viewport: { width: W, height: Hh } });
    // sil: as drawn on a transparent page (contour.py keeps alpha > 0.5: faint halos drop out); col: on white
    const css = '';
    await page.setContent(`<body style="margin:0;background:${mode === 'sil' ? 'transparent' : '#fff'}">${css}<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh}" viewBox="${x} ${y} ${w} ${h}">${p.svg}</svg>`);
    const f = path.join(out, `${lib}-${p.name}-${mode}.png`);
    await page.screenshot({ path: f, omitBackground: mode === 'sil' }); await page.close();
    if (mode === 'sil') list.push({ lib, name: p.name, file: f, px: PX });
  }
}
await browser.close();
fs.writeFileSync(path.join(out, 'list.json'), JSON.stringify(list, null, 1));
console.log(`${list.length} silhouettes -> ${path.relative(process.cwd(), out)}`);
