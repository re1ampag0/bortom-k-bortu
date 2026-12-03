// Generates static mockups for direction C into docs/mockups/ui-rework/C-light/
const fs = require('fs');
const OUT = require('path').resolve(__dirname, '../C-light');
const data = require('../../../../data/game-data.json');
const A = '../assets';

const SHIPS = {
  endeavour: { code: 'И', nick: 'Индевор', name: '«Индевор»', captain: 'лорд Катлер Беккет', side: 'company',
    t: { hull: [12, 12], sails: [1, 1], guns: [3, 3], crew: [2, 2] }, feats: ['Казна Компании', 'Сердце Дейви Джонса'], legend: 'Армада Компании', hand: 5 },
  dutch: { code: 'Г', nick: 'Голландец', name: '«Летучий голландец»', captain: 'Дейви Джонс', side: 'company',
    t: { hull: [11, 11], sails: [3, 3], guns: [2, 2], crew: [3, 3] }, souls: [1, 5, 1], feats: ['Вечная служба', 'Погружение'], legend: 'Кракен', hand: 5 },
  pearl: { code: 'Ж', nick: 'Жемчужина', name: '«Чёрная жемчужина»', captain: 'капитан Джек Воробей', side: 'pirates',
    t: { hull: [9, 9], sails: [3, 3], guns: [2, 2], crew: [3, 3] }, feats: ['Безумный план', 'Быстрее ветра'], legend: 'Джек ускользает', hand: 5,
    acts: [['Залп', 1]], me: true },
  revenge: { code: 'М', nick: 'Месть', name: '«Месть королевы Анны»', captain: 'Чёрная Борода', side: 'pirates',
    t: { hull: [11, 11], sails: [2, 2], guns: [3, 3], crew: [3, 3] }, feats: ['Греческий огонь', 'Меч Тритона'], legend: 'Корабль в бутылке', hand: 5,
    acts: [['Залп', 1], ['Меч', 1]], ally: true },
};
const TR = { hull: 'Корпус', sails: 'Паруса', guns: 'Пушки', crew: 'Команда' };
const TRHINT = { hull: 'прочность', sails: 'Реакций за ход противника', guns: 'урон Залпа', crew: 'карт за свой ход' };
const SIDE = { pirates: 'Пираты', company: 'Компания' };

const deckJ = data.decks['Ж'];
const card = (n) => deckJ.find((c) => c.name === n);
const HAND = [
  ['Ловкость рук', 'lovkost-ruk'], ['Ограбление банка', 'ograblenie-banka'], ['Безумный план', 'bezumnyy-plan'],
  ['Бочки с порохом', 'bochki-s-porohom'], ['Чёрные паруса в ночи', 'chernye-parusa-v-nochi'],
].map(([n, slug]) => ({ ...card(n), slug }));
const TYPE = { 'ПРИКАЗ': 'order', 'РЕАКЦИЯ': 'reaction', 'ЗАРЯД': 'charge', 'РЕМОНТ': 'repair' };
const WHEN = { 'ПРИКАЗ': 'в свой ход', 'РЕАКЦИЯ': 'в ход противника', 'ЗАРЯД': 'к Залпу', 'РЕМОНТ': 'в свой ход' };
const fog = data.sea.find((s) => s.name === 'Туман');

const cells = (cur, max, start, nums) => {
  let s = '';
  for (let i = 1; i <= max; i++) {
    const cls = ['cell', i <= cur ? 'on' : '', i === start ? 'start' : ''].filter(Boolean).join(' ');
    s += `<i class="${cls}"${nums ? ` data-n="${i}"` : ''}></i>`;
  }
  return `<span class="cells">${s}</span>`;
};
const ico = (n, cls = 'ico') => `<img class="${cls}" src="icons/${n}.svg" alt="">`;
const powder = `<img src="icons/powder.svg" alt="Порох">`;
const slots = (n) => Array.from({ length: 8 }, (_, i) => `<i class="slot${i < n ? ' full' : ''}">${i + 1}</i>`).join('');

const fontsPreload = ''; // fonts are declared in c-light.css

function page(title, cls, style, body) {
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="c-light.css">
<style>${style}</style></head>
<body class="${cls}">
${body}
</body></html>
`;
}

/* ======================= SHARED PIECES ======================= */
const P = (n) => `${A}/svg/icon-${n}.svg`; // printed engraving icon (only at >= 32 px)
const pico = (n, s = 32) => `<img class="pico" src="${P(n)}" style="width:${s}px;height:${s}px" alt="">`;
const NICKGEN = { endeavour: 'Индевора', dutch: 'Голландца', pearl: 'Жемчужины', revenge: 'Мести' };
const TYPEKEY = (c) => TYPE[c.type];
const swapIco = `<svg viewBox="0 0 18 14" aria-hidden="true"><path d="M1 4h14M12 1l3 3-3 3M17 10H3M6 7l-3 3 3 3" fill="none" stroke="#3b2a17" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const gearSvg = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.2" fill="none" stroke="#3b2a17" stroke-width="2"/><circle cx="12" cy="12" r="2.6" fill="#3b2a17"/><path d="M12 1.8v4M12 18.2v4M1.8 12h4M18.2 12h4M4.8 4.8l2.8 2.8M16.4 16.4l2.8 2.8M4.8 19.2l2.8-2.8M16.4 7.6l2.8-2.8" stroke="#3b2a17" stroke-width="2.2" stroke-linecap="round"/></svg>`;

function token(key, extra = '') {
  const s = SHIPS[key];
  return `<div class="tok ${s.side}${s.me ? ' me' : ''}${extra ? ' ' + extra : ''}"><span class="pl"><img src="${A}/art/token-ship-${key}.webp" alt="жетон «${s.nick}»"></span><span class="tn">${s.nick}</span></div>`;
}
const slotsN = (n, fresh = 0) => Array.from({ length: 8 }, (_, i) => `<i class="slot${i < n ? ' full' : ''}${i < n && i >= n - fresh ? ' new' : ''}">${i + 1}</i>`).join('');

/* sea row: deck -> sea card (or an empty slot) */
function seaRow(o = {}) {
  const deckN = o.deckN ?? 16;
  const card = o.empty
    ? `<div class="scard slotonly" data-slot></div>`
    : `<div class="scard"><img src="${A}/cards/scene-tuman.webp" alt=""><div class="nm">Туман</div></div>`;
  const txt = o.txt ?? `<span class="cap">Карта моря · ${fog.when.toLowerCase()}</span><b>Туман</b><span class="big">${fog.big}</span><small>Залпы по диагонали невозможны</small>`;
  return `<div class="searow"><div class="sdeck" title="Колода моря"><img src="${A}/cards/back-sea.webp" alt="Колода моря"><b>${deckN}</b></div><i class="sflow"></i>${card}<div class="stxt">${txt}</div></div>`;
}

/* the field: 4 nests with tokens, ribbons, «напротив», diagonals */
function field(o = {}) {
  const L = o.swap ? 'revenge' : 'pearl', R = o.swap ? 'pearl' : 'revenge';
  const fogOn = o.fog !== false;
  const mv = o.swap ? 'moved' : '';
  return `<div class="field${fogOn ? ' fog' : ''}">
      <svg class="diag" aria-hidden="true"><line x1="${o.lx ?? 9}%" y1="16%" x2="${100 - (o.lx ?? 9)}%" y2="84%"/><line x1="${100 - (o.lx ?? 9)}%" y1="16%" x2="${o.lx ?? 9}%" y2="84%"/></svg>
      ${fogOn ? [[o.mx ?? 27, 33], [100 - (o.mx ?? 27), 33], [o.mx ?? 27, 67], [100 - (o.mx ?? 27), 67]].map(([x, y]) => `<i class="xmark" style="left:${x}%;top:${y}%"></i>`).join('') : ''}
      <div class="c1 r1">${token('endeavour')}</div>
      <div class="c2 r1"><span class="ribbon company">Компания</span></div>
      <div class="c3 r1">${token('dutch')}</div>
      <div class="c1 r2 opp"><i class="ar"></i><span>напротив</span></div>
      <div class="c2 r2">${fogOn ? '<span class="dlab"><s>по диагонали −1</s><b>Туман: нельзя</b></span>' : '<span class="dlab ok">по диагонали −1</span>'}</div>
      <div class="c3 r2 opp"><i class="ar"></i><span>напротив</span></div>
      <div class="c1 r3">${token(L, mv)}</div>
      <div class="c2 r3"><span class="ribbon pirates">Пираты</span></div>
      <div class="c3 r3">${token(R, mv)}</div>
      ${o.swap ? '<div class="swaparc" aria-hidden="true"><i></i></div>' : ''}
    </div>`;
}

const regroup = (o = {}) => o.swap
  ? `<div class="rgrow"><button class="btn done">${swapIco}Перестроение<span class="cost" style="color:var(--sepia)">сделано</span></button><span class="why"><b>«Жемчужина» ⇄ «Месть».</b> Теперь напротив: «Индевор» — «Месть», «Голландец» — «Жемчужина».</span></div>`
  : `<div class="rgrow"><button class="btn free">${swapIco}Перестроение<span class="cost">бесплатно</span></button><span class="why"><b>поменять места жетонов</b> «Жемчужины» и «Мести» · раз в ход</span></div>`;

/* ======================= PHONE ======================= */
function phoneBoard(key) {
  const s = SHIPS[key];
  const small = ['sails', 'guns', 'crew'].map((k) => `<span class="track" title="${TR[k]} ${s.t[k][0]}/${s.t[k][1]}">${ico(k)}${cells(s.t[k][0], s.t[k][1], s.t[k][1])}</span>`).join('');
  const souls = s.souls ? `<div class="track souls">${ico('souls')}${cells(s.souls[0], s.souls[1], s.souls[2])}<span class="val">${s.souls[0]}/${s.souls[1]}</span></div>` : '';
  const acts = s.acts ? `<div class="acts">${s.acts.map(([n, c]) => `<button class="btn">${n}<span class="cost">${c}${powder}</span></button>`).join('')}</div>` : '';
  return `<article class="board ${s.side}${s.me ? ' me' : ''}${s.ally ? ' ally' : ''}">
  ${s.me ? '<span class="tag">вы · капитан</span>' : ''}${s.ally ? '<span class="tag ally">союзник · передать карту</span>' : ''}
  <header class="bh">
    <span class="emb ${key}" style="width:30px;height:30px">${s.code}</span>
    <div class="bn"><div class="name">${s.nick}</div><div class="sub"><span class="ribbon ${s.side}">${SIDE[s.side]}</span><span class="handc" title="карт в руке">${s.hand}</span></div></div>
    <span class="more" aria-label="открыть планшет">⋯</span>
  </header>
  <div class="track hull">${ico('hull')}${cells(s.t.hull[0], s.t.hull[1], s.t.hull[1])}<span class="val">${s.t.hull[0]}</span></div>
  <div class="small3">${small}</div>${souls}
  <div class="feat">${s.feats.join(' · ')}</div>
  <div class="lgrow"><span class="legend-slot" style="width:26px;height:26px"><img src="icons/legend.svg" alt=""></span>Легенда <i>· раз за игру</i></div>
  ${acts}
</article>`;
}

const phoneStyle = `
body.phone{background:var(--paper)}
.app{height:100vh;height:100dvh;max-width:480px;margin:0 auto;display:flex;flex-direction:column;overflow:hidden;position:relative}
/* шапка: фаза раунда и ход команды — закреплены */
.hd{flex:none;position:relative;z-index:3;padding:5px 8px 6px;display:flex;flex-direction:column;gap:5px;
  background:var(--paper);border-bottom:1px solid var(--line);box-shadow:0 1px 0 var(--paper-hi),0 3px 6px -3px rgba(59,42,23,.25);contain:layout paint}
.top{display:flex;align-items:center;gap:4px;height:52px}
.round{flex:none;width:46px;height:48px;display:flex;flex-direction:column;align-items:center;justify-content:center}
.round .cap{font-size:11px;letter-spacing:.04em}
.round b{font:700 20px/1 var(--sc)}
.top .phase{flex:1;min-width:0;justify-content:center}
.top .coin{width:auto;min-width:56px;flex:0 1 auto}
.top .coin img{width:34px;height:34px}
.top .coin.done::after{left:auto;right:6px}
.top .arrow{height:34px;width:10px}
.gear{flex:none;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--line);background:var(--paper-hi)}
.gear svg{width:22px;height:22px}
.turn{padding:4px 6px 5px}
.turn .head{display:flex;align-items:center;justify-content:space-between;margin:0 1px 3px}
.turn .steps{grid-template-columns:repeat(4,auto);justify-content:space-between;gap:3px}
.turn .step{padding:2px 4px 2px 3px;gap:4px;border:1.5px solid transparent;border-radius:4px}
.turn .step .box{width:18px;height:18px}
.turn .step > div{display:flex;flex-direction:column;gap:1px;white-space:nowrap}
.turn .step b{font-size:13px}
.turn .now-line{display:flex;align-items:center;gap:6px;margin:4px 1px 0;font:500 italic 13px/1.2 var(--serif);color:var(--ink)}
.turn .now-line > span:first-child{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.turn .now-line b{font-style:normal}
/* середина: стол прокручивается пальцем */
.mid{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
.mid::after{content:"";position:absolute;left:0;right:0;bottom:0;height:16px;background:linear-gradient(rgba(246,236,212,0),var(--paper));pointer-events:none;z-index:2}
.scroll{flex:1;min-height:0;overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;
  padding:8px 8px 18px;display:flex;flex-direction:column;gap:7px;
  background:repeating-linear-gradient(90deg,transparent 0 63px,rgba(107,79,46,.07) 63px 64px),repeating-linear-gradient(0deg,transparent 0 63px,rgba(107,79,46,.07) 63px 64px),var(--paper)}
.hold-row{position:relative;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 4px;border-radius:5px}
.hold-row .lbl{display:flex;flex-direction:column;gap:2px;min-width:0}
.hold-row .lbl b{font:700 13px/1.05 var(--sc)}
.hold-row .lbl small{font:700 11px/1 var(--sans);color:var(--sepia);white-space:nowrap}
.boards{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px}
.board{position:relative;padding:6px;display:flex;flex-direction:column;gap:5px;background:var(--paper-hi);min-width:0;
  border:1px solid var(--line);border-radius:4px;box-shadow:inset 0 0 0 2px var(--paper-hi),inset 0 0 0 3px var(--line-soft);contain:layout style}
.board.me{border:2px solid var(--gold);padding:5px;box-shadow:inset 0 0 0 2px var(--paper-hi),inset 0 0 0 3px rgba(176,131,43,.45)}
.board .tag{position:absolute;right:6px;top:-8px;height:16px;padding:0 6px;border-radius:8px;background:var(--gold);color:#fff;font:700 11px/16px var(--sans);z-index:1;white-space:nowrap}
.board .tag.ally{background:var(--paper-hi);color:var(--sepia);border:1px solid var(--line);line-height:14px}
.bh{display:flex;align-items:center;gap:5px}
.bh .bn{flex:1;min-width:0}
.bh .name{font:700 15px/1.05 var(--sc);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bh .sub{display:flex;align-items:center;gap:4px;margin-top:3px}
.bh .more{flex:none;align-self:flex-start;width:22px;height:18px;border-radius:9px;border:1px solid var(--line-soft);display:grid;place-items:center;font:700 13px/1 var(--sans);color:var(--sepia);background:var(--paper)}
.handc{flex:none;width:15px;height:19px;border:1px solid var(--sepia);border-radius:2px;display:grid;place-items:center;font:700 11px/1 var(--serif);
  background:repeating-linear-gradient(45deg,var(--paper-lo) 0 2px,var(--paper-hi) 2px 4px)}
.board .track .ico{width:24px;height:24px}
.small3{display:flex;justify-content:space-between;gap:2px}
.small3 .track{gap:2px}.small3 .cells{flex:none}.small3 .cell{flex:none;width:8px}
.board .cell.start::after{width:9px;height:9px}
.feat{font:700 11px/1.2 var(--sans);color:var(--sepia)}
.acts{display:flex;gap:5px;margin-top:1px}.acts .btn{flex:1 1 0;padding:0 4px;font-size:13.5px;min-width:0}
/* схема боя */
.scheme{padding:7px 7px 8px;background:#f9f1dd;display:flex;flex-direction:column;gap:7px}
.sch-head{display:flex;align-items:baseline;gap:8px;padding:0 2px}
.sch-head b{font:700 15px/1 var(--sc)}
.sch-head i{flex:1;font:500 italic 12px/1 var(--serif);color:var(--sepia)}
.sch-head .help{align-self:center}
.scheme .field{--tw:62px;grid-template-columns:78px minmax(0,1fr) 78px;padding:0}
.scheme .field .tok .tn{letter-spacing:-.01em}
.scheme .field .tok.moved .tn{margin-top:4px}
.scheme .sdeck{width:34px;height:48px}
.scheme .scard{width:46px;height:64px}
.scheme .searow{padding:4px 5px;border:1px solid var(--line-soft);border-radius:4px;background:var(--paper-hi)}
.scheme .rgrow{padding:0 2px}
.swaparc{grid-column:1 / 4;grid-row:4;justify-self:stretch;height:18px;position:relative;margin:9px 34px 0}
.swaparc i{position:absolute;inset:0 0 2px;border:2px solid var(--gold);border-top:0;border-radius:0 0 50% 50% / 0 0 100% 100%}
.swaparc::before,.swaparc::after{content:"";position:absolute;top:-6px;width:0;height:0;border:6px solid transparent;border-bottom:8px solid var(--gold);border-top:0}
.swaparc::before{left:-6px}.swaparc::after{right:-6px}
/* низ: рука и кнопки — закреплены */
.ft{flex:none;position:relative;z-index:3;padding:4px 8px 6px;background:var(--paper);border-top:1px solid var(--line);box-shadow:0 -3px 6px -3px rgba(59,42,23,.25);contain:layout paint}
.handbox .head{display:flex;justify-content:space-between;align-items:baseline;gap:6px;padding:0 2px 3px}
.handbox .head b{font:700 14px/1 var(--sc);white-space:nowrap}
.handbox .head small{font:500 11px/1 var(--sans);color:var(--sepia);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;padding-top:5px}
.bar .btn{height:44px;font-size:15px}
.bar .btn.main{font-size:15px;letter-spacing:.04em}
/* маленький телефон 375×548: шапка в одну строку шагов, рука ниже */
@media (max-height:640px){
  .turn .head,.turn .now-line{display:none}
  .top{height:48px}
  .hcard{--hpic:44px}
  .hcard .nm{height:30px;font-size:12px}
  .bar .btn{height:40px}
  .bar .btn::after{inset:-2px 0}
}
`;

const STEPS = {
  act: [['done', 'Порох', '+2 в Трюм'], ['done', 'Добор', 'до 5 карт'], ['now', 'Действия', 'карт 0 из 3'], ['', 'Конец', '«Ход окончен»']],
  powder: [['now', 'Порох', '+3 в Трюм'], ['', 'Добор', 'до 5 карт'], ['', 'Действия', 'карты, Залп'], ['', 'Конец', '«Ход окончен»']],
  sea: [['wait', 'Порох', '+3 в Трюм'], ['wait', 'Добор', 'до 5 карт'], ['wait', 'Действия', 'карты, Залп'], ['wait', 'Конец', '«Ход окончен»']],
};
const PHASE = {
  act: ['done', 'now', ''], powder: ['done', 'now', ''], sea: ['now', '', ''],
};

function hcard(c, i, sel) {
  const t = TYPEKEY(c);
  const price = c.cost ? `<img class="pr" src="${A}/icons/coin-${c.cost}.webp" alt="цена ${c.cost}">` : `<span class="pr0" title="бесплатно">0</span>`;
  return `<div class="hcard${sel === i ? ' sel' : ''}"><img class="pic" src="${A}/cards/scene-${c.slug}.webp" alt=""><img class="med" src="${A}/icons/medal-${t}.webp" alt="${c.type}">${price}<div class="band t-${t}">${c.type}</div><div class="nm">${c.name}</div></div>`;
}
const FANC = { order: ['rgba(72,44,118,.96)', 'rgba(46,26,84,.9)'], reaction: ['rgba(30,72,118,.96)', 'rgba(18,46,82,.9)'], charge: ['rgba(140,66,24,.96)', 'rgba(96,42,14,.9)'], repair: ['rgba(48,92,40,.96)', 'rgba(30,62,26,.9)'] };
function fcard(c, i, lift) {
  const t = TYPEKEY(c);
  const rot = [-5, -2.5, 0, 2.5, 5][i], dy = [8, 2, 0, 2, 8][i];
  const price = c.cost ? `<img class="pr" src="${A}/icons/coin-${c.cost}.webp" alt="цена ${c.cost}">` : `<span class="pr0">0</span>`;
  // a lifted card is shown whole: the cards to its right close up so that only their spines (34 px) stay visible
  const F = '(100% - 110px)';
  let left = `calc(${i} * ${F} / 4)`;
  if (lift != null && i > lift) left = `calc(${lift} * ${F} / 4 + 110px + ${i - lift - 1} * ((100% - 220px - ${lift} * ${F} / 4) / ${3 - lift}))`;
  return `<div class="fcard${lift === i ? ' lift' : ''}" style="left:${left};--i:${i};--fc1:${FANC[t][0]};--fc2:${FANC[t][1]};transform:translateY(${dy}px) rotate(${rot}deg);z-index:${i + 1}"><img class="art" src="${A}/cards/scene-${c.slug}.webp" alt=""><div class="spine"><img class="med" src="${A}/icons/medal-${t}.webp" alt="${c.type}">${price}<div class="nm">${c.name}</div></div></div>`;
}

function phoneApp(o = {}) {
  const st = o.state || 'act';
  const swap = st === 'swap';
  const stepsKey = STEPS[st] ? st : 'act';
  const ph = PHASE[st] || PHASE.act;
  const round = st === 'powder' || st === 'sea' ? 2 : 1;
  const nowLine = {
    act: '<b>«Жемчужина»:</b> карта, Залп или свободное действие',
    swap: '<b>Перестроение:</b> «Жемчужина» ⇄ «Месть», бесплатно',
    powder: '<b>Начало хода:</b> Порох +3 в Трюм, затем жгут Пожары',
    sea: '<b>Начало раунда 2:</b> сначала откройте карту моря',
  }[st];
  const hand = o.hand === 'b'
    ? `<div class="fan">${HAND.map((c, i) => fcard(c, i, 1)).join('')}</div>`
    : `<div class="hrow"><div class="row">${HAND.map((c, i) => hcard(c, i, o.sel)).join('')}</div></div>`;
  const holdP = st === 'powder' ? 5 : 2;
  const seaO = st === 'sea' ? { deckN: 15, empty: true, txt: `<span class="cap">Карта моря · раунд 2</span><b>Тортуга</b><span class="big">Порох на карты</span><small>сразу · «Туман» — в сброс</small>` }
    : st === 'powder' ? { deckN: 15, txt: '' } : {};
  let seaHtml = seaRow(seaO);
  if (st === 'powder') seaHtml = seaHtml.replace(`scene-tuman.webp" alt=""><div class="nm">Туман</div>`, `scene-tortuga.webp" alt=""><div class="nm">Тортуга</div>`)
    .replace('<div class="stxt"></div>', `<div class="stxt"><span class="cap">Карта моря · сразу</span><b>Тортуга</b><span class="big">Порох на карты</span><small>сыграна в начале раунда</small></div>`);
  return `<div class="app${o.cls ? ' ' + o.cls : ''}">
<header class="hd">
  <div class="top">
    <div class="round frame"><span class="cap">Раунд</span><b>${round}</b></div>
    <div class="phase" aria-label="Фаза раунда">
      <div class="coin ${ph[0]}"><img src="${P('phaseSea')}" alt=""><span>Карта моря</span></div><i class="arrow"></i>
      <div class="coin ${ph[1]}"><img src="${P('phasePirates')}" alt=""><span>Пираты</span></div><i class="arrow"></i>
      <div class="coin ${ph[2]}"><img src="${P('phaseCompany')}" alt=""><span>Компания</span></div>
    </div>
    <button class="gear" aria-label="Настройки">${gearSvg}</button>
  </div>
  <section class="turn frame">
    <ol class="steps" aria-label="Ход Пиратов — по порядку">${STEPS[stepsKey].map(([c, b, s], i) => `<li class="step ${c}"><span class="box">${i + 1}</span><div><b>${b}</b><small>${s}</small></div></li>`).join('')}</ol>
    <div class="now-line"><span>${nowLine}</span><span class="help">?</span></div>
  </section>
</header>
<div class="mid"><div class="scroll">
  <div class="hold-row"><div class="lbl"><b>Трюм Компании</b><small>общий · 4/8</small></div><span class="slots">${slotsN(4)}</span></div>
  <div class="boards">${phoneBoard('endeavour')}${phoneBoard('dutch')}</div>
  <section class="scheme frame corners">
    <div class="sch-head"><b>Схема боя</b><i>жетоны — места кораблей</i><span class="help">?</span></div>
    ${seaHtml}
    ${field({ swap, fog: st !== 'sea' && st !== 'powder' })}
    ${regroup({ swap })}
  </section>
  <p class="key"><span class="st">★</span> — старт шкалы · тёмные клетки — сколько сейчас · <b>касание планшета</b> — открыть целиком</p>
  <div class="boards">${phoneBoard('pearl')}${phoneBoard('revenge')}</div>
  <div class="hold-row pir${st === 'powder' ? ' glow' : ''}"><div class="lbl"><b>Трюм Пиратов</b><small>общий · ${holdP}/8</small></div><span class="slots">${slotsN(holdP, st === 'powder' ? 3 : 0)}</span></div>
  ${o.inScroll || ''}
</div></div>
<footer class="ft">
  <section class="handbox">
    <div class="head"><b>Рука «Жемчужины» · 5</b><small>колода 19 · сброс 0 · сыграно 0 из 3</small></div>
    ${hand}
  </section>
  <nav class="bar"><button class="btn">Журнал</button><button class="btn">Правила</button><button class="btn main">Ход окончен</button></nav>
</footer>
${o.overlay || ''}
</div>`;
}

const scrollTo = (sel, off = 8) => `<script>(function(){var s=document.querySelector('.scroll'),t=document.querySelector('${sel}');s.scrollTop=t.offsetTop-s.offsetTop-${off};})();</script>`;
const scrollEnd = `<script>(function(){var s=document.querySelector('.scroll');s.scrollTop=s.scrollHeight;})();</script>`;

fs.writeFileSync(`${OUT}/phone.html`, page('Стол — телефон (C)', 'phone', phoneStyle, phoneApp()));

/* --- Перестроение сделано --- */
const swapStyle = phoneStyle + `.scheme .rgrow .why{font-size:12px}`;
fs.writeFileSync(`${OUT}/phone-swap.html`, page('Перестроение — телефон (C)', 'phone', swapStyle, phoneApp({ state: 'swap' }) + scrollTo('.scheme', 4)));

/* --- Две руки на 390×844 --- */
fs.writeFileSync(`${OUT}/phone-hand-a.html`, page('Рука А: ряд карт — телефон (C)', 'phone', phoneStyle, phoneApp({ hand: 'a', sel: 1 })));
const handBStyle = phoneStyle + `
.ft .handbox .head{padding-bottom:2px}
.fan{--fh:200px}
.fan .hint{position:absolute;left:0;top:0;font:500 11px/1 var(--sans);color:var(--sepia)}
`;
fs.writeFileSync(`${OUT}/phone-hand-b.html`, page('Рука Б: веер — телефон (C)', 'phone', handBStyle, phoneApp({ hand: 'b' })));

/* --- Начало хода: Порох +3 в Трюм --- */
const powderStyle = phoneStyle + `
.hold-row.pir{background:#fff6dc;border:1.5px solid var(--gold);margin-top:76px}
.pwfx{position:absolute;right:0;top:-73px;height:90px;pointer-events:none;z-index:6}
.ptok{position:absolute;display:block;border-radius:50%;border:1.5px solid var(--sepia);background:var(--tone) url(icons/powder.svg) center/84% no-repeat}
.pstack{position:absolute;width:28px;height:28px}
.pstack .ptok{width:26px;height:26px}
.pstack .ptok:nth-child(1){left:4px;top:-6px}.pstack .ptok:nth-child(2){left:2px;top:-3px}.pstack .ptok:nth-child(3){left:0;top:0}
.pstack b{position:absolute;left:24px;top:12px;padding:0 4px;border-radius:7px;background:var(--gold);color:#fff;font:700 12px/16px var(--sans)}
.callout{white-space:normal}
.turn .step.now{box-shadow:0 0 0 3px rgba(226,191,110,.55)}
.turn .step:not(.now):not(.done) b{color:var(--sepia)}
.pw-fx{position:absolute;left:0;right:0;bottom:0;height:0;pointer-events:none}
`;
// flight: 3 powder coins from the callout into nests 3–5 (static trail of ghosts, the real clip animates transform/opacity only)
function powderFxOld() {
  // positions relative to the hold row: slots start at the right; coordinates use the row's right edge
  const nests = [5, 4, 3]; // slot index (1-based) the coin lands in
  let g = '';
  nests.forEach((n, k) => {
    const x = `calc(100% - ${4 + (8 - n) * 30 + 27}px)`; // left of nest n
    for (let j = 0; j < 3; j++) {
      const op = [0.18, 0.35, 0.6][j];
      g += `<img class="ghost" src="${A}/icons/coin.webp" alt="" style="width:26px;height:27px;left:calc(${x} - ${(2 - j) * 9 + 6 + k * 4}px);top:${-50 + j * 13}px;opacity:${op}">`;
    }
  });
  return g;
}
function powderFx() {
  // local box: 200×90 anchored to the hold row's right edge, 70 px above it
  const W = 200, sy = 86, src = [168, 20];
  const nest = (n) => W - (4 + (8 - n) * 30 + 13.5); // centre x of nest n
  const tokenAt = (x, y, op, sz = 25) => `<i class="ptok" style="left:${(x - sz / 2).toFixed(1)}px;top:${(y - sz / 2).toFixed(1)}px;width:${sz}px;height:${sz}px;opacity:${op}"></i>`;
  let paths = '', g = '';
  [5, 4, 3].forEach((n, k) => {
    const ex = nest(n), ey = sy, cx = (src[0] + ex) / 2 + 10 - k * 6, cy = -6 - k * 4;
    paths += `<path d="M${src[0]} ${src[1]} Q ${cx} ${cy} ${ex} ${ey - 16}"/>`;
    const q = (t) => [(1 - t) * (1 - t) * src[0] + 2 * (1 - t) * t * cx + t * t * ex, (1 - t) * (1 - t) * src[1] + 2 * (1 - t) * t * cy + t * t * (ey - 16)];
    [[0.3, 0.2], [0.58, 0.38], [0.86, 0.7]].forEach(([t, op]) => { const [x, y] = q(t); g += tokenAt(x, y, op); });
  });
  const stack = `<span class="pstack" style="left:${src[0] - 14}px;top:${src[1] - 14}px"><i class="ptok"></i><i class="ptok"></i><i class="ptok"></i><b>+3</b></span>`;
  return `<div class="pwfx" style="width:${W}px"><svg class="flightpath" viewBox="0 0 ${W} 90" style="left:0;top:0;width:${W}px;height:90px">${paths}</svg>${g}${stack}</div>`;
}
const powderCallout = `<div class="callout" style="left:2px;top:-70px"><img src="${P('powder')}" alt="" style="width:32px;height:32px"><span>Порох +3<br>в Трюм команды<small>ход начинается здесь,<br>потом жгут Пожары</small></span></div>`;
const powderPage = phoneApp({ state: 'powder' }).replace('<div class="hold-row pir glow">', `<div class="hold-row pir glow">${powderCallout}${powderFx()}`);
fs.writeFileSync(`${OUT}/phone-powder.html`, page('Начало хода: Порох — телефон (C)', 'phone', powderStyle, powderPage + scrollEnd));

/* --- Начало раунда: карта моря из колоды на место --- */
const seaStyle = phoneStyle + `
.turn .step.wait{opacity:.5}
.top .coin.now img{box-shadow:0 0 0 2px var(--paper),0 0 0 4px var(--gold),0 0 12px 4px rgba(226,191,110,.8)}
.top .coin.now span{color:var(--t-sea)}
.scheme .searow{position:relative;border:1.5px solid var(--gold);background:#fff6dc;box-shadow:0 0 0 3px rgba(226,191,110,.45)}
.scard.slotonly{border-color:var(--gold)}
.scheme .searow.seafx{padding-top:84px;align-items:flex-end}
.flip{position:absolute;z-index:8;width:52px;height:73px;border-radius:5px;background:var(--t-sea);padding:3px;transform:perspective(300px) rotateY(-32deg) rotate(-4deg)}
.flip img{width:100%;height:100%;object-fit:cover;border-radius:3px}
.flip .nm{position:absolute;left:5px;right:5px;bottom:5px;border-radius:3px;background:rgba(20,74,72,.92);border:1px solid #7cc3bf;font:700 11px/15px var(--sc);color:#fbe7b0;text-align:center}
.flipback{position:absolute;z-index:7;width:34px;height:48px;border-radius:4px;overflow:hidden;border:1px solid var(--sepia)}
.flipback img{width:100%;height:100%;object-fit:cover}
`;
const seaFx = `<svg class="flightpath" viewBox="0 0 120 80" style="left:6px;top:4px;width:120px;height:80px"><path d="M22 74 C 22 30, 50 8, 74 36"/><path d="M70 30l5 7 2-8" style="stroke-dasharray:none"/><path d="M78 78 v-1"/></svg>
<div class="flipback" style="left:8px;top:40px;opacity:.22;transform:rotate(-8deg)"><img src="${A}/cards/back-sea.webp" alt=""></div>
<div class="flipback" style="left:26px;top:14px;opacity:.42;transform:perspective(300px) rotateY(-62deg) rotate(-6deg)"><img src="${A}/cards/back-sea.webp" alt=""></div>
<div class="flip" style="left:58px;top:4px"><img src="${A}/cards/scene-tortuga.webp" alt=""><div class="nm">Тортуга</div></div>
<div class="callout" style="right:6px;top:8px"><img src="${P('seaCard')}" alt="" style="width:32px;height:32px"><span>Сначала — карта моря<small>из колоды переворачивается<br>на своё место</small></span></div>`;
const seaPage = phoneApp({ state: 'sea' }).replace('<div class="searow">', `<div class="searow seafx">${seaFx}`);
fs.writeFileSync(`${OUT}/phone-sea.html`, page('Начало раунда: карта моря — телефон (C)', 'phone', seaStyle, seaPage + scrollTo('.scheme', 4)));

/* --- Планшет раскрыт целиком касанием --- */
const sheetStyle = phoneStyle + `
.dim{position:absolute;inset:0;background:rgba(38,26,12,.62);z-index:10}
.sheet{position:absolute;left:0;right:0;bottom:0;z-index:11;max-height:calc(100% - 64px);overflow-y:auto;overscroll-behavior:contain;
  background:var(--paper);border-radius:14px 14px 0 0;border-top:1px solid var(--line);padding:6px 10px 12px;contain:layout paint}
.grab{width:44px;height:5px;border-radius:3px;background:var(--line);margin:0 auto 6px}
.sh-top{display:flex;align-items:flex-start;gap:8px}
.sh-top .pemb{width:58px;height:58px;flex:none}
.sh-top .nm{flex:1;min-width:0}
.sh-top h2{margin:0;font:700 19px/1.05 var(--sc)}
.sh-top .who{display:flex;align-items:center;gap:6px;margin-top:4px;font:500 italic 13px/1.1 var(--serif);color:var(--sepia)}
.sh-top .motto{margin-top:4px;font:500 italic 12px/1.2 var(--serif);color:var(--sepia)}
.sh-top .x{flex:none;width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:var(--paper-hi);display:grid;place-items:center;font:700 20px/1 var(--sans);color:var(--sepia)}
.sh-tag{display:inline-block;margin:6px 0 0;height:18px;padding:0 8px;border-radius:9px;background:var(--gold);color:#fff;font:700 11px/18px var(--sans)}
.tr2{display:grid;grid-template-columns:34px minmax(0,1fr);gap:8px 8px;align-items:center;padding:6px 0 7px;border-bottom:1px solid var(--line-soft)}
.tr2 .row2{grid-column:2;display:flex;align-items:center;gap:8px}
.tr2:not(.long) .nums{flex:none}.tr2:not(.long) .nums span{width:30px;flex:none}
.tr2.long .row2{flex-direction:column;align-items:stretch;gap:4px}
.tr2 .pico{grid-row:1 / 3}
.tr2 .lb{display:flex;align-items:baseline;gap:6px}
.tr2 .lb b{font:700 15px/1 var(--sc)}
.tr2 .lb i{font:500 italic 12px/1.1 var(--serif);color:var(--sepia)}
.tr2 .lb .v{margin-left:auto;font:700 14px/1 var(--serif)}
.nums{display:flex;gap:3px;flex-wrap:nowrap}
.nums span{position:relative;flex:1 1 0;max-width:30px;min-width:0;height:26px;border:1.5px solid var(--line);border-radius:4px;background:var(--paper-hi);
  display:grid;place-items:center;font:700 12px/1 var(--sans);color:var(--sepia)}
.nums span.st{border:2px solid var(--ink)}
.nums span.st::after{content:"★";position:absolute;right:-4px;top:-8px;font:700 12px/1 var(--sans);color:var(--gold);text-shadow:0 0 2px var(--paper),0 0 2px var(--paper)}
.nums span.mk{background:#3b2a17;color:#f6e2a8;border-color:#3b2a17}
.nums span.zero{border-style:dashed}
.tr2 .note{min-width:0;font:500 11px/1.2 var(--sans);color:var(--sepia)}
.fires{display:flex;gap:5px}
.pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 12px;padding:7px 0 8px;border-bottom:1px solid var(--line-soft)}
.half{display:grid;grid-template-columns:32px minmax(0,1fr);gap:7px 7px;align-content:start}
.half .lb{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:4px;row-gap:2px}
.half .lb b{font:700 15px/1 var(--sc)}
.half .lb .v{margin-left:auto;font:700 14px/1 var(--serif)}
.half .lb i{flex-basis:100%;font:500 italic 12px/1.1 var(--serif);color:var(--sepia)}
.half .nums,.half .fires{grid-column:1 / 3;padding-top:3px}
.half .nums span{width:30px;flex:none}
.half .note{grid-column:1 / 3;font:500 11px/1.2 var(--sans);color:var(--sepia);margin-top:-3px}
.fires span{width:34px;height:34px;border-radius:50%;border:1.5px dashed var(--line);display:grid;place-items:center;background:var(--paper-hi)}
.fires img{width:26px;height:26px;opacity:.28}
.lgbox{display:flex;gap:10px;align-items:center;margin-top:8px;padding:8px;border:1.5px dashed var(--gold);border-radius:6px;background:#fff6dc}
.lgbox .legend-slot{width:48px;height:48px}
.lgbox .legend-slot img{width:34px;height:34px}
.lgbox .t{flex:1;min-width:0;font:500 13px/1.25 var(--serif)}
.lgbox .t .cap{display:block;color:#7a5a12;margin-bottom:2px}
.lgbox .t b{font:700 15px/1.1 var(--sc)}
.abil{margin-top:8px;padding:6px 9px 8px;background:var(--paper-hi);border:1px solid var(--line);border-radius:4px;
  background-image:repeating-linear-gradient(180deg,transparent 0 21px,rgba(107,79,46,.13) 21px 22px)}
.abil h3{margin:6px 0 2px;font:700 15px/1.1 var(--sc);color:var(--red)}
.abil h3:first-child{margin-top:0}
.abil p{margin:0;font:500 13px/1.32 var(--serif)}
.abil p b{font-weight:700}
.sh-acts{display:flex;gap:8px;align-items:center;margin-top:8px}
.sh-acts .btn{flex:1 1 0}
.plans{display:flex;align-items:center;gap:5px;font:700 12px/1.1 var(--sans);color:var(--sepia)}
.plans i{width:26px;height:36px;border:1.5px dashed var(--line);border-radius:3px}
`;
function halfTrack(k, label, hint, from, max, start, now, note = '') {
  let c = '';
  for (let v = from; v <= max; v++) c += `<span class="${[v === start ? 'st' : '', v === now ? 'mk' : '', v === 0 ? 'zero' : ''].filter(Boolean).join(' ')}">${v}</span>`;
  return `<div class="half">${pico(k, 32)}<div class="lb"><b>${label}</b><span class="v">${now}/${start}</span><i>${hint}</i></div><div class="nums">${c}</div>${note ? `<div class="note">${note}</div>` : ''}</div>`;
}
function bigTrack(k, label, hint, from, max, start, now, note = '') {
  let c = '';
  for (let v = from; v <= max; v++) c += `<span class="${[v === start ? 'st' : '', v === now ? 'mk' : '', v === 0 ? 'zero' : ''].filter(Boolean).join(' ')}">${v}</span>`;
  return `<div class="tr2${max - from > 5 ? ' long' : ''}">${pico(k, 32)}<div class="lb"><b>${label}</b><i>${hint}</i><span class="v">${now}/${start}</span></div><div class="row2"><div class="nums">${c}</div>${note ? `<div class="note">${note}</div>` : ''}</div></div>`;
}
const pearl = data.ships.find((s) => s.code === 'Ж');
const legJ = data.legends['Ж'];
const sheet = `<div class="dim"></div>
<section class="sheet" aria-label="Планшет «Чёрной жемчужины»">
  <div class="grab"></div>
  <div class="sh-top">
    <img class="pemb" src="${A}/svg/emblem-pearl.svg" alt="">
    <div class="nm"><h2>${pearl.name}</h2><div class="who"><span class="ribbon pirates">Пираты</span>${pearl.captain}</div><div class="motto">${pearl.motto}</div></div>
    <button class="x" aria-label="Закрыть">×</button>
  </div>
  <span class="sh-tag">вы · капитан на борту · ваш ход</span>
  <div class="pair">${halfTrack('sails', 'Паруса', 'Реакций за ход противника', 0, 3, 3, 3, '0 — нет Перестроения')}${halfTrack('crew', 'Команда', TRHINT.crew, 1, 3, 3, 3, 'не ниже 1')}</div>
  <div class="pair">${halfTrack('guns', 'Пушки', TRHINT.guns, 0, 2, 2, 2, '0 — Залп невозможен')}<div class="half">${pico('fire', 32)}<div class="lb"><b>Пожары</b><span class="v">0</span><i>не больше 3</i></div><div class="fires"><span><img src="${P('fire')}" alt=""></span><span><img src="${P('fire')}" alt=""></span><span><img src="${P('fire')}" alt=""></span></div></div></div>
  ${bigTrack('hull', 'Корпус', 'прочность', 0, 9, 9, 9, '★ — старт шкалы, выше не восстанавливать · 0 — тонет')}
  <div class="lgbox"><span class="legend-slot"><img src="${P('legend')}" alt=""></span><div class="t"><span class="cap">Легенда · раз за игру · ещё в игре</span><b>«${legJ.name}»</b> — ${legJ.type.toLowerCase()}, ${legJ.cost} Пороха. ${legJ.text}</div></div>
  <div class="abil"><span class="cap">Особенности корабля</span>${pearl.abilities.map((a) => `<h3>${a.name}</h3><p>${a.text}</p>`).join('')}</div>
  <div class="sh-acts"><button class="btn">Залп<span class="cost">1${powder}</span></button><div class="plans">Планы<i></i><i></i>0 из 2</div></div>
</section>`;
fs.writeFileSync(`${OUT}/phone-board.html`, page('Планшет раскрыт — телефон (C)', 'phone', sheetStyle, phoneApp({ overlay: sheet })));

/* ======================= CARD FACE ======================= */
function face(c, cls = '') {
  const t = TYPE[c.type];
  return `<div class="face ${cls}" style="--glass-1:var(--g-${t}-1);--glass-2:var(--g-${t}-2);--glass-edge:var(--g-${t}-e)">
  <div class="art"><img src="${A}/cards/scene-${c.slug}.webp" alt=""></div>
  <img class="medal" src="${A}/icons/medal-${t}.webp" alt="${c.type}">
  ${c.cost ? `<span class="price">${c.cost}${powder}</span>` : ''}
  <div class="glass">
    <div class="title">${c.name}</div><div class="rule"></div>
    <span class="tband"><b>${c.type}</b>· ${WHEN[c.type]}</span>
    <div class="big">${c.big[0].toUpperCase() + c.big.slice(1)}</div>
    <div class="txt">${c.text}</div>
    <div class="fl">${c.flavor}</div>
  </div>
  <div class="owner">ЧЁРНАЯ ЖЕМЧУЖИНА</div>
</div>`;
}
const glassVars = `
:root{--g-order-1:rgba(72,44,118,.93);--g-order-2:rgba(46,26,84,.95);--g-order-e:#9d83cf;
--g-reaction-1:rgba(30,72,118,.93);--g-reaction-2:rgba(18,46,82,.95);--g-reaction-e:#7fa6d4;
--g-charge-1:rgba(140,66,24,.93);--g-charge-2:rgba(96,42,14,.95);--g-charge-e:#e09a62;
--g-repair-1:rgba(48,92,40,.93);--g-repair-2:rgba(30,62,26,.95);--g-repair-e:#93c07a}
.face .price{position:absolute;right:18px;top:20px;display:flex;align-items:center;gap:2px;height:34px;padding:0 6px 0 10px;border-radius:17px;background:#fbf0d6;color:var(--ink);font:700 20px/1 var(--serif)}
.face .price img{width:26px;height:26px}
`;

const cardStyle = phoneStyle + glassVars + `
.dim{position:absolute;inset:0;background:rgba(38,26,12,.86);z-index:10}
.lift{position:absolute;inset:0;z-index:11;display:flex;flex-direction:column;align-items:center;padding:18px 12px 0}
.lift .face{width:min(322px,82vw)}
.why{width:100%;margin-top:10px;padding:7px 10px;font:500 13px/1.25 var(--serif)}
.why b{font-weight:700}
.why .row{display:flex;gap:6px;align-items:center}
.lift .acts2{width:100%;display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:8px}
.lift .acts2 .btn{height:44px;font-size:14px;flex-direction:column;gap:2px;line-height:1}
.lift .acts2 .btn small{font:700 11px/1 var(--sans);color:var(--sepia)}
.lift .play{width:100%;height:48px;margin-top:8px;font-size:18px}
`;
const ob = HAND[1];
fs.writeFileSync(`${OUT}/phone-card.html`, page('Карта поднята — телефон (C)', 'phone', cardStyle, phoneApp({ sel: 1, overlay: `
<div class="dim"></div>
<div class="lift">
  ${face(ob)}
  <div class="why frame"><div class="row"><img class="ico" src="icons/powder.svg" alt=""><span><b>Приказ — в свой ход.</b> Цена 0 Пороха. Сыграно 0 из 3 (лимит = Команда «Жемчужины»). В Трюме Компании 4 Пороха — есть что забрать.</span></div></div>
  <button class="btn main play">Разыграть</button>
  <div class="acts2">
    <button class="btn">Продать<small>+1 Порох</small></button>
    <button class="btn">Передать<small>«Мести»</small></button>
    <button class="btn">Отмена<small>закрыть</small></button>
  </div>
</div>` })));

/* ======================= PC ======================= */
function pcBoard(key) {
  const s = SHIPS[key];
  const big = (k, label, hint, cur, max, start) => `<div class="track big t-${k}">${ico(k)}<span class="tl"><b>${label}</b><small>${hint}</small></span>${cells(cur, max, start, true)}<span class="val">${cur}</span></div>`;
  const sm = (k) => `<div class="track sm">${ico(k)}<span class="st"><b>${TR[k]}</b>${cells(s.t[k][0], s.t[k][1], s.t[k][1], true)}</span></div>`;
  const souls = s.souls ? `<div class="track souls">${ico('souls')}<span class="st"><b>Души</b>${cells(s.souls[0], s.souls[1], s.souls[2], true)}</span><small>Кракен — 3</small></div>` : '';
  const acts = s.acts ? `<div class="acts">${s.acts.map(([n, c]) => `<button class="btn"${n === 'Меч' ? ' title="Меч Тритона"' : ''}>${n}<span class="cost">${c}${powder}</span></button>`).join('')}</div>` : '';
  return `<article class="board wide ${s.side}${s.me ? ' me' : ''}${s.ally ? ' ally' : ''}">
  ${s.me ? '<span class="tag">вы · капитан на борту</span>' : ''}${s.ally ? '<span class="tag ally">союзник · можно передать 1 карту</span>' : ''}
  <header class="bh">
    <span class="emb ${key}" style="width:36px;height:36px;font-size:16px">${s.code}</span>
    <div class="bn"><div class="name">${s.name}</div><div class="sub"><span class="ribbon ${s.side}">${SIDE[s.side]}</span><i>${s.captain}</i><span class="handc" title="карт в руке">${s.hand}</span></div></div>
    <div class="lg" title="Легенда «${s.legend}»"><span class="legend-slot" style="width:32px;height:32px"><img src="icons/legend.svg" alt=""></span><small>Легенда<i>раз за игру</i></small></div>
  </header>
  ${big('hull', 'Корпус', 'прочность', s.t.hull[0], s.t.hull[1], s.t.hull[1])}
  <div class="feat${s.acts || s.souls ? '' : ' span'}" title="Особенности корабля"><span>${s.feats.join(' · ')}</span><span class="help">?</span></div>
  <div class="small3">${sm('sails')}${sm('guns')}${sm('crew')}</div>
  <div class="ba">${souls}${acts}</div>
</article>`;
}

function compactFace(c, i) {
  const t = TYPE[c.type];
  return `<div class="cface${i === 1 ? ' sel' : ''}" style="--glass-1:var(--g-${t}-1);--glass-2:var(--g-${t}-2);--glass-edge:var(--g-${t}-e)">
  <img class="art" src="${A}/cards/scene-${c.slug}.webp" alt="">
  <img class="cmed" src="${A}/icons/medal-${t}.webp" alt="${c.type}">
  ${c.cost ? `<img class="ccoin" src="${A}/icons/coin-${c.cost}.webp" alt="цена ${c.cost}">` : '<span class="ccost">0</span>'}
  <div class="glass"><div class="title">${c.name}</div><span class="tband"><b>${c.type}</b></span><div class="big">${c.big}</div><div class="txt">${c.text}</div></div>
</div>`;
}

const pcStyle = glassVars + `
html,body{height:100%}
body.pc{height:100vh;min-height:640px;overflow:hidden;padding:8px;display:grid;grid-template-columns:minmax(0,1fr) 270px;
  grid-template-rows:50px minmax(0,1fr) auto;gap:8px 10px}
/* верхняя полоса: фаза раунда + ход команды */
.topbar{grid-column:1 / 3;display:flex;align-items:center;gap:10px;padding:0 10px 0 8px}
.brand{display:flex;flex-direction:column;gap:3px;padding-right:12px;border-right:1px solid var(--line-soft)}
.brand b{font:700 17px/1 var(--sc);white-space:nowrap}.brand span{font:500 italic 13px/1 var(--serif);color:var(--sepia)}
.tb-phase{display:flex;align-items:center;gap:6px;padding-right:12px;border-right:1px solid var(--line-soft)}
.tb-phase > .cap{width:46px;line-height:1.15}
.tb-phase .coin{flex-direction:row;width:auto;gap:5px}
.tb-phase .coin img{width:34px;height:34px}
.tb-phase .coin span{text-align:left;font-size:12px;line-height:1.1}
.tb-phase .coin.done::after{left:22px;top:-3px}
.tb-phase .arrow{height:34px}
.tb-turn{flex:1;min-width:0;display:flex;align-items:center;gap:8px}
.tb-turn > .cap{width:86px;line-height:1.15}
.tb-turn .steps{display:flex;gap:6px;flex:1;min-width:0}
.tb-turn .step{padding:4px 7px 4px 4px;border:1.5px solid transparent;border-radius:4px;white-space:nowrap}
.tb-turn .step div{display:flex;flex-direction:column;gap:2px}
.tb-turn .step small{font-size:11.5px}
.tb-btns{display:flex;gap:6px}.tb-btns .btn{width:98px}
/* поле: планшеты Компании — Схема боя — планшеты Пиратов */
.field-pc{grid-column:1;grid-row:2;min-height:0;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:11px}
.brow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}
.board{position:relative;background:var(--paper-hi);border:1px solid var(--line);border-radius:4px;
  box-shadow:inset 0 0 0 3px var(--paper-hi),inset 0 0 0 4px var(--line-soft);contain:layout style}
.board.wide{display:grid;grid-template-columns:minmax(0,1fr) 196px;grid-template-rows:auto auto auto;align-items:center;gap:6px 12px;padding:6px 10px 7px}
.board.wide .bh{grid-column:1 / 3;padding-bottom:3px;border-bottom:1px solid var(--line-soft)}
.board.wide .bh .emb{width:32px!important;height:32px!important;font-size:15px!important}
.board.wide .feat{grid-column:2;grid-row:2;padding-left:10px;border-left:1px solid var(--line-soft);align-self:stretch;align-items:center;font-size:12px}
.board.wide .feat.span{grid-row:2 / 4}
.board.wide .feat > span:first-child{text-decoration:underline dotted var(--line);text-underline-offset:3px}
.board.wide .ba{grid-column:2;grid-row:3;padding-left:10px;border-left:1px solid var(--line-soft);align-self:stretch;display:flex;align-items:flex-end}
.board.wide .ba .acts{flex:1}
.board.me{border:2px solid var(--gold);padding:6px 9px 7px}
.board .tag{position:absolute;right:220px;top:-9px;height:17px;padding:0 8px;border-radius:9px;background:var(--gold);color:#fff;font:700 11.5px/17px var(--sans);z-index:1}
.board .tag.ally{background:var(--paper-hi);color:var(--sepia);border:1px solid var(--line);line-height:15px}
.bl{display:flex;flex-direction:column;gap:6px;min-width:0}
.br{display:flex;flex-direction:column;gap:6px;padding-left:10px;border-left:1px solid var(--line-soft);min-width:0}
.bh{display:flex;align-items:center;gap:7px}
.bh .bn{flex:1;min-width:0}
.bh .name{font:700 16.5px/1.05 var(--sc);white-space:nowrap}
.bh .sub{display:flex;align-items:center;gap:6px;margin-top:3px;font:500 italic 12.5px/1 var(--serif);color:var(--sepia);white-space:nowrap}
.handc{flex:none;width:16px;height:20px;border:1px solid var(--sepia);border-radius:2px;display:grid;place-items:center;font:700 12px/1 var(--serif);font-style:normal;color:var(--ink);
  background:repeating-linear-gradient(45deg,var(--paper-lo) 0 2px,var(--paper-hi) 2px 4px)}
.lg{display:flex;align-items:center;gap:6px}
.lg small{display:flex;flex-direction:column;gap:2px;font:700 12px/1.1 var(--sans);color:#7a5a12}.lg small i{font:500 italic 11.5px/1.1 var(--serif);color:var(--sepia)}
.board .track .ico{width:24px;height:24px}
.board .big{gap:6px}
.board .tl{display:flex;flex-direction:column;gap:1px;width:54px;flex:none}
.board .tl b{font:700 13.5px/1 var(--sc)}
.board .tl small{font:500 11px/1.05 var(--sans);color:var(--sepia)}
.board .cell{height:17px;min-width:13px}
.board .cell[data-n]::before{content:attr(data-n);position:absolute;inset:0;text-align:center;font:700 11px/15px var(--sans);color:var(--sepia)}
.board .cell.on::before{color:#f7e9c8}
.board .cell.start::after{inset:auto;right:-4px;top:-6px;width:10px;height:10px;margin:0;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M5 .4l1.35 3.05 3.3.3-2.5 2.2.75 3.25L5 7.5 2.1 9.2l.75-3.25-2.5-2.2 3.3-.3z' fill='%23b0832b' stroke='%23fbf5e6' stroke-width='.8'/%3E%3C/svg%3E")}
.board .big .val{width:20px;text-align:right}
.small3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
.board .sm,.board .souls{gap:5px;align-items:flex-end}
.board .st{display:flex;flex-direction:column;gap:3px}
.board .st b{font:700 12.5px/1 var(--sc)}
.board .sm .cells,.board .souls .cells{flex:none}.board .sm .cell,.board .souls .cell{width:17px;flex:none}
.board .souls small{font:500 11px/1 var(--sans);color:var(--sepia);margin-left:4px}
.feat{display:flex;align-items:flex-start;gap:6px;font:700 12.5px/1.2 var(--serif);color:var(--ink)}
.feat .cap{margin-right:2px}
.feat > span:first-child{flex:1}
.acts{display:flex;gap:6px}.acts .btn{flex:1 1 0;padding:0 6px;min-width:0}
/* Схема боя на неподвижной карте Карибов */
.band{position:relative;min-height:0;display:grid;grid-template-columns:254px minmax(0,1fr) 262px;gap:14px;align-items:stretch;padding:8px 12px;
  border:1px solid var(--line);border-radius:4px;contain:layout;
  background:linear-gradient(rgba(250,244,228,.6),rgba(250,244,228,.6)),url(${A}/art/map.webp) 50% 38% / cover no-repeat;
  box-shadow:inset 0 0 0 3px rgba(251,245,230,.7),inset 0 0 0 4px var(--line-soft)}
.band .title{position:absolute;left:14px;top:-9px;background:var(--paper);padding:0 8px;font:700 14px/18px var(--sc);letter-spacing:.06em;color:var(--sepia);z-index:2}
.band .title i{font:500 italic 12.5px/18px var(--serif);letter-spacing:0;margin-left:6px}
.holds{display:flex;flex-direction:column;justify-content:space-between;gap:8px}
.hold-row{display:flex;flex-direction:column;gap:3px;padding:5px 7px;border-radius:5px;background:rgba(251,245,230,.9);border:1px solid var(--line-soft)}
.hold-row .lbl{display:flex;align-items:baseline;gap:6px}
.hold-row .lbl b{font:700 14px/1 var(--sc)}
.hold-row .lbl small{font:700 11.5px/1 var(--sans);color:var(--sepia)}
.hold-row .lbl .n{margin-left:auto;font:700 14px/1 var(--serif)}
.band .key{padding:0 4px;font-size:11.5px}
.band .field{--tw:80px;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:auto minmax(26px,1fr) auto}
.band .field .c1 .tok{flex-direction:row-reverse;width:auto;gap:7px}
.band .field .c3 .tok{flex-direction:row;width:auto;gap:7px}
.band .field .tok .pl{width:var(--tw)}
.band .field .tok .tn{font-size:13px;width:74px}
.band .field .c1 .tok .tn{text-align:right}
.band .field .c1.opp{justify-self:end;width:var(--tw)}
.band .field .c3.opp{justify-self:start;width:var(--tw)}
.band .field .c1,.band .field .c3{justify-self:stretch}
.band .field .c1{display:flex;justify-content:flex-end}
.band .field .c3{display:flex;justify-content:flex-start}
.band .field .c1.opp,.band .field .c3.opp{display:grid}
.band .field .opp span{background:rgba(251,245,230,.95)}
.band .ribbon{height:18px;font-size:12px;padding:0 14px}
.band .dlab{font-size:11.5px}
.seacol{display:flex;flex-direction:column;justify-content:space-between;gap:8px}
.band .searow{padding:5px 6px;border-radius:5px;background:rgba(251,245,230,.9);border:1px solid var(--line-soft);gap:7px}
.band .sdeck{width:46px;height:64px}
.band .scard{width:64px;height:90px}
.band .rgrow{flex-direction:column;align-items:flex-start;gap:3px;padding:4px 7px;border-radius:5px;background:rgba(251,245,230,.9);border:1px solid var(--line-soft)}
.band .rgrow .btn{width:100%}
.band .rgrow .why{font-size:11.5px}
/* рука: печатные лица */
.handpc{grid-column:1;grid-row:3;display:grid;grid-template-columns:200px auto minmax(0,1fr);gap:12px;align-items:end}
.hinfo{display:flex;flex-direction:column;gap:5px;padding-bottom:2px}
.hinfo b{font:700 15px/1.1 var(--sc)}
.hinfo small{font:500 12.5px/1.3 var(--sans);color:var(--sepia)}
.hinfo .btn{align-self:stretch}
.handpc .row{display:flex;gap:8px}
.hside{align-self:end;font:500 12.5px/1.3 var(--serif);color:var(--sepia);padding-bottom:4px}
.hside b{color:var(--ink)}
.cface{position:relative;width:var(--cw,128px);height:calc(var(--cw,128px) * 1.4);border-radius:8px;background:#2b2a2c;padding:4px;color:#fff;flex:none;contain:layout paint}
.cface.sel{transform:translateY(-6px);outline:2px solid var(--gold);outline-offset:1px}
.cface .art{width:100%;height:100%;object-fit:cover;border-radius:5px}
.cface .cmed{position:absolute;left:7px;top:7px;width:30px;height:30px}
.cface .ccoin{position:absolute;right:7px;top:7px;width:28px;height:29px}
.cface .ccost{position:absolute;right:9px;top:9px;width:22px;height:22px;border-radius:50%;background:#fbf0d6;color:var(--ink);font:700 13px/22px var(--serif);text-align:center}
.cface .glass{position:absolute;left:8px;right:8px;bottom:8px;border-radius:6px;padding:5px 5px 6px;text-align:center;background:linear-gradient(180deg,var(--glass-1),var(--glass-2));border:1px solid var(--glass-edge)}
.cface .title{font:700 13px/1.05 var(--sc);color:#fbe7b0}
.cface .tband{display:inline-block;margin-top:3px;padding:1px 8px;background:rgba(255,255,255,.16);font:700 11px/1.1 var(--sans);letter-spacing:.12em}
.cface .big{margin-top:3px;font:700 12px/1.1 var(--serif);color:#f4c95e}
.cface .txt{display:none}
/* правая колонка */
.right{grid-column:2;grid-row:2 / 4;display:flex;flex-direction:column;gap:8px;min-height:0}
.log{flex:1;padding:8px 10px;display:flex;flex-direction:column;min-height:0}
.log .head{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}
.log .head b{font:700 15px/1 var(--sc);display:flex;align-items:center;gap:6px}
.log ol{list-style:none;margin:0;padding:0;flex:1;min-height:0;overflow:hidden;
  background:repeating-linear-gradient(180deg,transparent 0 27px,rgba(107,79,46,.18) 27px 28px)}
.log li{display:flex;gap:8px;min-height:28px;align-items:center;font:500 13px/1.15 var(--serif)}
.log li .r{flex:none;width:18px;text-align:center;font:700 11px/1 var(--sans);color:var(--sepia)}
.log li img{width:24px;height:24px;flex:none}
.log li.rnd{justify-content:center;font:700 13px/1 var(--sc);letter-spacing:.12em;color:var(--sepia)}
.log .more{display:flex;gap:6px;margin-top:6px}.log .more .btn{flex:1}
.memo{padding:8px 10px 9px}
.right .key{padding:6px 10px;font-size:12px;line-height:1.3}
.memo .head{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}.memo .head b{font:700 14px/1 var(--sc)}
.memo ul{margin:0;padding:0 0 0 14px;font:500 12.5px/1.25 var(--serif)}.memo li{margin:2px 0}.memo li::marker{color:var(--gold)}
.right .btn.main{height:52px;font-size:20px;flex:none}
@media (max-height:700px){
  body.pc{grid-template-rows:44px minmax(0,1fr) auto}
  .field-pc{gap:10px}
  .cface{--cw:104px}
  .cface .title{font-size:12.5px}
  .board.wide{gap:5px 12px;padding:5px 10px 6px}
  .board.wide.me{padding:4px 9px 5px}
  .board .st{gap:2px}
  .band .rgrow .why{display:none}
  .band .rgrow::after{content:"поменять места жетонов · раз в ход";font:700 11.5px/1 var(--sans);color:var(--ink)}
  .band .field{--tw:70px}
  .band .sdeck{width:38px;height:53px}
  .band .scard{width:52px;height:72px}
  .band .searow{padding:3px 6px}
  .band .field .tok .tn{width:70px;font-size:12px}
  .band .stxt small{display:none}
  .log li{min-height:26px}
  .log ol{background-size:100% 26px}
  .memo li.opt{display:none}
}
`;

function schemePC() {
  return `<section class="band" aria-label="Схема боя">
  <span class="title">Схема боя<i>жетоны — места кораблей; планшеты не двигаются</i></span>
  <div class="holds">
    <div class="hold-row"><span class="lbl"><b>Трюм Компании</b><small>общий</small><span class="n">4/8</span></span><span class="slots">${slotsN(4)}</span></div>
    <div class="hold-row"><span class="lbl"><b>Трюм Пиратов</b><small>общий</small><span class="n">2/8</span></span><span class="slots">${slotsN(2)}</span></div>
  </div>
  ${field({ lx: 24, mx: 38 })}
  <div class="seacol">
    ${seaRow({ txt: `<span class="cap">Карта моря · ${fog.when.toLowerCase()}</span><b>Туман</b><span class="big">${fog.big}</span><small>Залпы по диагонали невозможны. Новая — в начале раунда, из колоды (16).</small>` })}
    <div class="rgrow"><button class="btn free">${swapIco}Перестроение<span class="cost">бесплатно</span></button><span class="why"><b>поменять места жетонов</b> · раз в ход</span></div>
  </div>
</section>`;
}

const pc = `
<header class="topbar frame">
  <div class="brand"><b>Бортом к борту</b><span>раунд 1</span></div>
  <div class="tb-phase"><span class="cap">Фаза раунда</span>
    <div class="coin done"><img src="${P('phaseSea')}" alt=""><span>Карта<br>моря</span></div><i class="arrow"></i>
    <div class="coin now"><img src="${P('phasePirates')}" alt=""><span>Ходят<br>Пираты</span></div><i class="arrow"></i>
    <div class="coin"><img src="${P('phaseCompany')}" alt=""><span>Ходит<br>Компания</span></div>
  </div>
  <div class="tb-turn"><span class="cap">Ход Пиратов по порядку</span>
    <ol class="steps">
      <li class="step done"><span class="box">1</span><div><b>Порох +2</b><small>в Трюм, потом Пожары</small></div></li>
      <li class="step done"><span class="box">2</span><div><b>Добор</b><small>до 5 карт</small></div></li>
      <li class="step now"><span class="box">3</span><div><b>Действия — сейчас</b><small>карт 0 из 3 · Залп</small></div></li>
      <li class="step"><span class="box">4</span><div><b>«Ход окончен»</b><small>ходит Компания</small></div></li>
    </ol><span class="help">?</span>
  </div>
  <div class="tb-btns"><button class="btn">Правила</button><button class="btn">Настройки</button></div>
</header>

<main class="field-pc">
  <div class="brow">${pcBoard('endeavour')}${pcBoard('dutch')}</div>
  ${schemePC()}
  <div class="brow">${pcBoard('pearl')}${pcBoard('revenge')}</div>
</main>

<section class="handpc">
  <div class="hinfo"><b>Рука «Жемчужины» · 5</b><small>колода 19 · сброс 0<br>сыграно 0 из 3 (лимит = Команда)</small><button class="btn">Передать «Мести»</button></div>
  <div class="row">${HAND.map(compactFace).join('')}</div>
  <div class="hside"><b>Наведите</b> — полный текст карты.<br><b>Продать</b> карту — +1 Порох, раз в ход.</div>
</section>

<aside class="right">
  <section class="log frame">
    <div class="head"><b>Судовой журнал</b><span class="cap">новое внизу</span></div>
    <ol>
      <li class="rnd">— Раунд 1 —</li>
      <li><span class="r">1</span><img src="icons/seaCard.svg" alt=""><span>Море: <b>Туман</b> (весь раунд). Только напротив.</span></li>
      <li><span class="r">1</span><img src="icons/phasePirates.svg" alt=""><span>Ход Пиратов.</span></li>
      <li><span class="r">1</span><img src="icons/powder.svg" alt=""><span>Пираты: +2 Пороха в Трюм → 2.</span></li>
      <li><span class="r">1</span><span class="handc" style="margin:0 4px">5</span><span>«Жемчужина» добирает 5 карт.</span></li>
      <li><span class="r">1</span><span class="handc" style="margin:0 4px">5</span><span>«Месть» добирает 5 карт.</span></li>
    </ol>
    <div class="more"><button class="btn">Весь журнал</button><button class="btn">Скачать</button></div>
  </section>
  <p class="key frame"><span class="st">★</span> — старт шкалы · тёмные клетки — сколько сейчас · <b>◌ Легенда</b> — раз за игру · <b>Трюм</b> общий на оба корабля, с него начинается ход</p>
  <section class="memo frame">
    <div class="head"><b>Памятка · шаг 3</b><span class="cap">свободные действия</span></div>
    <ul>
      <li><b>Продать карту</b> — +1 Порох, раз в ход</li>
      <li><b>Передать союзнику</b> 1 карту, раз в ход</li>
      <li><b>Перестроение</b> — поменять места жетонов ваших кораблей (Пиратам бесплатно). Зачем: сильные Пушки — напротив цели, подбитый — из-под полного Залпа.</li>
      <li class="opt"><b>Залп</b> = Пушки: 1 Порох, напротив; по диагонали −1 (сейчас Туман — нельзя)</li>
      <li><b>Совместный залп +1</b> — второй корабль бьёт ту же цель, раз в ход</li>
    </ul>
  </section>
  <button class="btn main">Ход окончен</button>
</aside>
`;
fs.writeFileSync(`${OUT}/pc.html`, page('Стол — ПК (C)', 'pc', pcStyle, pc));
/* ======================= ICONS ======================= */
const zlib = require('zlib');
const sz = (f) => { const b = fs.readFileSync(f); return [b.length, zlib.gzipSync(b, { level: 9 }).length]; };
const kb = (n) => (n / 1024).toFixed(1).replace('.', ',');
const LIST = [['hull', 'Корпус'], ['sails', 'Паруса'], ['guns', 'Пушки'], ['crew', 'Команда'], ['powder', 'Порох'], ['fire', 'Пожар'],
  ['reaction', 'Реакция'], ['legend', 'Легенда'], ['souls', 'Души'], ['seaCard', 'Карта моря'], ['seaDeck', 'Колода моря'],
  ['phaseSea', 'Фаза: море'], ['phasePirates', 'Фаза: Пираты'], ['phaseCompany', 'Фаза: Компания']];
const SZ = [20, 24, 32, 48];
let tp = [0, 0], tm = [0, 0];
const rows = LIST.map(([k, ru]) => {
  const p = sz(`${OUT}/../assets/svg/icon-${k}.svg`), m = sz(`${OUT}/icons/${k}.svg`);
  tp[0] += p[0]; tp[1] += p[1]; tm[0] += m[0]; tm[1] += m[1];
  const set = (src) => SZ.map((n) => `<img src="${src}" width="${n}" height="${n}" alt="">`).join('');
  return `<tr><th>${ru}<small>${k}</small></th>
  <td class="l">${set(`../assets/svg/icon-${k}.svg`)}</td><td class="l mine">${set(`icons/${k}.svg`)}</td>
  <td class="d">${set(`../assets/svg/icon-${k}.svg`)}</td><td class="d mine">${set(`icons/${k}.svg`)}</td>
  <td class="kb">${kb(p[0])} / ${kb(p[1])}<br><b>${kb(m[0])} / ${kb(m[1])}</b></td></tr>`;
}).join('');
const EMB = [['pearl', 'Ж'], ['revenge', 'М'], ['endeavour', 'И'], ['dutch', 'Г']];
let ep = [0, 0], em = [0, 0];
const embRow = EMB.map(([k, l]) => {
  const p = sz(`${OUT}/../assets/svg/emblem-${k}.svg`), m = sz(`${OUT}/icons/emblem-${k}.svg`);
  ep[0] += p[0]; ep[1] += p[1]; em[0] += m[0]; em[1] += m[1];
  return `<div class="eb"><div class="pair"><img src="../assets/svg/emblem-${k}.svg" width="48" height="48" alt=""><span class="emb ${k}" style="width:48px;height:48px;font-size:22px">${l}</span><span class="emb ${k}" style="width:32px;height:32px;font-size:15px">${l}</span><span class="dk"><img src="../assets/svg/emblem-${k}.svg" width="32" height="32" alt=""><span class="emb ${k}" style="width:32px;height:32px;font-size:15px">${l}</span></span></div><small>печать ${kb(p[0])} КБ → ${kb(m[0])} КБ</small></div>`;
}).join('');
const iconsStyle = `
body.icons{width:1180px;padding:18px 22px 24px}
h1{margin:0;font:700 26px/1 var(--sc)}
.lead{margin:6px 0 14px;font:500 14px/1.35 var(--serif);max-width:980px}
.lead b{font-weight:700}
.sw{display:inline-block;width:11px;height:11px;border:1px solid #3b2a17;vertical-align:-1px}
table{border-collapse:separate;border-spacing:0;width:100%;background:var(--paper-hi);border:1px solid var(--line);border-radius:4px}
th,td{padding:5px 10px;border-bottom:1px solid var(--line-soft);vertical-align:middle}
thead th{font:700 11px/1.2 var(--sans);letter-spacing:.06em;text-transform:uppercase;color:var(--sepia);text-align:left}
tbody th{text-align:left;font:700 14px/1.1 var(--serif);width:132px}
tbody th small{display:block;font:500 11px/1.2 var(--sans);color:var(--sepia)}
td.l,td.d{white-space:nowrap}
td img{display:inline-block;vertical-align:middle;margin-right:9px}
td.d{background:#2a1c0c}
td.mine{box-shadow:inset 3px 0 0 var(--gold)}
td.kb{font:500 12px/1.35 var(--sans);color:var(--sepia);white-space:nowrap;text-align:right}
td.kb b{color:var(--ink)}
tfoot td{font:700 13px/1.3 var(--serif)}
h2{margin:20px 0 8px;font:700 19px/1 var(--sc)}
.embs{display:flex;gap:14px}
.eb{padding:10px 12px;background:var(--paper-hi);border:1px solid var(--line);border-radius:4px}
.eb .pair{display:flex;align-items:center;gap:12px}
.eb .dk{display:flex;gap:8px;padding:6px;background:#2a1c0c;border-radius:3px}
.eb small{display:block;margin-top:6px;font:500 12px/1 var(--sans);color:var(--sepia)}
`;
fs.writeFileSync(`${OUT}/icons.html`, page('Значки для экрана (C)', 'icons', iconsStyle, `
<h1>Значки для экрана — упрощённые</h1>
<p class="lead">Слева в каждой паре — печатный гравюрный значок, справа (золотая черта) — экранный вариант направления C: тот же силуэт, <b>без штриховки, 2 тона</b> (сепия <i class="sw" style="background:#3b2a17"></i> #3b2a17 + охра <i class="sw" style="background:#e6c98f"></i> #e6c98f), рисованы на сетке 48 — при 24 px линии ложатся в целые пиксели. Размеры 20 · 24 · 32 · 48 px; на светлой бумаге и на тёмном фоне. Справа — вес файла: печать / экран, байты и gzip, КБ.</p>
<table>
<thead><tr><th>Значок</th><th>Печать · светлый</th><th>Экран C · светлый</th><th>Печать · тёмный</th><th>Экран C · тёмный</th><th style="text-align:right">КБ / gzip</th></tr></thead>
<tbody>${rows}</tbody>
<tfoot><tr><td colspan="5">Все ${LIST.length} значков: печать ${kb(tp[0])} КБ (gzip ${kb(tp[1])}) → экран ${kb(tm[0])} КБ (gzip ${kb(tm[1])})</td><td></td></tr></tfoot>
</table>
<h2>Эмблемы кораблей</h2>
<p class="lead" style="margin-top:0">Решение: на столе — <b>упрощённое кольцо</b> (свой SVG &lt; 1 КБ: звезда-роза у «Жемчужины», огненный венец у «Мести», корона у «Индевора», щупальца у «Голландца») + <b>буква шрифтом Alegreya SC</b> поверх. Печатная эмблема (35–65 КБ) остаётся для окна корабля и экрана победы, где она крупная. Слева — печать 48 px, затем экран 48 и 32 px, затем оба на тёмном.</p>
<div class="embs">${embRow}</div>
<p class="lead" style="margin-top:8px">Эмблемы вместе: печать ${kb(ep[0])} КБ (gzip ${kb(ep[1])}) → экран ${kb(em[0])} КБ (gzip ${kb(em[1])}).</p>
`));
console.log('ok', tp, tm, ep, em);
