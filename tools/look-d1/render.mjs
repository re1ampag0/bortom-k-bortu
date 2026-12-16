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
// round 2 of the art director (17.12): «the moon is a dirty blurred spot» — the kit blurs the seas of the moon on
// purpose (at card size they are shading); the menu shows the moon big, so here it gets its own crisp face over the
// kit's halo: limb darkening, the seas as soft-edged but defined shapes, a few craters with a lit and a shaded rim.
function moonFace(x, y, r) {
  const g = 'd1mf', c = 'd1mc', b = 'd1mb';
  // [x, y, rx, ry, rotation°] in radii — the near side as seen from the north: the big dark plains upper left and
  // down the left side, a chain upper right, one below
  const seas = [[-.32, -.38, .3, .22, 20], [.12, -.34, .2, .17, -10], [.36, -.12, .2, .26, 15], [.5, .22, .14, .12, 0],
    [-.56, .05, .26, .44, 8], [-.22, .1, .18, .14, 30], [-.1, .5, .24, .14, -12], [.2, .2, .12, .1, 0]];
  const blob = ([cx, cy, rx, ry, rt], k) => {
    const pts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, q = .82 + ((Math.sin(i * 7.3 + k * 3.1) + 1) / 2) * .3; pts.push([Math.cos(a) * rx * q, Math.sin(a) * ry * q]); }
    const d = pts.map((p, i) => (i ? 'L' : 'M') + R(x + (cx + p[0]) * r) + ' ' + R(y + (cy + p[1]) * r)).join('') + 'Z';
    return `<path d="${d}" transform="rotate(${rt} ${R(x + cx * r)} ${R(y + cy * r)})"/>`;
  };
  const crat = [[.08, .72, .07], [-.38, -.62, .05], [.58, -.42, .045], [.3, .56, .05], [-.62, .48, .04], [.72, .02, .035]];
  let o = `<defs><radialGradient id="${g}" cx="${R(x - r * .2)}" cy="${R(y - r * .2)}" r="${R(r * 1.25)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fffbef"/><stop offset=".6" stop-color="#f1ead2"/><stop offset=".85" stop-color="#d9d0b0"/><stop offset="1" stop-color="#b9ae8c"/></radialGradient>`
    + `<clipPath id="${c}"><circle cx="${R(x)}" cy="${R(y)}" r="${R(r)}"/></clipPath><filter id="${b}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${R(r * .035)}"/></filter></defs>`;
  o += `<circle cx="${R(x)}" cy="${R(y)}" r="${R(r * 1.01)}" fill="url(#${g})"/>`;
  o += `<g clip-path="url(#${c})"><g filter="url(#${b})" fill="#a39d86" opacity=".5">${seas.map(blob).join('')}</g>`;
  o += `<g filter="url(#${b})" fill="#8a846d" opacity=".3">${seas.slice(0, 5).map((q, k) => blob([q[0], q[1], q[2] * .5, q[3] * .5, q[4]], k + 9)).join('')}</g>`;
  for (const [cx, cy, cr] of crat) { const X = x + cx * r, Y = y + cy * r, rr = cr * r;
    o += `<circle cx="${R(X)}" cy="${R(Y)}" r="${R(rr)}" fill="#a7a088" opacity=".55"/><path d="M${R(X - rr)} ${R(Y)}A${R(rr)} ${R(rr)} 0 0 1 ${R(X + rr)} ${R(Y)}" fill="none" stroke="#6f6a55" stroke-width="${R(rr * .35)}" opacity=".6"/><path d="M${R(X - rr)} ${R(Y)}A${R(rr)} ${R(rr)} 0 0 0 ${R(X + rr)} ${R(Y)}" fill="none" stroke="#fffdf4" stroke-width="${R(rr * .3)}" opacity=".7"/>`; }
  // the bright young crater with its faint rays, below the middle
  const tx = x - .12 * r, ty = y + .62 * r;
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + .3, l = r * (.28 + (i % 3) * .1); o += `<line x1="${R(tx)}" y1="${R(ty)}" x2="${R(tx + Math.cos(a) * l)}" y2="${R(ty + Math.sin(a) * l)}" stroke="#fffdf2" stroke-width="${R(r * .025)}" opacity=".35"/>`; }
  o += `<circle cx="${R(tx)}" cy="${R(ty)}" r="${R(r * .05)}" fill="#fffef8"/></g>`;
  return o;
}
// the lit windows and the stern lantern of a ship mirrored in the water: broken warm dashes straight under each light,
// down to the depth of its height above the water (the sea at night shows a ship by its lights)
function lightPaths(x0, y0, s, seed) {
  // [dx, height above the water] in ship units at s = 1 (the pearl, bow right, roll 6)
  const LIGHTS = [[63, 41, 1], [46, 17, .8], [51, 17, .8], [56, 18, .9], [22, 12, .45]];
  let o = '', k = seed;
  const rnd = () => ((k = (k * 9301 + 49297) % 233280) / 233280);
  for (const [dx, H, p] of LIGHTS) {
    const X = x0 + dx * s;
    o += `<ellipse cx="${R(X)}" cy="${R(y0 + H * s * .55)}" rx="${R(2.2 * s)}" ry="${R(H * s * .5)}" fill="#ffb860" opacity="${R(.1 * p)}" filter="url(#d1lp)"/>`;
    for (let q = 1.2 * s; q < H * s * 1.15; q += (.9 + rnd() * 1.4) * s * (1 + q / (H * s) * .6)) {
      const w = (1.2 + rnd() * 3.2) * s * (1 + q / (H * s) * .5), dx2 = (rnd() - .5) * 1.4 * s;
      o += `<rect x="${R(X + dx2 - w / 2)}" y="${R(y0 + q)}" width="${R(w)}" height="${R(.42 * s)}" rx="${R(.2 * s)}" fill="#ffd38a" opacity="${R(p * (.85 - q / (H * s * 1.15) * .7))}"/>`;
    }
  }
  return `<defs><filter id="d1lp" x="-200%" y="-50%" width="500%" height="200%"><feGaussianBlur stdDeviation="${R(1.4 * s)}"/></filter></defs><g style="mix-blend-mode:screen">${o}</g>`;
}
function menuSvg(w, h, o) {
  const HZ = o.hz;
  // the menu ship is near and big: the moon's rim on her sails and hull stronger than on the table (round 2: «flat»)
  const ML = { ...LIGHT, rim: { ...LIGHT.rim, power: .95, color: '#d4e8ff' } };
  const L = K.makeLight({ ...ML, key: { type: 'moon', x: o.moon[0], y: o.moon[1] } }, { horizon: HZ, cx: w / 2, f: 300, eye: 6 });
  let s = '';
  s += K.sky('m', L, { horizon: HZ, stars: o.stars, seed: 7, clear: 22, density: o.density, avoid: o.avoid });
  s += K.sunMoon('m', L, { r: o.moonR, seed: 3 });
  s += moonFace(o.moon[0], o.moon[1], o.moonR);
  s += K.cloudBank('m', L, { y: HZ - o.cloudY, h: 16, x0: o.cloud[0], x1: o.cloud[1], n: 3, seed: 5, far: .55 });
  s += K.water('m', L, { horizon: HZ, bottom: h, swell: .7, seed: 8, glitter: o.moon[0] });
  s += K.ship('mf', L, { kind: 'endeavour', x: o.far[0], y: HZ + o.far[1], scale: o.far[2], flip: true, detail: 'far', lights: true, reflect: true });
  s += K.ship('mp', L, { kind: 'pearl', x: o.ship[0], y: o.ship[1], scale: o.ship[2], flip: o.ship[3], roll: 6, wake: true, reflect: true, lights: true, detail: 'near', seed: 14 });
  s += lightPaths(o.ship[0], o.ship[1], o.ship[2], 11);
  // the foreground: our bulwark and the deck under it, a lantern on a post
  const rail = o.rail, lamp = { x: o.lamp[0], y: rail + 1, s: o.lamp[1] };   // the lantern stands on the rail cap
  const L2 = K.makeLight({ ...LIGHT, key: { type: 'moon', x: o.moon[0], y: o.moon[1] }, locals: [{ x: lamp.x, y: lamp.y - 14, h: 1.4, color: '#ffc070', power: .9, radius: 90 }] }, { horizon: HZ, cx: w / 2, f: 300, eye: 6 });
  s += K.deck('md', L2, { horizon: HZ, top: rail + o.railH - 2, bottom: h, vx: w * .5, seed: 6, kind: 'pine-deck' });
  s += `<defs><linearGradient id="d1mdk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1222" stop-opacity=".45"/><stop offset="1" stop-color="#050a15" stop-opacity=".92"/></linearGradient></defs><rect x="0" y="${rail + o.railH - 2}" width="${w}" height="${h - rail - o.railH + 2}" fill="url(#d1mdk)"/>`;
  s += K.bulwark('mb', L2, { x1: -4, x2: w + 4, y: rail + o.railH, h: o.railH, kind: 'oak', posts: o.posts });
  s += K.lantern('ml', L2, { ...lamp, hang: false, lit: true, glow: true });
  s += K.localGlow('ml', { x: lamp.x, y: lamp.y - 10, color: '#ffc070', power: .5, radius: 60 }, { core: false });
  // round 2: «the bottom is empty» — the gear of our deck in the two lower corners (the words of the menu sit between)
  if (o.gear) {
    const g = o.gear, L3 = K.makeLight({ ...ML, key: { type: 'moon', x: o.moon[0], y: o.moon[1] }, locals: [{ x: g.lamp[0], y: g.lamp[1] - 12 * g.s, h: 1.2, color: '#ffc070', power: 1, radius: 70 * g.s }, { x: lamp.x, y: lamp.y - 14, h: 1.4, color: '#ffc070', power: .7, radius: 90 }] }, { horizon: HZ, cx: w / 2, f: 300, eye: 6 });
    s += K.localGlow('mg', { x: g.lamp[0], y: g.lamp[1] - 10 * g.s, color: '#ffc070', power: .55, radius: 46 * g.s }, { core: false });
    s += K.coil('mc', L3, { x: g.coil[0], y: g.coil[1], s: g.s, r: 11, turns: 5, seed: 4 });
    if (g.lying) s += K.barrel('mbl', L3, { x: g.barrels[0] - 20 * g.s, y: g.barrels[1] + 2 * g.s, s: g.s * .9, kind: 'water', lying: true, seed: 5, flip: true });
    s += K.barrel('mbs', L3, { x: g.barrels[0] + 8 * g.s, y: g.barrels[1], s: g.s, kind: 'rum', seed: 9 });
    s += K.lantern('mgl', L3, { x: g.lamp[0], y: g.lamp[1], s: g.s * .8, hang: false, lit: true, glow: true });
  }
  return s;
}
if (want('menu')) {
  jobs.push({ name: 'menu-phone', vb: [0, 0, 200, 433], svg: menuSvg(200, 433, { hz: 150, moon: [34, 24], moonR: 8, stars: 110, cloud: [110, 200], cloudY: 30, far: [168, 6, .26], ship: [114, 226, 0.98, false], rail: 248, railH: 36, posts: 26, lamp: [18, .95], gear: { s: 1.15, coil: [18, 421], barrels: [191, 430], lamp: [171, 429] } }), px: 860, q: 78 });
  // the laptop stage of the menu is 1366 × 660 (menus/layout.ts), the title goes right; the picture runs on to 1366 × 768
  // (112.4 units): its lower part is the deck under the stage, in the band round it (start-d1.css), with our gear
  jobs.push({ name: 'menu-wide', vb: [0, 0, 200, 112.4], svg: menuSvg(200, 112.4, { hz: 40, moon: [30, 14], moonR: 4.2, stars: 70, density: 1.6, avoid: [{ x: 146, y: 25, w: 66, h: 17 }], cloud: [112, 196], cloudY: 7, far: [176, 1.6, .1], ship: [72, 62.5, .4, false], rail: 71, railH: 12, posts: 34, lamp: [11, .4], gear: { s: .5, coil: [16, 101], barrels: [189, 103.5], lamp: [167, 103.5], lying: true } }), px: 1600, q: 78 });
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
