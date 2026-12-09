// Reference hands: the shapes a card's small hand should have, drawn once by code in the hand's own frame and
// placed over the geometry of hand3 (people.cjs) — docs/ideas/card-art-quality.md §3, docs/progress/kartinki-kart-2.md.
// Not photos, not tracing: each pose is a few closed smooth shapes (a glove-like silhouette of the palm and the
// fingers, the thumb, a curled finger in front), lit from the scene's light: a lit gradient, a form shadow on the far
// side (the shape's lit copy shifted to the light leaves a crescent of shade), the contour thicker in the shade
// (a dark copy shifted away from the light under the shape), and a few short tapering inner lines.
//
// The frame is hand3's: x along the hand from the wrist (0) to the knuckles (~4.9), y across it (the thumb's side
// negative), one unit = hand3's unit (the palm ~4 wide). A pose draws in that frame for one view:
//   back — the back of the hand towards us (the outline, knuckles), palm — the palm towards us (the same outline,
//   pads and creases), side — the thumb's edge towards us (then +y is the palm's side, the way the fingers curl).
// place(): an affine map from that frame to the picture, fitted to the drawn hand's own points (the wrist, the
// knuckles, the grip on a handle, the pinch) — so every scene that measures its hand (grip, axis, P, joints) still
// gets the same numbers, only the drawing changes.
'use strict';
const K = require('../../kit/index.cjs');
const { f, mix, nid, linGrad } = K;
const D = Math.PI / 180;

// ——— a centripetal Catmull-Rom curve (Yuksel et al. 2011): no cusps or loops where the points are unevenly spaced ———
function spc(P0, closed) {
  const P = P0.filter((p, i) => i === 0 || Math.hypot(p[0] - P0[i - 1][0], p[1] - P0[i - 1][1]) > 1e-3);
  if (closed && P.length > 2 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 1e-3) P.pop();
  const n = P.length, g = i => closed ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))];
  const dist = (a, b) => Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  let d = `M${f(P[0][0])} ${f(P[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p1 = g(i), p2 = g(i + 1), p0 = (!closed && i === 0) ? [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]] : g(i - 1), p3 = (!closed && i + 2 > n - 1) ? [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]] : g(i + 2);
    const d0 = dist(p0, p1), d1 = dist(p1, p2), d2 = dist(p2, p3);
    const m1 = [0, 1].map(j => d1 * ((p1[j] - p0[j]) / d0 - (p2[j] - p0[j]) / (d0 + d1) + (p2[j] - p1[j]) / d1));
    const m2 = [0, 1].map(j => d1 * ((p2[j] - p1[j]) / d1 - (p3[j] - p1[j]) / (d1 + d2) + (p3[j] - p2[j]) / d2));
    d += `C${f(p1[0] + m1[0] / 3)} ${f(p1[1] + m1[1] / 3)} ${f(p2[0] - m2[0] / 3)} ${f(p2[1] - m2[1] / 3)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
}

// ——— geometry in the hand's frame ———
// a digit's centre line: from root, segments [length, turn in deg] (the first turn is the start direction)
const chain = (root, segs) => { let p = root.slice(), a = 0; const C = [p]; for (const [l, da] of segs) { a += da; p = [p[0] + l * Math.cos(a * D), p[1] + l * Math.sin(a * D)]; C.push(p); } return C; };
const nrm2 = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
// the edge of a digit at side sd (−1: towards −y when it points along +x), densified (a point between joints)
const edge = (C, W, sd) => { const out = []; for (let i = 0; i < C.length; i++) { const a = C[Math.max(0, i - 1)], b = C[Math.min(C.length - 1, i + 1)], n = nrm2(a, b), h = W[i] / 2;
  out.push([C[i][0] + n[0] * h * sd, C[i][1] + n[1] * h * sd]);
  if (i < C.length - 1) { const c = C[i + 1], n2 = nrm2(C[i], c), h2 = (W[i] + W[i + 1]) / 4; out.push([(C[i][0] + c[0]) / 2 + n2[0] * h2 * sd, (C[i][1] + c[1]) / 2 + n2[1] * h2 * sd]); } }
  return out; };
// a round end cap at the last point, from side −1 to side +1 (k: how far it bulges, in half-widths)
const cap = (C, W, k = 1) => { const n = C.length, a = C[n - 2], b = C[n - 1], d = [(b[0] - a[0]), (b[1] - a[1])], l = Math.hypot(d[0], d[1]) || 1, e = [d[0] / l, d[1] / l], nn = [-e[1], e[0]], h = W[n - 1] / 2, out = [];
  for (let j = 1; j < 6; j++) { const ph = Math.PI * j / 6; out.push([b[0] - nn[0] * h * Math.cos(ph) + e[0] * h * k * Math.sin(ph), b[1] - nn[1] * h * Math.cos(ph) + e[1] * h * k * Math.sin(ph)]); } return out; };
// a closed digit: both edges, a round tip and a round root
const digit = (C, W, kTip = 1, kRoot = .8) => { const Cr = C.slice().reverse(), Wr = W.slice().reverse();
  return [...edge(C, W, -1), ...cap(C, W, kTip), ...edge(C, W, 1).reverse(), ...cap(Cr, Wr, kRoot)]; };
// the glove: the palm's outline and the fingers in one silhouette — up the thumb's side of the palm, round each finger
// (a web between neighbours, `web` units forward of the shorter root), down the little finger's side to the wrist
function glove(palmT, palmP, F, o = {}) {
  const web = o.web != null ? o.web : .55, out = palmT.slice();
  F.forEach((fg, i) => {
    const L = edge(fg.C, fg.W, -1), R = edge(fg.C, fg.W, 1), tip = cap(fg.C, fg.W, fg.kTip || 1);
    // skip the edge points behind the web on the sides that face a neighbour
    const from = i === 0 ? 0 : 2;
    out.push(...L.slice(from), ...tip);
    const Rr = R.slice().reverse();
    if (i < F.length - 1) { const nx = F[i + 1], a = R[2] || R[1], b = edge(nx.C, nx.W, -1)[2], dep = fg.webDepth != null ? fg.webDepth : .18;
      out.push(...Rr.slice(0, Rr.length - 2), [(a[0] + b[0]) / 2 - dep, (a[1] + b[1]) / 2]); }
    else out.push(...Rr);
  });
  return out.concat(palmP);
}
// the gap line between two neighbouring digits from t0 to the tips (a tapering lens)
const gapLine = (A, B, t0 = .25, t1 = 1) => { const n = Math.min(A.C.length, B.C.length), P = [];
  for (let k = 0; k <= 6; k++) { const t = t0 + (t1 - t0) * k / 6, x = t * (n - 1), i = Math.min(n - 2, Math.floor(x)), r = x - i;
    const pa = [A.C[i][0] + (A.C[i + 1][0] - A.C[i][0]) * r, A.C[i][1] + (A.C[i + 1][1] - A.C[i][1]) * r], pb = [B.C[i][0] + (B.C[i + 1][0] - B.C[i][0]) * r, B.C[i][1] + (B.C[i + 1][1] - B.C[i][1]) * r];
    const wa = A.W[i] + (A.W[i + 1] - A.W[i]) * r, wb = B.W[i] + (B.W[i + 1] - B.W[i]) * r, q = wa / (wa + wb);
    P.push([pa[0] + (pb[0] - pa[0]) * q, pa[1] + (pb[1] - pa[1]) * q]); }
  return P; };

// the four fingers' knuckles (hand3's HFING), widths
const KN = [[4.72, -1.45], [4.98, -.48], [4.84, .48], [4.48, 1.38]], FW = [1.12, 1.16, 1.08, .94], FL = [4.2, 4.7, 4.4, 3.5];
// the palm's sides (back view): the thumb's side from the wrist to the index knuckle; the little finger's side back
const PALM_T = [[-.6, -1.34], [.5, -1.42], [1.5, -1.6], [2.6, -1.84], [3.7, -2.0]];
const PALM_P = [[4.0, 1.98], [2.9, 1.98], [1.6, 1.74], [.5, 1.46], [-.6, 1.38]];
const finger = (i, segs, wk = [1, .96, .9, .8]) => ({ C: chain(KN[i], segs), W: wk.map(k => FW[i] * k) });

// ——— the poses: each view returns { parts: [{ pts, layer, kind, inner }], lines: [{ pts, w, layer }] } ———
// kind: 'mass' (the glove), 'over' (a digit lying over the mass: its own contour), 'under' (drawn before the mass)
const POSES = {
  // fingers together and gently curled (shortened by the curl), the thumb along the index
  relaxed: { back: () => {
    const F = [finger(0, [[1.5, -4], [1.1, 4], [.75, 6]]), finger(1, [[1.65, -1], [1.2, 3], [.8, 5]]), finger(2, [[1.55, 2], [1.12, 3], [.75, 5]]), finger(3, [[1.25, 6], [.9, 4], [.6, 5]])];
    F.forEach(q => { q.W = q.W.map(w => w * 1.02); q.webDepth = .05; });
    const T = { C: chain([1.5, -1.15], [[1.55, -28], [1.35, 14], [1.05, 12]]), W: [1.8, 1.34, 1.14, .98] };
    return { parts: [{ pts: digit(T.C, T.W, 1, .6), kind: 'under' }, { pts: glove(PALM_T, PALM_P, F, { web: .4 }), kind: 'mass' }],
      lines: [0, 1, 2].map(i => ({ pts: gapLine(F[i], F[i + 1], .42, .96), w: .2, op: .55 })) };
  } },
  // spread: each finger apart, a little bent at the middle joint
  open: { back: () => {
    const F = [finger(0, [[1.9, -12], [1.4, 3], [1.0, 3]]), finger(1, [[2.1, -4], [1.55, 2], [1.1, 2]]), finger(2, [[2.0, 4], [1.45, 2], [1.0, 2]]), finger(3, [[1.6, 13], [1.15, 3], [.85, 3]])];
    const T = { C: chain([1.5, -1.2], [[1.6, -46], [1.4, 12], [1.1, 8]]), W: [1.85, 1.36, 1.14, .98] };
    return { parts: [{ pts: digit(T.C, T.W, 1, .6), kind: 'under' }, { pts: glove(PALM_T, PALM_P, F), kind: 'mass' }], lines: [], F };
  } },
  // the index out, the other three curled under (short rolls), the thumb pressed along the curled middle finger
  point: { back: () => {
    const F = [finger(0, [[1.95, -2], [1.4, 1], [1.05, 1]], [1, .95, .88, .78]), finger(1, [[1.25, 2], [.3, 20]], [1.12, 1.12, 1.06]), finger(2, [[1.1, 6], [.3, 20]], [1.1, 1.1, 1.04]), finger(3, [[.85, 12], [.25, 20]], [1.06, 1.06, 1.0])];
    F.slice(1).forEach(q => { q.kTip = 1.25; q.webDepth = .08; });
    const T = { C: chain([1.2, -1.25], [[1.7, -22], [1.3, 24], [1.0, 22]]), W: [1.42, 1.26, 1.12, .98] };
    return { parts: [{ pts: digit(T.C, T.W, 1, .6), kind: 'under' }, { pts: glove(PALM_T, PALM_P, F, { web: .3 }), kind: 'mass' }],
      lines: [1, 2].map(i => ({ pts: gapLine(F[i], F[i + 1], .1, .9), w: .24 })) };
  } },
  // a fist round a handle along y (x = xh(y)), the back towards us: the proximal phalanges as a row of rolls ending
  // past the handle's far edge, the handle hidden behind and coming out above and below; the thumb along the top edge
  wrap: { back: c => { const xh = y => 4.5 - c.t * y, R = c.r;
    const F = KN.map((k, i) => { const end = xh(k[1]) + R + .62 - (i === 3 ? .12 : 0), L = Math.max(.6, end - k[0]);
      const q = finger(i, [[L * .62, [-2, -1, 1, 3][i]], [L * .38, 0]], [1.08, 1.12, 1.1]); q.kTip = 1.15; q.webDepth = .06; return q; });
    const T = { C: chain([1.05, -1.4], [[1.6, -32], [1.35, 22], [1.05, 26]]), W: [1.44, 1.3, 1.16, 1.02] };
    // the rolls turn away from us at their front: a soft dark band along it; the knuckles' ridge catches the light
    const frontBand = F.map(q => { const n = q.C.length, a = q.C[n - 2], b = q.C[n - 1]; return [b[0] - (b[0] - a[0]) * .15, b[1]]; });
    return { parts: [{ pts: digit(T.C, T.W, 1, .6), kind: 'under' }, { pts: glove(PALM_T, PALM_P, F, { web: .25 }), kind: 'mass' }],
      lines: [{ pts: frontBand, w: 1.0, col: 'shade', op: .4 }, { pts: KN.map(k => [k[0] - .05, k[1] * 1.04]), w: .45, col: 'lit', op: .22 },
        ...[0, 1, 2].map(i => ({ pts: gapLine(F[i], F[i + 1], .3, .98), w: .22, op: .5 })),
        // each roll a little cylinder: a soft light along its middle
        ...F.map(q => ({ pts: [0, .5, 1].map(t => { const a = q.C[0], b = q.C[q.C.length - 1]; return [a[0] + (b[0] - a[0]) * (.15 + .6 * t), a[1] + (b[1] - a[1]) * (.15 + .6 * t) - .12]; }), w: .42, col: 'lit', op: .3 }))] };
  },
  // the palm towards us, the handle in front of it: behind — the palm and the fingers' roots going round the far side;
  // in front of the handle — the middle and end phalanges lying across it, the tips towards the wrist, the thumb over them
    palm: c => { const xh = y => 4.5 - c.t * y, R = c.r;
    const Fb = KN.map((k, i) => { const end = xh(k[1]) + R + .55, L = Math.max(.6, end - k[0]); const q = finger(i, [[L, [-2, -1, 1, 3][i]]], [1.08, 1.1]); q.kTip = 1.1; q.webDepth = .06; return q; });
    const bands = KN.map((k, i) => { const y = k[1] * .96, x0 = xh(y) + R + .15, x1 = xh(y) - R - (i === 3 ? 0 : .32);
      return { C: [[x0, y], [(x0 + x1) / 2, y + .04], [x1, y + .06]], W: [1.05, 1.08, 1.0].map(w => w * FW[i]) }; });
    const T = { C: chain([1.15, -1.5], [[1.7, 4], [1.4, 28], [1.1, 22]]), W: [1.5, 1.34, 1.2, 1.04] };
    const parts = [{ pts: glove(PALM_T, PALM_P, Fb, { web: .25 }), kind: 'mass', layer: 'back', palmSide: true }];
    [3, 2, 1, 0].forEach(i => parts.push({ pts: digit(bands[i].C.slice().reverse(), bands[i].W.slice().reverse(), 1.05, 1.2), kind: 'over', layer: 'front' }));
    parts.push({ pts: digit(T.C, T.W, 1.05, .5), kind: 'over', layer: 'front' });
    return { parts, lines: [] };
  } },
  // a writing pinch seen from the thumb's side (+y: the palm's side): the index curved down to the pen, the thumb's
  // tip under it, the other fingers curled into the palm below; the pinch at PINCH
  pinch: { side: () => {
    const back = [[-.6, -1.0], [.9, -1.08], [2.3, -1.16], [3.6, -1.12], [4.5, -.95]];
    const index = { C: chain([4.55, -.32], [[1.8, 28], [1.3, 32], [.95, 30]]), W: [1.12, 1.04, .96, .84] };
    const mid = { C: chain([4.35, .5], [[1.5, 42], [1.05, 38], [.6, 20]]), W: [1.16, 1.08, 1.0, .9] };
    const curl = { C: chain([4.0, 1.2], [[1.0, 70], [.7, 60]]), W: [1.3, 1.22, 1.1] };
    const under = [[3.3, 2.3], [2.2, 1.9], [1.2, 1.45], [.2, 1.1], [-.6, 1.0]];
    const body = [...back, ...edge(index.C, index.W, -1), ...cap(index.C, index.W, 1), ...edge(index.C, index.W, 1).reverse().slice(0, 3),
      ...edge(mid.C, mid.W, -1).slice(3), ...cap(mid.C, mid.W, 1), ...edge(mid.C, mid.W, 1).reverse().slice(0, 3),
      ...edge(curl.C, curl.W, -1).slice(2), ...cap(curl.C, curl.W, 1.1), ...edge(curl.C, curl.W, 1).reverse().slice(0, 2), ...under];
    const T = { C: chain([1.2, .45], [[2.1, 15], [1.8, 15], [1.25, 10]]), W: [1.5, 1.28, 1.1, .96] };
    return { parts: [{ pts: body, kind: 'mass', layer: 'back' }, { pts: digit(T.C, T.W, 1, .5), kind: 'over', layer: 'front' }],
      lines: [{ pts: gapLine(index, mid, .3, .85), w: .22, layer: 'back' }, { pts: [[4.6, 1.3], [5.0, 2.0], [5.0, 2.6]], w: .2, layer: 'back', op: .5 }], pinch: [6.3, 2.55] };
  } }
};
// the palm view of a pose without its own: the back's outline (mirrored by the map), drawn with the palm's marks
for (const k of ['open', 'relaxed', 'point']) POSES[k].palm = c => Object.assign(POSES[k].back(c), { palmSide: true });

// ——— drawing ———
// shape: the fill (a lit gradient across it), the form shadow, the contour thick in the shade; pts in the picture
function shape(u, pts, c, o = {}) {
  const tn = c.tone, L = c.light, d = spc(pts, true), g = nid('rhg', u), cp = nid('rhc', u);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const R = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 || 1;
  const core = tn.core || mix(tn.half, tn.shadow, .5), dim = o.dim || 0, dk = col => dim ? mix(col, core, dim) : col;
  const thin = c.thin, sh = c.k, lit = c.litShift * (o.litK || 1);
  return `<defs>${linGrad(g, cx + L[0] * R, cy + L[1] * R, cx - L[0] * R, cy - L[1] * R, [[0, dk(mix(tn.lit, '#ffffff', .1)), 1], [.42, dk(tn.half), 1], [1, dk(mix(tn.half, core, .55)), 1]])}<clipPath id="${cp}"><path d="${d}"/></clipPath></defs>`
    + `<path d="${d}" fill="${tn.outline}" transform="translate(${f(-L[0] * sh)} ${f(-L[1] * sh)})"/>`
    + `<path d="${d}" fill="${dk(core)}" stroke="${tn.outline}" stroke-width="${f(thin)}" stroke-linejoin="round" paint-order="stroke"/>`
    + `<g clip-path="url(#${cp})"><path d="${d}" fill="url(#${g})" transform="translate(${f(L[0] * lit)} ${f(L[1] * lit)})"/>${o.inner || ''}</g>`;
}
// a short inner line tapering at both ends (a filled lens)
function lens(P, w, col, op) {
  const n = P.length, Lf = [], Rt = [];
  for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, t = i / (n - 1), h = w / 2 * Math.sin(Math.PI * (.1 + .8 * t));
    Lf.push([P[i][0] - dy / l * h, P[i][1] + dx / l * h]); Rt.push([P[i][0] + dy / l * h, P[i][1] - dx / l * h]); }
  return `<path d="${spc(Lf.concat(Rt.reverse()), true)}" fill="${col}" opacity="${f(op)}"/>`;
}

// place: the affine map from the hand's frame to the picture, fitted to the drawn hand d (hand3's result) and o (its
// options). Returns { map, view, unit }.
function place(o, d, view, poseKey, G) {
  const P = d.P, W = P(0, 0, -.42), sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = v => Math.hypot(v[0], v[1]);
  const kS = d.small ? (o.small != null ? o.small : 1.15) : 1, s = (o.s || 1) * kS;
  let X = sub(P(1, 0, -.42), W), Y;
  const clampTo = (v, min, dir) => { const l = len(v); if (l >= min) return v; const u = l > 1e-6 ? [v[0] / l, v[1] / l] : dir; return [u[0] * min, u[1] * min]; };
  const an = (o.a || 0) * D, m = o.m || 1, nDir = [-Math.sin(an) * m, Math.cos(an) * m];
  X = clampTo(X, .72 * s, [Math.cos(an), Math.sin(an)]);
  if (poseKey === 'wrap') {
    // the handle: its axis (the picture's), the grip point on it — the map takes the frame's handle there exactly
    const A = d.axis, t = Math.tan((o.tilt != null ? o.tilt : 10) * D), gy = -.48, gx = 4.5 - t * gy;
    Y = [A[0] * s, A[1] * s];
    // the frame's handle line x = 4.5 − t·y: its direction (−t, 1) must map onto the axis
    const Wd = d.wrist, G = d.grip;
    // the frame's handle direction (−t, 1) maps onto A·s, so the image of (0,1) is Y' = A·s + t·X; the grip
    // (gx, gy) maps onto G: W + X·gx + Y'·gy = G → X·(gx + t·gy) = G − W − A·s·gy, and gx + t·gy = 4.5
    X = [(G[0] - Wd[0] - Y[0] * gy) / 4.5, (G[1] - Wd[1] - Y[1] * gy) / 4.5];
    Y = [Y[0] + X[0] * t, Y[1] + X[1] * t];
    return { map: p => [Wd[0] + X[0] * p[0] + Y[0] * p[1], Wd[1] + X[1] * p[0] + Y[1] * p[1]], unit: (len(X) + len(Y)) / 2 };
  }
  if (poseKey === 'pinch' && G && G.pinch) {
    // the pinch: the frame's pinch point onto the drawn hand's (o.pinchAt, a local point, or between the tips of the
    // thumb and the index) exactly; turned so the wrist lies towards the drawn wrist; mirrored so the palm's side
    // faces the way the drawn palm does; the size within 0.85–1.2 of the hand's
    const J = d.joints, A0 = o.pinchAt ? P(...o.pinchAt) : [(J[0][3][0] + J[4][3][0]) / 2, (J[0][3][1] + J[4][3][1]) / 2];
    const v = sub(A0, W), pr = G.pinch, sc = Math.max(.85 * s, Math.min(1.2 * s, len(v) / len(pr))), Z = sub(P(0, 0, -1.42), W);
    const mk = mir => { const q = [pr[0], pr[1] * mir], th = Math.atan2(v[1], v[0]) - Math.atan2(q[1], q[0]), c = Math.cos(th) * sc, si = Math.sin(th) * sc;
      const R = p => [c * p[0] - si * p[1] * mir, si * p[0] + c * p[1] * mir]; return R; };
    const R1 = mk(1), R2 = mk(-1), y1 = R1([0, 1]), R = (y1[0] * Z[0] + y1[1] * Z[1]) >= 0 ? R1 : R2;
    return { map: p => { const q = R([p[0] - pr[0], p[1] - pr[1]]); return [A0[0] + q[0], A0[1] + q[1]]; }, unit: sc };
  }
  if (view === 'side') {
    // +y of the frame: the palm's side (the way the fingers curl), at full width
    const Z = sub(P(0, 0, -1.42), W), lx = len(X), xu = [X[0] / lx, X[1] / lx], perp = [-xu[1], xu[0]], sg = (Z[0] * perp[0] + Z[1] * perp[1]) >= 0 ? 1 : -1;
    Y = [perp[0] * sg * s, perp[1] * sg * s];
  } else Y = clampTo(sub(P(0, 1, -.42), W), .62 * s, nDir);
  return { map: p => [W[0] + X[0] * p[0] + Y[0] * p[1], W[1] + X[1] * p[0] + Y[1] * p[1]], unit: (len(X) + len(Y)) / 2 };
}

const POSE_OF = { relaxed: 'relaxed', open: 'open', point: 'point', pinch: 'pinch', wrap: 'wrap', fist: 'wrap', hold: 'relaxed', scissor: 'point' };
const has = pose => !!POSE_OF[pose];

// draw(u, o, d): the reference hand for hand3's options o and its drawn result d → { back, front, pose, view }
function draw(u, o, d) {
  const key = POSE_OF[o.pose || (o.held ? 'hold' : 'relaxed')], PO = POSES[key];
  const cr = Math.cos((o.roll || 0) * D) * Math.cos((o.pitch || 0) * D);
  let view = PO.side && !PO.back ? 'side' : cr >= .3 || !PO.palm ? 'back' : cr <= -.3 ? 'palm' : PO.side ? 'side' : cr >= 0 ? 'back' : 'palm';
  const kS = d.small ? (o.small != null ? o.small : 1.15) : 1;
  const c = { t: Math.tan((o.tilt != null ? o.tilt : 10) * D), r: o.pose === 'fist' ? .12 : (o.r != null ? o.r : .8) / kS };
  const G = PO[view](c), pl = place(o, d, view, key, G), M = pl.map, s = pl.unit;
  const tn = o.tone, L0 = o.light || [-.5, -.86], ll = Math.hypot(L0[0], L0[1]) || 1, L = [L0[0] / ll, L0[1] / ll], sw = o.sw || .36;
  const cfg = { tone: tn, light: L, thin: Math.max(.24, sw * 2.3), k: Math.max(.1, sw * .6 + .04 * s), litShift: .17 * s };
  let back = '', front = '';
  const put = (layer, svg) => { if (layer === 'back') back += svg; else front += svg; };
  const ink = mix(tn.shadow, tn.outline, .35);
  for (const p of G.parts) {
    const pts = p.pts.map(M);
    let inner = '';
    if (p.kind === 'mass') {
      const colOf = { ink, lit: tn.lit, core: mix(tn.half, tn.shadow, .6), shade: tn.shadow };
      inner += (G.lines || []).filter(q => (q.layer || 'front') === (p.layer || 'front')).map(q => lens(q.pts.map(M), q.w * s * .9, colOf[q.col || 'ink'], q.op != null ? q.op : .75)).join('');
      // the back of the hand: a soft ridge of light over the knuckles (not spots)
      if (view === 'back' && key !== 'wrap' && key !== 'pinch') inner += lens(KN.map(k => M([k[0] - .2, k[1] * 1.02])), .45 * s, tn.lit, .22);
      if (G.palmSide || p.palmSide) { const b1 = M([1.5, -.9]), b2 = M([1.3, 1.0]);
        inner += `<ellipse cx="${f(b1[0])}" cy="${f(b1[1])}" rx="${f(1.1 * s)}" ry="${f(.8 * s)}" fill="${tn.lit}" opacity=".18"/><ellipse cx="${f(b2[0])}" cy="${f(b2[1])}" rx="${f(.9 * s)}" ry="${f(.6 * s)}" fill="${tn.lit}" opacity=".12"/>`
          + lens([[.9, -1.2], [2.3, -.7], [3.5, -1.3]].map(M), .22 * s, ink, .4); }
    }
    put(p.layer || 'front', shape(u, pts, cfg, { inner, litK: p.kind === 'over' ? .7 : 1, dim: p.kind === 'under' ? .12 : 0 }));
  }
  return { back, front, pose: key, view };
}

// a pose drawn straight in its frame (for the stands): at [x, y], `k` picture units per frame unit, mirrored by m
function sample(u, key, view, at, k, o = {}) {
  const G = POSES[key][view]({ t: Math.tan(10 * D), r: o.r != null ? o.r : .7 }), m = o.m || 1, M = p => [at[0] + p[0] * k, at[1] + p[1] * k * m];
  const tn = o.tone, L = o.light || [-.55, -.83], cfg = { tone: tn, light: L, thin: .24 * k / 2, k: .14 * k / 2, litShift: .17 * k };
  const ink = mix(tn.shadow, tn.outline, .35), colOf = { ink, lit: tn.lit, core: mix(tn.half, tn.shadow, .6), shade: tn.shadow };
  let back = '', front = '';
  for (const p of G.parts) { let inner = '';
    if (p.kind === 'mass') inner = (G.lines || []).filter(q => (q.layer || 'front') === (p.layer || 'front')).map(q => lens(q.pts.map(M), q.w * k * .9, colOf[q.col || 'ink'], q.op != null ? q.op : .75)).join('');
    const sv = shape(u, p.pts.map(M), cfg, { inner, dim: p.kind === 'under' ? .12 : 0 }); if (p.layer === 'back') back += sv; else front += sv; }
  return { back, front, G, M };
}
module.exports = { sample, draw, has, POSES, spc, place, shape, lens };
