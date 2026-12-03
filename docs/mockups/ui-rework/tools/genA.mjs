// Direction A «Схема боя»: phone.html, phone-card.html, pc.html
import { A, SHIPS, LEG, HAND, FOG, face, hold, cells, icon, UI, page, write } from './lib.mjs';

const NICK = { pearl: 'Жемчужина', revenge: 'Месть', endeavour: 'Индевор', dutch: 'Голландец' };
const powder = `<img class="pw" src="${A}svg/icon-powder.svg" alt="">`;

/* ——— phase coins and turn steps ——— */
const PH = [['phaseSea', 'Карта<br>моря', 'done psea'], ['phasePirates', 'Ходят<br>Пираты', 'cur pir'], ['phaseCompany', 'Ходит<br>Компания', 'com']];
const arrow = '<svg class="ar" viewBox="0 0 14 10" width="14" height="10"><path d="M0 5h11M8 1.5 12 5l-4 3.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
const phase = () => PH.map(([ic, l, c], i) => `${i ? arrow : ''}<div class="phc ${c}"><div class="coin"><img src="${A}svg/icon-${ic}.svg" alt="">${c.includes('done') ? `<i class="ok">${UI.check}</i>` : ''}</div><span>${l}</span></div>`).join('');
const STEPS = [['Порох', '+2 в Трюм', 'done'], ['Добор', 'до 5 карт', 'done'], ['Действия', 'карты, Залп', 'cur']];
const steps = (long) => STEPS.map(([a, b, c], i) => `<div class="stp ${c}"><i class="num">${c === 'done' ? UI.check : i + 1}</i><span><b>${a}</b>${long ? `<em>${b}</em>` : ''}</span></div>`).join('');

/* ——— phone: collapsed plank strip ——— */
function strip(k, { sel = false, actions = '' } = {}) {
  const s = SHIPS[k], souls = k === 'dutch' ? `<span class="sv">${'<img class="ic" src="' + A + 'icons/flask.webp" alt="">'}<b>${s.now.souls}<small>/5</small></b></span>` : '';
  return `<div class="strip s-${k}${sel ? ' sel' : ''}" data-ship="${k}">
  ${sel ? '<div class="capt">капитан на борту</div>' : ''}
  <div class="st-h"><img class="emb" src="${A}svg/emblem-${k}.svg" alt=""><b class="nm">${NICK[k]}</b><span class="hc" title="карт в руке">5</span><div class="leg" title="Легенда «${s.legend}» не сыграна">${icon('legend')}</div></div>
  <div class="st-hull">${icon('hull')}${cells(k, 'hull', { size: 9, gap: 1.5, numbers: false })}<b>${s.now.hull}</b></div>
  <div class="st-sc"><span class="sv">${icon('sails')}<b>${s.now.sails}</b></span><span class="sv">${icon('guns')}<b>${s.now.guns}</b></span><span class="sv">${icon('crew')}<b>${s.now.crew}</b></span>${souls}</div>
  ${actions ? `<div class="st-a">${actions}</div>` : ''}
</div>`;
}
const volley = `<button class="btn"><span>Залп</span><span class="cost">${powder}1</span></button>`;
const sword = `<button class="btn"><span>Меч</span><span class="cost">${powder}1</span></button>`;

/* ——— the Scheme: nests, tokens, arrows ——— */
function scheme(W, H, nw, nh, mid, opts = {}) {
  // nests at the four corners of the field; middle band of height `mid`
  const x2 = W - nw, y2 = nh + mid, cx = W / 2, cy = nh + mid / 2;
  const nest = (k, x, y, side) => `<div class="nst ${side}${k === 'pearl' ? ' me' : ''}" style="left:${x}px;top:${y}px;width:${nw}px;height:${nh}px"><img src="${A}art/token-ship-${k}.webp" alt=""><span>${NICK[k]}</span></div>`;
  const ax = nw / 2, bx = W - nw / 2;
  const svg = `<svg class="lines" viewBox="0 0 ${W} ${y2 + nh}" width="${W}" height="${y2 + nh}">
    <defs><marker id="ah${opts.id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="#3a2410"/></marker>
    <marker id="ahr${opts.id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.4" markerHeight="4.4" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="#a3281c"/></marker></defs>
    <line x1="${nw - 6}" y1="${nh - 4}" x2="${x2 + 6}" y2="${y2 + 4}" class="dg"/>
    <line x1="${x2 + 6}" y1="${nh - 4}" x2="${nw - 6}" y2="${y2 + 4}" class="dg"/>
    <line x1="${ax}" y1="${y2 - 4}" x2="${ax}" y2="${nh + 4}" class="op hit" marker-end="url(#ahr${opts.id})"/>
    <line x1="${bx}" y1="${nh + 4}" x2="${bx}" y2="${y2 - 4}" class="op" marker-start="url(#ah${opts.id})" marker-end="url(#ah${opts.id})"/>
  </svg>`;
  const tagO = (x) => `<div class="tag op-t" style="left:${x}px;top:${cy}px">напротив</div>`;
  return `<div class="field" style="width:${W}px;height:${y2 + nh}px">${svg}
    ${nest('endeavour', 0, 0, 'com')}${nest('dutch', x2, 0, 'com')}${nest('pearl', 0, y2, 'pir')}${nest('revenge', x2, y2, 'pir')}
    <img class="rib rc" src="${A}svg/ribbon-company-flag.svg" alt="КОМПАНИЯ" style="left:${cx}px;top:${nh + 1}px">
    <img class="rib rp" src="${A}svg/ribbon-pirates-flag.svg" alt="ПИРАТЫ" style="left:${cx}px;top:${y2 - 1}px">
    ${tagO(ax)}${tagO(bx)}
    <div class="tag dg-t" style="left:${cx}px;top:${cy}px"><s>по диагонали −1</s><em>Туман: нельзя</em></div>
  </div>`;
}

/* ——— phone ——— */
function phone(card) {
  const hand = HAND.map((c, i) => `<div class="hc-slot${card && i === 1 ? ' up' : ''}" data-i="${i}">${face(c, 70, 'mini')}</div>`).join('');
  const body = `<body class="ph${card ? ' card-open' : ''}">
<div class="phone">
  <header class="top">
    <div class="phase"><div class="lbl"><span>Раунд</span><b>1</b></div>${phase()}</div>
    <div class="tools"><button class="tb">${UI.log}<span>Журнал</span></button><button class="tb">${UI.rules}<span>Правила</span></button><button class="tb">${UI.gear}<span>Меню</span></button></div>
  </header>

  <section class="hold-row com"><div class="hl"><b>Трюм Компании</b><span>общий · 4 из 8</span></div><div class="nests">${hold(4, 24)}</div></section>
  <section class="planks">${strip('endeavour')}${strip('dutch')}</section>

  <section class="scheme">
    <div class="sch-l">
      <div class="sch-t"><b>Схема боя</b><span>жетоны — места кораблей</span></div>
      ${scheme(248, 0, 88, 60, 78, { id: 'p' })}
      <button class="btn swap">${UI.swap}<span>Перестроение</span><span class="cost free">бесплатно</span></button>
    </div>
    <aside class="sea">
      <div class="sl">Колода моря</div>
      <div class="deck"><img src="${A}cards/back-sea.webp" alt=""><img src="${A}cards/back-sea.webp" alt=""><img src="${A}cards/back-sea.webp" alt=""><b>16</b></div>
      <div class="sl">Карта моря</div>
      ${face(FOG, 78, 'mini', 'seac')}
      <div class="sea-cap"><b>весь раунд</b>только напротив</div>
    </aside>
  </section>

  <section class="planks">${strip('pearl', { sel: true, actions: volley })}${strip('revenge', { actions: volley + sword })}</section>
  <section class="hold-row pir"><div class="hl"><b>Трюм Пиратов</b><span>общий · 2 из 8</span></div><div class="nests">${hold(2, 24, 2)}</div></section>

  <section class="hand">
    <div class="hand-h"><b>Рука «Жемчужины»</b><span>колода 19 · сброс 0 · сыграно <b>0 из 3</b></span></div>
    <div class="cards">${hand}</div>
  </section>

  <footer class="turn">
    <div class="tl">Ход команды</div>
    <div class="steps">${steps(false)}</div>
    <button class="btn undo" title="Отменить">${UI.undo}</button>
    <button class="btn red end"><i class="num">4</i>Ход окончен</button>
  </footer>
  ${card ? cardSheet() : ''}
</div>
</body>`;
  return page({ title: card ? 'A · Схема боя — карта' : 'A · Схема боя — телефон', css: 'a.css', body, w: 390, script: card ? '' : PHONE_JS });
}
const c = HAND[1];
const cardSheet = () => `<div class="veil"></div>
  <div class="sheet">
    <button class="x" aria-label="Закрыть">×</button>
    ${face(c, 318)}
    <div class="why"><span>Цена <b>0</b> Пороха</span><span>Приказ: сыграно <b>0 из 3</b> — лимит = Команда</span></div>
    <button class="btn red play">Сыграть</button>
    <div class="row2"><button class="btn">Продать<span class="cost">+1 ${powder}</span></button><button class="btn">${UI.give}Передать «Мести»</button></div>
  </div>`;
const PHONE_JS = `document.querySelectorAll('.hc-slot').forEach(function(s){s.onclick=function(){location.href='phone-card.html'}});`;

write('A-scheme/phone.html', phone(false));
write('A-scheme/phone-card.html', phone(true).replace("<title>", "<title>").replace('</body>', '<script>document.querySelector(".veil").onclick=document.querySelector(".x").onclick=function(){location.href="phone.html"}</script></body>'));

/* ——— PC: full mini boards ——— */
const TR = { sails: ['Паруса', 'Реакций за ход противника'], crew: ['Команда', 'карт за свой ход'], guns: ['Пушки', 'урон Залпа'], hull: ['Корпус', 'прочность · 0 — тонет'] };
function row(k, t) {
  const from = t === 'crew' ? 1 : 0;
  if (t === 'hull') return `<div class="tr tr-hull">${icon(t)}<div class="hw"><div class="tn"><b>${TR[t][0]}</b><em>${TR[t][1]}</em></div>${cells(k, t, { from, size: 21, gap: 3 })}</div></div>`;
  return `<div class="tr tr-${t}">${icon(t)}<div class="tn"><b>${TR[t][0]}</b><em>${TR[t][1]}</em></div>${cells(k, t, { from, size: 21, gap: 3 })}</div>`;
}
function board(k, { sel = false, actions = '' } = {}) {
  const s = SHIPS[k], side = s.side === 'ПИРАТЫ' ? 'pirates' : 'company';
  const souls = k === 'dutch' ? `<div class="tr tr-souls"><img class="ic" src="${A}icons/flask.webp" alt=""><div class="tn"><b>Души</b><em>Кракен — 3 Души</em></div>${cells(k, 'souls', { size: 21, gap: 3, max: 5 })}</div>` : '';
  const fires = side === 'company' ? `<div class="fires"><span>Пожары</span><i></i><i></i><i></i></div>` : '';
  return `<article class="board b-${k} ${side}${sel ? ' sel' : ''}">
  ${sel ? '<div class="capt">капитан на борту · ваш ход</div>' : ''}
  <header class="bh"><div class="embw"><img class="emb" src="${A}svg/emblem-${k}.svg" alt=""><img class="brib" src="${A}svg/ribbon-${side}-flag.svg" alt="${s.side}"></div><div class="bt"><h2>${s.name}</h2><span>${s.captain}</span></div><div class="lg-slot"><img src="${A}icons/legend-crest-${k}-classic.webp" alt=""><div><b>Легенда</b><span>«${s.legend}»</span></div></div></header>
  <div class="tracks">${row(k, 'sails')}${row(k, 'crew')}${row(k, 'guns')}
    <div class="ab"><b>Особенности</b>${s.abilities.map(a => `<span>${a.name}</span>`).join('')}</div>${souls}</div>
  ${row(k, 'hull')}
  <footer class="bf">${actions}${fires}<div class="hand-n"><span class="hc">5</span>в руке</div></footer>
</article>`;
}
const pvolley = `<button class="btn">${icon('volley')}<span>Залп</span><span class="cost">${powder}1</span></button>`;
const psword = `<button class="btn"><span>Меч Тритона</span><span class="cost">${powder}1</span></button>`;
const plans = `<div class="plans"><span>Планы</span><i></i><i></i></div>`;

function pc() {
  const hand = HAND.map((c) => face(c, 106, 'rich')).join('');
  const body = `<body class="pc">
<div class="desk">
  <header class="pc-top">
    <div class="who"><b>Раунд 1</b><span>Ходят Пираты · «Жемчужина»: выберите карту или действие</span></div>
    <div class="tools"><button class="btn">${UI.log}Журнал</button><button class="btn">${UI.rules}Правила</button><button class="btn">${UI.gear}Меню</button></div>
  </header>
  <div class="col cl" style="grid-column:1;grid-row:2">${board('endeavour')}${board('pearl', { sel: true, actions: pvolley + plans })}</div>
  <div class="col cr" style="grid-column:3;grid-row:2">${board('dutch')}${board('revenge', { actions: pvolley + psword })}</div>
  <main class="sheet-map" style="grid-column:2;grid-row:2">
    <div class="hold-row com"><div class="hl"><b>Трюм Компании</b><span>общий · 4 из 8</span></div><div class="nests">${hold(4, 28)}</div></div>
    <div class="mid">
      <div class="plates">
        <div class="plate ph-plate"><h3>Фаза раунда</h3><div class="phase v">${phase()}</div></div>
        <div class="plate turn-plate"><h3>Ход команды</h3><div class="steps v">${steps(true)}<div class="stp"><i class="num">4</i><span><b>«Ход окончен»</b><em>ходит Компания</em></span></div></div></div>
        <div class="plate joint"><h3>Совместный залп +1</h3><p>второй корабль бьёт ту же цель — +1 урон, один раз за ход</p></div>
      </div>
      <div class="sch">
        <div class="sch-t"><b>Схема боя</b><span>жетоны — места; планшеты не двигаются</span></div>
        ${scheme(276, 0, 116, 84, 120, { id: 'c' })}
        <button class="btn swap">${UI.swap}<span>Перестроение</span><span class="cost free">бесплатно</span></button>
      </div>
      <div class="sea">
        <div class="sl">Колода моря</div>
        <div class="deck"><img src="${A}cards/back-sea.webp" alt=""><img src="${A}cards/back-sea.webp" alt=""><img src="${A}cards/back-sea.webp" alt=""><b>16</b></div>
        <div class="sl">Карта моря</div>
        ${face(FOG, 116, 'rich', 'seac')}
        <div class="sl eff">Эффекты хода</div><div class="eff-slot">пусто</div>
      </div>
    </div>
    <div class="hold-row pir"><div class="hl"><b>Трюм Пиратов</b><span>общий · 2 из 8 · +2 в этот ход</span></div><div class="nests">${hold(2, 28, 2)}</div></div>
  </main>
  <section class="pc-hand">
    <div class="hand-h"><b>Рука «Жемчужины»</b><span>колода 19</span><span>сброс 0</span><span>сыграно <b>0 из 3</b></span><button class="btn give">${UI.give}Передать «Мести»</button></div>
    <div class="cards">${hand}</div>
    <div class="end-box"><button class="btn undo">${UI.undo}Отмена</button><button class="btn red end"><i class="num">4</i>Ход окончен</button></div>
  </section>
</div>
</body>`;
  return page({ title: 'A · Схема боя — ПК', css: 'a.css', body, w: 1366 });
}
write('A-scheme/pc.html', pc());
console.log('A written');

/* ——— phone: a plank tapped open (the full mini board + abilities in full) ——— */
{
  const k = 'pearl', s = SHIPS[k];
  let html = phone(false);
  const sheet = `<div class="veil"></div>
  <div class="bsheet">
    <div class="grab"></div>
    ${board(k, { sel: true, actions: pvolley + plans })}
    <div class="abil">${s.abilities.map(a => `<div><b>${a.name}</b><p>${a.text}</p></div>`).join('')}
      <div><b>Легенда «${s.legend}» · раз за игру</b><p>${LEG[k].text}</p></div></div>
  </div>`;
  html = html.replace('<body class="ph">', '<body class="ph board-open">').replace(/\n<\/div>\n<\/body>/, `\n${sheet}\n</div>\n</body>`)
    .replace('<title>A · Схема боя — телефон</title>', '<title>A · Схема боя — планшет</title>');
  write('A-scheme/phone-board.html', html);
}
