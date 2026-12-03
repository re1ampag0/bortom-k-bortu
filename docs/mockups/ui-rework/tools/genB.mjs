// Direction B «Планшеты на столе»: phone.html, phone-card.html, pc.html
import { A, SHIPS, HAND, FOG, face, hold, cells, icon, UI, page, write } from './lib.mjs';

const NICK = { pearl: 'Жемчужина', revenge: 'Месть', endeavour: 'Индевор', dutch: 'Голландец' };
const powder = `<img class="pw" src="${A}svg/icon-powder.svg" alt="">`;
const PH = [['phaseSea', 'Море', 'done'], ['phasePirates', 'Пираты', 'cur'], ['phaseCompany', 'Компания', '']];
const phase = (labels) => PH.map(([ic, l, c]) => `<div class="pc-coin ${c}"><img src="${A}svg/icon-${ic}.svg" alt="">${c === 'done' ? `<i class="ok">${UI.check}</i>` : ''}${labels ? `<span>${l}</span>` : ''}</div>`).join('');
const STEPS = [['Порох', 'done'], ['Добор', 'done'], ['Действия', 'cur'], ['Ход окончен', '']];
const steps = () => STEPS.map(([a, c], i) => `<div class="bs ${c}"><i>${c === 'done' ? UI.check : i + 1}</i><b>${a}</b></div>`).join('<span class="sep"></span>');

/* ——— the plank: a strip of the printed board ——— */
function plank(k, { sel = false, actions = '', pc = false } = {}) {
  const s = SHIPS[k], side = s.side === 'ПИРАТЫ' ? 'pirates' : 'company';
  const cs = pc ? 22 : 18, gap = pc ? 3 : 2;
  const val = (t) => `<b class="v">${s.now[t]}<small>/${s.start[t]}</small></b>`;
  const TN = { sails: ['Паруса', 'Реакций за ход противника'], guns: ['Пушки', 'урон Залпа'], crew: ['Команда', 'карт за свой ход'], hull: ['Корпус', 'прочность'], souls: ['Души', 'Кракен — 3 Души'] };
  const tn = (t) => pc ? `<div class="tn"><b>${TN[t][0]}</b><em>${TN[t][1]}</em></div>` : '';
  const small = (t, from = 0) => `<div class="sr sr-${t}">${icon(t)}${tn(t)}${cells(k, t, { from, size: cs, gap })}${pc ? '' : val(t)}</div>`;
  const souls = k === 'dutch' ? `<div class="sr sr-souls"><img class="ic" src="${A}icons/flask.webp" alt="">${tn('souls')}${cells(k, 'souls', { size: cs, gap, max: 5 })}</div>` : '';
  const hull = `<div class="sr sr-hull">${icon('hull')}${tn('hull')}${cells(k, 'hull', { size: pc ? 22 : 9, gap: pc ? 3 : 1.5, numbers: pc })}${val('hull')}</div>`;
  const leg = pc ? `<div class="lgn"><img src="${A}icons/legend-crest-${k}-classic.webp" alt=""><div><b>Легенда</b><span>«${s.legend}»</span></div></div>`
    : `<div class="lgn" title="Легенда «${s.legend}»">${icon('legend')}</div>`;
  const head = `<header class="ph"><img class="emb" src="${A}svg/emblem-${k}.svg" alt=""><div class="pt"><h2>${pc ? s.name : NICK[k]}</h2>${pc ? `<span>${s.captain}</span>` : ''}</div><span class="hc">5</span>${leg}</header>`;
  const body = pc
    ? `<div class="rows">${hull}<div class="trio">${small('sails')}${small('guns')}${small('crew', 1)}${souls}</div></div>`
    : `<div class="rows">${hull}${small('sails')}${small('guns')}${small('crew', 1)}${souls}</div>`;
  return `<article class="plank p-${k} ${side}${sel ? ' sel' : ''}">${sel ? `<div class="capt">${pc ? 'Капитан «Жемчужины» на борту' : 'капитан на борту'}</div>` : ''}
  <img class="srib" src="${A}svg/ribbon-${side}-flag.svg" alt="${s.side}">
  ${head}${body}${actions ? `<footer class="pa">${actions}</footer>` : ''}
</article>`;
}
const volley = (pc) => `<button class="btn">${pc ? icon('volley') : ''}<span>Залп</span><span class="cost">${powder}1</span></button>`;
const sword = (pc) => `<button class="btn"><span>${pc ? 'Меч Тритона' : 'Меч'}</span><span class="cost">${powder}1</span></button>`;

const seaGap = (pc) => `<div class="gap">
  <svg class="gl" viewBox="0 0 100 40" preserveAspectRatio="none"><line x1="22" y1="2" x2="78" y2="38" class="dg"/><line x1="78" y1="2" x2="22" y2="38" class="dg"/>${pc ? '<line x1="25" y1="4" x2="25" y2="36" class="vo"/><line x1="75" y1="4" x2="75" y2="36" class="vo"/>' : ''}</svg>
  <span class="op l">↕ напротив</span><span class="fog"><s>по диагонали −1</s> Туман: только напротив</span><span class="op r">напротив ↕</span></div>`;

/* ——— phone ——— */
function phone(card) {
  const hand = HAND.map((c, i) => `<div class="hs${card && i === 1 ? ' up' : ''}">${face(c, 84, 'mini')}</div>`).join('');
  const body = `<body class="ph-b${card ? ' card-open' : ''}">
<div class="phone">
  <header class="top">
    <div class="phase"><div class="rnd">Раунд <b>1</b></div><div class="coins">${phase(true)}</div></div>
    <div class="seac">${face(FOG, 40, 'mini', 'tiny')}<div><span>Море · весь раунд</span><b>«Туман»</b><em>только напротив</em></div></div>
    <button class="gear">${UI.gear}</button>
  </header>
  <div class="mark"><div class="mk-h">Ход команды</div><div class="mk-s">${steps()}</div></div>
  <section class="shelf com"><b>Трюм Компании</b><div class="nests">${hold(4, 24)}</div><span class="n">4/8</span></section>
  <section class="sea">
    <div class="row">${plank('endeavour')}${plank('dutch')}</div>
    ${seaGap(false)}
    <div class="row">${plank('pearl', { sel: true, actions: volley(false) })}${plank('revenge', { actions: volley(false) + sword(false) })}</div>
  </section>
  <section class="shelf pir"><b>Трюм Пиратов</b><div class="nests">${hold(2, 24, 2)}</div><span class="n">2/8</span></section>
  <div class="under"><button class="btn swap">${UI.swap}Перестроение<span class="cost free">бесплатно</span></button><span class="deckline">меняет местами «Жемчужину» и «Месть»</span></div>
  <section class="hand"><div class="hand-h"><b>Рука «Жемчужины»</b><span>колода 19 · сброс 0 · сыграно <b>0 из 3</b></span></div><div class="cards">${hand}</div></section>
  <footer class="bar">
    <button class="tb">${UI.log}<span>Журнал</span></button><button class="tb">${UI.rules}<span>Правила</span></button><button class="tb">${UI.undo}<span>Отмена</span></button>
    <button class="btn red end">Ход окончен</button>
  </footer>
  ${card ? cardSheet() : ''}
</div>
</body>`;
  return page({ title: card ? 'B · Планшеты — карта' : 'B · Планшеты — телефон', css: 'b.css', body, w: 390, script: card ? 'document.querySelector(".veil").onclick=document.querySelector(".x").onclick=function(){location.href="phone.html"}' : `document.querySelectorAll('.hs').forEach(function(s){s.onclick=function(){location.href='phone-card.html'}})` });
}
const cardSheet = () => `<div class="veil"></div>
  <div class="sheet">
    <button class="x" aria-label="Закрыть">×</button>
    ${face(HAND[1], 318)}
    <div class="why">Цена <b>0</b> Пороха · сыграно <b>0 из 3</b><br>Приказ играют в свой ход; лимит карт = Команда</div>
    <button class="btn red play">Сыграть</button>
    <div class="row2"><button class="btn">Продать<span class="cost">+1 ${powder}</span></button><button class="btn">${UI.give}Передать «Мести»</button></div>
  </div>`;
write('B-planks/phone.html', phone(false));
write('B-planks/phone-card.html', phone(true));

/* ——— PC ——— */
const LOG = [['icon-powder', 'I·1', 'Пираты: +2 Пороха (Трюм) → 2.'], ['', 'I·1', '<i>Ход Пиратов.</i>'], ['icon-seaCard', 'I', 'Море: «Туман» (весь раунд). Только напротив.'],
  ['', 'I', '«Голландец» добирает 5 карт.'], ['', 'I', '«Индевор» добирает 5 карт.'], ['', 'I', '«Месть» добирает 5 карт.'], ['', 'I', '«Жемчужина» добирает 5 карт.']];
function pc() {
  const hand = HAND.map((c) => face(c, 112, 'rich')).join('');
  const log = LOG.map(([ic, r, t]) => `<li>${ic ? `<img src="${A}svg/${ic}.svg" alt="">` : '<i class="dot"></i>'}<span class="r">${r}</span><span>${t}</span></li>`).join('');
  const body = `<body class="pc-b">
<div class="desk">
  <header class="pc-top">
    <div class="phase"><div class="rnd">Раунд <b>1</b></div><div class="coins">${phase(true)}</div></div>
    <section class="shelf com"><b>Трюм Компании</b><div class="nests">${hold(4, 24)}</div><span class="n">4/8</span></section>
    <div class="mark"><div class="mk-h">Ход команды</div><div class="mk-s">${steps()}</div></div>
    <div class="seac">
      <div class="sdeck"><img src="${A}cards/back-sea.webp" alt=""><b>16</b></div>
      ${face(FOG, 40, 'mini', 'tiny')}<div><span>Море · весь раунд</span><b>«Туман»</b><em>только напротив</em></div></div>
    <button class="gear">${UI.rules}</button><button class="gear">${UI.gear}</button>
  </header>
  <main class="sea">
    <div class="row">${plank('endeavour', { pc: true })}${plank('dutch', { pc: true })}</div>
    ${seaGap(true)}
    <div class="row">${plank('pearl', { pc: true, sel: true, actions: volley(true) + '<div class="plans"><span>Планы</span><i></i><i></i></div>' })}${plank('revenge', { pc: true, actions: volley(true) + sword(true) })}</div>
  </main>
  <aside class="log"><h3>Судовой журнал</h3><ul>${log}</ul><div class="lb"><button class="btn">Весь журнал</button><button class="btn">Скачать</button></div></aside>
  <section class="deckbar">
    <div class="left">
      <section class="shelf pir"><b>Трюм Пиратов</b><div class="nests">${hold(2, 26, 2)}</div><span class="n">2/8</span></section>
      <button class="btn swap">${UI.swap}Перестроение<span class="cost free">бесплатно</span></button>
      <div class="deckline"><b>Рука «Жемчужины»</b> · колода 19 · сброс 0 · сыграно <b>0 из 3</b></div>
    </div>
    <div class="cards">${hand}</div>
    <div class="end"><button class="btn undo">${UI.undo}Отмена</button><button class="btn red end">Ход окончен</button></div>
  </section>
</div>
</body>`;
  return page({ title: 'B · Планшеты — ПК', css: 'b.css', body, w: 1366 });
}
write('B-planks/pc.html', pc());
console.log('B written');
