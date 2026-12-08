// Reference hands drawn by code at ×5 (a 100-unit box for a hand that is ~19 units on a card): the shapes a card's
// small hand should have, designed once large and reused — four poses (relaxed, a fist on a handle, pointing, a coin in
// a pinch). Each is a few closed smooth shapes (the mass, the thumb, a free finger), a light from the upper left: a
// lit gradient, a form shadow on the far side (the shape's copy shifted to the light leaves a crescent of shade), the
// contour thicker in the shade, and a few short inner lines. No photos, no tracing (see docs/ideas/card-art-quality.md).
// Sheets: big (the four at ×5) and card (the same at the printed size, next to the accepted and the mitten hand).
//   node tools/card-art/kit-sheet.mjs tools/card-art/experiments/smooth/refhands.cjs --width 1500 --out report/art/refhands
'use strict';
const K = require('../../scenes/kit/index.cjs');
const S = require('./people-smooth.cjs');
const OLD = require('../../scenes/print/lib/people.cjs');
const { f, mix, nid, linGrad } = K;
const sp = S.sp, tn = S.skinTone('tan'), L = [-.55, -.83];

// a shape: its fill (a lit gradient), the form shadow on the side away from the light, the varying contour
const shape = (u, P, o = {}) => {
  const d = sp(P, true), g = nid('rg', u), c = nid('rc', u), xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, R = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2;
  const core = mix(tn.half, tn.shadow, .55), sh = o.shift || 3.2;
  return `<defs>${linGrad(g, cx + L[0] * R, cy + L[1] * R, cx - L[0] * R, cy - L[1] * R, [[0, mix(tn.lit, '#fff', .15), 1], [.45, tn.half, 1], [1, mix(tn.half, tn.core, .5), 1]])}<clipPath id="${c}"><path d="${d}"/></clipPath></defs>`
    + `<path d="${d}" fill="${tn.outline}" transform="translate(${f(-L[0] * 1.4)} ${f(-L[1] * 1.4)})"/>`
    + `<path d="${d}" fill="${core}" stroke="${tn.outline}" stroke-width="1.1" stroke-linejoin="round" paint-order="stroke"/>`
    + `<g clip-path="url(#${c})"><path d="${d}" fill="url(#${g})" transform="translate(${f(L[0] * sh)} ${f(L[1] * sh)})"/>`
    + (o.inner || '') + `</g>`;
};
// a short inner line, tapering at both ends (a filled lens, not a stroke)
const line = (P, w = 1.3, col = mix(tn.shadow, tn.outline, .3), op = .7) => {
  const n = P.length, Lf = [], Rt = [];
  for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, t = i / (n - 1), h = w / 2 * Math.sin(Math.PI * (.12 + .76 * t));
    Lf.push([P[i][0] - dy / l * h, P[i][1] + dx / l * h]); Rt.push([P[i][0] + dy / l * h, P[i][1] - dx / l * h]); }
  return `<path d="${sp(Lf.concat(Rt.reverse()), true)}" fill="${col}" opacity="${op}"/>`;
};
const sleeve = `<path d="M-10 30C0 29 8 31 12 34L13 66C8 69 0 70 -10 70Z" fill="#7a6a58" stroke="#2a1c12" stroke-width="1.1"/><path d="M8 33C12 40 12 60 9 67" stroke="#e8dcc6" stroke-width="3" fill="none" stroke-linecap="round" opacity=".5"/>`;

const POSES = {
  // relaxed, the thumb side towards us: the fingers together and curling down at the tips, the thumb along the index
  relaxed: u => sleeve + shape(u, [[9, 37], [22, 33], [37, 30], [51, 31], [63, 35], [73, 42], [80, 51], [82, 60], [79, 68], [73, 71], [68, 68], [65, 63], [60, 67], [53, 68], [45, 64], [36, 63], [24, 64], [9, 63]],
      { inner: line([[62, 41], [72, 50], [76, 61]]) + line([[60, 60], [63, 63]], 1.1) })
    + shape(u, [[18, 47], [32, 42], [46, 44], [57, 48], [63, 53], [61, 58], [54, 59], [44, 57], [30, 57], [18, 57]], { shift: 2.2, inner: line([[50, 50], [56, 55]], 1, mix(tn.shadow, tn.outline, .2), .5) }),
  // a fist round a handle, from the back of the hand: the fingers' bands wrap the handle, the thumb over them
  fist: u => `<rect x="61" y="-5" width="10" height="110" rx="2" fill="#6b4a2c" stroke="#24160c" stroke-width="1.1"/><path d="M63 -5V105" stroke="#a87a4c" stroke-width="2" opacity=".6"/>` + sleeve
    + shape(u, [[9, 38], [24, 33], [42, 31], [56, 32], [67, 35], [75, 41], [78, 50], [77, 58], [74, 65], [66, 69], [52, 69], [36, 68], [20, 67], [9, 64]],
      { inner: line([[57, 43], [67, 42], [76, 45]]) + line([[57, 52], [68, 51], [77, 53]]) + line([[57, 61], [67, 60], [75, 62]]) + line([[52, 37], [50, 50], [52, 66]], 1.2, mix(tn.shadow, tn.outline, .2), .4) })
    + shape(u, [[28, 39], [42, 35], [56, 35], [66, 38], [69, 42], [65, 46], [55, 46], [42, 47], [30, 47]], { shift: 1.8 }),
  // pointing: the index out straight, the other fingers curled into the palm, the thumb over them
  point: u => sleeve + shape(u, [[9, 39], [24, 35], [40, 33], [53, 35], [61, 40], [64, 48], [62, 57], [56, 63], [45, 66], [30, 65], [17, 65], [9, 63]],
      { inner: line([[50, 49], [57, 51], [62, 55]], 1.1) + line([[46, 57], [53, 59], [58, 62]], 1.1) })
    + shape(u, [[50, 35], [64, 35], [80, 37], [91, 39], [95, 42], [92, 46], [80, 47], [65, 47], [53, 47]], { shift: 1.8, inner: line([[72, 39], [74, 46]], .9, mix(tn.shadow, tn.outline, .2), .45) })
    + shape(u, [[22, 46], [36, 43], [49, 46], [58, 51], [57, 56], [47, 56], [34, 56], [22, 56]], { shift: 1.8 }),
  // a coin in a pinch: the index curled over to meet the thumb's tip, the coin between their pads
  pinch: u => sleeve + shape(u, [[9, 41], [23, 36], [40, 34], [54, 37], [62, 43], [64, 52], [60, 60], [50, 64], [36, 64], [20, 64], [9, 62]],
      { inner: line([[52, 52], [59, 55], [62, 59]], 1.1) })
    + shape(u, [[48, 38], [62, 35], [74, 38], [82, 45], [83, 52], [78, 55], [73, 50], [66, 46], [56, 47]], { shift: 1.8 })
    + `<ellipse cx="84" cy="55.5" rx="3" ry="7.5" fill="#c99a3a" stroke="#4a3010" stroke-width="1"/><ellipse cx="83" cy="53" rx="1.2" ry="4" fill="#f2d68a" opacity=".8"/>`
    + shape(u, [[24, 49], [40, 47], [56, 50], [68, 55], [79, 58], [80, 62], [74, 64], [62, 62], [48, 59], [34, 58], [24, 58]], { shift: 1.8 })
};
const NAMES = { relaxed: 'расслабленная', fist: 'кулак на рукояти', point: 'указывает', pinch: 'щепоть с монетой' };
const cap = (x, y, t, s = 6) => `<text x="${x}" y="${y}" font-family="sans-serif" font-size="${s}" fill="#2a1a10">${t}</text>`;

// the card-size row: each reference shrunk to a hand ~19 units long, beside the accepted hand3 and the mitten in the
// nearest pose (s 1.2: the hand of a figure ~120 units tall), all on a parchment patch
const small = (u, H, pose, x, y) => { const o = { relaxed: { pose: 'relaxed' }, fist: { pose: 'wrap', r: .8, roll: 30 }, point: { pose: 'point' }, pinch: { pose: 'pinch' } }[pose];
  const h = H.hand3(u, Object.assign({ at: [x, y], a: -8, s: 1.36, tone: tn, light: L, sw: .3, lod: 'small' }, o)); return h.back + h.front; };
const sheets = {
  big: { w: 440, h: 120, bg: '#efe4cc', svg: () => Object.keys(POSES).map((k, i) => `<g transform="translate(${10 + i * 108} 12)"><rect width="100" height="100" fill="#e6d6b4"/>${POSES[k]('b' + i)}</g>` + cap(10 + i * 108, 9, NAMES[k])).join('') },
  card: { w: 200, h: 70, bg: '#efe4cc', svg: () => {
    let s = cap(2, 7, 'размер карты: эталон | было | рукавица', 4.5);
    Object.keys(POSES).forEach((k, i) => { const x0 = 4 + i * 49;
      s += `<g transform="translate(${x0} 14) scale(.2)">${POSES[k]('c' + i)}</g>`;
      s += `<g transform="translate(${x0} 36)">${small('o' + i, OLD, k, 2, 6)}</g><g transform="translate(${x0} 52)">${small('n' + i, S, k, 2, 6)}</g>`; });
    return s; } }
};
module.exports = { sheets, POSES };
