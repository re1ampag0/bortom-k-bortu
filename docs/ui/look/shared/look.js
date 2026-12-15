// «Бортом к борту» — look prototypes. One neutral table layout for every style; a style is its CSS (styles/<id>/style.css)
// and its meta (styles/<id>/meta.js: palette, fonts, ships light, card mode, decor). Static mock: no game logic.
// URL: table.html?style=<id>&screen=my|enemy|card|menu
(function () {
  const Q = new URLSearchParams(location.search);
  const STYLE = Q.get('style') || 'print';
  const SCREEN = Q.get('screen') || 'my';
  const ROOT = document.currentScript.src.replace(/shared\/look\.js.*$/, '');
  const A = ROOT + 'assets/';
  const PROTO = ROOT + '../proto/assets/';
  const G = window.GAME; // ../proto/shared/data.js (generated from data/game-data.json, read only)

  const esc = s => String(s);
  const byName = n => G.hand.concat(G.extra).find(c => c.name === n);

  // ——— line icons (24 × 24, currentColor) ———
  const LINE = {
    hull: '<path d="M2.5 10.5h19l-2.6 7.4a2.6 2.6 0 0 1-2.5 1.8H7.6a2.6 2.6 0 0 1-2.5-1.8Z" fill="currentColor"/><path d="M12 2.5v8M8 6h8" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>',
    sails: '<path d="M11 2.5v19" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M5 5h12c-1.6 3.6-1.6 7.4 0 11H5c1.6-3.6 1.6-7.4 0-11Z" fill="currentColor"/>',
    guns: '<path d="M3 10.6 17.6 6.2l1 3.4L5.3 15Z" fill="currentColor"/><circle cx="20" cy="7.4" r="1.9" fill="currentColor"/><circle cx="9" cy="17" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/>',
    crew: '<circle cx="12" cy="7.2" r="4" fill="currentColor"/><path d="M3.6 21.5c.6-4.8 4-7.4 8.4-7.4s7.8 2.6 8.4 7.4Z" fill="currentColor"/>',
    powder: '<path d="M6.5 3.5h11c1.3 2.6 2 5.4 2 8.5s-.7 5.9-2 8.5h-11c-1.3-2.6-2-5.4-2-8.5s.7-5.9 2-8.5Z" fill="currentColor"/><path d="M5 8.5h14M5 15.5h14" stroke="var(--ic-cut, #0006)" stroke-width="1.6"/>',
    log: '<path d="M5 3h11l3 3v15H5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8.5 10h7M8.5 14h7M8.5 18h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    rules: '<path d="M12 6c-2.6-1.8-5.6-2.2-9-1.6v14c3.4-.6 6.4-.2 9 1.6 2.6-1.8 5.6-2.2 9-1.6v-14C17.6 3.8 14.6 4.2 12 6Zm0 0v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    swap: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    volley: '<path d="m12 2 2.2 5.6L20 5.5l-2.4 5.6L22 14l-6 .9.6 6.1-4.6-4-4.6 4 .6-6.1-6-.9 4.4-2.9L4 5.5l5.8 2.1Z" fill="currentColor"/>',
    fire: '<path d="M12 2.5c1 3.6 5.5 5.6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.6 1.2-4 2.4-5.2.2 1.6.9 2.6 1.9 3C10.4 8.6 11 5.6 12 2.5Z" fill="currentColor"/>'
  };
  const ENGR = { hull: 'hull', sails: 'sails', guns: 'guns', crew: 'crew', powder: 'powder', log: 'plan', rules: 'legend', volley: 'volley', fire: 'fire' };
  const icon = (name, cls = '') => {
    const M = window.LOOK || {};
    if (M.icons === 'engraved' && ENGR[name]) return `<img class="ic ic-${name} ic--engr ${cls}" src="${PROTO}svg/icon-${ENGR[name]}.svg" alt="">`;
    return `<svg class="ic ic-${name} ${cls}" viewBox="0 0 24 24" aria-hidden="true">${LINE[name] || ''}</svg>`;
  };

  // ——— the one game state of every picture (round II, Pirates' turn, «Туман», Pirates' Hold 5 of 8) ———
  const SHIPS = {
    endeavour: { name: 'Индевор', full: '«Индевор»', hull: 10, max: 12, sails: 1, guns: 3, crew: 2, who: 'Игрок 3' },
    dutch: { name: 'Голландец', full: '«Летучий голландец»', hull: 8, max: 11, sails: 3, guns: 2, crew: 2, who: 'Игрок 4' },
    pearl: { name: 'Жемчужина', full: '«Чёрная жемчужина»', hull: 9, max: 9, sails: 3, guns: 2, crew: 3, who: 'Вы' },
    revenge: { name: 'Месть', full: '«Месть королевы Анны»', hull: 9, max: 11, sails: 2, guns: 3, crew: 3, who: 'Союзник', fires: 1 }
  };
  const HAND = ['Ограбление банка', 'Бочки с порохом', 'Ядра', 'Безумный план', 'Чёрные паруса в ночи'];
  const HAND_ENEMY = ['Ловкость рук', 'Бочки с порохом', 'Ядра', 'Безумный план', 'Чёрные паруса в ночи'];
  const TYPE_KEY = { 'ЗАРЯД': 'charge', 'ПРИКАЗ': 'order', 'РЕМОНТ': 'repair', 'РЕАКЦИЯ': 'reaction' };

  const shipSrc = (kind, mine) => {
    const M = window.LOOK || {}; const light = (M.shipLight && (M.shipLight[kind] || M.shipLight.all)) || 'day';
    return `${A}ships/${kind}-${light}${mine ? '-r' : ''}.webp`;
  };

  function shipEl(kind, mine, opts = {}) {
    const s = SHIPS[kind];
    const cells = Array.from({ length: s.max }, (_, i) => `<i class="${i < s.hull ? 'on' : ''}"></i>`).join('');
    const stat = (k, v, label) => `<span class="st st--${k}" title="${label}">${icon(k)}<b>${v}</b></span>`;
    return `<article class="ship ship--${kind} ${mine ? 'is-mine' : 'is-enemy'} ${opts.cls || ''}" data-ship="${kind}">
      <div class="ship-who">${s.who}</div>
      <div class="ship-stage"><div class="ship-shadow"></div><img class="ship-img" src="${shipSrc(kind, mine)}" alt="${s.full}" decoding="async">${s.fires ? `<span class="ship-fire">${icon('fire')}<b>${s.fires}</b></span>` : ''}</div>
      <div class="ship-info">
        <div class="hull"><b class="hull-n">${s.hull}</b><span class="hull-max">/${s.max}</span></div>
        <div class="ship-meta"><div class="ship-name">${s.name}</div>
          <div class="hull-track" aria-label="Корпус ${s.hull} из ${s.max}">${cells}</div>
          <div class="stats">${stat('sails', s.sails, 'Паруса')}${stat('guns', s.guns, 'Пушки')}${stat('crew', s.crew, 'Команда')}</div></div>
      </div>
    </article>`;
  }

  function holdEl(n, side, label) {
    const slots = Array.from({ length: 8 }, (_, i) => `<i class="pw ${i < n ? 'on' : ''}"></i>`).join('');
    return `<div class="hold hold--${side}" aria-label="${label}: ${n} из 8"><span class="hold-l">${icon('powder', 'hold-ic')}${label}</span><span class="hold-slots">${slots}</span><span class="hold-n"><b>${n}</b>/8</span></div>`;
  }

  function cardEl(name, opts = {}) {
    const c = byName(name), M = window.LOOK || {}, t = TYPE_KEY[c.type];
    const cost = c.cost ? `<span class="card-cost">${icon('powder')}<b>${c.cost}</b></span>` : '';
    const art = `<img class="card-art" src="${A}cards/${c.scene}.webp" alt="" decoding="async">`;
    return `<div class="card card--${t} ${opts.cls || ''}" data-type="${t}">${art}<div class="card-body"><span class="card-type">${c.type}</span><span class="card-name">${c.name}</span><span class="card-big">${c.big}</span></div>${cost}</div>`;
  }

  function seaEl(big) {
    const s = G.sea;
    return `<section class="sea ${big ? 'sea--big' : ''}">
      <div class="sea-card"><img class="sea-art" src="${A}cards/tuman.webp" alt=""><div class="sea-text"><span class="sea-k">Море · весь раунд</span><b class="sea-name">${s.name}</b><span class="sea-rule">Залпы только по кораблю напротив</span></div></div>
      <div class="sea-deck"><span class="sea-deck-n">11</span><span class="sea-deck-l">в колоде моря</span></div>
    </section>`;
  }

  function topEl(enemy) {
    return `<header class="top">
      <div class="round"><span class="round-l">Раунд</span><b class="round-n">II</b></div>
      <div class="turn ${enemy ? 'turn--enemy' : 'turn--mine'}"><span class="turn-who">${enemy ? 'Ход Компании' : 'Ваш ход'}</span><span class="turn-sub">${enemy ? '«Индевор» стреляет' : 'Пираты · Действия'}</span></div>
      <button class="btn-icon menu-btn" aria-label="Меню">${icon('menu')}</button>
    </header>`;
  }

  function table(enemy) {
    const prompt = enemy ? `<div class="prompt"><span class="prompt-k">Залп по вашему кораблю</span><b>«Индевор» → «Жемчужина»: 3 урона</b><span>Ответьте Реакцией или пропустите</span></div>` : '';
    const hand = (enemy ? HAND_ENEMY : HAND).map((n, i) => {
      const c = byName(n); let cls = '';
      if (enemy) cls = c.type === 'РЕАКЦИЯ' ? (n === 'Чёрные паруса в ночи' ? 'is-playable is-picked' : 'is-playable') : 'is-off';
      return cardEl(n, { cls });
    }).join('');
    return `${topEl(enemy)}
    <section class="fleet fleet--enemy ${enemy ? 'is-active' : ''}" data-side="company">
      <div class="fleet-head"><span class="side-name"><i class="side-flag"></i>Компания</span>${holdEl(3, 'company', 'Трюм')}</div>
      <div class="ships">${shipEl('endeavour', false, { cls: enemy ? 'is-acting' : '' })}${shipEl('dutch', false)}</div>
    </section>
    ${seaEl(false)}
    ${prompt}
    <section class="fleet fleet--mine ${enemy ? '' : 'is-active'}" data-side="pirates">
      <div class="ships">${shipEl('pearl', true, { cls: enemy ? 'is-target' : 'is-selected' })}${shipEl('revenge', true)}</div>
      <div class="fleet-head"><span class="side-name"><i class="side-flag"></i>Пираты</span>${holdEl(5, 'pirates', 'Трюм')}</div>
      <div class="actions"><button class="btn btn--quiet act-swap">${icon('swap')}<span>Перестроение</span><small>бесплатно</small></button><button class="btn btn--quiet act-volley" ${enemy ? 'disabled' : ''}>${icon('volley')}<span>Залп</span><small>1 Порох</small></button></div>
    </section>
    <section class="hand" aria-label="Рука">${hand}</section>
    <footer class="bar"><button class="btn-icon bar-log">${icon('log')}<span>Журнал</span></button><button class="btn-icon bar-rules">${icon('rules')}<span>Правила</span></button>
      ${enemy ? `<button class="btn btn--quiet bar-skip">Пропустить</button><button class="btn btn--accent bar-main">Ответить</button>` : `<button class="btn btn--accent bar-main">Ход окончен</button>`}</footer>`;
  }

  function bigCard(name) {
    const c = byName(name), t = TYPE_KEY[c.type], M = window.LOOK || {};
    if (M.cards === 'face') return `<img class="card-face" src="${PROTO}cards/face-${c.scene}.webp" alt="${c.name}">`;
    return `<div class="bigcard card--${t}"><img class="bigcard-art" src="${A}cards/${c.scene}.webp" alt=""><div class="bigcard-body">
      <span class="card-type">${c.type} · ${c.type === 'ПРИКАЗ' ? 'в свой ход' : c.type === 'ЗАРЯД' ? 'к своему Залпу' : 'в ход противника'}</span>
      <h2 class="bigcard-name">${c.name}</h2><b class="bigcard-big">${c.big}</b><p class="bigcard-text">${c.text}</p><p class="bigcard-flavor">${c.flavor}</p>
      ${c.cost ? `<span class="bigcard-cost">${icon('powder')}<b>${c.cost}</b> Пороха</span>` : ''}</div></div>`;
  }

  function sheet() {
    return `<div class="scrim"></div><section class="sheet" role="dialog" aria-label="Карта"><div class="sheet-grip"></div>
      <div class="sheet-card">${bigCard('Бочки с порохом')}</div>
      <div class="sheet-side"><p class="sheet-hint">Цель — вражеский корабль. После розыгрыша в Трюме останется <b>3</b> Пороха.</p>
      <div class="sheet-btns"><button class="btn btn--quiet">Отмена</button><button class="btn btn--accent">Разыграть</button></div></div></section>`;
  }

  function menu() {
    return `<div class="menu">
      <div class="menu-scene"><img class="menu-ship menu-ship--a" src="${shipSrc('endeavour', false)}" alt=""><img class="menu-ship menu-ship--b" src="${shipSrc('pearl', true)}" alt=""></div>
      <div class="menu-title"><span class="menu-k">Пираты против Ост-Индской компании</span><h1>Бортом к&nbsp;борту</h1></div>
      <nav class="menu-nav"><button class="btn btn--accent">Играть</button><button class="btn btn--quiet">Игра по сети</button><button class="btn btn--quiet">Правила</button><button class="btn btn--quiet">Настройки</button></nav>
      <p class="menu-foot">2 на 2 · Карибы, 1720-е</p></div>`;
  }

  function build() {
    const M = window.LOOK || {};
    const root = document.createElement('div');
    root.className = `game look-${STYLE} screen-${SCREEN}`;
    root.innerHTML = `<div class="decor decor--back">${M.decorBack || ''}</div>` + (SCREEN === 'menu' ? menu() : table(SCREEN === 'enemy') + (SCREEN === 'card' ? sheet() : '')) + `<div class="decor decor--front">${M.decorFront || ''}</div>`;
    document.body.appendChild(root);
    if (M.after) M.after(root);
  }

  window.LOOKKIT = { shipEl, holdEl, cardEl, seaEl, bigCard, icon, SHIPS, STYLE, SCREEN, ROOT, A, PROTO, build };
  // style files (loaded before body parses)
  document.write(`<link rel="stylesheet" href="${ROOT}styles/${STYLE}/style.css"><script src="${ROOT}styles/${STYLE}/meta.js"><\/script>`);
})();
