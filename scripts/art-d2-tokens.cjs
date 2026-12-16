// d2 «Морская карта»: the ships of the Scheme (kit/ship.cjs, day light of the direction) on a transparent sheet, nose left.
// Render: node scripts/art-kit-sheet.mjs scripts/art-d2-tokens.cjs --out report/svod/d2/tokens --width 480
// then python3 scripts/art-d2-webp.py (trims, writes src/ui/art/d2/ship-*.webp).
'use strict';
const K = require('../tools/card-art/scenes/kit/index.cjs');
const KINDS = ['pearl', 'revenge', 'endeavour', 'dutch'];
const LIGHT = { ...K.LIGHTS.sea, key: { ...K.LIGHTS.sea.key, az: 300, el: 50 } };
const fit = (kind, maxW, maxH) => { const b = K.shipBox(kind, { x: 0, y: 0, scale: 1 }); return Math.min(maxW / b.w, maxH / b.h); };
const sheets = {};
for (const k of KINDS) sheets['ship-' + k] = { w: 200, h: 150, bg: 'transparent', svg: () => {
  const L = K.makeLight(LIGHT, { horizon: 40 });
  return K.ship('T' + k, L, { kind: k, x: 100, y: 138, scale: fit(k, 190, 128), detail: 'near', lights: false, wake: false, reflect: false });
} };
module.exports = { sheets };
