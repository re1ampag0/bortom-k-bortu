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

/* ======================= PHONE ======================= */
function phoneBoard(key) {
  const s = SHIPS[key];
  const small = ['sails', 'guns', 'crew'].map((k) => `<span class="track" title="${TR[k]} ${s.t[k][0]}/${s.t[k][1]}">${ico(k)}${cells(s.t[k][0], s.t[k][1], s.t[k][1])}</span>`).join('');
  const souls = s.souls ? `<div class="track souls">${ico('souls')}${cells(s.souls[0], s.souls[1], s.souls[2])}<span class="val">${s.souls[0]}/${s.souls[1]}</span></div>` : '';
  const acts = s.acts ? `<div class="acts">${s.acts.map(([n, c]) => `<button class="btn">${n}<span class="cost">${c}${powder}</span></button>`).join('')}</div>` : '';
  return `<article class="board ${s.side}${s.me ? ' me' : ''}${s.ally ? ' ally' : ''}">
  ${s.me ? '<span class="tag">вы · капитан</span>' : ''}${s.ally ? '<span class="tag ally">союзник</span>' : ''}
  <header class="bh">
    <span class="emb ${key}" style="width:32px;height:32px">${s.code}</span>
    <div class="bn"><div class="name">${s.nick}</div><div class="sub"><span class="ribbon ${s.side}">${SIDE[s.side]}</span><span class="handc" title="карт в руке">${s.hand}</span></div></div>
    <span class="legend-slot" title="Легенда «${s.legend}» — ещё в игре" style="width:30px;height:30px"><img src="icons/legend.svg" alt=""></span>
  </header>
  <div class="track hull">${ico('hull')}${cells(s.t.hull[0], s.t.hull[1], s.t.hull[1])}<span class="val">${s.t.hull[0]}</span></div>
  <div class="small3">${small}</div>${souls}
  <div class="feat">${s.feats.join(' · ')}</div>
  ${acts}
</article>`;
}

const phoneStyle = `
body.phone{width:390px;min-height:844px;margin:0 auto;padding:6px 8px 0}
.table{display:flex;flex-direction:column;gap:5px}
/* верх: раунд, фаза, настройки */
.top{display:flex;align-items:center;gap:6px;height:48px}
.round{width:54px;height:46px;display:flex;flex-direction:column;align-items:center;justify-content:center}
.round .cap{font-size:11px;letter-spacing:.05em}
.round b{font:700 21px/1 var(--sc)}
.top .phase{flex:1;justify-content:center}
.gear{width:44px;height:44px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--line);background:var(--paper-hi)}
.gear svg{width:24px;height:24px}
/* ход команды */
.turn{padding:5px 8px 6px}
.turn .head{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}
.turn .steps{grid-template-columns:auto auto auto auto;justify-content:space-between;gap:3px}
.turn .step b{white-space:nowrap}
.turn .step{padding:3px 4px;gap:5px}
.turn .step > div{display:flex;flex-direction:column;gap:1px}
.turn .now-line{margin-top:5px;font:500 italic 13px/1.2 var(--serif);color:var(--ink)}
.turn .now-line b{font-style:normal}
/* схема боя */
.scheme{padding:6px 6px 7px;background:#f9f1dd}
.scheme .title{position:absolute;left:50%;top:-8px;transform:translateX(-50%);background:var(--paper);padding:0 8px;font:700 12px/16px var(--sc);letter-spacing:.06em;color:var(--sepia)}
.hold-row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:2px 2px 0}
.hold-row .lbl{display:flex;flex-direction:column;gap:1px}
.hold-row .lbl b{font:700 13px/1 var(--sc)}
.hold-row .lbl small{font:700 11px/1 var(--sans);color:var(--sepia)}
.hold-row .n{font:700 14px/1 var(--serif)}
.boards{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px}
.board{position:relative;padding:6px;display:flex;flex-direction:column;gap:5px;background:var(--paper-hi);
  border:1px solid var(--line);border-radius:4px;box-shadow:inset 0 0 0 2px var(--paper-hi),inset 0 0 0 3px var(--line-soft);contain:layout style}
.board.me{border:2px solid var(--gold);padding:5px;box-shadow:inset 0 0 0 2px var(--paper-hi),inset 0 0 0 3px rgba(176,131,43,.45)}
.board .tag{position:absolute;right:6px;top:-7px;height:15px;padding:0 6px;border-radius:8px;background:var(--gold);color:#fff;font:700 11px/15px var(--sans);z-index:1}
.board .tag.ally{background:var(--paper-hi);color:var(--sepia);border:1px solid var(--line);line-height:13px}
.bh{display:flex;align-items:center;gap:5px}
.bh .bn{flex:1;min-width:0}
.bh .name{font:700 15px/1.05 var(--sc);white-space:nowrap}
.bh .sub{display:flex;align-items:center;gap:4px;margin-top:3px}
.handc{flex:none;width:15px;height:19px;border:1px solid var(--sepia);border-radius:2px;display:grid;place-items:center;font:700 11px/1 var(--serif);
  background:repeating-linear-gradient(45deg,var(--paper-lo) 0 2px,var(--paper-hi) 2px 4px)}
.board .track .ico{width:24px;height:24px}
.small3{display:flex;justify-content:space-between}
.small3 .track{gap:2px}.small3 .cells{flex:none}.small3 .cell{flex:none;width:8px}
.feat{font:700 11px/1.2 var(--sans);color:var(--sepia)}
.acts{display:flex;gap:5px;margin-top:1px}.acts .btn{flex:1 1 0;padding:0 4px;font-size:13.5px}
/* середина схемы: напротив / по диагонали + море */
.mid{position:relative;height:60px;display:grid;grid-template-columns:52px 1fr 52px;align-items:center}
.mid svg.lines{position:absolute;inset:0;width:100%;height:100%}
.vs{justify-self:center;font:700 11px/1.1 var(--sans);color:var(--sepia);position:relative;background:#f9f1dd;padding:2px 0}
.sea{position:relative;display:flex;align-items:center;gap:6px;justify-self:center;padding:2px 8px 2px 4px;background:var(--paper-hi);border:1px solid var(--line);border-radius:4px}
.sea .deck{position:relative;width:30px;height:42px;border-radius:3px;overflow:hidden;border:1px solid var(--sepia)}
.sea .deck img{width:100%;height:100%;object-fit:cover}
.sea .deck b{position:absolute;right:1px;bottom:1px;min-width:16px;height:15px;border-radius:7px;background:var(--paper-hi);font:700 11px/15px var(--serif);text-align:center;color:var(--ink)}
.sea .sc-card{width:38px;height:52px;border-radius:4px;background:var(--t-sea);padding:3px;flex:none}
.sea .sc-card img{width:100%;height:100%;object-fit:cover;border-radius:2px}
.sea .txt .cap{font-size:11px;color:var(--t-sea)}
.sea .txt b{display:block;font:700 14px/1.05 var(--sc)}
.sea .txt span{display:block;font:700 13px/1.15 var(--serif);color:#1f5e5c}
.sea .txt small{display:block;font:500 11px/1.15 var(--sans);color:var(--sepia)}
/* трюм пиратов + перестроение */
.regroup{height:40px;flex-direction:column;gap:2px;padding:0 9px}
.regroup b{font:700 13px/1 var(--serif);display:flex;align-items:center;gap:5px}
.regroup small{font:700 11px/1 var(--sans);color:var(--t-repair)}
.regroup svg{width:18px;height:14px}
/* рука */
.handbox{padding:0 0 2px}
.handbox .head{display:flex;justify-content:space-between;align-items:baseline;padding:0 2px 4px}
.handbox .head b{font:700 14px/1 var(--sc)}
.handbox .head small{font:500 11px/1 var(--sans);color:var(--sepia)}
.hand{position:relative;contain:layout paint}
.hand .row{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px 2px 4px}
.hand::after{content:"";position:absolute;right:0;top:0;bottom:0;width:34px;background:linear-gradient(90deg,rgba(246,236,212,0),var(--paper));pointer-events:none}
.mini.sel{outline:2px solid var(--gold);outline-offset:1px}
/* низ */
.bar{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;padding:3px 0 6px}
.bar .btn{height:44px;font-size:15px}
`;

function phoneTable() {
  const S = SHIPS;
  return `<main class="table">
  <div class="top">
    <div class="round frame"><span class="cap">Раунд</span><b>1</b></div>
    <div class="phase" aria-label="Фаза раунда">
      <div class="coin done"><img src="icons/phaseSea.svg" alt=""><span>Море</span></div><i class="arrow"></i>
      <div class="coin now"><img src="icons/phasePirates.svg" alt=""><span>Пираты</span></div><i class="arrow"></i>
      <div class="coin"><img src="icons/phaseCompany.svg" alt=""><span>Компания</span></div>
    </div>
    <button class="gear" aria-label="Настройки"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.2" fill="none" stroke="#3b2a17" stroke-width="2"/><circle cx="12" cy="12" r="2.6" fill="#3b2a17"/><path d="M12 1.8v4M12 18.2v4M1.8 12h4M18.2 12h4M4.8 4.8l2.8 2.8M16.4 16.4l2.8 2.8M4.8 19.2l2.8-2.8M16.4 7.6l2.8-2.8" stroke="#3b2a17" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>

  <section class="turn frame">
    <div class="head"><span class="cap">Ход Пиратов — по порядку</span><span class="help">?</span></div>
    <ol class="steps">
      <li class="step done"><span class="box">1</span><div><b>Порох</b><small>+2 в Трюм</small></div></li>
      <li class="step done"><span class="box">2</span><div><b>Добор</b><small>до 5 карт</small></div></li>
      <li class="step now"><span class="box">3</span><div><b>Действия</b><small>карт 0 из 3</small></div></li>
      <li class="step"><span class="box">4</span><div><b>Ход окончен</b><small>кнопка внизу</small></div></li>
    </ol>
    <div class="now-line"><b>«Жемчужина»:</b> карта, Залп или свободное действие</div>
  </section>

  <section class="scheme frame corners">
    <span class="title">Схема боя</span>
    <div class="hold-row" style="margin-bottom:6px">
      <div class="lbl"><b>Трюм Компании</b><small>общий на команду</small></div>
      <div class="hold"><span class="slots">${slots(4)}</span><span class="n">4/8</span></div>
    </div>
    <div class="boards">${phoneBoard('endeavour')}${phoneBoard('dutch')}</div>
    <div class="mid">
      <svg class="lines" viewBox="0 0 364 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M26 2V58M338 2V58" stroke="#6b4f2e" stroke-width="1.3" fill="none"/>
        <path d="M22 8l4-6 4 6M22 52l4 6 4-6M334 8l4-6 4 6M334 52l4 6 4-6" stroke="#6b4f2e" stroke-width="1.3" fill="none" stroke-linejoin="round"/>
        <path d="M70 2L294 58M294 2L70 58" stroke="#a3362a" stroke-width="1.2" stroke-dasharray="4 4" fill="none" opacity=".55"/>
      </svg>
      <span class="vs" style="margin-top:0">напротив</span>
      <div class="sea">
        <div class="deck"><img src="${A}/cards/back-sea.webp" alt="Колода моря"><b>16</b></div>
        <div class="sc-card"><img src="${A}/cards/scene-tuman.webp" alt=""></div>
        <div class="txt"><span class="cap">Карта моря · весь раунд</span><b>Туман</b><span>только напротив</span></div>
      </div>
      <span class="vs">напротив</span>
    </div>
    <div class="boards">${phoneBoard('pearl')}${phoneBoard('revenge')}</div>
    <div class="hold-row" style="margin-top:7px">
      <div>
        <div class="lbl" style="flex-direction:row;align-items:baseline;gap:6px;margin-bottom:3px"><b>Трюм Пиратов</b><small>общий · 2/8</small></div>
        <div class="hold"><span class="slots">${slots(2)}</span></div>
      </div>
      <button class="btn free regroup"><b><svg viewBox="0 0 18 14"><path d="M1 4h14M12 1l3 3-3 3M17 10H3M6 7l-3 3 3 3" fill="none" stroke="#3b2a17" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>Перестроение</b><small>местами · бесплатно</small></button>
    </div>
  </section>

  <section class="handbox">
    <div class="head"><b>Рука «Жемчужины» · 5</b><small>колода 19 · сброс 0 · сыграно 0 из 3</small></div>
    <div class="hand"><div class="row">${HAND.map((c, i) => `<div class="mini${i === 1 ? ' sel' : ''}"><div class="type t-${TYPE[c.type]}">${c.type}<i>${c.cost}</i></div><img src="${A}/cards/scene-${c.slug}.webp" alt=""><div class="nm">${c.name}</div></div>`).join('')}</div></div>
  </section>

  <nav class="bar"><button class="btn">Журнал</button><button class="btn">Правила</button><button class="btn main">Ход окончен</button></nav>
</main>`;
}

fs.writeFileSync(`${OUT}/phone.html`, page('Стол — телефон (C)', 'phone', phoneStyle, phoneTable()));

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
.dim{position:fixed;inset:0;background:rgba(38,26,12,.86);z-index:10}
.lift{position:fixed;left:0;right:0;top:0;bottom:0;z-index:11;display:flex;flex-direction:column;align-items:center;padding:18px 12px 0;width:390px;margin:0 auto}
.lift .face{width:322px}
.why{width:100%;margin-top:10px;padding:7px 10px;font:500 13px/1.25 var(--serif)}
.why b{font-weight:700}
.why .row{display:flex;gap:6px;align-items:center}
.lift .acts2{width:100%;display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:8px}
.lift .acts2 .btn{height:44px;font-size:14px;flex-direction:column;gap:2px;line-height:1}
.lift .acts2 .btn small{font:700 11px/1 var(--sans);color:var(--sepia)}
.lift .play{width:100%;height:48px;margin-top:8px;font-size:18px}
`;
const ob = HAND[1];
fs.writeFileSync(`${OUT}/phone-card.html`, page('Карта поднята — телефон (C)', 'phone', cardStyle, phoneTable() + `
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
</div>`));

/* ======================= PC ======================= */
function pcBoard(key) {
  const s = SHIPS[key];
  const big = (k, label, hint, cur, max, start) => `<div class="track big t-${k}">${ico(k)}<span class="tl"><b>${label}</b><small>${hint}</small></span>${cells(cur, max, start, true)}<span class="val">${cur}/${max}</span></div>`;
  const sm = (k) => `<div class="track sm">${ico(k)}<span class="st"><b>${TR[k]}</b>${cells(s.t[k][0], s.t[k][1], s.t[k][1], true)}</span></div>`;
  const souls = s.souls ? big('souls', 'Души', 'Кракен: 3 Души', s.souls[0], s.souls[1], s.souls[2]) : '';
  const acts = s.acts ? `<div class="acts">${s.acts.map(([n, c]) => `<button class="btn">${n === 'Меч' ? 'Меч Тритона' : n}<span class="cost">${c}${powder}</span></button>`).join('')}</div>` : '';
  return `<article class="board ${s.side}${s.me ? ' me' : ''}${s.ally ? ' ally' : ''}">
  ${s.me ? '<span class="tag">вы · капитан на борту</span>' : ''}${s.ally ? '<span class="tag ally">союзник · можно передать 1 карту</span>' : ''}
  <header class="bh">
    <span class="emb ${key}" style="width:42px;height:42px;font-size:19px">${s.code}</span>
    <div class="bn"><div class="name">${s.name}</div><div class="sub"><span class="ribbon ${s.side}">${SIDE[s.side]}</span><i>${s.captain}</i><span class="handc" title="карт в руке">${s.hand}</span></div></div>
    <div class="lg" title="Легенда «${s.legend}»"><span class="legend-slot" style="width:36px;height:36px"><img src="icons/legend.svg" alt=""></span><small>Легенда<i>раз за игру</i></small></div>
  </header>
  ${big('hull', 'Корпус', 'прочность', s.t.hull[0], s.t.hull[1], s.t.hull[1])}
  <div class="small3">${sm('sails')}${sm('guns')}${sm('crew')}</div>
  ${souls}
  <div class="feat"><span class="cap">Особенности</span> ${s.feats.join(' · ')} <span class="help">?</span></div>
  ${acts}
</article>`;
}

function compactFace(c, i) {
  const t = TYPE[c.type];
  return `<div class="cface${i === 1 ? ' sel' : ''}" style="--glass-1:var(--g-${t}-1);--glass-2:var(--g-${t}-2);--glass-edge:var(--g-${t}-e)">
  <img class="art" src="${A}/cards/scene-${c.slug}.webp" alt="">
  <img class="cmed" src="${A}/icons/medal-${t}.webp" alt="${c.type}">
  <span class="ccost">${c.cost}</span>
  <div class="glass"><div class="title">${c.name}</div><span class="tband"><b>${c.type}</b></span><div class="big">${c.big}</div><div class="txt">${c.text}</div></div>
</div>`;
}

const pcStyle = glassVars + `
body.pc{width:1366px;height:768px;overflow:hidden;padding:8px;display:grid;grid-template-columns:248px minmax(0,1fr) 288px;grid-template-rows:minmax(0,1fr) 222px;gap:8px 10px}
.left{grid-row:1 / 3;display:flex;flex-direction:column;gap:8px}
.brand{padding:7px 10px;display:flex;align-items:center;justify-content:space-between}
.brand b{font:700 18px/1 var(--sc)}.brand span{font:500 italic 13px/1 var(--serif);color:var(--sepia)}
.box{padding:8px 10px 10px}
.box .head{display:flex;align-items:center;justify-content:space-between;margin-bottom:7px}
.box .head b{font:700 15px/1 var(--sc)}
.left .phase{justify-content:space-between}
.left .coin{width:68px}.left .coin img{width:40px;height:40px}.left .coin.done::after{left:44px}
.left .arrow{height:40px}
.left .steps{gap:4px}
.left .step{align-items:flex-start;padding:4px 5px}
.left .step .box{margin-top:1px;padding:0}
.left .step div{display:flex;flex-direction:column;gap:2px}
.left .step small{font-size:11.5px}
.seabox .row{display:flex;gap:8px}
.mface{position:relative;width:96px;height:134px;border-radius:7px;background:var(--t-sea);padding:4px;flex:none}
.mface img{width:100%;height:100%;object-fit:cover;border-radius:4px}
.mface .g{position:absolute;left:8px;right:8px;bottom:8px;border-radius:4px;background:rgba(20,74,72,.92);border:1px solid #7cc3bf;text-align:center;color:#fff;padding:3px 2px 4px}
.mface .g b{display:block;font:700 13px/1 var(--sc);color:#fbe7b0}.mface .g span{font:700 11px/1.1 var(--serif);color:#f4c95e}
.mdeck{position:relative;width:62px;height:88px;border-radius:5px;overflow:hidden;border:1px solid var(--sepia)}
.mdeck img{width:100%;height:100%;object-fit:cover}
.mdeck b{position:absolute;right:3px;bottom:3px;padding:0 5px;height:17px;border-radius:9px;background:var(--paper-hi);font:700 12px/17px var(--serif);color:var(--ink)}
.seabox .t{font:500 13px/1.25 var(--serif)}
.seabox .t .cap{display:block;color:var(--t-sea);margin-bottom:3px}
.seabox .t b{font:700 14px/1.2 var(--serif);color:#1f5e5c}
.seabox .t i{display:block;margin-top:4px;font-size:12px;color:var(--sepia)}
/* центр */
.scheme{grid-column:2;grid-row:1;padding:8px 10px 8px;background:#f9f1dd;display:flex;flex-direction:column;gap:0}
.scheme .title{position:absolute;left:14px;top:-9px;background:var(--paper);padding:0 8px;font:700 14px/18px var(--sc);letter-spacing:.06em;color:var(--sepia)}
.hold-row{display:flex;align-items:center;gap:10px;height:32px}
.hold-row .lbl b{font:700 15px/1 var(--sc)}
.hold-row .lbl small{font:700 11.5px/1 var(--sans);color:var(--sepia);margin-left:6px}
.hold-row .n{font:700 15px/1 var(--serif)}
.hold-row .slot{width:26px;height:26px}
.hold-row .slot.full{background-size:21px}
.boards{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
.board{position:relative;padding:7px 9px 8px;display:flex;flex-direction:column;gap:6px;background:var(--paper-hi);
  border:1px solid var(--line);border-radius:4px;box-shadow:inset 0 0 0 3px var(--paper-hi),inset 0 0 0 4px var(--line-soft);contain:layout style}
.board.me{border:2px solid var(--gold);padding:6px 8px 7px}
.board .tag{position:absolute;left:150px;top:-9px;height:17px;padding:0 8px;border-radius:9px;background:var(--gold);color:#fff;font:700 11.5px/17px var(--sans)}
.board .tag.ally{background:var(--paper-hi);color:var(--sepia);border:1px solid var(--line);line-height:15px}
.bh{display:flex;align-items:center;gap:7px;padding-bottom:5px;border-bottom:1px solid var(--line-soft)}
.bh .bn{flex:1;min-width:0}
.bh .name{font:700 17px/1.05 var(--sc);white-space:nowrap}
.bh .sub{display:flex;align-items:center;gap:6px;margin-top:3px;font:500 italic 12.5px/1 var(--serif);color:var(--sepia);white-space:nowrap}
.handc{flex:none;width:16px;height:20px;border:1px solid var(--sepia);border-radius:2px;display:grid;place-items:center;font:700 12px/1 var(--serif);font-style:normal;color:var(--ink);
  background:repeating-linear-gradient(45deg,var(--paper-lo) 0 2px,var(--paper-hi) 2px 4px)}
.lg{display:flex;align-items:center;gap:5px;flex:none}
.lg small{display:flex;flex-direction:column;gap:1px;font:700 11.5px/1.1 var(--sans);color:var(--gold)}.lg small i{font:500 italic 11px/1.1 var(--serif);color:var(--sepia)}
.board .track .ico{width:24px;height:24px}
.board .big{gap:6px}
.board .tl{display:flex;flex-direction:column;gap:1px;width:66px;flex:none}
.board .tl b{font:700 13.5px/1 var(--sc)}
.board .tl small{font:500 11px/1.05 var(--sans);color:var(--sepia)}
.board .cell{height:17px;min-width:15px}
.board .cell[data-n]::before{content:attr(data-n);position:absolute;inset:0;text-align:center;font:700 11px/15px var(--sans);color:var(--sepia)}
.board .cell.on::before{color:#f7e9c8}
.board .cell.start::after{inset:auto;right:-4px;top:-6px;width:10px;height:10px;margin:0;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M5 .4l1.35 3.05 3.3.3-2.5 2.2.75 3.25L5 7.5 2.1 9.2l.75-3.25-2.5-2.2 3.3-.3z' fill='%23b0832b' stroke='%23fbf5e6' stroke-width='.8'/%3E%3C/svg%3E")}
.board .big .cells{max-width:228px}
.board .t-souls .cells{flex:none}.board .t-souls .cell{flex:none;width:17px}
.board .big .val{width:36px;text-align:right}
.small3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
.board .sm{gap:5px;align-items:flex-end}
.board .st{display:flex;flex-direction:column;gap:3px}
.board .st b{font:700 12.5px/1 var(--sc)}
.board .sm .cells{flex:none}.board .sm .cell{width:17px;flex:none}
.feat{display:flex;align-items:center;gap:6px;font:700 12.5px/1.2 var(--serif);color:var(--ink)}
.feat .help{margin-left:auto}
.acts{display:flex;gap:8px}.acts .btn{flex:1 1 0}
.mid{position:relative;height:46px;display:grid;grid-template-columns:1fr auto 1fr;align-items:center}
.mid svg{position:absolute;inset:0;width:100%;height:100%}
.mid .rb{display:flex;flex-direction:column;align-items:center;gap:3px;position:relative}
.mid .ribbon{height:17px;font-size:12px;padding:0 12px}
.mid .lab{position:relative;background:#f9f1dd;padding:1px 6px;font:700 11.5px/1.2 var(--sans);color:var(--sepia)}
.mid .lab.no{color:var(--company)}
.mid .lab.no s{color:var(--sepia)}
.mid .side{display:flex;justify-content:space-between;padding:0 74px;position:relative}
.foot{display:flex;align-items:center;justify-content:space-between;margin-top:6px}
.regroup{height:34px}
.regroup small{font:700 11.5px/1 var(--sans);color:var(--t-repair)}
.regroup svg{width:18px;height:14px}
/* рука */
.handpc{grid-column:2;grid-row:2;position:relative;display:flex;flex-direction:column}
.handpc .head{display:flex;justify-content:space-between;align-items:baseline;padding:0 4px 5px}
.handpc .head b{font:700 15px/1 var(--sc)}.handpc .head small{font:500 12px/1 var(--sans);color:var(--sepia)}
.handpc .row{display:flex;gap:8px;justify-content:center}
.cface{position:relative;width:142px;height:198px;border-radius:8px;background:#2b2a2c;padding:5px;color:#fff;flex:none}
.cface.sel{transform:translateY(-6px);outline:2px solid var(--gold);outline-offset:1px}
.cface .art{width:100%;height:100%;object-fit:cover;border-radius:4px}
.cface .cmed{position:absolute;left:8px;top:8px;width:30px;height:30px}
.cface .ccost{position:absolute;right:9px;top:9px;width:22px;height:22px;border-radius:50%;background:#fbf0d6;color:var(--ink);font:700 14px/22px var(--serif);text-align:center}
.cface .glass{position:absolute;left:9px;right:9px;bottom:9px;border-radius:6px;padding:5px 5px 6px;text-align:center;background:linear-gradient(180deg,var(--glass-1),var(--glass-2));border:1px solid var(--glass-edge)}
.cface .title{font:700 13px/1.05 var(--sc);color:#fbe7b0}
.cface .tband{display:inline-block;margin-top:3px;padding:1px 8px;background:rgba(255,255,255,.16);font:700 11px/1.1 var(--sans);letter-spacing:.12em}
.cface .big{margin-top:3px;font:700 12px/1.1 var(--serif);color:#f4c95e}
.cface .txt{margin-top:2px;font:500 11px/1.18 var(--serif);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
/* правая колонка */
.right{grid-column:3;grid-row:1 / 3;display:flex;flex-direction:column;gap:8px}
.log{flex:1;padding:8px 10px;display:flex;flex-direction:column;min-height:0}
.memo{padding:8px 10px 9px}
.memo .head{display:flex;justify-content:space-between;align-items:center;margin-bottom:5px}.memo .head b{font:700 14px/1 var(--sc)}
.memo ul{margin:0;padding:0 0 0 14px;font:500 12.5px/1.25 var(--serif)}.memo li{margin:2px 0}.memo li::marker{color:var(--gold)}
.log ol{list-style:none;margin:0;padding:0;flex:1;overflow:hidden;
  background:repeating-linear-gradient(180deg,transparent 0 27px,rgba(107,79,46,.18) 27px 28px)}
.log li{display:flex;gap:8px;min-height:28px;align-items:center;font:500 13px/1.15 var(--serif)}
.log li .r{flex:none;width:22px;text-align:center;font:700 11px/1 var(--sans);color:var(--sepia)}
.log li img{width:24px;height:24px}
.log li.rnd{justify-content:center;font:700 13px/1 var(--sc);letter-spacing:.12em;color:var(--sepia)}
.log .more{display:flex;gap:6px;margin-top:6px}.log .more .btn{flex:1}
.deckinfo{font:500 12.5px/1.3 var(--sans);color:var(--sepia);text-align:center}
.ctrl{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.right .btn.main{height:52px;font-size:20px}
.tip{width:236px}
`;

const pc = `
<aside class="left">
  <div class="brand frame"><b>Бортом к борту</b><span>раунд 1</span></div>
  <section class="box frame">
    <div class="head"><b>Фаза раунда</b><span class="help">?</span></div>
    <div class="phase">
      <div class="coin done"><img src="icons/phaseSea.svg" alt=""><span>Карта<br>моря</span></div><i class="arrow"></i>
      <div class="coin now"><img src="icons/phasePirates.svg" alt=""><span>Ходят<br>Пираты</span></div><i class="arrow"></i>
      <div class="coin"><img src="icons/phaseCompany.svg" alt=""><span>Ходит<br>Компания</span></div>
    </div>
  </section>
  <section class="box frame">
    <div class="head"><b>Ход Пиратов</b><span class="cap">по порядку</span></div>
    <ol class="steps">
      <li class="step done"><span class="box">1</span><div><b>Порох +2 в Трюм</b><small>первый ход Пиратов: +2, потом +3; затем жгут Пожары</small></div></li>
      <li class="step done"><span class="box">2</span><div><b>Добор до 5 карт</b><small>обе руки полные</small></div></li>
      <li class="step now"><span class="box">3</span><div><b>Действия — сейчас</b><small>карты: 0 из 3 (= Команда) · Залп: 1 Порох · свободно: продать, передать, Перестроение</small></div></li>
      <li class="step"><span class="box">4</span><div><b>«Ход окончен»</b><small>ходит Компания</small></div></li>
    </ol>
  </section>
  <section class="box frame seabox">
    <div class="head"><b>Море</b><span class="help">?</span></div>
    <div class="row">
      <div style="display:flex;flex-direction:column;gap:5px;align-items:center"><div class="mdeck"><img src="${A}/cards/back-sea.webp" alt=""><b>16</b></div><span class="cap" style="font-size:11px">колода</span></div>
      <div class="mface"><img src="${A}/cards/scene-tuman.webp" alt=""><div class="g"><b>Туман</b><span>только напротив</span></div></div>
    </div>
    <div class="t" style="margin-top:7px"><span class="cap">Карта моря · ${fog.when.toLowerCase()}</span>Залпы <b>по диагонали</b> невозможны.<i>Открывается в начале каждого раунда, прошлая — в сброс.</i></div>
  </section>
  <section class="box frame joint">
    <div class="head"><b>Совместный залп +1</b>${ico('guns')}</div>
    <div style="font:500 12.5px/1.25 var(--serif)">Второй корабль бьёт ту же цель — +1 урон, один раз за ход.</div>
  </section>
</aside>

<section class="scheme frame corners">
  <span class="title">Схема боя</span>
  <div class="hold-row"><span class="lbl"><b>Трюм Компании</b><small>общий на оба корабля</small></span><span class="slots">${slots(4)}</span><span class="n">4/8</span><span class="help" style="margin-left:auto">?</span></div>
  <div class="boards">${pcBoard('endeavour')}${pcBoard('dutch')}</div>
  <div class="mid">
    <svg viewBox="0 0 800 46" preserveAspectRatio="none" aria-hidden="true">
      <path d="M200 2V44M600 2V44" stroke="#6b4f2e" stroke-width="1.3" fill="none"/>
      <path d="M195 9l5-7 5 7M195 37l5 7 5-7M595 9l5-7 5 7M595 37l5 7 5-7" stroke="#6b4f2e" stroke-width="1.3" fill="none" stroke-linejoin="round"/>
      <path d="M250 2L550 44M550 2L250 44" stroke="#a3362a" stroke-width="1.3" stroke-dasharray="5 4" fill="none" opacity=".6"/>
    </svg>
    <div class="side" style="grid-column:1"><span class="lab" style="margin-left:auto;margin-right:auto">напротив — полный урон</span></div>
    <div class="rb"><span class="ribbon company">Компания</span><span class="ribbon pirates">Пираты</span></div>
    <div class="side" style="grid-column:3"><span class="lab no" style="margin-left:auto;margin-right:auto"><s>по диагонали −1</s> · Туман: нельзя</span></div>
  </div>
  <div class="boards">${pcBoard('pearl')}${pcBoard('revenge')}</div>
  <div class="foot">
    <div class="hold-row"><span class="lbl"><b>Трюм Пиратов</b><small>общий</small></span><span class="slots">${slots(2)}</span><span class="n">2/8</span><span class="help">?</span></div>
    <button class="btn free regroup"><svg viewBox="0 0 18 14"><path d="M1 4h14M12 1l3 3-3 3M17 10H3M6 7l-3 3 3 3" fill="none" stroke="#3b2a17" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>Перестроение<span class="cost" style="font:700 11.5px/1 var(--sans);color:var(--t-repair)">поменять местами · бесплатно</span></button>
  </div>
</section>

<section class="handpc">
  <div class="head"><b>Рука «Жемчужины» · 5</b><small>колода 19 · сброс 0 · сыграно 0 из 3</small></div>
  <div class="row">${HAND.map(compactFace).join('')}</div>
</section>

<aside class="right">
  <section class="log frame">
    <div class="head" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b style="font:700 15px/1 var(--sc)">Судовой журнал</b><span class="cap">новое внизу</span></div>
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
  <section class="memo frame">
    <div class="head"><b>Памятка · шаг 3</b><span class="cap">свободные действия</span></div>
    <ul>
      <li><b>Продать карту</b> — +1 Порох, раз в ход</li>
      <li><b>Передать союзнику</b> 1 карту, раз в ход</li>
      <li><b>Перестроение</b> — поменять ваши корабли местами (Пиратам бесплатно). Зачем: сильные Пушки — напротив цели, подбитый корабль — из-под полного Залпа.</li>
      <li><b>Залп</b> = Пушки: 1 Порох, напротив; по диагонали −1 (сейчас Туман — нельзя)</li>
    </ul>
  </section>
  <div class="deckinfo">«Жемчужина»: колода 19 · сброс 0<br>карт сыграно 0 из 3 · Залп не дан</div>
  <div class="ctrl"><button class="btn">Правила</button><button class="btn">Настройки</button></div>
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
