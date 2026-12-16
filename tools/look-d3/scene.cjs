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
function backdrop({ w, h, hz, kind = 'dusk', seed = 3, glitter }) {
  const u = `bd${kind}${w}${hz}`;
  const { L } = d3Light(kind, wideCam(w, hz));
  let s = '';
  // the table: the camera looks down from the masthead, the horizon is above the picture (hz < 0) — only the sea is seen;
  // the menu: the horizon in the picture, the sky and the sun over it
  if (hz < 0) {
    s += tableSea(u, L, { w, h, hz, kind, seed, glitter: glitter ?? w * .12 });
    s += foreWave(u, L, { w, h, kind });
    return { svg: s, L };
  }
  s += K.sky(u, L, { horizon: hz, w, stars: false, seed });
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
 * The sea of the table seen from the masthead (the horizon above the picture): no rows of ripples — a deep gradient lighter
 * towards the distance, broad patches of wind and calm (soft, big), swell crests as broken curved strokes that grow and
 * spread towards the viewer (their spacing by the depth, never even), each a lit lip towards the sun (upper left) over a
 * darker trough, sparse whitecaps, and the golden path of the low sun coming in from the upper left.
 */
function tableSea(u, L, { w, h, hz, kind, seed, glitter }) {
  const P = L.pal, R = K.rng(seed * 7 + 1), id = `ts${u}`, bl = `tb${u}`, gl = `tg${u}`;
  const depth = (y) => (y - hz) / (h - hz) * 1.6 - .6;            // 0 far … 1 near (the horizon is above the picture)
  let s = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="${h}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${K.mix(P.sea[0], P.sea[1], .78)}"/><stop offset=".45" stop-color="${P.sea[1]}"/><stop offset="1" stop-color="${P.sea[2]}"/></linearGradient>`
    + `<filter id="${bl}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${(w * .05).toFixed(1)}"/></filter>`
    + `<filter id="${gl}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${(w * .012).toFixed(2)}"/></filter></defs>`;
  s += `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#${id})"/>`;
  // patches of wind (darker, rougher) and of calm (lighter, smoother) — big soft shapes, never a rectangle of noise
  let patches = '';
  for (let i = 0; i < 9; i++) {
    const x = R() * w, y = R() * h * .8, rx = w * (.18 + R() * .3), ry = rx * (.25 + R() * .2), calm = i % 3 === 0;
    patches += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${(-8 + R() * 10).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${calm ? K.mix(P.sea[0], L.keyColor, .15) : P.sea[2]}" opacity="${calm ? .22 : .3}"/>`;
  }
  s += `<g filter="url(#${bl})">${patches}</g>`;
  // the swell: broken crests, spaced by the depth (closer far away, wider near), each with its own length and bend
  const lip = K.mix(P.sea[0], L.keyColor, .3), trough = K.scale(P.sea[2], .8);
  let crests = '', y = 2;
  while (y < h * .82) {
    const d = depth(y), step = 3 + d * d * 26 * (.7 + R() * .6), len0 = 8 + d * 46;
    let x = -R() * len0;
    while (x < w) {
      const len = len0 * (.45 + R() * .9), bend = (.3 + d * 1.6) * (.5 + R()), yy = y + (R() - .5) * step * .5, tilt = (R() - .6) * .08 * len;
      const sw = (.18 + d * .95) * (.7 + R() * .5);
      // a gentle S: the lip rises over the first half and settles, never an arc of a brow
      const dd = `M${x.toFixed(1)} ${yy.toFixed(1)} C${(x + len * .3).toFixed(1)} ${(yy - bend).toFixed(1)} ${(x + len * .62).toFixed(1)} ${(yy - bend * .5 + tilt * .5).toFixed(1)} ${(x + len).toFixed(1)} ${(yy + bend * .3 + tilt).toFixed(1)}`;
      crests += `<path d="${dd}" stroke="${trough}" stroke-width="${(sw * 1.6).toFixed(2)}" fill="none" stroke-linecap="round" opacity="${(.14 + d * .16).toFixed(2)}" transform="translate(0 ${(sw * 1.2).toFixed(2)})"/>`
        + `<path d="${dd}" stroke="${lip}" stroke-width="${sw.toFixed(2)}" fill="none" stroke-linecap="round" opacity="${(.07 + d * .15 + R() * .06).toFixed(2)}"/>`;
      x += len + len0 * (.3 + R() * 1.1);
    }
    y += step;
  }
  s += crests;
  // the golden path of the sun beyond the top left: broken bright flecks, densest along its line, thinning to the sides
  let path = '', path2 = '';
  const gx = glitter, n = Math.round(w * 1.6);
  for (let i = 0; i < n; i++) {
    const t = R(), yy = t * h * .78, d = depth(yy), axis = gx + yy * .42, spread = w * (.05 + d * .16);
    const off = (R() + R() + R() - 1.5) / 1.5 * spread, x = axis + off, near = 1 - Math.min(1, Math.abs(off) / spread);
    if (x < -4 || x > w + 4) continue;
    const len = (1 + d * 7) * (.4 + R()), sw = .25 + d * .9;
    const col = K.mix(L.keyColor, '#fff6dc', R() * .6);
    const fleck = `<path d="M${(x - len / 2).toFixed(1)} ${yy.toFixed(1)} h${len.toFixed(1)}" stroke="${col}" stroke-width="${sw.toFixed(2)}" stroke-linecap="round" opacity="${(near * (.35 + R() * .6)).toFixed(2)}"/>`;
    if (R() < .5) path += fleck; else path2 += fleck;
  }
  s += `<g>${path}</g><g>${path2}</g>`;
  // a soft glow of the low sun on the water at the top left
  s += `<ellipse cx="${(gx - w * .05).toFixed(1)}" cy="0" rx="${(w * .5).toFixed(1)}" ry="${(h * .22).toFixed(1)}" fill="${L.keyColor}" opacity=".16" filter="url(#${gl})"/>`;
  // sparse whitecaps on the nearer crests
  for (let i = 0; i < 7; i++) {
    const yy = h * (.3 + R() * .45), d = depth(yy);
    s += K.foam(`${u}wc${i}`, { x: R() * w, y: yy, w: 5 + d * 18, h: .5 + d * 1.2, seed: seed * 13 + i, L });
  }
  return s;
}

/**
 * The foreground under the hand: one big swell rolling across the bottom — its dark back towards the viewer, its crest lit
 * from the sun's side (left) and laced with foam, a second lower crest behind it. Dark and calm where the cards lie.
 */
function foreWave(u, L, { w, h, kind, y = .8 }) {
  const P = L.pal, y0 = h * y, amp = h * .035;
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

/**
 * The sea of the menu: the sunset over a calm sea and the game's four ships on it at their depths — two far at the
 * horizon, one in the middle distance, the biggest near the viewer at the bottom; each with its wake and reflection in
 * the light of the low sun. `ships` — [kind, x share, y share (its waterline), scale, flip, detail].
 */
function menuScene({ w, h, hz, seed = 3, ships = [] }) {
  const u = `mn${w}${hz}`;
  const { L } = d3Light('dusk', wideCam(w, hz));
  let s = K.sky(u, L, { horizon: hz, w, stars: false, seed });
  s += K.sunMoon(u, L, { r: Math.max(5, w * .03) });
  s += K.cloudBank(u, L, { y: hz - 3, h: hz * .12, x0: -10, x1: w + 10, n: Math.round(w / 34), seed: seed + 1, far: .85 });
  s += K.cloud(u, L, { x: w * .72, y: hz * .5, w: w * .52, h: hz * .3, seed: seed + 2, far: .35 });
  s += K.cloud(u, L, { x: w * .2, y: hz * .3, w: w * .38, h: hz * .2, seed: seed + 5, far: .5 });
  s += K.water(u, L, { horizon: hz, bottom: h, w, swell: .75, seed: seed + 3 });
  for (const [kind, xs, ys, scale, flip, detail] of ships) {
    s += K.ship(`${u}${kind}`, L, { kind, x: w * xs, y: h * ys, scale, flip, detail, sails: 'full', roll: detail === 'far' ? 4 : 9, wake: true, reflect: true, lights: true, seed: seed + kind.length });
  }
  s += foreWave(u, L, { w, h, kind: 'dusk', y: .93 });
  return s;
}

/** A ship of the game in the d3 light: profile, bow to the left (flip — to the right), with its foam, wake and reflection. */
function shipPic({ kind, w, h, wl, x, scale = 1, flip = false, detail = 'near', sails = 'full', roll = 10, sky = 'dusk', seed }) {
  const u = `sh${kind}${flip ? 'f' : ''}${detail}${sails}`;
  const { L } = d3Light(sky, { horizon: wl - 40, cx: w / 2, f: w * 3 });
  return K.ship(u, L, { kind, x: x ?? w / 2, y: wl, scale, flip, detail, sails, roll, wake: true, reflect: true, lights: true, seed });
}

/** The live layers of the table (transparent; d3.css moves them): flecks of the sun path that blink in turn (two sets). */
function glints({ w, h, seed, glitter }) {
  const { L } = d3Light('dusk', wideCam(w, -450)), R = K.rng(seed), n = Math.round(w * .9);
  let s = '';
  for (let i = 0; i < n; i++) {
    const yy = R() * h * .8, d = yy / h, axis = glitter + yy * .42, spread = w * (.05 + d * .16);
    const off = (R() + R() + R() - 1.5) / 1.5 * spread, x = axis + off, near = 1 - Math.min(1, Math.abs(off) / spread);
    const len = (1.4 + d * 8) * (.4 + R()), sw = .35 + d * 1.1;
    s += `<path d="M${(x - len / 2).toFixed(1)} ${yy.toFixed(1)} h${len.toFixed(1)}" stroke="${K.mix(L.keyColor, '#fffbe8', .4 + R() * .5)}" stroke-width="${sw.toFixed(2)}" stroke-linecap="round" opacity="${(near * (.5 + R() * .5)).toFixed(2)}"/>`;
  }
  return s;
}

/** A tile of swell lips, seamless left to right (the crests that cross the edge are drawn twice): it slides with the wind. */
function swellTile({ w, h, seed }) {
  const { L } = d3Light('dusk', wideCam(w, -450)), R = K.rng(seed), lip = K.mix(L.pal.sea[0], L.keyColor, .45);
  let s = '';
  for (let i = 0; i < 70; i++) {
    const x = R() * w, y = R() * h, len = 10 + R() * 34, bend = .6 + R() * 2.2, sw = .35 + R() * .8, op = (.1 + R() * .2).toFixed(2);
    const one = (dx) => `<path d="M${(x + dx).toFixed(1)} ${y.toFixed(1)} C${(x + dx + len * .3).toFixed(1)} ${(y - bend).toFixed(1)} ${(x + dx + len * .62).toFixed(1)} ${(y - bend * .4).toFixed(1)} ${(x + dx + len).toFixed(1)} ${(y + bend * .3).toFixed(1)}" stroke="${lip}" stroke-width="${sw.toFixed(2)}" fill="none" stroke-linecap="round" opacity="${op}"/>`;
    s += one(0) + (x + len > w ? one(-w) : '');
  }
  return s;
}

/** The shadows of clouds on the sea: three big soft shapes in the colour of the deep water (they drift over the table). */
function cloudShade({ w, h, seed }) {
  const { L } = d3Light('dusk', wideCam(w, -450)), R = K.rng(seed), id = `cs${seed}`;
  let s = `<defs><filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${(w * .045).toFixed(1)}"/></filter></defs><g filter="url(#${id})" fill="${L.shadowTint}">`;
  for (let i = 0; i < 3; i++) {
    const cx = w * (.2 + i * .3 + R() * .1), cy = h * (.2 + R() * .6), r = w * (.12 + R() * .08);
    for (let k = 0; k < 4; k++) s += `<ellipse cx="${(cx + (R() - .5) * r * 1.4).toFixed(1)}" cy="${(cy + (R() - .5) * r * .5).toFixed(1)}" rx="${(r * (.6 + R() * .5)).toFixed(1)}" ry="${(r * (.3 + R() * .2)).toFixed(1)}" opacity=".5"/>`;
  }
  return s + '</g>';
}

module.exports = { D3, d3Light, backdrop, menuScene, shipPic, glints, swellTile, cloudShade, K };
