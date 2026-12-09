// Check sheets of the reference hands (people.cjs hand3 → refhands.cjs): each pose as the cards ask for it, drawn
// as before (ART.refHands off) and as a reference, big and at the card's size.
//   node tools/card-art/kit-sheet.mjs tools/card-art/experiments/refhands2/stand.cjs --width 1600 --out report/kartinki-kart-2/stand
'use strict';
const H = require('../../scenes/print/lib/people.cjs');
const K = require('../../scenes/kit/index.cjs');
const tan = H.skinTone('tan'), fair = H.skinTone('fair'), L = [-.55, -.83];
const CASES = [
  ['кулак, тыл', { pose: 'wrap', roll: 18, a: 10, m: 1 }],
  ['кулак, тыл, зеркало', { pose: 'wrap', roll: 30, a: 170, m: -1 }],
  ['кулак, ладонь', { pose: 'wrap', roll: 170, a: 10, m: 1 }],
  ['открытая, тыл', { pose: 'open', roll: 20, a: 80, m: -1 }],
  ['открытая, ладонь', { pose: 'open', roll: 150, a: -30, m: -1 }],
  ['расслабленная', { pose: 'relaxed', roll: 0, a: 70, m: 1 }],
  ['указывает', { pose: 'point', roll: 6, a: 20, m: 1 }],
  ['щепоть (перо)', { pose: 'pinch', roll: 50, a: 214, m: 1 }]
];
const draw = (u, c, s, at, ref) => { H.ART.refHands = ref; const o = Object.assign({ at, s, tone: tan, light: L, sw: .26, lod: 'small' }, c);
  const h = H.hand3(u, o); H.ART.refHands = true; let mid = '';
  if (c.pose === 'wrap') { const A = h.axis, g = h.grip, R = h.r, l = 9 * s; mid = `<path d="M${g[0] - A[0] * l} ${g[1] - A[1] * l}L${g[0] + A[0] * l} ${g[1] + A[1] * l}" stroke="#24160c" stroke-width="${2 * R + .5}" stroke-linecap="round"/><path d="M${g[0] - A[0] * l} ${g[1] - A[1] * l}L${g[0] + A[0] * l} ${g[1] + A[1] * l}" stroke="#7a5432" stroke-width="${2 * R}" stroke-linecap="round"/>`; }
  if (c.pose === 'pinch') { const J = h.joints, t = J[0][3], q = J[4][3], p = [(t[0] + q[0]) / 2, (t[1] + q[1]) / 2]; mid = `<path d="M${p[0] - 2 * s} ${p[1] + 2.5 * s}L${p[0] + 5 * s} ${p[1] - 6 * s}" stroke="#f4efe4" stroke-width="${.5 * s}" stroke-linecap="round"/>`; }
  return h.back + mid + h.front; };
const cap = (x, y, t, z = 4) => `<text x="${x}" y="${y}" font-family="sans-serif" font-size="${z}" fill="#2a1a10">${t}</text>`;
const sheets = {
  big: { w: 400, h: 110, bg: '#efe4cc', svg: () => CASES.map(([n, c], i) => { const x = 4 + i * 49.5;
    return cap(x, 6, n, 3.4) + `<rect x="${x}" y="8" width="47" height="100" fill="#d9c8a4"/>` + draw('o' + i, c, 3.2, [x + 23 - 12 * Math.cos(c.a * Math.PI / 180), 32 - 12 * Math.sin(c.a * Math.PI / 180)], false)
      + draw('n' + i, c, 3.2, [x + 23 - 12 * Math.cos(c.a * Math.PI / 180), 82 - 12 * Math.sin(c.a * Math.PI / 180)], true); }).join('') + cap(1, 30, 'было', 3) + cap(1, 80, 'стало', 3) },
  card: { w: 200, h: 40, bg: '#efe4cc', svg: () => CASES.map(([n, c], i) => { const x = 4 + i * 24.5;
    return `<rect x="${x}" y="2" width="23" height="36" fill="#d9c8a4"/>` + draw('p' + i, c, 1.6, [x + 11 - 5 * Math.cos(c.a * Math.PI / 180), 10 - 5 * Math.sin(c.a * Math.PI / 180)], false)
      + draw('q' + i, c, 1.6, [x + 11 - 5 * Math.cos(c.a * Math.PI / 180), 29 - 5 * Math.sin(c.a * Math.PI / 180)], true); }).join('') }
};
module.exports = { sheets, CASES };
// the poses themselves, in their frame (×8): the shapes as designed, before any placing
const R = require('../../scenes/print/lib/refhands.cjs');
const VIEWS = [['wrap', 'back'], ['wrap', 'palm'], ['open', 'back'], ['open', 'palm'], ['relaxed', 'back'], ['point', 'back'], ['pinch', 'side']];
sheets.poses = { w: 7 * 60, h: 70, bg: '#efe4cc', svg: () => VIEWS.map(([k, v], i) => { const x = 4 + i * 60, at = [x + 8, 35], s = R.sample('z' + i, k, v, at, 4.6, { tone: tan });
  let mid = '';
  if (k === 'wrap') mid = `<rect x="${at[0] + 4.5 * 4.6 - .7 * 4.6}" y="2" width="${1.4 * 4.6}" height="66" fill="#7a5432" stroke="#24160c" stroke-width=".5" transform="rotate(${-Math.atan(Math.tan(10 * Math.PI / 180)) * 180 / Math.PI} ${at[0] + 4.5 * 4.6} 35)"/>`;
  if (k === 'pinch') { const p = s.M(s.G.pinch); mid = `<path d="M${p[0] - 10} ${p[1] + 12}L${p[0] + 22} ${p[1] - 26}" stroke="#f4efe4" stroke-width="2" stroke-linecap="round"/>`; }
  return `<rect x="${x}" y="2" width="57" height="66" fill="#d9c8a4"/>` + s.back + mid + s.front + cap(x + 1, 66, k + ' / ' + v, 3); }).join('') };
