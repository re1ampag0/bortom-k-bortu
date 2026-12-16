// Icons v3 of the drawing library (window «Свод рисунка», wave 3): the table tracks (Корпус, Паруса, Пушки, Команда, Порох)
// and the zones of the sea map, in the manner of the ships v3 and the track cells of the table (src/ui/game/art/cells.ts):
// painted, lit from the upper left, a warm dark outline — not the one-weight line icons of an app.
// One grid: 24×24, the objects stand on one base line (y ≈ 21), 1 unit of margin. Three line weights:
//   W1 = 1.2  the outline of the object,   W2 = .7  the strokes inside (hoops, rings, wale),   W3 = .35  hairlines (seams, grain).
// Read at 16–24 px. Run: node scripts/art-icons-v3.mjs  → src/ui/art/library/icons-v3/*.svg + index.ts.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'ui', 'art', 'library', 'icons-v3');
const W1 = 1.2, W2 = 0.7, W3 = 0.35;
const INK = '#2a1a0c';   // the warm dark outline (as the cells of the table)
const C = {
  wood: ['#d49a5c', '#a86c36', '#6a3f1c'], iron: ['#8a9298', '#3c4044', '#141618'], brass: ['#fff0b8', '#e2bf62', '#8a6a24'],
  canvas: ['#fbf3df', '#e6d6b2', '#b9a27a'], sea: ['#7fbccc', '#2f6f86', '#123446'], foam: '#eef8fa',
  sand: ['#f2dea6', '#d8b874', '#a8854a'], stone: ['#cfc6b4', '#8e8472', '#4a4238'], leaf: ['#8cbc58', '#4e7f2c', '#24461a'],
  skin: ['#f2c49c', '#d29468', '#8a5434'], red: ['#e0574a', '#b2302a', '#6a1612'], fog: ['#ffffff', '#dfe6e6', '#9aa6a6'],
};
// gradients: id → [stops], diagonal (light from the upper left) unless v (vertical) or h (horizontal) or r (radial)
const lin = (id, [a, b, c], dir = 'd') => {
  const xy = { d: 'x1="0" y1="0" x2="1" y2="1"', v: 'x1="0" y1="0" x2="0" y2="1"', h: 'x1="0" y1="0" x2="1" y2="0"' }[dir];
  return `<linearGradient id="${id}" ${xy}><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
};
const rad = (id, color, op) => `<radialGradient id="${id}" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="${color}" stop-opacity="${op}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
const shadow = (cx = 12.6, rx = 8.6) => `<ellipse cx="${cx}" cy="21.6" rx="${rx}" ry="1" fill="#000" opacity=".22"/>`;
// the water every zone stands in: a band with a lit crest line, a few glints
const water = (id, top = 17.4) => `<path d="M1 ${top} Q4 ${top - 1.2} 7 ${top} T13 ${top} T19 ${top} T23 ${top - .2} V21.4 Q23 22.6 21.8 22.6 H2.2 Q1 22.6 1 21.4 Z" fill="url(#${id}sea)" stroke="${C.sea[2]}" stroke-width="${W2}" stroke-linejoin="round"/>`
  + `<path d="M2 ${top + .2} Q4 ${top - .8} 6.4 ${top}" stroke="${C.foam}" stroke-width="${W3}" fill="none" opacity=".9"/>`
  + `<path d="M3 ${top + 2.4} h2.2 M9.6 ${top + 3.2} h3 M16 ${top + 2.2} h2.6 M6 ${top + 4.2} h1.6" stroke="${C.foam}" stroke-width="${W3}" opacity=".55"/>`;
const seaDefs = (id) => lin(id + 'sea', C.sea, 'v');

const ICONS = {
  hull: ['Корпус', (k) => `<defs>${lin(k + 'w', C.wood, 'v')}</defs>${shadow(12.4, 9.8)}
<path d="M1 21.4 q2 -.7 4 0 t4 0 t4 0 t4 0 t4 0 t2 0" stroke="${C.sea[1]}" stroke-width="${W2}" fill="none" stroke-linecap="round"/>
<path d="M4.4 10.6 L.8 7" stroke="${INK}" stroke-width="${W1 * 1.1}" stroke-linecap="round"/><path d="M4.4 10.6 L.8 7" stroke="${C.wood[1]}" stroke-width="${W3}" stroke-linecap="round"/>
<path d="M9.6 10.8 V4.6 M14 10.8 V6.2" stroke="${INK}" stroke-width="${W1 * 1.5}" stroke-linecap="round"/><path d="M9.6 10.8 V4.6 M14 10.8 V6.2" stroke="${C.wood[0]}" stroke-width="${W3}" stroke-linecap="round"/>
<path d="M8.6 5.2 H10.6 M13 6.8 H15" stroke="${INK}" stroke-width="${W2}" stroke-linecap="round"/>
<path d="M2 9.6 Q3.4 11 5.6 11 H16.2 V7.6 H21.6 L22.6 7.2 L22 13.6 Q21 18.8 16.4 20.2 L8.6 20.4 Q4.4 19.6 2.8 14.4 Q2.2 12 2 9.6 Z" fill="url(#${k}w)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M16.2 9.4 H22.2" stroke="${INK}" stroke-width="${W3}"/>
<g fill="${C.brass[1]}" stroke="${INK}" stroke-width="${W3}"><rect x="17" y="8.2" width="1.3" height="1"/><rect x="19.2" y="8.2" width="1.3" height="1"/></g>
<path d="M3.4 16.6 Q12 17.9 21 15.8 M5 18.7 Q12 19.6 19.4 17.8" stroke="${INK}" stroke-width="${W3}" fill="none" opacity=".7"/>
<path d="M8 17.3 v1.1 M14.6 17.2 v1.1 M11 19.2 v.9" stroke="${INK}" stroke-width="${W3}" opacity=".6"/>
<path d="M2.6 13.9 Q12 15.6 21.9 13.2" stroke="${INK}" stroke-width="${W2 * 1.4}" fill="none"/><path d="M2.5 13.2 Q12 14.9 22 12.5" stroke="${C.brass[1]}" stroke-width="${W3}" fill="none"/>
<g fill="#160c05" stroke="${INK}" stroke-width="${W3}"><rect x="5.8" y="11.6" width="1.6" height="1.3"/><rect x="9.2" y="11.7" width="1.6" height="1.3"/><rect x="12.6" y="11.7" width="1.6" height="1.3"/><rect x="16" y="11.5" width="1.6" height="1.3"/></g>
<path d="M1.6 9.4 Q.6 9.8 1 10.8 Q1.8 10.6 2.2 10" fill="${C.brass[1]}" stroke="${INK}" stroke-width="${W3}"/>
<path d="M3.6 15.2 Q8 16.2 12 16.2 M16.8 8.2 H21.4" stroke="#fff" stroke-width="${W3}" fill="none" opacity=".4"/>`],

  sails: ['Паруса', (k) => `<defs>${lin(k + 'c', C.canvas, 'h')}${rad(k + 'v', '#fff', .85)}</defs>
<path d="M12 1.4 V22.6" stroke="${C.wood[2]}" stroke-width="${W1 * 1.2}" stroke-linecap="round"/>
<path d="M12 1.6 Q15 1.2 18.6 2.4 Q15.4 2.8 12 3.4 Z" fill="${C.red[1]}" stroke="${INK}" stroke-width="${W3}"/>
<path d="M4 4.6 H20 Q21.6 11.2 20.6 18.4 Q12 20.8 3.4 18.4 Q2.4 11.2 4 4.6 Z" fill="url(#${k}c)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M4 4.6 H20 Q21.6 11.2 20.6 18.4 Q12 20.8 3.4 18.4 Q2.4 11.2 4 4.6 Z" fill="url(#${k}v)"/>
<path d="M15.6 4.8 H20 Q21.6 11.2 20.6 18.4 Q18 19.4 15.2 19.6 Q17.4 12 15.6 4.8 Z" fill="#6a4a24" opacity=".22"/>
<path d="M7.4 5 Q7 12 7.2 19.2 M10 5 Q9.8 12 9.9 19.8 M14 5 Q14.2 12 14.1 19.8 M17 5 Q17.4 12 17.2 19.3" stroke="${C.canvas[2]}" stroke-width="${W3}" fill="none"/>
<path d="M3.7 7.6 H20.5" stroke="${C.canvas[2]}" stroke-width="${W2 * .8}"/><path d="M5 7.6 v.8 M7.6 7.6 v.8 M10.2 7.6 v.8 M13.8 7.6 v.8 M16.4 7.6 v.8 M19 7.6 v.8" stroke="${INK}" stroke-width="${W3}" opacity=".7"/>
<path d="M4.6 5.4 H19.4" stroke="#000" stroke-width="${W2}" opacity=".22"/>
<path d="M2.4 4.2 L12 3.6 L21.6 4.2 L21.6 4.9 L12 5.2 L2.4 4.9 Z" fill="${C.wood[2]}" stroke="${INK}" stroke-width="${W3}"/>
<path d="M3 4.2 L12 3.7" stroke="#fff" stroke-width="${W3}" opacity=".45"/>`],

  guns: ['Пушки', (k) => `<defs>${lin(k + 'i', C.iron, 'v')}${lin(k + 'w', C.wood, 'v')}</defs>${shadow(12.4, 10)}
<path d="M4.2 13.8 H15.4 L16.6 18.6 H3.4 Z" fill="url(#${k}w)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M4 16.2 H16" stroke="${INK}" stroke-width="${W3}" opacity=".7"/><path d="M4.8 14.5 H14.8" stroke="#fff" stroke-width="${W3}" opacity=".35"/>
<path d="M2.4 11.2 Q1.6 12.8 3.2 14 L6.2 13.8 L20.6 11.6 L21 12.1 L22.6 11.9 L22.2 8.6 L20.8 8.8 L20.6 9.3 L6 10.2 Z" fill="url(#${k}i)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M8.2 9.9 L8.5 13.4 M13.6 9.6 L13.9 12.7" stroke="${INK}" stroke-width="${W2}"/>
<path d="M6.4 10.6 L20.4 9.6" stroke="#fff" stroke-width="${W3}" opacity=".6"/>
<circle cx="1.8" cy="12.6" r=".9" fill="${C.iron[1]}" stroke="${INK}" stroke-width="${W3}"/>
<ellipse cx="22.4" cy="10.3" rx=".45" ry="1.3" fill="#050505"/>
<g stroke="${INK}" stroke-width="${W1}"><circle cx="6.4" cy="18.8" r="2.3" fill="${C.wood[2]}"/><circle cx="14" cy="18.8" r="2.3" fill="${C.wood[2]}"/></g>
<path d="M6.4 16.9 V20.7 M4.5 18.8 H8.3 M14 16.9 V20.7 M12.1 18.8 H15.9" stroke="${C.wood[0]}" stroke-width="${W3}"/>
<g fill="${C.brass[1]}" stroke="${INK}" stroke-width="${W3}"><circle cx="6.4" cy="18.8" r=".7"/><circle cx="14" cy="18.8" r=".7"/></g>
<g stroke="${INK}" stroke-width="${W2}" fill="${C.iron[1]}"><circle cx="18.6" cy="20.2" r="1.2"/><circle cx="21.2" cy="20.4" r="1.1"/></g>
<g fill="#fff" opacity=".6"><circle cx="18.2" cy="19.8" r=".35"/><circle cx="20.8" cy="20" r=".3"/></g>`],

  crew: ['Команда', (k) => `<defs>${lin(k + 's', C.skin)}${lin(k + 'r', C.red)}<clipPath id="${k}b"><path d="M3.2 22.8 Q3.8 16.8 8.8 15.6 H15.2 Q20.2 16.8 20.8 22.8 Z"/></clipPath></defs>
<path d="M3.2 22.8 Q3.8 16.8 8.8 15.6 H15.2 Q20.2 16.8 20.8 22.8 Z" fill="${C.canvas[0]}"/>
<g clip-path="url(#${k}b)" stroke="#2f5878" stroke-width="${W2}"><path d="M2 17.6 H22 M2 19.4 H22 M2 21.2 H22"/></g>
<path d="M3.2 22.8 Q3.8 16.8 8.8 15.6 H15.2 Q20.2 16.8 20.8 22.8" fill="none" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M15.6 16 Q19.2 17.4 20 22.6" stroke="#000" stroke-width="${W2 * 2}" fill="none" opacity=".14"/>
<path d="M9.6 14.4 H14.4 V16.4 Q12 17.6 9.6 16.4 Z" fill="url(#${k}s)" stroke="${INK}" stroke-width="${W2}"/>
<path d="M9.4 15.8 L12 18.4 L14.6 15.8 L13.4 15.4 L12 16.6 L10.6 15.4 Z" fill="url(#${k}r)" stroke="${INK}" stroke-width="${W3}"/>
<ellipse cx="12" cy="10.4" rx="4.3" ry="4.8" fill="url(#${k}s)" stroke="${INK}" stroke-width="${W1}"/>
<path d="M8 12 Q8.6 15 12 15.2 Q15.4 15 16 12 Q14.4 13.2 12 13 Q9.6 13.2 8 12 Z" fill="${C.wood[2]}" opacity=".55"/>
<path d="M7.5 9.8 Q7.8 4.6 12 4.6 Q16.4 4.6 16.6 9.8 Q12 8 7.5 9.8 Z" fill="url(#${k}r)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M16.2 8 L19 7 L18.4 8.8 L19.4 10.2 L16.6 9.4 Z" fill="${C.red[1]}" stroke="${INK}" stroke-width="${W3}"/>
<path d="M9.2 6.6 q1 -.8 2.4 -.9 M13.6 6.4 q.8 .2 1.4 .8" stroke="#fff" stroke-width="${W3}" fill="none" opacity=".55"/>
<path d="M9.4 10.6 h1.4 M13.2 10.6 h1.4" stroke="${INK}" stroke-width="${W2}" stroke-linecap="round"/>
<path d="M10.6 13 q1.4 .5 2.8 0" stroke="${INK}" stroke-width="${W3}" fill="none"/><path d="M12 10.8 l-.4 1.4 h.8" stroke="${C.skin[2]}" stroke-width="${W3}" fill="none"/>
<circle cx="16.3" cy="11.9" r=".55" fill="none" stroke="${C.brass[1]}" stroke-width="${W3 * 1.2}"/>
<path d="M9 9.8 Q9.6 8.6 11 9" stroke="#fff" stroke-width="${W3}" fill="none" opacity=".5"/>`],

  powder: ['Порох', (k) => `<defs>${lin(k + 'w', C.wood, 'h')}</defs>${shadow(12.8, 8)}
<path d="M18 21 q1.6 -1.4 3.6 -.2 q.6 .6 -.4 .8 Z" fill="#2c2a28" stroke="${INK}" stroke-width="${W3}"/>
<path d="M6.2 6 Q12 4.8 17.8 6 Q19.6 13.4 17.8 20.6 Q12 21.8 6.2 20.6 Q4.4 13.4 6.2 6 Z" fill="url(#${k}w)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M8.6 5.6 Q7.8 13.4 8.6 21.1 M11 5.3 Q10.6 13.4 11 21.4 M13.4 5.3 Q13.6 13.4 13.4 21.4 M15.8 5.6 Q16.6 13.4 15.8 21.1" stroke="${INK}" stroke-width="${W3}" fill="none" opacity=".55"/>
<path d="M5.6 8.6 Q12 9.8 18.4 8.6 M5.2 17.8 Q12 19 18.8 17.8" stroke="${C.iron[2]}" stroke-width="${W2 * 1.5}" fill="none"/>
<path d="M5.7 8.1 Q12 9.3 18.3 8.1 M5.3 17.3 Q12 18.5 18.7 17.3" stroke="${C.iron[0]}" stroke-width="${W3}" fill="none" opacity=".8"/>
<ellipse cx="12" cy="6" rx="5.8" ry="1.4" fill="${C.wood[1]}" stroke="${INK}" stroke-width="${W2}"/><path d="M7.8 5.8 Q12 4.9 16.2 5.8" stroke="${C.wood[0]}" stroke-width="${W3}" fill="none"/>
<circle cx="12" cy="13.4" r=".9" fill="#1a0e06" stroke="${INK}" stroke-width="${W3}"/>
<path d="M7 9.8 Q6.6 13.4 7 16.6" stroke="#fff" stroke-width="${W2}" fill="none" opacity=".3"/>
<path d="M13.6 5.6 Q14.6 2.6 17.6 2.4" stroke="${INK}" stroke-width="${W2}" fill="none" stroke-linecap="round"/>
<path d="M18.2 2.4 l1.4 -1.2 M18.4 2.6 l1.8 .2 M18.2 2.8 l.9 1.3 M18 2.2 l-.2 -1.4" stroke="#f08a24" stroke-width="${W3}" stroke-linecap="round"/>
<circle cx="18" cy="2.4" r=".75" fill="#ffd34a" stroke="#c0501a" stroke-width="${W3}"/>`],

  sea: ['Открытое море', (k) => `<defs>${lin(k + 'a', C.sea, 'v')}${lin(k + 'b', [C.sea[0], C.sea[1], C.sea[1]], 'v')}</defs>
<path d="M1 10.4 Q3.6 7.6 6.4 9.8 Q9 7.4 11.8 9.8 Q14.6 7.4 17.4 9.8 Q20.2 7.6 23 10 V14 H1 Z" fill="url(#${k}b)" stroke="${C.sea[2]}" stroke-width="${W2}" stroke-linejoin="round" opacity=".85"/>
<path d="M1 16.6 Q4.6 11.6 8.6 14.6 Q10.6 16.2 12.6 14.2 Q16.2 10.4 19.8 13.8 Q21.6 15.4 23 14.6 V21.4 Q23 22.6 21.8 22.6 H2.2 Q1 22.6 1 21.4 Z" fill="url(#${k}a)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M13.4 13.6 Q16.4 11 19.4 13.6 Q18 12.8 16.6 13.4 Q17.8 13.4 18.6 14.4" fill="${C.foam}" stroke="${C.sea[2]}" stroke-width="${W3}"/>
<path d="M2 15.8 Q4.6 12.6 7.6 14.2" stroke="${C.foam}" stroke-width="${W2}" fill="none" stroke-linecap="round"/>
<path d="M3 18.4 Q6 17.4 9 18.4 M12 19.4 Q15 18.4 18 19.4 M5 21 Q8 20.2 11 21 M15 21.4 Q18 20.6 21 21.4" stroke="${C.sea[2]}" stroke-width="${W3}" fill="none"/>
<path d="M4 9.6 h1.2 M9.8 9 h1 M15.4 9 h1.2" stroke="#fff" stroke-width="${W3}" opacity=".8"/>
<g fill="#fff"><circle cx="20.4" cy="13.2" r=".3"/><circle cx="21.6" cy="12.6" r=".22"/></g>`],

  island: ['Остров', (k) => `<defs>${seaDefs(k)}${lin(k + 'd', C.sand)}${lin(k + 'l', C.leaf)}</defs>
${water(k, 18)}
<path d="M3.2 18.6 Q7.6 12.8 12.8 13.4 Q18.4 14 21 18.6 Q12 19.8 3.2 18.6 Z" fill="url(#${k}d)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M13.8 15 Q17 15.6 18.6 17.8 Q16 17.6 13.6 16.8 Z" fill="#000" opacity=".16"/>
<path d="M6 17 q1 -.5 2 0 M15 16.6 q.8 -.4 1.6 0" stroke="${C.sand[2]}" stroke-width="${W3}" fill="none"/>
<path d="M11.2 15 Q11.4 9.6 13.8 5.8" stroke="${INK}" stroke-width="${W1 * 1.9}" fill="none" stroke-linecap="round"/><path d="M11.2 15 Q11.4 9.6 13.8 5.8" stroke="${C.wood[1]}" stroke-width="${W1}" fill="none" stroke-linecap="round"/>
<path d="M10.8 12.6 l1 .2 M11 10.4 l1 .3 M11.6 8.4 l1 .3" stroke="${INK}" stroke-width="${W3}"/>
<g fill="url(#${k}l)" stroke="${INK}" stroke-width="${W2}" stroke-linejoin="round">
<path d="M13.8 5.8 Q9.6 3.4 5.4 6.4 Q9.4 5.4 13.8 6.4 Z"/><path d="M13.8 5.8 Q10.8 6.6 8.6 10.4 Q11.4 7.6 14 6.4 Z"/>
<path d="M13.8 5.8 Q17.8 3.4 21.4 6.8 Q17.6 5.6 14 6.4 Z"/><path d="M13.8 5.8 Q16.8 6.8 18.8 10.4 Q16.4 7.6 13.8 6.4 Z"/><path d="M13.8 5.8 Q13.4 2.6 15.6 1.4 Q14.6 3.6 14.2 6 Z"/></g>
<path d="M7 6.2 Q10 4.8 13.2 5.8 M15.2 5.4 Q18 4.4 20.4 6.2" stroke="#fff" stroke-width="${W3}" fill="none" opacity=".45"/>
<g fill="#6a3f1c" stroke="${INK}" stroke-width="${W3}"><circle cx="13" cy="6.9" r=".6"/><circle cx="14.2" cy="7" r=".55"/></g>`],

  reef: ['Риф', (k) => `<defs>${seaDefs(k)}${lin(k + 't', C.stone)}</defs>
${water(k, 17.6)}
<path d="M2.6 19.2 L4.8 13.6 L6.8 15 L9.2 8.8 L11.8 13.6 L13.6 10.8 L16.4 15.8 L18.2 13.8 L21.4 19.2 Q12 20.4 2.6 19.2 Z" fill="url(#${k}t)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M9.2 8.8 L9.8 13.4 L8 16 M13.6 10.8 L13.8 15 M4.8 13.6 L5.6 16.8 M18.2 13.8 L17.6 17" stroke="${INK}" stroke-width="${W3}" fill="none" opacity=".8"/>
<path d="M9.8 13.4 L11.8 13.6 L13.8 15 L16.4 15.8 L16.8 19.6 L10 19.8 Z" fill="#000" opacity=".18"/>
<path d="M5 14.4 L8.8 9.6 M13.4 11.6 l-1 1.6" stroke="#fff" stroke-width="${W3}" opacity=".6"/>
<path d="M1.6 18.6 Q3 16.4 4.6 18 Q5.6 16.2 7.2 18.2 M16.6 18.2 Q18 16 19.6 17.8 Q21 16.4 22.6 18.4" stroke="${C.foam}" stroke-width="${W2 * 1.3}" fill="none" stroke-linecap="round"/>
<g fill="#fff"><circle cx="3.4" cy="15.4" r=".4"/><circle cx="2.2" cy="16.2" r=".3"/><circle cx="20.6" cy="15.2" r=".4"/><circle cx="21.8" cy="16" r=".3"/><circle cx="19.6" cy="14.6" r=".25"/></g>`],

  shoal: ['Мель', (k) => `<defs>${lin(k + 'q', ['#a9e0dc', '#5fb0b4', '#2f7486'], 'v')}${lin(k + 'd', C.sand, 'v')}</defs>
<path d="M1 12.6 Q4 11.4 7 12.6 T13 12.6 T19 12.6 T23 12.4 V21.4 Q23 22.6 21.8 22.6 H2.2 Q1 22.6 1 21.4 Z" fill="url(#${k}q)" stroke="${C.sea[2]}" stroke-width="${W2}" stroke-linejoin="round"/>
<path d="M2.4 19.6 Q6 15.4 12 15.6 Q18.4 15.8 21.6 19.8 Q12 21.6 2.4 19.6 Z" fill="url(#${k}d)" opacity=".85" stroke="${C.sand[2]}" stroke-width="${W2}"/>
<path d="M5 18 Q8 16.8 11 17.4 M13 17.2 Q16.4 17 19 18.4" stroke="#fff" stroke-width="${W3}" fill="none" opacity=".8"/>
<path d="M3 14.4 Q6 13.6 9 14.4 M14 14.2 Q17 13.4 20 14.2 M7 21.6 Q10 21 13 21.6" stroke="#fff" stroke-width="${W3}" fill="none" opacity=".7"/>
<path d="M16.6 17.8 L15.6 4.4" stroke="${INK}" stroke-width="${W1 * 1.7}" stroke-linecap="round"/><path d="M16.6 17.8 L15.6 4.4" stroke="${C.wood[1]}" stroke-width="${W1 * .8}" stroke-linecap="round"/>
<path d="M15.6 4.8 Q18.2 4.2 20.4 5.6 Q18.6 6.4 19.6 7.6 Q17.6 7.4 15.9 8.2 Z" fill="${C.red[1]}" stroke="${INK}" stroke-width="${W2}" stroke-linejoin="round"/>
<path d="M16 5.4 Q18 5 19.6 5.8" stroke="#fff" stroke-width="${W3}" fill="none" opacity=".5"/>
<path d="M15.2 17.8 Q16.6 17 18 17.8" stroke="${C.foam}" stroke-width="${W2}" fill="none"/>
<path d="M15.6 8 l1 .1 M15.8 10.6 l1 .1 M16 13.2 l1 .1" stroke="${C.foam}" stroke-width="${W3}"/>`],

  current: ['Течение', (k) => `<defs>${seaDefs(k)}${lin(k + 'a', ['#d6f0f4', '#8cc8d6', '#3f8aa0'], 'v')}</defs>
${water(k, 19)}
<path d="M2.4 16.8 Q4 7.6 13 7.4 L13.2 4.4 L21.6 9.6 L13.4 15 L13.4 11.8 Q7 11.6 5.6 17.4 Z" fill="url(#${k}a)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M4.2 15.4 Q6 9.8 12.4 9.6 M6.4 16.4 Q8 11 14.6 10.8 L18.2 9.8" stroke="#fff" stroke-width="${W3}" fill="none" opacity=".85"/>
<path d="M5 14 Q7.2 10.4 11 10.4" stroke="${C.sea[1]}" stroke-width="${W3}" fill="none"/>
<path d="M14 8 L19.6 9.6" stroke="#fff" stroke-width="${W2}" opacity=".5" stroke-linecap="round"/>
<path d="M17.4 19.8 q.4 -1.4 1.8 -1.2 q1.2 .3 .8 1.4 q-.4 .8 -1.2 .4" stroke="${C.foam}" stroke-width="${W2}" fill="none" stroke-linecap="round"/>`],

  fog: ['Туман', (k) => `<defs>${seaDefs(k)}${lin(k + 'f', C.fog, 'v')}</defs>
${water(k, 18.4)}
<g opacity=".45" fill="${C.sea[2]}"><path d="M9.4 4 V15 M13.6 3 V15" stroke="${C.sea[2]}" stroke-width="${W2}"/><path d="M7.6 6 H11.2 Q11.8 8 11.2 10 H7.6 Q7 8 7.6 6 Z M11.6 5 H15.6 Q16.2 7.4 15.6 9.6 H11.6 Q11 7.4 11.6 5 Z"/><path d="M5.6 15 H18 L17 17.6 H6.8 Z"/></g>
<g fill="url(#${k}f)" stroke="${C.fog[2]}" stroke-width="${W2}" stroke-linejoin="round">
<path d="M1.4 10.4 Q2 8 4.6 8.4 Q5.6 6.2 8.4 7 Q10.6 5.8 12.4 7.6 Q14.6 7.6 14.4 9.6 Q15.2 11.2 13 11.4 H2.6 Q.8 11.2 1.4 10.4 Z"/>
<path d="M8.8 14.6 Q9.2 12.2 11.8 12.6 Q13 10.6 15.8 11.4 Q18.2 10.2 20 12 Q22.6 12 22.4 14 Q23 15.4 21 15.6 H10 Q8.2 15.4 8.8 14.6 Z"/>
<path d="M1.2 17.8 Q1.8 15.6 4.4 16 Q5.6 14.2 8.2 15 Q10.4 14.4 11.6 16.2 Q13.6 16.4 13.2 18.2 H2.4 Q.8 18.4 1.2 17.8 Z"/></g>
<path d="M3 9.6 Q5 8.6 7 9.2 M10.6 13.6 Q13 12.6 15.4 13.2 M2.8 17 Q5 16 7.2 16.6" stroke="#fff" stroke-width="${W3}" fill="none"/>
<path d="M5 11.4 h6 M12 15.6 h7" stroke="${C.fog[2]}" stroke-width="${W3}" opacity=".7"/>`],

  fort: ['Форт', (k) => `<defs>${seaDefs(k)}${lin(k + 't', C.stone, 'h')}${lin(k + 'r', [C.stone[1], C.stone[2], '#2c2620'])}</defs>
${water(k, 19)}
<path d="M2.4 19.6 Q4 15.6 7.4 15.4 H17 Q20.4 15.8 21.6 19.6 Q12 20.8 2.4 19.6 Z" fill="url(#${k}r)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M6.4 16 V8.2 H7.8 V9.2 H9.4 V8.2 H11 V9.2 H12.6 V8.2 H14.2 V9.2 H15.8 V8.2 H17.2 V16 Z" fill="url(#${k}t)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M6.6 11.2 H17 M6.6 13.6 H17 M9 9.4 V11.2 M13 9.4 V11.2 M8 11.2 V13.6 M11.8 11.2 V13.6 M15.4 11.2 V13.6 M10 13.6 V16 M14 13.6 V16" stroke="${INK}" stroke-width="${W3}" opacity=".65"/>
<path d="M14.6 8.4 H17.2 V16 H15.2 Z" fill="#000" opacity=".2"/>
<path d="M10.4 16 V14.2 Q11.8 12.6 13.2 14.2 V16 Z" fill="#1a1410" stroke="${INK}" stroke-width="${W2}"/>
<rect x="8.2" y="11.9" width="1.2" height=".9" fill="#1a1410"/><rect x="14.4" y="11.9" width="1.2" height=".9" fill="#1a1410"/>
<path d="M7 9.4 V15.6" stroke="#fff" stroke-width="${W3}" opacity=".5"/>
<path d="M11.8 8.4 V2" stroke="${INK}" stroke-width="${W2}" stroke-linecap="round"/>
<path d="M11.9 2.2 Q14.4 1.6 16.6 2.8 Q14.6 3.6 15.6 4.8 Q13.8 4.6 11.9 5.2 Z" fill="${C.red[1]}" stroke="${INK}" stroke-width="${W3 * 1.4}" stroke-linejoin="round"/>
<path d="M12.2 2.8 Q14.2 2.4 15.6 3" stroke="#fff" stroke-width="${W3}" fill="none" opacity=".5"/>`],

  wreck: ['Обломки', (k) => `<defs>${seaDefs(k)}${lin(k + 'w', C.wood)}${lin(k + 'c', C.canvas)}</defs>
${water(k, 17.6)}
<path d="M6.6 18.8 L14.6 4.4 L15.6 5.6 L15 4 L16.4 5.2 L8.4 19.4 Z" fill="url(#${k}w)" stroke="${INK}" stroke-width="${W1}" stroke-linejoin="round"/>
<path d="M7.6 18.2 L14.9 5.2" stroke="#fff" stroke-width="${W3}" opacity=".45"/>
<path d="M10.4 13 L5.4 9.6 L7 12.4 L4.4 12.8 L8.8 15.6 Z" fill="url(#${k}c)" stroke="${INK}" stroke-width="${W2}" stroke-linejoin="round"/>
<path d="M6.4 11 L9.6 13.8" stroke="${C.canvas[2]}" stroke-width="${W3}"/>
<path d="M12.4 11.4 L20.6 12.6" stroke="${INK}" stroke-width="${W1 * 1.1}" stroke-linecap="round"/><path d="M12.4 11.4 L20.6 12.6" stroke="${C.wood[2]}" stroke-width="${W2 * .7}" stroke-linecap="round"/>
<g transform="rotate(-8 18 18)"><rect x="13.4" y="16.8" width="7.6" height="1.8" rx=".3" fill="url(#${k}w)" stroke="${INK}" stroke-width="${W2}"/><path d="M14 17.7 H20.4" stroke="${INK}" stroke-width="${W3}" opacity=".6"/></g>
<g><path d="M17.6 15 Q19.6 14.4 21.6 15 Q22.2 17 21.6 18.6 Q19.6 19.2 17.6 18.6 Q17 17 17.6 15 Z" fill="${C.wood[1]}" stroke="${INK}" stroke-width="${W2}"/>
<path d="M17.4 16.2 Q19.6 16.8 21.8 16.2" stroke="${C.iron[2]}" stroke-width="${W2}" fill="none"/><ellipse cx="19.6" cy="15.1" rx="1.9" ry=".5" fill="${C.wood[0]}" stroke="${INK}" stroke-width="${W3}"/></g>
<path d="M5.4 19.4 Q7.4 18.4 9.4 19.4 M15.2 19.8 Q17.6 18.8 22 19.6" stroke="${C.foam}" stroke-width="${W2}" fill="none" stroke-linecap="round"/>`],
};

mkdirSync(OUT, { recursive: true });
const names = {};
for (const [name, [title, body]] of Object.entries(ICONS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round">\n${body(name + '-')}\n</svg>\n`;
  writeFileSync(join(OUT, name + '.svg'), svg);
  names[name] = title;
}
writeFileSync(join(OUT, 'index.ts'), `// Icons v3 of the drawing library (window «Свод рисунка», wave 3): the tracks of the table and the zones of the sea map,
// painted in the manner of the ships v3 and the track cells: 24×24 grid, light from the upper left, three line weights
// (outline 1.2, strokes .7, hairlines .35), read at 16–24 px. Written by scripts/art-icons-v3.mjs — rebuild, do not edit.
// Nothing here is used by the game until a window that owns a screen imports it.
// NOT ACCEPTED: the art director (blind, one call for the set, 16.12) did not accept the set — a cartoon fill with a gradient
// under a thick outline, no engraved hatching or hairlines, three weights not kept, some icons unreadable at 16 px. Do not
// use it; the current icons stay. The verdict and the fixes it asks for — docs/progress/svod.md, wave 3.
export const ICONS_V3_ACCEPTED = false;

export type IconV3 = ${Object.keys(names).map((n) => `'${n}'`).join(' | ')};
export const ICON_V3_TITLES: Record<IconV3, string> = ${JSON.stringify(names)};
const FILES = import.meta.glob<string>('./*.svg', { eager: true, query: '?url', import: 'default' });
/** The URL of a v3 icon. */
export const iconV3 = (name: IconV3): string => FILES[\`./\${name}.svg\`];
`);
console.log('icons-v3:', Object.keys(names).length, 'files');
