// Icons v3 of the drawing library (window «Свод рисунка», wave 3, second pass): the table tracks (Корпус, Паруса, Пушки,
// Команда, Порох) and the zones of the sea map, engraved in the manner of the library's engraved icons
// (src/ui/art/library/icons/*.svg): a few flat tones (ink, a mid tone of the material, parchment cream), parallel hatching
// in the shade, cream highlights, one dark outline on top. Light from the upper left: the shade and the cast shadows lie
// to the right and down.
// One grid: 24×24, the tracks stand on one base line (y = 21); every zone stands in the same water plate (same shape, same
// outline). Three line weights:
//   W1 = 1.0  the outline of every object (one thickness for the whole set),
//   W2 = .55  strokes inside (hoops, wales, rigging, foam),
//   W3 = .28  hairlines and hatching (seams, grain, the engraved shade).
// Read at 16–24 px. Run: node scripts/art-icons-v3.mjs  → src/ui/art/library/icons-v3/*.svg + index.ts.
import { mkdirSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'ui', 'art', 'library', 'icons-v3');
const W1 = 1.0, W2 = 0.55, W3 = 0.28;
const INK = '#2a1c0c', CREAM = '#f6e7c2';
const T = {
  wood: '#a77b45', woodD: '#7a5430', iron: '#958d7e', parch: '#e6d0a0', sea: '#7f9f97', seaL: '#a8c0b0', sand: '#d8bb82',
  stone: '#ab9d84', leaf: '#8a8f4c', red: '#a8452f', skin: '#cf9e72', fog: '#ece4cc', brass: '#c9a24e',
};
const f = (n) => +n.toFixed(2);

// One icon under construction: its defs and its unique ids.
function icon(k) {
  let n = 0;
  const defs = [];
  const id = () => `${k}${n++}`;
  // bounding box of an absolute path (good enough for the hatching range)
  const bbox = (d) => {
    const v = (d.match(/-?\d*\.?\d+/g) || []).map(Number);
    const xs = v.filter((_, i) => i % 2 === 0), ys = v.filter((_, i) => i % 2 === 1);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  // parallel lines at `ang` degrees, `gap` apart, covering the box
  const lines = ([x0, y0, x1, y1], ang, gap, w, col) => {
    const r = (ang * Math.PI) / 180, dx = Math.cos(r), dy = Math.sin(r), nx = -dy, ny = dx;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + 1;
    let d = '';
    for (let t = -R; t <= R; t += gap) {
      const px = cx + nx * t, py = cy + ny * t;
      d += `M${f(px - dx * R)} ${f(py - dy * R)}L${f(px + dx * R)} ${f(py + dy * R)}`;
    }
    return `<path d="${d}" stroke="${col}" stroke-width="${w}" fill="none"/>`;
  };
  const clip = (d) => { const c = id(); defs.push(`<clipPath id="${c}"><path d="${d}"/></clipPath>`); return c; };
  return {
    // engraved shade: lines clipped to the shape and (if given) to the shade region
    hatch(shape, shade, { ang = 45, gap = 0.62, w = W3, col = INK } = {}) {
      const a = clip(shape);
      const box = bbox(shade || shape);
      let inner = lines(box, ang, gap, w, col);
      if (shade) inner = `<g clip-path="url(#${clip(shade)})">${inner}</g>`;
      return `<g clip-path="url(#${a})">${inner}</g>`;
    },
    clipped(shape, body) { return `<g clip-path="url(#${clip(shape)})">${body}</g>`; },
    svg(body) { return `<defs>${defs.join('')}</defs>\n${body}`; },
  };
}
const fill = (d, c) => `<path d="${d}" fill="${c}"/>`;
const line = (d, w = W1, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
const outline = (d) => line(d, W1);
const hi = (d, w = W2) => line(d, w, CREAM);
// a cast shadow on the ground or the water: a lens to the right of the object, hatched
const castShadow = (I, x0, x1, y = 21, h = 1.5) => {
  const d = `M${x0} ${y} Q${f((x0 + x1) / 2)} ${f(y + h)} ${x1} ${f(y + 0.2)} Q${f((x0 + x1) / 2 + 1)} ${f(y - 0.25)} ${x0} ${y} Z`;
  return I.hatch(d, null, { ang: -30, gap: 0.5 });
};

// The water plate every zone stands in: one shape, one outline, engraved lines below.
const PLATE = 'M1 18.4 Q1 15.6 3.6 15.4 Q5.6 14.4 7.6 15.4 T11.6 15.4 T15.6 15.4 T19.6 15.4 Q23 15.4 23 18.4 Q23 21.9 12 22.2 Q1 21.9 1 18.4 Z';
const plate = (I, tone = T.sea) => fill(PLATE, tone)
  + I.hatch(PLATE, 'M0 17.6 H24 V24 H0 Z', { ang: 0, gap: 0.85 })
  + hi('M2.4 16.4 Q3.4 15.4 5.4 15.2', W2) + hi('M12.2 15.4 Q13.6 14.6 15 15.2', W3);
const plateOutline = outline(PLATE);

const ICONS = {
  hull: ['Корпус', (k) => {
    const I = icon(k);
    const H = 'M2 9.6 Q3.4 11 5.6 11 H16.2 V7.6 H21.6 L22.6 7.2 L22 13.6 Q21 18.8 16.4 20.2 L8.6 20.4 Q4.4 19.6 2.8 14.4 Q2.2 12 2 9.6 Z';
    return I.svg(`${castShadow(I, 9, 23.6, 21, 1.6)}
${line('M1 21.2 Q3 20.4 5 21.2 T9 21.2 M15 21.2 Q17 20.4 19 21.2 T23 21.2', W2)}
${line('M4.4 10.6 L.9 7.2', W1 * 1.4)}${line('M4.4 10.6 L.9 7.2', W3, CREAM)}
${line('M9.6 10.8 V4.6 M14 10.8 V6.2', W1 * 1.7)}${line('M9.6 10.6 V5 M14 10.6 V6.6', W3, CREAM)}
${line('M8.4 5.4 H10.8 M12.8 7 H15.2', W2)}
${fill(H, T.wood)}
${I.hatch(H, 'M0 14.6 Q12 16.2 24 13.6 V24 H0 Z', { gap: 0.6 })}
${I.hatch(H, 'M18.2 0 H24 V24 H17.6 Z', { ang: 135, gap: 0.6 })}
${line('M3.4 16.9 Q12 18.2 21 16.1 M5.2 18.9 Q12 19.8 19.4 18', W3)}
${line('M2.6 13.9 Q12 15.6 21.9 13.2', W2 * 1.3)}${hi('M2.6 13 Q12 14.6 21.9 12.3', W2)}
${hi('M3.2 11.6 Q8 12.2 12.8 11.8', W3)}
<g fill="${INK}"><rect x="5.8" y="11.7" width="1.7" height="1.3"/><rect x="9.2" y="11.8" width="1.7" height="1.3"/><rect x="12.6" y="11.8" width="1.7" height="1.3"/><rect x="16" y="11.6" width="1.7" height="1.3"/></g>
${line('M16.2 9.4 H22.2', W2)}<g fill="${CREAM}"><rect x="17.1" y="8.1" width="1.2" height=".9"/><rect x="19.3" y="8.1" width="1.2" height=".9"/></g>
${outline(H)}
${fill('M1.6 9.4 Q.6 9.8 1 10.8 Q1.8 10.6 2.2 10 Z', T.brass)}${line('M1.6 9.4 Q.6 9.8 1 10.8 Q1.8 10.6 2.2 10 Z', W3)}`);
  }],

  sails: ['Паруса', (k) => {
    const I = icon(k);
    const S = 'M4 5 H20 Q21.6 11.4 20.6 18 Q12 20.2 3.4 18 Q2.4 11.4 4 5 Z';
    const PN = 'M12 1.6 Q15 1.1 18.4 2.3 Q15.4 2.8 12 3.4 Z';
    const YD = 'M2.2 4.3 L12 3.7 L21.8 4.3 L21.8 5.1 L12 5.4 L2.2 5.1 Z';
    return I.svg(`${castShadow(I, 12, 20.4, 21, 1.2)}
${line('M12 1.6 V21', W1 * 1.6)}${line('M12 2 V20.6', W3, CREAM)}
${line('M9.6 21 H14.4', W1)}
${fill(PN, T.red)}${I.hatch(PN, 'M0 2.3 H24 V4 H0 Z', { gap: 0.45 })}${line(PN, W2)}
${fill(S, T.parch)}
${I.hatch(S, 'M15.2 0 H24 V24 H15 Q17.6 12 15.2 0 Z', { gap: 0.55 })}
${I.hatch(S, 'M0 4 H24 V6.6 H0 Z', { ang: 135, gap: 0.5 })}
${I.hatch(S, 'M0 16 Q12 18.6 24 16 V24 H0 Z', { ang: 135, gap: 0.55 })}
${line('M7.4 5.4 Q7 12 7.2 18.6 M10 5.4 Q9.8 12 9.9 19.2 M14 5.4 Q14.2 12 14.1 19.2 M17 5.4 Q17.4 12 17.2 18.8', W3)}
${line('M3.6 8 H20.6', W2)}${line('M5 8 v.9 M7.6 8 v.9 M10.2 8 v.9 M13.8 8 v.9 M16.4 8 v.9 M19 8 v.9', W3)}
${hi('M5.6 9.6 Q5.2 13 5.8 16.4', W2 * 1.3)}${hi('M8.6 10 Q8.4 13 8.6 15.4', W3)}
${outline(S)}
${fill(YD, T.woodD)}${line(YD, W2)}${hi('M3 4.4 L11.6 3.9', W3)}`);
  }],

  guns: ['Пушки', (k) => {
    const I = icon(k);
    const C = 'M4.2 13.8 H15.4 L16.6 18.6 H3.4 Z';
    const B = 'M2.4 11.2 Q1.6 12.8 3.2 14 L6.2 13.8 L20.6 11.6 L21 12.1 L22.6 11.9 L22.2 8.6 L20.8 8.8 L20.6 9.3 L6 10.2 Z';
    const wheel = (cx) => { const d = `M${cx - 2.3} 18.8 A2.3 2.3 0 1 0 ${cx + 2.3} 18.8 A2.3 2.3 0 1 0 ${cx - 2.3} 18.8 Z`;
      return fill(d, T.woodD) + I.hatch(d, `M${cx} 0 H24 V24 H${cx} Z`, { ang: 135, gap: 0.5 })
        + line(`M${cx} 16.9 V20.7 M${f(cx - 1.9)} 18.8 H${f(cx + 1.9)}`, W3, CREAM) + outline(d)
        + `<circle cx="${cx}" cy="18.8" r=".7" fill="${CREAM}" stroke="${INK}" stroke-width="${W3}"/>`; };
    const ball = (cx) => { const d = `M${f(cx - 1.15)} 19.85 A1.15 1.15 0 1 0 ${f(cx + 1.15)} 19.85 A1.15 1.15 0 1 0 ${f(cx - 1.15)} 19.85 Z`;
      return fill(d, T.iron) + I.hatch(d, `M${f(cx - 0.2)} 0 H24 V24 H${f(cx - 0.2)} Z`, { gap: 0.45 }) + outline(d)
        + `<circle cx="${f(cx - 0.4)}" cy="19.4" r=".35" fill="${CREAM}"/>`; };
    return I.svg(`${castShadow(I, 8, 23.6, 21, 1.4)}
${fill(C, T.wood)}${I.hatch(C, 'M0 16.4 H24 V24 H0 Z', { gap: 0.55 })}${I.hatch(C, 'M13.6 0 H24 V24 H14.4 Z', { ang: 135, gap: 0.55 })}
${hi('M4.8 14.6 H14.6', W2)}${outline(C)}
${fill(B, T.iron)}
${I.hatch(B, 'M0 12.6 L24 10.6 V24 H0 Z', { gap: 0.5 })}
${line('M8.2 9.9 L8.5 13.4 M13.6 9.6 L13.9 12.7', W2)}
${hi('M6.4 10.8 L20.2 9.8', W2 * 1.3)}${hi('M3 11.6 Q2.6 12.4 3.2 13', W3)}
${outline(B)}
<circle cx="1.8" cy="12.6" r=".85" fill="${T.iron}" stroke="${INK}" stroke-width="${W2}"/>
<ellipse cx="22.4" cy="10.3" rx=".45" ry="1.3" fill="${INK}"/>
${wheel(6.4)}${wheel(14)}${ball(18.7)}${ball(22.1)}`);
  }],

  crew: ['Команда', (k) => {
    const I = icon(k);
    const SH = 'M3.6 21 Q4 16.8 8.8 15.6 H15.2 Q20 16.8 20.4 21 Z';
    const NK = 'M9.6 14.4 H14.4 V16.4 Q12 17.6 9.6 16.4 Z';
    const KF = 'M9.4 15.8 L12 18.4 L14.6 15.8 L13.4 15.4 L12 16.6 L10.6 15.4 Z';
    const HEAD = 'M7.7 10.4 A4.3 4.8 0 1 0 16.3 10.4 A4.3 4.8 0 1 0 7.7 10.4 Z';
    const BAND = 'M7.5 9.8 Q7.8 4.6 12 4.6 Q16.4 4.6 16.6 9.8 Q12 8 7.5 9.8 Z';
    const KN = 'M16.2 8 L19 7 L18.4 8.8 L19.4 10.2 L16.6 9.4 Z';
    return I.svg(`${castShadow(I, 12, 23.6, 21, 1.4)}
${line('M2.4 21 H21.6', W2)}
${fill(SH, CREAM)}${I.clipped(SH, line('M2 17.4 H22 M2 19.2 H22', W2 * 1.4, T.woodD))}
${I.hatch(SH, 'M14.6 0 H24 V24 H14.2 Z', { gap: 0.5 })}
${outline(SH)}
${fill(NK, T.skin)}${I.hatch(NK, null, { gap: 0.5 })}${line(NK, W2)}
${fill(KF, T.red)}${line(KF, W3)}
${fill(HEAD, T.skin)}
${I.hatch(HEAD, 'M13.4 4 Q17.6 10.4 13.4 16 H24 V4 Z', { gap: 0.5 })}
${I.hatch(HEAD, 'M0 12.4 Q12 14.6 24 12.4 V24 H0 Z', { ang: 135, gap: 0.55 })}
${hi('M9 9.8 Q9.6 8.6 11 9', W2)}${hi('M8.8 11.6 Q9 12.6 9.6 13', W3)}
${line('M9.4 10.6 h1.4 M13.2 10.6 h1.4', W2)}${line('M10.6 13 q1.4 .5 2.8 0', W3)}${line('M12 10.8 l-.4 1.4 h.8', W3)}
${outline(HEAD)}
${fill(BAND, T.red)}${I.hatch(BAND, 'M12.6 0 H24 V24 H12.6 Z', { gap: 0.5 })}${hi('M9.2 6.6 q1 -.8 2.4 -.9', W3)}${outline(BAND)}
${fill(KN, T.red)}${line(KN, W2)}
<circle cx="16.3" cy="12" r=".6" fill="none" stroke="${T.brass}" stroke-width="${f(W3 * 1.4)}"/>`);
  }],

  powder: ['Порох', (k) => {
    const I = icon(k);
    const K = 'M6.2 6 Q12 4.8 17.8 6 Q19.6 13.4 17.8 20.6 Q12 21.8 6.2 20.6 Q4.4 13.4 6.2 6 Z';
    const TOP = 'M6.2 6 A5.8 1.4 0 1 0 17.8 6 A5.8 1.4 0 1 0 6.2 6 Z';
    return I.svg(`${castShadow(I, 13, 23.4, 21, 1.4)}
${fill(K, T.wood)}
${I.hatch(K, 'M14.6 0 Q17.2 13.4 14.6 24 H24 V0 Z', { gap: 0.55 })}
${I.hatch(K, 'M16.8 0 Q18.6 13.4 16.8 24 H24 V0 Z', { ang: 135, gap: 0.55 })}
${line('M8.6 6.6 Q7.8 13.4 8.6 21.1 M11 6.3 Q10.6 13.4 11 21.4 M13.4 6.3 Q13.6 13.4 13.4 21.4 M15.8 6.6 Q16.6 13.4 15.8 21.1', W3)}
${line('M5.6 8.8 Q12 10 18.4 8.8 M5.2 17.8 Q12 19 18.8 17.8', f(W1 * 1.1))}
${hi('M5.8 8.2 Q8 8.7 10 8.9 M5.4 17.2 Q7.6 17.8 9.6 18', W3)}
${hi('M7 10.2 Q6.6 13.4 7 16.4', W2 * 1.3)}
<circle cx="12" cy="13.4" r=".9" fill="${INK}"/>
${outline(K)}
${fill(TOP, T.woodD)}${I.hatch(TOP, 'M12 0 H24 V24 H12 Z', { ang: 135, gap: 0.5 })}${line(TOP, W2)}${hi('M7.8 5.8 Q12 4.9 16.2 5.8', W3)}
${line('M13.6 5.4 Q14.6 2.6 17.6 2.4', W2)}
${line('M18.2 2.4 l1.4 -1.2 M18.4 2.6 l1.8 .2 M18.2 2.8 l.9 1.3 M18 2.2 l-.2 -1.4', W3, T.red)}
<circle cx="18" cy="2.4" r=".8" fill="${CREAM}" stroke="${T.red}" stroke-width="${W3}"/>`);
  }],

  sea: ['Открытое море', (k) => {
    const I = icon(k);
    const WV = 'M2.6 15.8 Q4 8.2 11 7 Q16.4 6.2 18.6 9.8 Q15.6 8.6 13.8 10.2 Q12.6 11.6 15 12.6 Q12.4 13.6 11.4 15.8 Z';
    const WS = 'M14 15.8 Q16.6 11.6 20 12.2 Q22.2 12.6 22.6 14.4 Q21 13.6 19.8 14.4 Q19.4 15.2 20.6 15.6 Z';
    return I.svg(`${plate(I)}
${castShadow(I, 11, 21, 17.2, 1.3)}
${fill(WS, T.sea)}${I.hatch(WS, 'M0 14 H24 V24 H0 Z', { gap: 0.5 })}${outline(WS)}
${fill(WV, T.sea)}
${I.hatch(WV, 'M8 9.6 Q11.4 12.8 11.6 16 H24 V24 H0 V13.4 Q5 12 8 9.6 Z', { gap: 0.5 })}
${line('M4.6 13.4 Q6 9.6 10 8.4 M6.6 14.6 Q8 11.4 11.4 10.2', W3)}
${fill('M11 7 Q16.4 6.2 18.6 9.8 Q15.6 8.6 13.8 10.2 Q13 9 11 7 Z', CREAM)}
${hi('M4 13 Q5.6 9.2 9.4 8', W2)}
${outline(WV)}
<g fill="${CREAM}" stroke="${INK}" stroke-width="${W3}"><circle cx="19.6" cy="9.4" r=".45"/><circle cx="20.8" cy="10.4" r=".35"/></g>
${plateOutline}`);
  }],

  island: ['Остров', (k) => {
    const I = icon(k);
    const SD = 'M2.4 16.4 Q6.6 11.6 12.4 11.8 Q18.4 12 21.6 16.4 Q12 17.6 2.4 16.4 Z';
    const TR = 'M10.6 12.6 Q10.4 8.6 13.4 5.4 L14.6 6.2 Q12.2 9 12.2 12.6 Z';
    const leaves = ['M13.8 5.6 Q9.4 2.8 4.6 6.2 Q9.2 5 13.6 6.6 Z', 'M13.8 5.6 Q10.4 6.4 8 10.6 Q11.2 7.6 14 6.6 Z',
      'M13.8 5.6 Q18.2 2.8 22 6.8 Q17.8 5.4 14.2 6.6 Z', 'M13.8 5.6 Q17.2 6.8 19.4 10.8 Q16.6 7.8 14 6.6 Z', 'M13.8 5.6 Q13.2 2.2 15.8 .9 Q14.8 3.4 14.4 6 Z'];
    return I.svg(`${plate(I)}
${fill(SD, T.sand)}
${I.hatch(SD, 'M13.6 0 Q17.4 13 16 24 H24 V0 Z', { gap: 0.5 })}
${line('M5.4 15 q1 -.5 2 0 M8.6 13.6 q.8 -.4 1.6 0', W3)}
${hi('M4.2 15.4 Q7 12.6 10.6 12.2', W2)}
${I.hatch(SD, 'M12.4 13.2 L20.6 15.6 L19.6 16.4 L12 14 Z', { ang: 135, gap: 0.4 })}
${outline(SD)}
${fill(TR, T.wood)}${I.hatch(TR, 'M12 0 H24 V24 H11.6 Z', { gap: 0.45 })}${line('M10.8 10.8 l1.2 .2 M11.2 9 l1.2 .3 M11.9 7.4 l1.1 .4', W3)}${outline(TR)}
${leaves.map((d) => fill(d, T.leaf) + I.hatch(d, 'M0 6.2 Q12 4.6 24 6.6 V24 H0 Z', { gap: 0.45 }) + line(d, W1 * 0.8)).join('')}
${hi('M6.4 5.8 Q9.6 4.4 12.8 5.4 M15.6 5.2 Q18 4.2 20.6 5.8', W3)}
<g fill="${T.woodD}" stroke="${INK}" stroke-width="${W3}"><circle cx="13" cy="7" r=".65"/><circle cx="14.3" cy="7.1" r=".6"/></g>
${plateOutline}`);
  }],

  reef: ['Риф', (k) => {
    const I = icon(k);
    const R = 'M1.6 18.6 L3.8 10.2 L6.6 12.6 L9.6 3.4 L13 11 L14.8 7 L18.6 14 L20.4 10.8 L22.8 18.6 Q12 20 1.6 18.6 Z';
    const shade = 'M3.8 10.2 L6.6 12.6 L7.6 19 L4.8 19 Z M9.6 3.4 L13 11 L13.8 19.2 L10.6 19.2 L10.8 11 Z M14.8 7 L18.6 14 L19.2 19 L15.8 19 L15.6 11 Z M20.4 10.8 L22.8 18.6 L20.8 19 L21 14 Z';
    const surf = 'M1.4 18.4 Q2.8 16 4.6 17.8 Q5.8 15.8 7.4 18.2 M16.8 18.2 Q18.2 15.8 20 17.8 Q21.4 16.2 22.8 18.2';
    return I.svg(`${plate(I)}
${fill(R, T.stone)}
${I.hatch(R, shade, { gap: 0.48 })}
${I.hatch(R, 'M0 16.4 Q12 18 24 16.4 V24 H0 Z', { ang: 135, gap: 0.5 })}
${line('M9.6 3.4 L10.8 11 L10.2 15.8 M14.8 7 L15.6 11 L15.4 15 M3.8 10.2 L4.8 14.6 M20.4 10.8 L21 14', W2)}
${hi('M4.2 11.8 L3.2 15.6 M9.2 5.4 L7.6 11.6 M14.4 8.8 L13.6 11.8 M20 12.4 L19.4 14.2', W2)}
${outline(R)}
${line(surf, W2 * 1.4)}${line(surf, W3, CREAM)}
<g fill="${CREAM}" stroke="${INK}" stroke-width="${W3}"><circle cx="2.8" cy="14.6" r=".45"/><circle cx="22" cy="14.8" r=".45"/><circle cx="21" cy="13.6" r=".32"/></g>
${plateOutline}`);
  }],

  shoal: ['Мель', (k) => {
    const I = icon(k);
    const BAR = 'M2.6 17 Q6.6 13.2 12 13.4 Q17.8 13.6 21.4 17 Q12 18.4 2.6 17 Z';
    const FL = 'M15.6 3.4 Q18.4 2.8 20.8 4.4 Q18.8 5.2 19.8 6.6 Q17.6 6.4 15.9 7.2 Z';
    return I.svg(`${plate(I, T.seaL)}
${fill(BAR, T.sand)}
${I.hatch(BAR, 'M13.4 0 Q18 12 18 24 H24 V0 Z', { gap: 0.5 })}
<g fill="${INK}"><circle cx="6" cy="16.2" r=".22"/><circle cx="7.8" cy="15.2" r=".22"/><circle cx="9.6" cy="15.9" r=".22"/><circle cx="11.2" cy="14.8" r=".22"/><circle cx="8.6" cy="16.6" r=".22"/><circle cx="12.4" cy="16.4" r=".22"/></g>
${hi('M4.4 16 Q7.6 13.8 11.2 13.8', W2)}
${outline(BAR)}
${line('M4 19.4 Q8 18.4 12 19.4 Q16 20.4 20 19.2', W2, CREAM)}
${castShadow(I, 16.6, 22.6, 16.4, 1.2)}
${line('M16.6 16.6 L15.6 3.4', W1 * 1.7)}${line('M16.5 16 L15.7 4', W3, CREAM)}
${fill(FL, T.red)}${I.hatch(FL, 'M0 5.4 H24 V24 H0 Z', { gap: 0.45 })}${line(FL, W1 * 0.8)}
${plateOutline}`);
  }],

  current: ['Течение', (k) => {
    const I = icon(k);
    const J = 'M1.6 14.4 Q4.4 6.4 12.2 7.6 Q17.6 8.6 22.4 5.4 Q21.6 11.4 16 12.8 Q10.6 14 7.2 12.6 Q4.2 11.6 3 15.6 Z';
    const curl = (x, y, s = 1) => `M${x} ${y} q${f(-0.3 * s)} ${f(-1.6 * s)} ${f(1.4 * s)} ${f(-1.7 * s)} q${f(1.5 * s)} 0 ${f(1.4 * s)} ${f(1.3 * s)} q${f(-0.1 * s)} ${f(s)} ${f(-1.1 * s)} ${f(0.8 * s)} q${f(-0.6 * s)} -.2 ${f(-0.4 * s)} ${f(-0.7 * s)}`;
    const foam = (x, y, s) => line(curl(x, y, s), f(W2 * 1.6)) + line(curl(x, y, s), W2, CREAM);
    return I.svg(`${plate(I)}
${castShadow(I, 8, 22, 16.6, 1.4)}
${fill(J, T.seaL)}
${I.hatch(J, 'M0 11 Q8 14.2 14 11.8 Q19 10.4 24 7 V24 H0 Z', { gap: 0.48 })}
${line('M3.6 12.8 Q6 8.4 12 9.2 Q16.6 9.8 20.4 7.6', W2, CREAM)}${line('M5.6 11.6 Q8 10 12.6 10.6', W3, CREAM)}
${outline(J)}
${foam(7.6, 9.6, 1)}${foam(14.8, 10.2, 0.9)}${foam(20.6, 7.4, 0.8)}${foam(3.4, 14.2, 0.8)}
<g fill="${CREAM}" stroke="${INK}" stroke-width="${W3}"><circle cx="11" cy="6.4" r=".4"/><circle cx="18.6" cy="5.4" r=".35"/></g>
${plateOutline}`);
  }],

  fog: ['Туман', (k) => {
    const I = icon(k);
    const B1 = 'M1 10.2 Q1.2 6.6 4.8 7 Q6.2 3.6 9.8 4.6 Q12.6 2.8 15.2 5.6 Q18.4 5.2 18.2 8.4 Q19.4 11 16.4 11.2 H2.6 Q.6 11.2 1 10.2 Z';
    const B2 = 'M6.4 15.6 Q6.6 12.2 10.2 12.4 Q11.8 9.8 15.6 10.8 Q18.8 9.2 21 11.6 Q23.6 11.8 23.2 14.4 Q23.6 16.2 21.4 16.4 H7.8 Q6 16.4 6.4 15.6 Z';
    return I.svg(`${plate(I)}
${I.hatch('M8.6 2 H10.2 V15 H8.6 Z M13 1 H14.6 V15 H13 Z M5 14.6 H18.4 L17.2 16.4 H6.4 Z', null, { ang: 0, gap: 0.42 })}
${line('M9.4 2 V15 M13.8 1 V15', W2)}
${fill(B1, T.fog)}${I.hatch(B1, 'M0 9 Q9 10.4 20 8.4 V24 H0 Z', { ang: 0, gap: 0.5 })}${hi('M3 9.4 Q4.6 8 6.6 8.6 M8.4 7 Q10.4 5.6 12.6 6.6', W2)}${outline(B1)}
${fill(B2, T.fog)}${I.hatch(B2, 'M0 14.4 Q12 15.6 24 14 V24 H0 Z', { ang: 0, gap: 0.5 })}${hi('M8.4 14.4 Q10 13 12 13.6 M13.6 12.4 Q15.6 11.2 17.8 12', W2)}${outline(B2)}
${plateOutline}`);
  }],

  fort: ['Форт', (k) => {
    const I = icon(k);
    const RK = 'M2.2 19 Q3.8 15.2 7.4 15 H17 Q20.6 15.4 21.8 19 Q12 20.4 2.2 19 Z';
    const TW = 'M5.8 15.6 V7.4 H7.4 V8.6 H9.2 V7.4 H11 V8.6 H12.8 V7.4 H14.6 V8.6 H16.4 V7.4 H18 V15.6 Z';
    const FL = 'M12 2.2 Q14.6 1.6 16.8 2.8 Q14.8 3.6 15.8 4.8 Q14 4.6 12 5.2 Z';
    return I.svg(`${plate(I)}
${castShadow(I, 14, 23, 17.4, 1.2)}
${fill(RK, T.stone)}${I.hatch(RK, 'M0 17 Q12 18.6 24 17 V24 H0 Z M15.6 0 H24 V24 H16 Z', { gap: 0.5 })}${outline(RK)}
${fill(TW, T.stone)}
${line('M6 10.6 H17.8 M6 13.2 H17.8 M8.8 8.6 V10.6 M13 8.6 V10.6 M7.6 10.6 V13.2 M11.8 10.6 V13.2 M15.6 10.6 V13.2 M10 13.2 V15.6 M14 13.2 V15.6', W3)}
${I.hatch(TW, 'M14.8 0 H24 V24 H14.8 Z', { gap: 0.48 })}
${I.hatch(TW, 'M16.6 0 H24 V24 H16.6 Z', { ang: 135, gap: 0.48 })}
${hi('M6.6 9.2 V15', W2)}
${fill('M10.2 15.6 V13.6 Q12 11.8 13.8 13.6 V15.6 Z', INK)}
<g fill="${INK}"><rect x="8" y="11.4" width="1.2" height="1"/><rect x="14.6" y="11.4" width="1.2" height="1"/></g>
${outline(TW)}
${line('M12 7.4 V2', f(W2 * 1.3))}
${fill(FL, T.red)}${I.hatch(FL, 'M0 3.8 H24 V24 H0 Z', { gap: 0.42 })}${line(FL, W2)}
${plateOutline}`);
  }],

  wreck: ['Обломки', (k) => {
    const I = icon(k);
    const MS = 'M4.4 17.6 L15.6 2.4 L16.8 3.8 L16.4 2 L18 3.4 L6.6 18.6 Z';
    const SL = 'M10.6 11.2 L3.4 7 L5.2 10.4 L2 10.8 L8.2 14.6 Z';
    const BR = 'M15.6 11.4 Q18.6 10.6 21.8 11.4 Q22.6 14.2 21.8 16.8 Q18.6 17.6 15.6 16.8 Q14.8 14.2 15.6 11.4 Z';
    const BT = 'M15.6 11.4 A3.1 .7 0 1 0 21.8 11.4 A3.1 .7 0 1 0 15.6 11.4 Z';
    const surf = 'M3.6 17.8 Q6 16.6 8.4 17.6 M14.4 17.4 Q16.6 16.4 19 17.2';
    return I.svg(`${plate(I)}
${castShadow(I, 6, 14, 17, 1.2)}${castShadow(I, 18, 23.4, 17.4, 1.1)}
${fill(MS, T.wood)}${I.hatch(MS, 'M0 24 L24 0 V24 Z', { gap: 0.45 })}${hi('M5.4 17.2 L15.8 3.2', W3)}${outline(MS)}
${fill(SL, T.parch)}${I.hatch(SL, 'M0 11 L24 11 V24 H0 Z', { ang: 135, gap: 0.45 })}${line('M4.2 8.6 L9.2 12.4', W3)}${line(SL, W1 * 0.8)}
${fill(BR, T.wood)}
${I.hatch(BR, 'M19.4 0 Q21 14 19.4 24 H24 V0 Z', { gap: 0.45 })}
${line('M15.2 12.8 Q18.6 13.6 22.2 12.8 M15.2 15.4 Q18.6 16.2 22.2 15.4', W1 * 0.9)}
${hi('M16.4 12.2 Q16 14 16.4 15.8', W2)}
${outline(BR)}
${fill(BT, T.woodD)}${line(BT, W2)}
${line(surf, f(W2 * 1.4))}${line(surf, W3, CREAM)}
${plateOutline}`);
  }],
};

mkdirSync(OUT, { recursive: true });
for (const old of readdirSync(OUT)) if (old.endsWith('.svg')) unlinkSync(join(OUT, old));
const names = {};
for (const [name, [title, body]] of Object.entries(ICONS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round">\n${body(name + '-')}\n</svg>\n`;
  writeFileSync(join(OUT, name + '.svg'), svg);
  names[name] = title;
}
writeFileSync(join(OUT, 'index.ts'), `// Icons v3 of the drawing library (window «Свод рисунка», wave 3, second pass): the tracks of the table and the zones of
// the sea map, engraved in the manner of the library's engraved icons: flat tones, hatching in the shade, cream highlights,
// one outline; 24×24 grid, light from the upper left, three line weights (outline 1.0, strokes .55, hairlines and hatching
// .28), read at 16–24 px. Written by scripts/art-icons-v3.mjs — rebuild, do not edit.
// Nothing here is used by the game until a window that owns a screen imports it, and only once ICONS_V3_ACCEPTED is true
// (the art director's verdict — docs/progress/svod.md, wave 3).
export const ICONS_V3_ACCEPTED = false;

export type IconV3 = ${Object.keys(names).map((n) => `'${n}'`).join(' | ')};
export const ICON_V3_TITLES: Record<IconV3, string> = ${JSON.stringify(names)};
const FILES = import.meta.glob<string>('./*.svg', { eager: true, query: '?url', import: 'default' });
/** The URL of a v3 icon. */
export const iconV3 = (name: IconV3): string => FILES[\`./\${name}.svg\`];
`);
console.log('icons-v3:', Object.keys(names).length, 'files');
