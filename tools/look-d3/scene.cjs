// The look d3 «Живое море»: the still pictures of the sea table and the menu, drawn with the kit of the print scenes
// (tools/card-art/scenes/kit, brought from claude/fervent-fermat-pzvh53 unchanged). One light for the whole screen: a low
// golden sun in the left of the sky over a sea of green and blue (docs/ui/look-d3/STYLE.md). The kit's palettes are read
// from its module; d3 adds its own times «d3dusk» and «d3storm» as copies of «dusk» with its own sky and sea, so every
// rule of the kit for the evening (the burning band at the horizon, the dim foam) stays in force.
'use strict';
const K = require('../card-art/scenes/kit/index.cjs');
const LIGHT = require('../card-art/scenes/kit/light.cjs');

// The palette of d3 — the kit keeps its palettes in a module object reached through makeLight; patching the «dusk» entry
// of a copy would change the print scenes too, so the d3 colours are passed as a light scheme with its own sky and sea.
const D3 = {
  dusk: {
    sky: ['#17243d', '#34466a', '#b97a58', '#ffd08a'],
    sea: ['#86a79a', '#1d5560', '#0b2432'],
    cloudLit: '#ffc98a', cloudShade: '#3a4662', fog: '#9fb3ac', smoke: '#a8a49a',
    key: { type: 'sun', color: '#ffc46e', power: .95 }, fill: { color: '#43708c', power: .42 },
    shadowTint: '#142c44',
  },
  storm: {
    sky: ['#121a24', '#23303c', '#46545a', '#8c9286'],
    sea: ['#5d726a', '#1b3438', '#08161c'],
    cloudLit: '#a9b4ae', cloudShade: '#1a242c', fog: '#7e8f8a', smoke: '#8a918c',
    key: { type: 'sun', color: '#d8e2d0', power: .55 }, fill: { color: '#3a5662', power: .5 },
    shadowTint: '#10202a',
  },
};

// The sun: low in the left of the sky. The backdrop sees it at a wide angle (the camera's f is under half the width), so it
// stands in the picture near the left edge and lights the ships from the front left, not straight from behind them.
const SUN = { az: 316, el: 11 };
const wideCam = (w, hz) => ({ horizon: hz, cx: w / 2, f: w * .45 });

/** A light of d3: the kit's dusk with the d3 sky and sea and the one sun of the screen. */
function d3Light(kind = 'dusk', cam = {}) {
  const p = D3[kind];
  const light = { time: 'dusk', haze: kind === 'storm' ? .6 : .4, key: { ...p.key, ...SUN }, fill: { ...p.fill }, shadowTint: p.shadowTint };
  const L = LIGHT.makeLight(light, cam);
  L.pal = { ...L.pal, sky: p.sky, sea: p.sea, cloudLit: p.cloudLit, cloudShade: p.cloudShade, fog: p.fog, smoke: p.smoke };
  return { L, light };
}

/**
 * The backdrop of the sea table: sky with clouds, the sun, the sea in perspective with its glitter path, and the big dark
 * forms of the foreground (a near swell and its foam) under the hand. Units: w × h, the horizon at hz.
 */
function backdrop({ w, h, hz, kind = 'dusk', seed = 3 }) {
  const u = `bd${kind}${w}`;
  const { L } = d3Light(kind, wideCam(w, hz));
  let s = K.sky(u, L, { horizon: hz, w, stars: false, seed });
  if (kind !== 'storm') s += K.sunMoon(u, L, { r: Math.max(5, w * .03) });
  // clouds: a far bank low over the horizon, two near masses high (lit from the sun's side, flat bottoms)
  s += K.cloudBank(u, L, { y: hz - 3, h: hz * .12, x0: -10, x1: w + 10, n: Math.round(w / 34), seed: seed + 1, far: .85 });
  s += K.cloud(u, L, { x: w * .72, y: hz * .5, w: w * .52, h: hz * .3, seed: seed + 2, far: .35 });
  s += K.cloud(u, L, { x: w * .2, y: hz * .32, w: w * .38, h: hz * .2, seed: seed + 5, far: .5 });
  if (kind === 'storm') s += K.cloud(u, L, { x: w * .45, y: hz * .7, w: w * .9, h: hz * .45, seed: seed + 9, far: .2 });
  s += K.water(u, L, { horizon: hz, bottom: h, w, swell: kind === 'storm' ? .95 : .7, seed: seed + 3 });
  s += foreWave(u, L, { w, h, kind });
  return { svg: s, L };
}

/**
 * The foreground under the hand: one big swell rolling across the bottom — its dark back towards the viewer, its crest lit
 * from the sun's side (left) and laced with foam, a second lower crest behind it. Dark and calm where the cards lie.
 */
function foreWave(u, L, { w, h, kind }) {
  const P = L.pal, y0 = h * .8, amp = h * .035;
  const lit = K.mix ? K.mix(P.sea[0], L.keyColor, .35) : '#9fc0b0';
  const g1 = `fw1${u}`, g2 = `fw2${u}`;
  const crest = (y, a, ph) => {
    let d = `M-4 ${h + 4} L-4 ${y}`;
    for (let x = -4; x <= w + 8; x += w / 24) d += ` L${x.toFixed(1)} ${(y - a * Math.sin(x / w * 5.2 + ph) - a * .5 * Math.sin(x / w * 13 + ph * 2)).toFixed(1)}`;
    return d + ` L${w + 8} ${h + 4} Z`;
  };
  const deep = P.sea[2];
  let s = `<defs><linearGradient id="${g1}" x1="0" y1="${y0 - amp * 2}" x2="0" y2="${h}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${P.sea[1]}"/><stop offset=".18" stop-color="${deep}"/><stop offset="1" stop-color="#05121a"/></linearGradient>`
    + `<linearGradient id="${g2}" x1="0" y1="0" x2="${w}" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${lit}" stop-opacity=".75"/><stop offset=".5" stop-color="${lit}" stop-opacity=".25"/><stop offset="1" stop-color="${lit}" stop-opacity=".08"/></linearGradient></defs>`;
  s += `<path d="${crest(y0 - amp * 2.2, amp * .7, 1.3)}" fill="${P.sea[1]}" opacity=".55"/>`;
  s += `<path d="${crest(y0, amp, .4)}" fill="url(#${g1})"/>`;
  s += `<path d="${crest(y0, amp, .4)}" fill="none" stroke="url(#${g2})" stroke-width="${(h * .004).toFixed(2)}"/>`;
  for (let k = 0; k < 4; k++) s += K.foam(u + 'fw' + k, { x: w * (.12 + k * .26), y: y0 - amp * Math.sin((.12 + k * .26) * 5.2 + .4) - amp * .5 * Math.sin((.12 + k * .26) * 13 + .8), w: w * (.16 + (k % 2) * .06), h: h * .006, seed: 11 + k, L });
  if (kind === 'storm') s += `<rect x="0" y="0" width="${w}" height="${h}" fill="#0a141a" opacity=".12"/>`;
  return s;
}

/** A ship of the game in the d3 light: profile, bow to the left (flip — to the right), with its foam, wake and reflection. */
function shipPic({ kind, w, h, wl, x, scale = 1, flip = false, detail = 'near', sails = 'full', roll = 0, sky = 'dusk', seed }) {
  const u = `sh${kind}${flip ? 'f' : ''}${detail}${sails}`;
  const { L } = d3Light(sky, { horizon: wl - 40, cx: w / 2, f: w * 3 });
  return K.ship(u, L, { kind, x: x ?? w / 2, y: wl, scale, flip, detail, sails, roll, wake: true, reflect: true, lights: true, seed });
}

module.exports = { D3, d3Light, backdrop, shipPic, K };
