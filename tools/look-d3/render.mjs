// Renders the still pictures of the look d3 «Живое море» to webp in src/ui/look-d3/art/ (and a PNG copy for checks).
//   node tools/look-d3/render.mjs [--only name,name] [--png report/animacii/d3/art]
// Chromium draws the SVG of tools/look-d3/scene.cjs at the target size; Pillow (python3) writes the webp.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const S = require('./scene.cjs');

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const only = opt('--only', '').split(',').filter(Boolean);
const pngDir = path.resolve(opt('--png', 'report/animacii/d3/art'));
const outDir = path.resolve('src/ui/look-d3/art');
fs.mkdirSync(pngDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

// the horizon of the table in units (phone 215 × 466, laptop 683 × 384) and the x of the sun over it
const HZ = { phone: 102, wide: 107 };
const sunX = (w, hz) => S.d3Light('dusk', { horizon: hz, cx: w / 2, f: w * .45 }, S.TABLE_SUN).L.source.x;
const SHIPS = { pearl: 'Ж', revenge: 'М', endeavour: 'И', dutch: 'Г' };
// a ship sprite box: 300 × 270 units, the waterline at 178; the hull ~150 units long (scale 1.45); the ship is centred
// by its own extent (bowsprit to ensign), so every kind sits in the middle of its box
const SHIP_BOX = { w: 300, h: 270, wl: 178 };
const SHIP_SCALE = 1.45;
const shipX = (kind, flip) => { const b = S.K.shipBox(kind, { x: 150, y: SHIP_BOX.wl, scale: SHIP_SCALE, flip }); return 150 - ((b.x0 + b.x1) / 2 - 150); };
// the damaged sails: the kit's own conditions of cloth, one step worse than the ship's own (the Pearl's are torn already)
const WORSE = { whole: 'torn', torn: 'rags', fringe: 'rags', strips: 'strips', mended: 'torn' };

/** name → { w, h (units), px (output width), svg(), q (webp quality), alpha } */
const JOBS = {
  // the table (round 2): the horizon in the picture just over the waterline of the far row — 21.9 % of the height on the
  // phone, 27.9 % on the laptop (d3.css --d3-hz); the sea card picks the sky: sea (the sunset), storm, fog
  ...Object.fromEntries(['sea', 'storm', 'fog'].flatMap((k) => [
    [`${k}-phone`, () => ({ w: 215, h: 466, px: 860, q: 78, svg: () => S.tableScene({ w: 215, h: 466, hz: HZ.phone, kind: k === 'sea' ? 'dusk' : k }).svg })],
    [`${k}-wide`, () => ({ w: 683, h: 384, px: 1366, q: 78, svg: () => S.tableScene({ w: 683, h: 384, hz: HZ.wide, kind: k === 'sea' ? 'dusk' : k }).svg })],
  ])),
  // the live layers of the table (transparent): two sets of sun flecks on the water under the horizon (the column under
  // the sun), a seamless tile of swell, the shadows of clouds, a seamless strip of clouds drifting in the sky
  'glint-phone-a': () => ({ w: 215, h: 466 - HZ.phone, px: 860, q: 75, alpha: true, svg: () => S.glints({ w: 215, h: 466 - HZ.phone, seed: 41, glitter: sunX(215, HZ.phone), column: true }) }),
  'glint-phone-b': () => ({ w: 215, h: 466 - HZ.phone, px: 860, q: 75, alpha: true, svg: () => S.glints({ w: 215, h: 466 - HZ.phone, seed: 42, glitter: sunX(215, HZ.phone), column: true }) }),
  'glint-wide-a': () => ({ w: 683, h: 384 - HZ.wide, px: 1366, q: 75, alpha: true, svg: () => S.glints({ w: 683, h: 384 - HZ.wide, seed: 43, glitter: sunX(683, HZ.wide), column: true }) }),
  'glint-wide-b': () => ({ w: 683, h: 384 - HZ.wide, px: 1366, q: 75, alpha: true, svg: () => S.glints({ w: 683, h: 384 - HZ.wide, seed: 44, glitter: sunX(683, HZ.wide), column: true }) }),
  'sky-clouds': () => ({ w: 400, h: 70, px: 1000, q: 75, alpha: true, svg: () => S.skyClouds({ w: 400, h: 70, seed: 9 }) }),
  'swell-tile': () => ({ w: 400, h: 300, px: 800, q: 75, alpha: true, svg: () => S.swellTile({ w: 400, h: 300, seed: 51 }) }),
  'cloud-shade': () => ({ w: 400, h: 300, px: 600, q: 70, alpha: true, svg: () => S.cloudShade({ w: 400, h: 300, seed: 61 }) }),
  // the menu: the sky of the sunset and the sea under it
  // the phone (round 2): the title in the sky (0–155 px of 932), the ships in the middle of the screen (the hero), the menu
  // hugs the bottom edge from 690 px — the near ship's waterline at 600 px, its reflection over the first pill
  'menu-phone': () => ({ w: 215, h: 466, px: 860, q: 80, svg: () => S.menuScene({ w: 215, h: 466, hz: 118, ships: [
    ['dutch', .84, .262, .15, true, 'far'], ['endeavour', .17, .258, .13, false, 'far'], ['revenge', .74, .43, .3, true, 'far'], ['pearl', .36, .645, .6, false, 'near']] }) }),
  'menu-wide': () => ({ w: 683, h: 384, px: 1366, q: 80, svg: () => S.menuScene({ w: 683, h: 384, hz: 150, ships: [
    ['endeavour', .58, .425, .17, true, 'far'], ['dutch', .93, .45, .22, true, 'far'], ['revenge', .8, .505, .3, true, 'far'], ['pearl', .11, .53, .5, false, 'near']] }) }),
};
const GEO = {};
for (const kind of Object.keys(SHIPS)) {
  for (const flip of [false, true]) {
    const x = shipX(kind, flip);
    for (const torn of [false, true]) {
      JOBS[`ship-${kind}${flip ? '-r' : ''}${torn ? '-torn' : ''}`] = () => ({
        ...SHIP_BOX, px: 600, q: 80, alpha: true,
        svg: () => {
          const sp = S.K.SHIP_SPECS[kind], cond = sp.cond;
          if (torn) sp.cond = WORSE[cond] || 'torn';
          try { return S.shipPic({ kind, ...SHIP_BOX, x, flip, scale: SHIP_SCALE, sails: torn ? 'reefed' : 'full' }); } finally { sp.cond = cond; }
        },
      });
    }
    // the points of the effects on this ship, as shares of the box (fx/boatPoints.ts reads them)
    const g = S.K.shipGeom(kind, { x, y: SHIP_BOX.wl, scale: SHIP_SCALE, flip }), b = S.K.shipBox(kind, { x, y: SHIP_BOX.wl, scale: SHIP_SCALE, flip });
    const W = SHIP_BOX.w, H = SHIP_BOX.h, r = (v) => Math.round(v * 1000) / 1000;
    const hullH = g.Bh * g.s, half = g.hb * g.s, top = Math.min(...g.masts.map((m) => m.top[1]));
    GEO[`${kind}${flip ? '-r' : ''}`] = {
      bow: r((x + (flip ? 1 : -1) * half) / W), stern: r((x + (flip ? -1 : 1) * half) / W),
      hull: [r((x - half) / W), r((SHIP_BOX.wl - hullH) / H), r((x + half) / W), r(SHIP_BOX.wl / H)],
      ports: r((SHIP_BOX.wl - hullH * .5) / H), deck: r((SHIP_BOX.wl - hullH) / H), waterline: r(SHIP_BOX.wl / H),
      sails: [r(Math.min(...g.masts.map((m) => m.top[0])) / W - .04), r((top + (SHIP_BOX.wl - hullH - top) * .15) / H), r(Math.max(...g.masts.map((m) => m.top[0])) / W + .04), r((SHIP_BOX.wl - hullH - (SHIP_BOX.wl - hullH - top) * .12) / H)],
      masts: g.masts.map((m) => r(m.top[0] / W)), top: r(b.top / H), x0: r(b.x0 / W), x1: r(b.x1 / W),
    };
  }
}

const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined });
for (const [name, make] of Object.entries(JOBS)) {
  if (only.length && !only.includes(name)) continue;
  const j = make();
  const H = Math.round((j.px * j.h) / j.w);
  const page = await browser.newPage({ viewport: { width: j.px, height: H }, deviceScaleFactor: 1 });
  const t0 = Date.now();
  await page.setContent(`<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="${j.px}" height="${H}" viewBox="0 0 ${j.w} ${j.h}">${j.svg()}</svg>`);
  const png = path.join(pngDir, `${name}.png`);
  await page.screenshot({ path: png, omitBackground: !!j.alpha });
  await page.close();
  const webp = path.join(outDir, `${name}.webp`);
  execFileSync('python3', ['-I', '-c', `import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1])\nim.save(sys.argv[2],'WEBP',quality=int(sys.argv[3]),method=6)`, png, webp, String(j.q)]);
  console.log(`${name}: ${j.px}x${H}, ${(fs.statSync(webp).size / 1024).toFixed(0)} KB webp, ${Date.now() - t0} ms`);
}
await browser.close();
if (!only.length || only.some((n) => n.startsWith('ship'))) {
  fs.writeFileSync(path.join(outDir, 'ships.json'), JSON.stringify({ box: SHIP_BOX, ships: GEO }, null, 1) + '\n');
  console.log('ships.json written');
}
