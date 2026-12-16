// The static art of the look d1 «Ночная палуба» (wave 4, window «Вид: экраны»): the ships, the sea and the bulwark,
// drawn with the art kit of the print (tools/card-art/scenes/kit, the same light and materials) in the night light of
// the direction and saved as webp into src/ui/look/d1/art/. Live things (numbers, buttons, cards) are CSS over them.
//   node tools/look-d1/render.mjs [--only ships,sea,rail,menu] [--keep-png]
// Skeleton: docs/ui/look-d1/BRIEFS.md §1 — the horizon above the frame, the moon top left, warm lanterns.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const K = require('../card-art/scenes/kit/index.cjs');
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = path.join(ROOT, 'src/ui/art/d1');
const TMP = path.join(ROOT, 'report/vid-ekrany-d1/render');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });
const args = process.argv.slice(2);
const only = (args[args.indexOf('--only') + 1] || '').split(',').filter((x) => args.includes('--only') && x);
const want = (k) => !only.length || only.includes(k);

/** The night of d1: the moon top left, a cold key, a blue fill; the haze of the open sea. */
export const LIGHT = { time: 'night', haze: .3, key: { type: 'moon', az: 320, el: 32 }, fill: { color: '#2a3c66', power: .5 }, rim: { az: 320, color: '#bfe0ff', power: .4 } };

const jobs = []; // { name, w, h, vb, svg, px, alpha }
const R = (n) => Math.round(n * 100) / 100;

// ——— ships: 4 kinds × near (own: bow left, roll 12) / far (enemy: bow right, roll 8) × sails full / reefed / furled
const KINDS = { Ж: 'pearl', М: 'revenge', И: 'endeavour', Г: 'dutch' };
const SAILS = ['full', 'reefed', 'furled'];
/** The box of the ship pictures in kit units at scale 1, one per row (the same for the four ships, so the CSS places
 *  them alike): tight round the widest ship (the bowsprit of «Жемчужина», the ensign of «Индевор»). */
export const SHIP_FRAMES = { near: { x0: -98, x1: 74, top: -114, bottom: 30 }, far: { x0: -74, x1: 98, top: -114, bottom: 30 } };
const shipGeo = {};
if (want('ships')) {
  for (const [code, kind] of Object.entries(KINDS)) {
    for (const row of ['near', 'far']) {
      for (const sails of SAILS) {
        const flip = row === 'far';
        const L = K.makeLight(LIGHT, { horizon: -300, cx: 0, f: 600, eye: 14 });
        const u = `${kind[0]}${row[0]}${sails[0]}`;
        const o = { kind, x: 0, y: 0, scale: 1, flip, roll: row === 'near' ? 12 : 8, sails, wake: true, reflect: true, lights: true, detail: 'near', seed: 11 + Object.keys(KINDS).indexOf(code) };
        const svg = K.ship(u, L, o);
        const F = SHIP_FRAMES[row];
        jobs.push({ name: `ship-${kind}-${row}-${sails}`, vb: [F.x0, F.top, F.x1 - F.x0, F.bottom - F.top], svg, px: 560, alpha: true });
        if (sails === 'full') {
          const g = K.shipGeom(kind, o), box = K.shipBox(kind, o);
          shipGeo[`${kind}-${row}`] = { box: { x0: R(box.x0), x1: R(box.x1), top: R(box.top) }, hb: g.hb, Bh: g.Bh, masts: g.masts.map((m) => ({ x: R(m.top[0]), top: R(m.top[1]) })) };
        }
      }
    }
  }
}

// ——— the sea of the table: the water seen from high on the quarterdeck, the horizon above the frame
function seaSvg(w, h, hz, glitter, seed) {
  const L = K.makeLight(LIGHT, { horizon: hz, cx: w / 2, f: 440, eye: 14 });
  return `<rect x="0" y="0" width="${w}" height="${h}" fill="#0b1730"/>` + K.water('sea', L, { horizon: hz, bottom: h, swell: .95, seed, glitter });
}
if (want('sea')) {
  // phone: 200 units wide, the field 430 × 640 css; laptop: 200 × 104 (1366 × 710)
  // the horizon: −490 css px over the phone field (−228 units), −578 over the laptop one (−85 units) — BRIEFS.md §1
  jobs.push({ name: 'sea-phone', vb: [0, 0, 200, 298], svg: seaSvg(200, 298, -228, 58, 5), px: 860, q: 74 });
  jobs.push({ name: 'sea-wide', vb: [0, 0, 200, 104], svg: seaSvg(200, 104, -85, 52, 9), px: 1600, q: 74 });
}

// ——— the foreground: the bulwark of our own ship (its rail across the screen), the deck we stand on below it, a lantern
// hung on a post at the left (its own warm circle and shadows), a coil of rope at the right. Dark and quiet under the
// hand; the moon gives a cold edge to the rail cap. (STYLE.md §8: 2–4 big shapes, no flat floor of even boards.)
function railSvg(w, h) {
  const HZ = -260, k = Math.min(1, h / 112 * 2.4), top = 6 * k, railY = h > 60 ? 46 : h * .82;
  const lamp = { x: 22, y: railY - 6 * k, s: 1.05 * k };
  const L = K.makeLight({ ...LIGHT, locals: [{ x: lamp.x, y: lamp.y - 12, h: 1.4, color: '#ffc070', power: .95, radius: 80 }] }, { horizon: HZ, cx: w / 2, f: 420, eye: 2.2 });
  let s = '';
  s += K.deck('rail', L, { horizon: HZ, top: railY - 2, bottom: h, vx: w * .5, seed: 6, kind: 'pine-deck', wet: false });
  // the deck is in the night: it falls into the dark towards us (quiet under the cards), the lantern lays a warm pool on it
  s += `<defs><linearGradient id="d1dk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1222" stop-opacity=".35"/><stop offset=".5" stop-color="#08101e" stop-opacity=".72"/><stop offset="1" stop-color="#050a15" stop-opacity=".9"/></linearGradient>`
    + `<radialGradient id="d1pool" cx="${lamp.x}" cy="${railY + 6}" r="70" gradientUnits="userSpaceOnUse" gradientTransform="translate(0 ${railY + 6}) scale(1 .45) translate(0 ${-(railY + 6)})"><stop offset="0" stop-color="#ffb860" stop-opacity=".42"/><stop offset=".45" stop-color="#e8903c" stop-opacity=".16"/><stop offset="1" stop-color="#e8903c" stop-opacity="0"/></radialGradient></defs>`
    + `<rect x="0" y="${railY - 2}" width="${w}" height="${h - railY + 2}" fill="url(#d1dk)"/><rect x="0" y="${railY - 2}" width="${w}" height="${h - railY + 2}" fill="url(#d1pool)" style="mix-blend-mode:screen"/>`;
  s += K.bulwark('rail', L, { x1: -4, x2: w + 4, y: railY, h: railY - top, kind: 'oak', posts: 30 });
  if (h > 60) {
    s += K.contactShadow('rail', w - 34, h * .74, 30, L);
    s += K.coil('rail', L, { x: w - 34, y: h * .74, s: 1.7, seed: 4, tail: true });
  }
  s += K.lantern('rail', L, { ...lamp, hang: true, lit: true, glow: true });
  s += K.localGlow('rail', { x: lamp.x, y: lamp.y - 8, color: '#ffc070', power: .5, radius: 54 }, { core: false });
  return s;
}
if (want('rail')) {
  jobs.push({ name: 'rail-phone', vb: [0, 0, 200, 112], svg: railSvg(200, 112), px: 860, alpha: true, q: 76 });
  jobs.push({ name: 'rail-wide', vb: [0, 0, 200, 34], svg: railSvg(200, 34), px: 1600, alpha: true, q: 76 });
}

// ——— the menu: the same night seen from our own deck — the sky with the moon top left, the sea, «Жемчужина» close by
// at anchor with her lanterns lit, a Company ship far on the horizon, the bulwark across the bottom (the plaques of the
// menu hang on it, CSS). Skeleton: horizon at 39 % of the height, eye 6 m (the quarterdeck), the moon in the picture.
function menuSvg(w, h, o) {
  const HZ = o.hz;
  const L = K.makeLight({ ...LIGHT, key: { type: 'moon', x: o.moon[0], y: o.moon[1] } }, { horizon: HZ, cx: w / 2, f: 300, eye: 6 });
  let s = '';
  s += K.sky('m', L, { horizon: HZ, stars: o.stars, seed: 7, clear: 22, density: o.density, avoid: o.avoid });
  s += K.sunMoon('m', L, { r: o.moonR, seed: 3 });
  s += K.cloudBank('m', L, { y: HZ - o.cloudY, h: 16, x0: o.cloud[0], x1: o.cloud[1], n: 3, seed: 5, far: .55 });
  s += K.water('m', L, { horizon: HZ, bottom: h, swell: .7, seed: 8, glitter: o.moon[0] });
  s += K.ship('mf', L, { kind: 'endeavour', x: o.far[0], y: HZ + o.far[1], scale: o.far[2], flip: true, detail: 'far', lights: true, reflect: true });
  s += K.ship('mp', L, { kind: 'pearl', x: o.ship[0], y: o.ship[1], scale: o.ship[2], flip: o.ship[3], roll: 6, wake: true, reflect: true, lights: true, detail: 'near', seed: 14 });
  // the foreground: our bulwark and the deck under it, a lantern on a post
  const rail = o.rail, lamp = { x: o.lamp[0], y: rail + 1, s: o.lamp[1] };   // the lantern stands on the rail cap
  const L2 = K.makeLight({ ...LIGHT, key: { type: 'moon', x: o.moon[0], y: o.moon[1] }, locals: [{ x: lamp.x, y: lamp.y - 14, h: 1.4, color: '#ffc070', power: .9, radius: 90 }] }, { horizon: HZ, cx: w / 2, f: 300, eye: 6 });
  s += K.deck('md', L2, { horizon: HZ, top: rail + o.railH - 2, bottom: h, vx: w * .5, seed: 6, kind: 'pine-deck' });
  s += `<defs><linearGradient id="d1mdk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1222" stop-opacity=".45"/><stop offset="1" stop-color="#050a15" stop-opacity=".92"/></linearGradient></defs><rect x="0" y="${rail + o.railH - 2}" width="${w}" height="${h - rail - o.railH + 2}" fill="url(#d1mdk)"/>`;
  s += K.bulwark('mb', L2, { x1: -4, x2: w + 4, y: rail + o.railH, h: o.railH, kind: 'oak', posts: o.posts });
  s += K.lantern('ml', L2, { ...lamp, hang: false, lit: true, glow: true });
  s += K.localGlow('ml', { x: lamp.x, y: lamp.y - 10, color: '#ffc070', power: .5, radius: 60 }, { core: false });
  return s;
}
if (want('menu')) {
  jobs.push({ name: 'menu-phone', vb: [0, 0, 200, 433], svg: menuSvg(200, 433, { hz: 150, moon: [34, 24], moonR: 8, stars: 110, cloud: [110, 200], cloudY: 30, far: [168, 6, .26], ship: [114, 226, 0.98, false], rail: 248, railH: 36, posts: 26, lamp: [18, .95] }), px: 860, q: 78 });
  // the laptop stage of the menu is 1366 × 660 (menus/layout.ts): the picture has its proportions, the title goes right
  jobs.push({ name: 'menu-wide', vb: [0, 0, 200, 96.6], svg: menuSvg(200, 96.6, { hz: 40, moon: [30, 14], moonR: 4.2, stars: 70, density: 1.6, avoid: [{ x: 146, y: 25, w: 66, h: 17 }], cloud: [112, 196], cloudY: 7, far: [176, 1.6, .1], ship: [72, 62.5, .4, false], rail: 71, railH: 12, posts: 34, lamp: [11, .4] }), px: 1600, q: 78 });
}

// ——— render
const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined });
const sizes = [];
for (const j of jobs) {
  const [x, y, w, h] = j.vb, W = j.px, H = Math.round(W * h / w);
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${x} ${y} ${w} ${h}">${j.svg}</svg></body></html>`);
  const png = path.join(TMP, j.name + '.png');
  await page.screenshot({ path: png, omitBackground: !!j.alpha });
  await page.close();
  const webp = path.join(OUT, j.name + '.webp');
  execFileSync('python3', ['-c', `from PIL import Image; im=Image.open(${JSON.stringify(png)}); im.save(${JSON.stringify(webp)}, 'WEBP', quality=${j.q || 80}, method=6)`]);
  sizes.push(`${j.name} ${W}x${H} ${Math.round(fs.statSync(webp).size / 1024)} KB`);
}
await browser.close();
if (Object.keys(shipGeo).length) fs.writeFileSync(path.join(OUT, 'ships.json'), JSON.stringify({ frames: SHIP_FRAMES, geo: shipGeo }, null, 1) + '\n');
console.log(sizes.join('\n'));
