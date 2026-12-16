// Shared pieces of the six table concepts (static sketches, not game code): one state of a game, one system of
// elements (main button, button, plaque, track, coin), printed cards from the game's own print-card face.
import '../src/ui/fonts';
import '@fontsource/alegreya-sc/cyrillic-500.css';
import '@fontsource/alegreya-sc/latin-500.css';
import '@fontsource/alegreya-sc/cyrillic-700.css';
import '@fontsource/alegreya-sc/latin-700.css';
import '@fontsource/old-standard-tt/cyrillic-400-italic.css';
import '@fontsource/old-standard-tt/latin-400-italic.css';
import '../src/ui/print-card/css';
import { loaded } from '../src/ui/data';
import { deckCards, legendCards, seaCards } from '../src/engine/data';
import { faceHtml, specOf, type FaceMode } from '../src/ui/print-card/face';

export const data = loaded.data!;
const B = import.meta.env.BASE_URL;
export const A = B + 'k/assets', G = B + 'k/gen/out';

// ——— one moment of a game, the same in all six sketches (round II, the Pirates move, «Жемчужина» acts) ———
export type Code = 'Ж' | 'М' | 'И' | 'Г';
export interface Ship { code: Code; name: string; full: string; kind: 'pearl' | 'revenge' | 'endeavour' | 'dutch'; side: 'П' | 'К';
  hull: [number, number]; sails: [number, number]; guns: [number, number]; crew: [number, number]; soul?: [number, number]; fire?: number; hand: number;
  acts: { key: string; label: string; price?: string; icon: string }[] }
export const SHIPS: Record<Code, Ship> = {
  И: { code: 'И', name: 'Индевор', full: '«Индевор»', kind: 'endeavour', side: 'К', hull: [10, 12], sails: [1, 1], guns: [3, 3], crew: [2, 2], hand: 5, acts: [] },
  Г: { code: 'Г', name: 'Голландец', full: '«Летучий голландец»', kind: 'dutch', side: 'К', hull: [7, 11], sails: [3, 3], guns: [1, 2], crew: [3, 3], soul: [2, 5], hand: 4, acts: [] },
  Ж: { code: 'Ж', name: 'Жемчужина', full: '«Чёрная жемчужина»', kind: 'pearl', side: 'П', hull: [6, 9], sails: [3, 3], guns: [2, 2], crew: [2, 3], hand: 5,
    acts: [{ key: 'volley', label: 'Залп', price: '1', icon: 'guns' }] },
  М: { code: 'М', name: 'Месть', full: '«Месть королевы Анны»', kind: 'revenge', side: 'П', hull: [8, 11], sails: [2, 2], guns: [3, 3], crew: [3, 3], fire: 1, hand: 3,
    acts: [{ key: 'volley', label: 'Залп', price: '1', icon: 'guns' }, { key: 'sword', label: 'Меч', price: '1', icon: 'tritonSword' }] },
};
/** Positions: the Company's far row and the Pirates' near row, left to right; «Индевор» stands opposite «Жемчужины». */
export const ROW_K: Code[] = ['И', 'Г'], ROW_P: Code[] = ['Ж', 'М'];
export const HOLD = { П: 3, К: 5, max: 8 }, ROUND = 'II', SEA = 'Туман';
export const HAND = ['Ловкость рук', 'Ограбление банка', 'Безумный план', 'Бочки с порохом', 'Чёрные паруса в ночи'];
export const DECK_INFO = 'Колода 14 · Сброс 3 · сыграно 1 из 3';
export const HINT = '«Жемчужина»: выберите карту или действие';

// ——— icons of the print set (tools/print/parts/icons.ts) ———
export type Tone = 'sepia' | 'charcoal' | 'navy' | 'verdigris' | 'red';
export const ic = (n: string, tone: Tone = 'sepia') => `${A}/ic/${n}-${tone}.svg`;
export const icon = (n: string, s = 22, tone: Tone = 'sepia', cls = '') =>
  n === 'trident' ? trident(s, cls) : `<img class="ki ${cls}" src="${ic(n, tone)}" width="${s}" height="${s}" alt="">`;
// the trident of «Меч Тритона» is not in the print icons: an engraved one in the same strokes (contour, hatch, hairline)
const trident = (s: number, cls: string) => `<svg class="ki ${cls}" width="${s}" height="${s}" viewBox="0 0 64 64"><g fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M32 58V20" stroke="#2a1c0c" stroke-width="4.2"/><path d="M32 58V20" stroke="#a77b45" stroke-width="2"/><path d="M31 56V22" stroke="#f6e7c2" stroke-width=".7"/>
<path d="M18 10v10q0 8 14 8t14-8V10" stroke="#2a1c0c" stroke-width="4.2"/><path d="M18 10v10q0 8 14 8t14-8V10" stroke="#a77b45" stroke-width="2"/>
<path d="M32 6v16" stroke="#2a1c0c" stroke-width="4.2"/><path d="M32 6v16" stroke="#a77b45" stroke-width="2"/>
<path d="M14 14l4-6 4 6M28 10l4-6 4 6M42 14l4-6 4 6" stroke="#2a1c0c" stroke-width="2.6"/><path d="M26 36h12M27 41h10" stroke="#2a1c0c" stroke-width="1.2"/></g></svg>`;

export const GEAR = `<svg width="26" height="26" viewBox="0 0 64 64"><g stroke-linejoin="round"><path d="M28 4h8l2 9 6 3 8-5 6 6-5 8 3 6 9 2v8l-9 2-3 6 5 8-6 6-8-5-6 3-2 9h-8l-2-9-6-3-8 5-6-6 5-8-3-6-9-2v-8l9-2 3-6-5-8 6-6 8 5 6-3z" fill="#a77b45" stroke="#2a1c0c" stroke-width="3"/><circle cx="32" cy="32" r="11" fill="#f6e7c2" stroke="#2a1c0c" stroke-width="3"/><path d="M14 26q4-10 14-12" fill="none" stroke="#f6e7c2" stroke-width="1.6" stroke-linecap="round"/><circle cx="32" cy="32" r="5" fill="#2a1c0c"/></g></svg>`;
export const TRACK_ICON = { hull: 'hull', sails: 'sails', guns: 'guns', crew: 'crew', soul: 'souls' } as const;
export const TRACK_NAME = { hull: 'Корпус', sails: 'Паруса', guns: 'Пушки', crew: 'Команда', soul: 'Души' } as const;

// ——— printed cards ———
const cardByName = (name: string) => [...deckCards(data), ...legendCards(data)].find((c) => c.name === name)!;
export const seaCard = (name = SEA) => seaCards(data).find((c) => c.name === name)!;
/** A printed face; `w` is its width in px (height = w × 88 / 63). */
export function card(name: string, w: number, mode: FaceMode = 'hand', cls = '', style = '') {
  const c = name === SEA ? seaCard() : cardByName(name);
  return `<div class="pc-host kc ${cls}" style="width:${w}px;${style}">${faceHtml(specOf(data, c), { mode })}</div>`;
}
export const cardH = (w: number) => Math.round(w * 88 / 63);
/** A fan of the hand: n cards of width w, overlapping to fit `span` px; the chosen one raised. */
export function fan(span: number, w: number, chosen = 2, arc = 3) {
  const n = HAND.length, step = (span - w) / (n - 1);
  return HAND.map((nm, i) => { const d = i - (n - 1) / 2, rot = d * arc, dy = Math.abs(d) * Math.abs(d) * 1.6 - (i === chosen ? 10 : 0);
    return card(nm, w, 'hand', i === chosen ? 'chosen' : '', `position:absolute;left:${Math.round(i * step)}px;top:${Math.round(dy + 10)}px;transform:rotate(${rot}deg);transform-origin:50% 120%;z-index:${i === chosen ? 9 : i}`); }).join('');
}

// ——— the system of elements: one main button, one button, one plaque, one coin, one track ———
export const coin = (n: string | number, cls = '') => `<span class="coin ${cls}" data-art-overlap-ok><img src="${ic('powder')}" alt=""><b>${n}</b></span>`;
export const btn = (icn: string, label: string, price?: string, cls = '') =>
  `<button class="kb ${cls}">${icon(icn, 24)}<span class="kb-l">${label}</span>${price ? coin(price) : ''}</button>`;
export const btnMain = (label = 'Ход окончен', cls = '') => `<button class="km ${cls}"><span>${label}</span></button>`;
export const plaque = (body: string, cls = '', style = '') => `<div class="kp ${cls}" style="${style}">${body}</div>`;
/** A track as print cells: filled to v of max, the marker on the value. */
export function cells(v: number, max: number, cls = '', from = 0) {
  let s = '';
  for (let i = from; i <= max; i++) s += `<i class="${i <= v ? 'on' : ''}${i === v ? ' mk' : ''}${i === max ? ' st' : ''}"></i>`;
  return `<span class="cells ${cls}">${s}</span>`;
}
/** The number of a track: «6/9» with its icon. */
export const num = (t: keyof typeof TRACK_ICON, v: [number, number], s = 18, cls = '') =>
  `<span class="kn ${cls}" title="${TRACK_NAME[t]}">${icon(TRACK_ICON[t], s)}<b>${v[0]}</b><small>/${v[1]}</small></span>`;
export function hold(side: 'П' | 'К', cls = '') {
  const v = HOLD[side]; let k = '';
  for (let i = 0; i < HOLD.max; i++) k += `<i class="${i < v ? 'on' : ''}"></i>`;
  return `<div class="hold ${cls}">${icon('powder', 20)}<span class="hold-t">Трюм ${side === 'П' ? 'Пиратов' : 'Компании'}</span><span class="kegs">${k}</span><b>${v}<small>/${HOLD.max}</small></b></div>`;
}
export const flag = (side: 'П' | 'К', s = 18) => `<img class="kflag" src="${A}/flag-${side === 'П' ? 'pirates' : 'company'}.svg" width="${s}" height="${s}" alt="">`;
export const ship = (k: Ship['kind'], v: 'port' | 'hit' | 'sol' = 'port') => `${G}/${v}-${k}.png`;
/** The bar under the table: log, rules, undo, end of turn — the same in every sketch. */
export const bottomBar = (cls = '') => `<div class="kbar ${cls}">${btn('effects', 'Журнал', undefined, 'sq')}${btn('plan', 'Правила', undefined, 'sq')}<button class="kb sq undo"><svg width="22" height="22" viewBox="0 0 24 24"><path d="M9 7L4 12l5 5M4 12h10a6 6 0 0 1 0 12" fill="none" stroke="#2a1c0c" stroke-width="2.2" stroke-linecap="round" transform="translate(1 -3)"/></svg><span class="kb-l">Отмена</span></button>${btnMain()}</div>`;

export function board(c: Code, o: { active?: boolean; hit?: boolean; w: number; h: number; pc?: boolean }) {
  const s = SHIPS[c], P = s.side === 'П';
  const rows = (['sails', 'guns', 'crew', 'soul'] as const).filter((t) => t !== 'soul' || s.soul)
    .map((t) => `<div class="b-row">${num(t, s[t]!, 20)}${cells(s[t]![0], s[t]![1], 'sm', t === 'crew' || t === 'soul' ? 1 : 0)}</div>`).join('');
  return `<div class="plate ${s.soul ? 'd4' : ''} ${P ? 'p' : 'k'} ${o.active ? 'act' : ''}" style="width:${o.w}px;height:${o.h}px">
    <div class="bd-chart" style="background-image:url(${A}/plate-${s.kind}.jpg)"></div>
    <div class="bd-hd">${flag(s.side, 20)}<span class="bd-nm">${s.name}</span>
      <span class="bd-tk">${s.fire ? `<span class="tok fire">${icon('fire', 18, 'red')}</span>` : ''}<span class="tok">${icon('legend', 18)}</span><span class="tok hand">${icon('cards', 18)}<b>${s.hand}</b></span></span></div>
    <div class="bd-rows">${rows}</div>
    <div class="bd-port"><img src="${ship(s.kind, o.hit ? 'hit' : 'port')}" alt=""><span class="glass"></span></div>
    <div class="bd-hull">${num('hull', s.hull, 22)}${cells(s.hull[0], s.hull[1], 'hl', 1)}</div>
  </div>`;
}

export function topBar() {
  const sea = `<div class="sea-card kp">${card(SEA, 32, 'table', 'mini')}<div><div class="lbl">Море · весь раунд</div><div class="title">«${SEA}»</div><div class="cap">только напротив</div></div><span class="i">i</span></div>`;
  const top = `<div class="top"><div class="kp side">${flag('П', 22)}<span class="sc">Пираты · ${ROUND}</span></div>${sea}<button class="gear">${GEAR}</button></div>`;
  return top;
}
export const CSS = `
:root{--ink:#2a1c0c;--ink2:#5a4126;--paper:#f3e6c4;--brl:#f4d78a;--brm:#c9973f;--brd:#6e4a17;--lac:#8e1d14;--sea:#123446}
*{box-sizing:border-box}html,body{margin:0;padding:0}
body{font-family:'Alegreya Sans',serif;color:var(--ink);-webkit-font-smoothing:antialiased;overflow:hidden}
.scr{position:relative;width:var(--W);height:var(--H);overflow:hidden}.scr>*{position:absolute!important}
.sc{font-family:'Alegreya SC',serif;letter-spacing:.04em}
.ki{display:block;flex:none;filter:drop-shadow(.5px 1px 0 rgba(255,248,225,.55))}
/* plaque (табличка): printed paper, double rule, soft shadow down-right (light from the upper left) */
.kp{position:relative;background:url(${A}/paper.png) 0 0/256px,linear-gradient(160deg,#f8ecd0,#e9d6a8);border-radius:3px;
  box-shadow:inset 0 0 0 1px #fbf3dc,inset 0 0 0 2.5px #9b7440,inset 0 0 0 3.5px #f6ead0,inset 0 0 14px rgba(120,80,30,.28),1.5px 2.5px 0 rgba(40,22,6,.35),3px 6px 12px rgba(10,6,2,.45)}
.kp.flat{box-shadow:inset 0 0 0 1px #fbf3dc,inset 0 0 0 2px #9b7440,inset 0 0 10px rgba(120,80,30,.25),1px 2px 4px rgba(10,6,2,.35)}
/* button: paper in a brass rim; main button: red lacquer in brass */
.kb{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:7px;height:46px;padding:0 12px 0 10px;cursor:pointer;
  font:700 16px/1 'Alegreya SC',serif;letter-spacing:.03em;color:var(--ink);border-radius:5px;position:relative;
  background:url(${A}/paper.png) 40px 10px/256px,linear-gradient(170deg,#fbf1d8 0%,#ecd9ae 60%,#dcc18c 100%);
  box-shadow:inset 0 1px 0 #fffaea,inset 0 -2px 3px rgba(110,74,23,.35),0 0 0 2px #c9973f,0 0 0 2.5px #f4d78a,0 0 0 3.5px #5a3a10,2px 3px 0 1px rgba(30,16,4,.35),3px 6px 10px rgba(10,6,2,.5)}
.kb .kb-l{white-space:nowrap;text-shadow:0 1px 0 rgba(255,250,232,.8)}
.kb.sq{flex-direction:column;gap:2px;height:54px;width:58px;padding:4px 0;font-size:12px}
.kb.sq .kb-l{font:700 12px/1 'Alegreya Sans',serif;letter-spacing:0}
.kb.hot{box-shadow:inset 0 1px 0 #fffaea,inset 0 -2px 3px rgba(110,74,23,.35),0 0 0 2px #e8b84c,0 0 0 2.5px #fff0b0,0 0 0 3.5px #5a3a10,0 0 14px 3px rgba(255,200,90,.55),3px 6px 10px rgba(10,6,2,.5)}
.km{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;height:54px;padding:0 18px;border-radius:6px;cursor:pointer;flex:1;
  background:radial-gradient(ellipse 80% 60% at 30% 20%,rgba(255,170,140,.35),rgba(255,170,140,0) 60%),linear-gradient(175deg,#b2321f 0%,#8e1d14 48%,#5d0f0a 100%);
  box-shadow:inset 0 1px 0 rgba(255,210,180,.6),inset 0 -3px 5px rgba(40,0,0,.5),0 0 0 2px #e2b75c,0 0 0 3px #fff0b8,0 0 0 4.5px #3a220e,3px 6px 0 rgba(30,10,4,.35),4px 9px 14px rgba(10,4,2,.55)}
.km span{font:700 19px/1 'Alegreya SC',serif;letter-spacing:.12em;color:#fbe7b8;text-shadow:0 -1px 0 rgba(60,0,0,.8),0 1px 0 rgba(255,220,170,.35)}
/* coin: price in Powder (brass disc with the keg) */
.coin{position:relative;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;flex:none;
  background:radial-gradient(circle at 35% 30%,#fff2c0,#e2b75c 38%,#a87428 70%,#6e4a17);box-shadow:inset 0 0 0 1.5px rgba(90,58,16,.8),inset 0 0 0 3px rgba(255,236,180,.55),1px 2px 2px rgba(20,10,0,.5)}
.coin img{position:absolute;width:15px;height:15px;left:2px;top:2px;opacity:.55}
.coin b{position:relative;font:800 15px/1 'Alegreya Sans',serif;color:#2a1708;text-shadow:0 1px 0 rgba(255,240,200,.8);margin:2px 0 0 7px}
/* cells of a track (print cells: paper wells in brass, the marker a brass coin) */
.cells{display:inline-flex;gap:2px}
.cells i{display:block;width:var(--c,11px);height:var(--c,11px);border-radius:2px;background:#f3e7c8;box-shadow:inset 0 0 0 1px #8b6634,inset 1px 1px 2px rgba(90,60,20,.45)}
.cells i.on{background:linear-gradient(160deg,#8e6a3a,#5b3c18);box-shadow:inset 0 0 0 1px #3d270e,inset 1px 1px 0 rgba(255,230,180,.35)}
.cells i.mk{background:radial-gradient(circle at 35% 30%,#fff2c0,#e2b75c 40%,#a87428 75%,#6e4a17);box-shadow:inset 0 0 0 1px #4a300c,0 0 0 1px rgba(255,240,190,.6),1px 1px 2px rgba(0,0,0,.5)}
.cells i.st:not(.on){box-shadow:inset 0 0 0 1.5px #5a3a10,inset 1px 1px 2px rgba(90,60,20,.45)}
/* a number with its icon */
.kn{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
.kn b{font:800 18px/1 'Alegreya Sans',serif;font-variant-numeric:lining-nums;color:var(--ink)}
.kn small{font:600 13px/1 'Alegreya Sans',serif;color:var(--ink2);margin-left:-1px}
/* hold of Powder */
.hold{display:flex;align-items:center;gap:6px;height:30px;padding:0 10px}
.hold-t{font:700 13px/1 'Alegreya SC',serif;letter-spacing:.06em}
.kegs{display:inline-flex;gap:2px;margin-left:auto}
.kegs i{width:12px;height:15px;border-radius:3px/5px;background:#efe0bd;box-shadow:inset 0 0 0 1px #8b6634}
.kegs i.on{background:linear-gradient(90deg,#5b3814,#a8763a 35%,#c99550 50%,#7a4e1e 80%,#4b2c0e);box-shadow:inset 0 3px 0 -2px #3a2208,inset 0 -3px 0 -2px #3a2208,0 0 0 .5px #2a1708}
.hold b{font:800 16px/1 'Alegreya Sans',serif}.hold small{font-weight:600;font-size:12px;color:var(--ink2)}
.kflag{display:block;flex:none}
.kbar{display:flex;align-items:center;gap:10px}
/* cards */
.kc .pc>.pc-in{box-shadow:1px 2px 2px rgba(10,6,2,.5),3px 7px 14px rgba(10,6,2,.45)}
.kc.chosen .pc>.pc-in{box-shadow:0 0 0 2px #e8c15a,0 0 16px rgba(232,193,90,.6),3px 8px 16px rgba(10,6,2,.5)}
.lbl{font:700 12px/1 'Alegreya SC',serif;letter-spacing:.08em;color:var(--ink)}
.cap{font:italic 400 13px/1.15 'Alegreya',serif;color:var(--ink2)}
.title{font:700 17px/1 'Alegreya SC',serif;letter-spacing:.04em;color:var(--ink)}
.kb.tight{gap:3px;padding:0 5px 0 4px;font-size:14.5px}.kb.tight .ki{width:19px;height:19px}.kb.tight .coin{width:22px;height:22px}
.kb.swap .kb-l{display:flex;flex-direction:column;align-items:flex-start;gap:2px;font-size:14px}.kb.swap small{font:700 11px/1 'Alegreya Sans',serif;color:#2f5a22;letter-spacing:0}
.hold-t{white-space:nowrap}
.top{left:12px;right:12px;top:8px;height:48px;display:flex;gap:10px;align-items:center}
.side{height:44px;display:flex;align-items:center;gap:6px;padding:0 12px 0 10px;font-size:15px;font-weight:700;white-space:nowrap}
.sea-card{flex:1;height:48px;display:flex;align-items:center;gap:8px;padding:4px 10px 4px 6px}
.sea-card .mini{flex:none;transform:rotate(-2deg)}
.sea-card .title{font-size:16px;margin:2px 0}.sea-card .cap{font-size:12px}
.sea-card .i{margin-left:auto;width:22px;height:22px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--ink);font:italic 700 14px/22px Alegreya,serif;text-align:center}
.gear{all:unset;width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 35% 30%,#fff2c0,#e2b75c 35%,#a87428 70%,#5a3a10);box-shadow:inset 0 0 0 3px rgba(90,58,16,.7),inset 0 0 0 6px #f3e6c4,inset 0 0 0 7px #8b6634,2px 4px 8px rgba(0,0,0,.55)}
.hint{left:12px;right:12px;top:64px;height:26px;display:flex;align-items:center;justify-content:center;font:700 14.5px/1 Alegreya,serif}
.plate{position:relative;border-radius:4px;overflow:hidden;
  background:url(${A}/paper.png) 0 0/256px,#efe0bb;box-shadow:inset 0 0 0 1px #fbf3dc,inset 0 0 0 2.5px #8b6634,inset 0 0 0 3.5px #f6ead0,inset 0 0 18px rgba(110,70,20,.35),2px 3px 0 rgba(30,16,4,.35),4px 8px 14px rgba(6,4,2,.55)}
.bd-chart{position:absolute;inset:4px;background-size:cover;background-position:center;opacity:.55;mix-blend-mode:multiply;border-radius:2px}
.plate.act{box-shadow:inset 0 0 0 1px #fbf3dc,inset 0 0 0 2.5px #8b6634,0 0 0 2px #e8b84c,0 0 0 3px #fff0b0,0 0 18px 4px rgba(255,200,90,.5),4px 8px 14px rgba(6,4,2,.55)}
.bd-hd{position:absolute;left:5px;right:5px;top:5px;height:30px;display:flex;align-items:center;gap:5px;padding:0 6px;border-radius:2px;
  background:linear-gradient(180deg,rgba(250,240,214,.96),rgba(236,219,180,.96));box-shadow:inset 0 -1px 0 #8b6634,0 1px 0 rgba(255,250,232,.6)}
.plate.p .bd-hd{background:linear-gradient(180deg,#3a3430,#1f1b18);box-shadow:inset 0 -1px 0 #e2b75c}.plate.p .bd-nm{color:#f3e6c4;text-shadow:0 1px 0 #000}
.bd-nm{font:700 16px/1 'Alegreya SC',serif;letter-spacing:.02em;white-space:nowrap}
.bd-tk{margin-left:auto;display:flex;gap:3px}
.tok{width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;position:relative;
  background:radial-gradient(circle at 35% 30%,#fffbe8,#efe0bb 60%,#cdb383);box-shadow:0 0 0 1.5px #c9973f,0 0 0 2.5px #5a3a10,1px 2px 2px rgba(0,0,0,.45)}
.tok.hand{width:34px;border-radius:12px;gap:1px}.tok.hand b{font:800 13px/1 'Alegreya Sans',serif}
.tok.fire{background:radial-gradient(circle at 35% 30%,#fff0e0,#f0c9a0 60%,#c88560)}
.bd-rows{position:absolute;left:9px;top:40px;display:flex;flex-direction:column;gap:4px}.plate.d4 .bd-rows{gap:3px}.plate.d4 .b-row{height:20px}
.b-row{display:flex;align-items:center;gap:4px;height:22px;padding:0 4px 0 2px;border-radius:3px;background:rgba(248,238,212,.82);box-shadow:0 0 0 .5px rgba(139,102,52,.5)}
.b-row .kn{width:47px}.b-row .kn b{font-size:17px}.b-row .kn small{font-size:12px}
.cells.sm{--c:8px}.cells.hl{--c:7px;gap:2px}
.bd-port{position:absolute;right:9px;top:41px;width:72px;height:88px;border-radius:36px 36px 6px 6px;overflow:hidden;
  box-shadow:0 0 0 2px #c9973f,0 0 0 3px #f4d78a,0 0 0 4.5px #5a3a10,2px 4px 6px rgba(0,0,0,.45)}
.bd-port img{position:absolute;left:50%;top:0;width:190%;transform:translate(-50%,-47%)}
.bd-port .glass{position:absolute;inset:0;background:radial-gradient(ellipse 70% 40% at 30% 10%,rgba(255,255,255,.28),rgba(255,255,255,0) 70%);box-shadow:inset 0 0 10px rgba(0,0,0,.5)}
.bd-hull{position:absolute;left:8px;right:8px;bottom:8px;height:30px;display:flex;align-items:center;gap:6px;padding:0 6px;border-radius:3px;background:rgba(248,238,212,.9);box-shadow:0 0 0 .5px rgba(139,102,52,.6)}
.bd-hull .kn{width:66px}.bd-hull .kn b{font-size:20px}
.lt{color:#f3e6c4;text-shadow:0 1px 2px #000}.cap.lt{color:#d9c79e;font-size:12px}
`;

// ——— PC (1366×768): the field on the left, one side column on the right (hand, sea card, log, the bar) ———
const LOG: [string, string][] = [['phaseSea', 'Раунд I окончен.'], ['phaseSea', 'Раунд II. Карта моря — «Туман»: весь раунд бьют только напротив.'], ['phaseCompany', 'Ход Компании окончен.'],
  ['phasePirates', 'Ход Пиратов: «Жемчужина» выбирает карту или действие.']];
export function pcSide() {
  return `<div class="pcs-hd"><span class="lbl lt">Рука «Жемчужины»</span><span class="cap lt">${DECK_INFO}</span></div>
  <div class="pcs-hand hand">${fan(440, 146, 2, 2)}</div>
  <div class="pcs-info kp">
    <div class="pcs-sea">${card(SEA, 150, 'table')}<span class="cap">Море · весь раунд</span></div>
    <div class="pcs-log"><div class="title">Журнал</div>${LOG.map(([i, t]) => `<div class="lg">${icon(i, 18)}<span>${t}</span></div>`).join('')}<div class="lg-more cap">весь журнал — кнопка внизу</div></div>
  </div>
  ${bottomBar('pcs-bar')}`;
}
export const PCS = `
.pcv .top{right:auto;width:818px;left:16px}.pcv .hint{left:16px;right:auto;width:818px}
.pcs-hd{left:872px;width:478px;top:14px;height:16px;display:flex;justify-content:space-between;align-items:center}.pcs-hd span{line-height:16px}
.scr.pcv .pcs-hand{left:888px;top:40px;width:440px;height:236px}
.pcs-info{left:860px;width:494px;top:292px;height:398px;display:flex;gap:14px;padding:16px}
.pcs-sea{display:flex;flex-direction:column;align-items:center;gap:8px;flex:none}.pcs-sea .kc{transform:rotate(-1.5deg)}
.pcs-log{display:flex;flex-direction:column;gap:10px;min-width:0}.pcs-log .title{margin-bottom:2px}
.lg{display:flex;gap:8px;align-items:flex-start;text-align:left;font:500 14px/1.25 'Alegreya Sans',serif;color:var(--ink)}.lg .ki{margin-top:1px}
.lg-more{margin-top:auto}
.pcs-bar{left:860px;width:494px;top:704px;height:56px}
`;
