// Ship scenes from kit for the concept sketches: node ships.cjs → out/*.svg
'use strict';
const fs = require('fs'), path = require('path');
const K = require('../src/tools/card-art/scenes/kit/index.cjs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const KINDS = ['pearl', 'revenge', 'endeavour', 'dutch'];
const LIGHT = { pearl: K.LIGHTS.pearl, revenge: K.LIGHTS.revenge, endeavour: K.LIGHTS.endeavour, dutch: K.LIGHTS.dutchman };
const fit = (kind, maxW, maxH, o = {}) => { const b = K.shipBox(kind, { x: 0, y: 0, scale: 1, ...o }); return Math.min(maxW / b.w, maxH / b.h); };
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 4}" height="${h * 4}">${body}</svg>`;
const save = (n, s) => { fs.writeFileSync(path.join(OUT, n + '.svg'), s); };

// portrait 3:4 (150 × 200 shown out of the 200-wide scene): ship in its deck light
function portrait(kind, { hit = false, flip = false, light = LIGHT[kind], u = 'P' } = {}) {
  const hz = 118, L = K.makeLight(light, { horizon: hz }); const sc = fit(kind, 128, 110, { flip });
  let s = K.sky(u, L, { horizon: hz }) + K.sunMoon(u, L) + K.cloudBank(u, L, { y: hz - 10, h: 14, x0: 0, x1: 200, n: 4, seed: 3, far: .6 })
    + K.water(u, L, { horizon: hz, bottom: 200 });
  const x = 100, y = 172;
  s += K.ship(u, L, { kind, x, y, scale: sc, wake: true, reflect: true, lights: true, flip, roll: 4 });
  if (hit) {
    const w = K.shipWind ? K.shipWind({ flip }) : -1;
    s += K.smoke(u + 'a', L, { x: x + 8, y: y - 18, w: 46, h: 70, seed: 4, wind: w * .6, opacity: .85 });
    s += K.fire(u + 'b', { x: x + 10, y: y - 14, w: 14, h: 18, seed: 2, glow: true, wind: w * .4 });
    s += K.splash(u + 'c', { x: x - 38, y: y + 6, w: 16, h: 26, seed: 5, L, wind: w });
  }
  return svg(150, 200, `<g transform="translate(-25 0)">${s}</g>`);
}
for (const k of KINDS) { save('port-' + k, portrait(k, { u: 'P' + k })); save('hit-' + k, portrait(k, { hit: true, u: 'H' + k })); }
console.log('ok', fs.readdirSync(OUT).length);

// standees: ship only on transparent ground (K5), deck light
for (const k of KINDS) { const L = K.makeLight(LIGHT[k], { horizon: 60 }); const sc = fit(k, 180, 120);
  save('sol-' + k, svg(200, 140, K.ship('S' + k, L, { kind: k, x: 100, y: 128, scale: sc, lights: true }))); }

// the broadside panorama (K4): Company far row (flipped, bows right), Pirates near row; fog of «Туман»
function pano({ w = 200, h = 150, u = 'W', fogLight = K.LIGHTS.dutchman, fire = true } = {}) {
  const hz = 46, L = K.makeLight(K.LIGHTS.sea, { horizon: hz });
  let s = K.sky(u, L, { horizon: hz }) + K.sunMoon(u, L) + K.cloudBank(u, L, { y: hz - 6, h: 10, x0: 0, x1: w, n: 5, seed: 8, far: .7 })
    + K.water(u, L, { horizon: hz, bottom: h });
  const far = [['endeavour', 58], ['dutch', 148]], near = [['pearl', 54], ['revenge', 150]];
  for (const [k, x] of far) s += K.ship(u + k, L, { kind: k, x, y: 76, scale: fit(k, 74, 52, { flip: true }), flip: true, wake: true, reflect: true, lights: true, detail: 'mid', roll: -3 });
  s += K.fog(u + 'f', L, { y: 52, h: 40, density: .55, seed: 4 });
  for (const [k, x] of near) s += K.ship(u + k, L, { kind: k, x, y: 136, scale: fit(k, 92, 70), wake: true, reflect: true, lights: true, roll: 5 });
  if (fire) { s += K.muzzleFlash(u + 'm', { x: 168, y: 129, dir: -150, len: 15, seed: 1, smoke: true, glow: true });
    s += K.smoke(u + 'k', L, { x: 172, y: 126, w: 30, h: 34, seed: 7, wind: -.5, opacity: .7 });
    s += K.splash(u + 'p', { x: 70, y: 79, w: 9, h: 14, seed: 3, L, wind: 1 }); }
  return svg(w, h, s);
}
save('pano', pano()); save('pano-calm', pano({ fire: false, u: 'V' }));
// a fog band (weather) and a calm sea strip (backgrounds)
{ const hz = 40, L = K.makeLight({ ...K.LIGHTS.sea, haze: .7 }, { horizon: hz }); save('sea-fog', svg(200, 300, K.sky('F', L, { horizon: hz }) + K.cloudBank('F', L, { y: hz - 4, h: 12, x0: 0, x1: 200, n: 5, seed: 2, far: .8 }) + K.water('F', L, { horizon: hz, bottom: 300 }) + K.fog('F', L, { y: 30, h: 60, density: .7, seed: 2 }) + K.fog('G', L, { y: 140, h: 70, density: .45, seed: 9 }))); }
{ const hz = 40, L = K.makeLight(K.LIGHTS.pearl, { horizon: hz }); save('sea-night', svg(200, 300, K.sky('N', L, { horizon: hz }) + K.sunMoon('N', L) + K.water('N', L, { horizon: hz, bottom: 300 }))); }
console.log('more ok');
