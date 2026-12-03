// Shared data and HTML helpers for the ui-rework mock-ups. Texts and numbers come from data/game-data.json.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
export const ROOT = fileURLToPath(new URL('../../../../', import.meta.url)).replace(/\/$/, '');
export const OUT = ROOT + '/docs/mockups/ui-rework';
const D = JSON.parse(fs.readFileSync(ROOT + '/data/game-data.json', 'utf8'));
export const A = '../assets/';

const KEY = { 'Ж': 'pearl', 'М': 'revenge', 'И': 'endeavour', 'Г': 'dutch' };
const NOW = { 'Ж': { hull: 9, sails: 3, guns: 2, crew: 3 }, 'М': { hull: 11, sails: 2, guns: 3, crew: 3 },
  'И': { hull: 12, sails: 1, guns: 3, crew: 2 }, 'Г': { hull: 11, sails: 3, guns: 2, crew: 3, souls: 1 } };
export const SHIPS = Object.fromEntries(D.ships.map(s => [KEY[s.code], { ...s, key: KEY[s.code], now: NOW[s.code],
  start: { hull: s.hull, sails: s.sails, guns: s.guns, crew: s.crew, souls: s.start_souls } }]));
export const LEG = Object.fromEntries(Object.entries(D.legends).map(([c, l]) => [KEY[c], l]));
const SLUG = { 'Ловкость рук': 'lovkost-ruk', 'Ограбление банка': 'ograblenie-banka', 'Безумный план': 'bezumnyy-plan',
  'Бочки с порохом': 'bochki-s-porohom', 'Чёрные паруса в ночи': 'chernye-parusa-v-nochi' };
export const HAND = Object.keys(SLUG).map(n => ({ ...D.decks['Ж'].find(c => c.name === n), slug: SLUG[n], deck: 'pearl' }));
export const FOG = { ...D.sea.find(s => s.key === 'fog'), slug: 'tuman' };
const TYPE = { 'ПРИКАЗ': ['order', 'в свой ход'], 'РЕАКЦИЯ': ['reaction', 'в ход противника'], 'РЕМОНТ': ['repair', 'в свой ход'], 'ЗАРЯД': ['charge', 'к своему Залпу'] };
export const typeKey = c => TYPE[c.type][0];

/** The printed face. mode: 'full' | 'mini' | 'rich' (hand on a laptop). */
export function face(c, w, mode = 'full', extra = '') {
  const sea = !c.type, t = sea ? 'sea' : typeKey(c), deck = sea ? 'sea' : c.deck;
  const cls = `pf d-${deck} t-${t}${mode !== 'full' ? ' mini' : ''}${mode === 'rich' ? ' rich' : ''}${extra ? ' ' + extra : ''}`;
  const ribbon = sea ? `<div class="rb"><b>${c.when.toUpperCase()}</b></div>` : `<div class="rb"><b>${c.type}</b> · ${TYPE[c.type][1]}</div>`;
  const price = c.cost ? `<img class="pr" src="${A}icons/coin-${c.cost}.webp" alt="">${mode === 'full' ? `<img class="pr-s" src="${A}icons/coin-${c.cost}.webp" alt="">` : ''}` : '';
  const band = sea ? 'КОЛОДА МОРЯ' : SHIPS[deck].short;
  let gl;
  if (mode === 'mini') gl = `<div class="nm">${c.name}</div>`;
  else if (mode === 'rich') gl = `<div class="nm">${c.name}</div><div class="vr"></div><div class="rb"><b>${sea ? c.when.toUpperCase() : c.type}</b></div><div class="bg">${c.big}</div>`;
  else gl = `<div class="nm">${c.name}</div><div class="vr"></div>${ribbon}<div class="bg">${c.big}</div><div class="tx">${c.text}</div><div class="fv">${c.flavor}</div>`;
  return `<div class="${cls}" style="--w:${w}px"><img class="art" src="${A}cards/scene-${c.slug}.webp" alt=""><div class="bd"><span>${band}</span></div><div class="gl">${gl}</div><div class="fr"></div><img class="md" src="${A}icons/medal-${t}.webp" alt="">${price}</div>`;
}

/** A hold: 8 nests, `n` powder tokens, the last `fresh` of them marked as just laid. */
export function hold(n, size, fresh = 0) {
  let r = '';
  for (let i = 1; i <= 8; i++) r += `<div class="nest" style="--n:${size}px">${i}${i <= n ? `<div class="tok${i > n - fresh ? ' new' : ''}"><img src="${A}svg/icon-powder.svg" alt=""></div>` : ''}</div>`;
  return r;
}

/** Scale cells from `from` to `max`, star on `start`, the ship's marker on `now`. */
export function cells(ship, track, { from = 0, size = 20, gap = 3, numbers = true, max } = {}) {
  const s = SHIPS[ship], start = s.start[track], now = s.now[track], top = max ?? start, letter = s.code;
  let r = `<div class="cells" style="--c:${size}px;--cg:${gap}px">`;
  for (let v = from; v <= top; v++) {
    const st = v === start, mk = v === now;
    r += `<div class="cell${st ? ' st' : ''}">${numbers ? v : ''}${mk ? `<div class="mkr m-${ship}"><i>${letter}</i></div>` : ''}${st && numbers ? '<b class="star">★</b>' : ''}</div>`;
  }
  return r + '</div>';
}
export const icon = (n, cls = '') => `<img class="ic ${cls}" src="${A}svg/icon-${n}.svg" alt="">`;

/* small ink icons for screen buttons (not in the print kit) */
export const UI = {
  log: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h10l3 3v15H6z"/><path d="M9 9h7M9 12.5h7M9 16h5"/><path d="M4 5v16"/></svg>',
  rules: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5.5c3-1.5 6-1.5 9 .5 3-2 6-2 9-.5V19c-3-1.5-6-1.5-9 .5-3-2-6-2-9-.5z"/><path d="M12 6v13.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/><circle cx="12" cy="12" r="6.6"/></svg>',
  swap: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h15l-4-4M20 16H5l4 4"/></svg>',
  undo: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  check: '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5 6.5 12 13 4.5"/></svg>',
  give: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h13M13 7l5 5-5 5"/><path d="M20 5v14"/></svg>',
};
export function page({ title, css, body, w, script = '' }) {
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=${w},initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="../shared/fonts.css"><link rel="stylesheet" href="../shared/print.css"><link rel="stylesheet" href="${css}">
</head>
${body}
${script ? `<script>${script}</script>` : ''}
</html>
`;
}
export const write = (p, s) => fs.writeFileSync(OUT + '/' + p, s);
