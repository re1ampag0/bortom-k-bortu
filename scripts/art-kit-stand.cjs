// Wave 4 kit stand: the four game ships (kit/ship.cjs, built after docs/tasks/ships-real.md) in the three lights of the
// directions — night (d1), day (d2), dusk (d3) — plus a one-tone silhouette row and the 64 px silhouette test.
// Render: node scripts/art-kit-sheet.mjs scripts/art-kit-stand.cjs --out report/svod/kit --width 2400
'use strict';
const K = require('../tools/card-art/scenes/kit/index.cjs');
const KINDS = ['pearl', 'revenge', 'endeavour', 'dutch'];
const NAMES = { pearl: 'Чёрная жемчужина', revenge: 'Месть королевы Анны', endeavour: 'Индевор', dutch: 'Летучий голландец' };
const LIGHTS = { night: K.LIGHTS.pearl, day: K.LIGHTS.sea, dusk: K.LIGHTS.revenge };
const fit = (kind, maxW, maxH) => { const b = K.shipBox(kind, { x: 0, y: 0, scale: 1 }); return Math.min(maxW / b.w, maxH / b.h); };
const panel = (x, y, w, h, vw, vh, body) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
const tag = (x, y, t) => `<text x="${x + 5}" y="${y + 11}" font-family="DejaVu Sans,sans-serif" font-size="8" fill="#fff" stroke="#000" stroke-width="2" paint-order="stroke">${t}</text>`;
const scene = (u, kind, light) => { const hz = 96, L = K.makeLight(light, { horizon: hz }), sc = fit(kind, 172, 84);
  return K.sky(u, L, { horizon: hz }) + K.sunMoon(u, L) + K.cloudBank(u, L, { y: hz - 12, h: 14, x0: 0, x1: 200, n: 4, seed: 5, far: .6 })
    + K.water(u, L, { horizon: hz, bottom: 150 }) + K.ship(u, L, { kind, x: 100, y: 122, scale: sc, wake: true, reflect: true, lights: true }); };
const sil = (u, kind) => `<rect width="200" height="150" fill="#e9dfc8"/>` + K.shipSilhouette(kind, { x: 100, y: 120, scale: fit(kind, 172, 96), u });
const sheets = {};
sheets['stand'] = { w: 800, h: 620, bg: '#1d1d1d', svg: () => { let s = '';
  const rows = [['night', 'ночь (d1)'], ['day', 'день (d2)'], ['dusk', 'закат (d3)']];
  KINDS.forEach((k, c) => { s += `<text x="${c * 200 + 100}" y="12" text-anchor="middle" font-family="DejaVu Sans,sans-serif" font-size="9" fill="#eee">${NAMES[k]}</text>`;
    rows.forEach(([t, lab], r) => { s += panel(c * 200, 20 + r * 150, 200, 150, 200, 150, scene(`S${k}${t}`, k, LIGHTS[t])) + tag(c * 200, 20 + r * 150, lab); });
    s += panel(c * 200, 470, 200, 150, 200, 150, sil(`Z${k}`, k)) + tag(c * 200, 470, 'силуэт'); });
  return s; } };
for (const k of KINDS) sheets['sil-' + k] = { w: 200, h: 150, bg: '#e9dfc8', svg: () => sil(`Y${k}`, k) };
for (const k of KINDS) for (const t of Object.keys(LIGHTS)) sheets[`ship-${k}-${t}`] = { w: 200, h: 150, bg: '#000', svg: () => scene(`X${k}${t}`, k, LIGHTS[t]) };
module.exports = { sheets };
