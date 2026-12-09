// «Бортом к борту» — look 2. One neutral layout (from proto/look) for every style; a style is
// styles/<id>/style.css + styles/<id>/meta.js (palette, icon manner and hues, ship pictures, decor, animation skin).
// URL: table.html?style=<id>&screen=my|enemy|card|menu|win[&anim=volley|sink|legend]
(function () {
  const Q = new URLSearchParams(location.search);
  const STYLE = Q.get('style') || 'cinema';
  const SCREEN = Q.get('screen') || 'my';
  const ROOT = document.currentScript.src.replace(/kit\/kit\.js.*$/, '');
  const LOOK1 = ROOT + '../look/assets/';
  const PROTO = ROOT + '../proto/assets/';
  const G = window.GAME; // ../proto/shared/data.js (generated from data/game-data.json, read only)
  const byName = n => G.hand.concat(G.extra).find(c => c.name === n);
  const M = () => window.LOOK || {};
  const ic = (name, cls = '') => window.ICONS.icon(name, M().icon, cls);

  // ——— the one game state of every picture: round II, «Туман»; Pirates 5 Powder, Company 3 ———
  const SHIPS = {
    endeavour: { name: 'Индевор', full: '«Индевор»', hull: 10, max: 12, sails: 1, guns: 3, crew: 2, who: 'Ольга', seat: 'Игрок 3', ava: 'О' },
    dutch: { name: 'Голландец', full: '«Летучий голландец»', hull: 8, max: 11, sails: 3, guns: 2, crew: 2, who: 'Марк', seat: 'Игрок 4', ava: 'М', souls: 2 },
    pearl: { name: 'Жемчужина', full: '«Чёрная жемчужина»', hull: 9, max: 9, sails: 3, guns: 2, crew: 3, who: 'Вы', seat: 'Игрок 1', ava: 'В', legend: 'Джек ускользает' },
    revenge: { name: 'Месть', full: '«Месть королевы Анны»', hull: 9, max: 11, sails: 2, guns: 3, crew: 3, who: 'Аня', seat: 'Союзник', ava: 'А', fires: 1, ready: true }
  };
  const HAND = ['Ограбление банка', 'Бочки с порохом', 'Ядра', 'Безумный план', 'Чёрные паруса в ночи'];
  const HAND_ENEMY = ['Ловкость рук', 'Бочки с порохом', 'Ядра', 'Безумный план', 'Плотник'];
  const TYPE_KEY = { 'ЗАРЯД': 'charge', 'ПРИКАЗ': 'order', 'РЕМОНТ': 'repair', 'РЕАКЦИЯ': 'reaction' };
  const LOG = [
    ['volley', '«Месть» → «Голландец»', '3 урона по Корпусу'],
    ['fire', 'Пожар на «Мести»', '−1 Корпус'],
    ['powder', 'Пираты: доход', '+3 Пороха'],
    ['souls', '«Голландец»', '+1 Душа'],
    ['swap', 'Компания: Перестроение', '«Индевор» ⇄ «Голландец»'],
    ['legend', 'Раунд II · море', '«Туман»: только напротив']
  ];

  const shipSrc = (kind, mine) => {
    const s = M().ships || {}; const light = (s[kind] || s.light || 'day');
    const base = s.own ? ROOT + 'assets/ships/' : LOOK1 + 'ships/';
    return `${base}${kind}-${light}${mine ? '-r' : ''}.webp`;
  };
  const cardArt = scene => (M().cardArt ? M().cardArt(scene) : `${PROTO}cards/scene-${scene}.webp`);

  function shipEl(kind, mine, opts = {}) {
    const s = SHIPS[kind];
    const cells = Array.from({ length: s.max }, (_, i) => `<i class="${i < s.hull ? 'on' : ''}"></i>`).join('');
    const stat = (k, v, label) => `<span class="st st--${k}" aria-label="${label} ${v}">${ic(k)}<b>${v}</b></span>`;
    const badges = (s.fires ? `<span class="badge badge--fire" aria-label="Пожар ${s.fires}">${ic('fire')}<b>${s.fires}</b></span>` : '')
      + (s.souls ? `<span class="badge badge--souls" aria-label="Души ${s.souls}">${ic('souls')}<b>${s.souls}</b></span>` : '')
      + (s.legend ? `<span class="badge badge--legend is-ready" aria-label="Легенда готова">${ic('legend')}</span>` : '');
    return `<article class="ship ship--${kind} ${mine ? 'is-mine' : 'is-enemy'} ${opts.cls || ''}" data-ship="${kind}">
      <div class="plaque"><span class="pl-ava">${s.ava}</span><span class="pl-text"><b class="pl-name">${s.who}</b><small class="pl-seat">${s.seat}</small></span>${s.ready ? `<span class="pl-ready" aria-label="Готов">${ic('ready')}</span>` : ''}</div>
      <div class="ship-stage"><div class="ship-water"></div><div class="ship-shadow"></div><img class="ship-img" src="${shipSrc(kind, mine)}" alt="${s.full}" decoding="async"><div class="badges">${badges}</div></div>
      <div class="ship-info">
        <div class="hull">${ic('hull', 'hull-ic')}<b class="hull-n">${s.hull}</b><span class="hull-max">/${s.max}</span></div>
        <div class="ship-meta"><div class="ship-name">${s.name}</div>
          <div class="hull-track" aria-label="Корпус ${s.hull} из ${s.max}">${cells}</div>
          <div class="stats">${stat('sails', s.sails, 'Паруса')}${stat('guns', s.guns, 'Пушки')}${stat('crew', s.crew, 'Команда')}</div></div>
      </div>
    </article>`;
  }

  function holdEl(n, side) {
    const slots = Array.from({ length: 8 }, (_, i) => `<i class="pw ${i < n ? 'on' : ''}"></i>`).join('');
    return `<div class="hold hold--${side}" aria-label="Порох: ${n} из 8"><span class="hold-l">${ic('powder', 'hold-ic')}<span>Порох</span></span><span class="hold-slots">${slots}</span><span class="hold-n"><b>${n}</b>/8</span></div>`;
  }

  function cardEl(name, opts = {}) {
    const c = byName(name), t = TYPE_KEY[c.type];
    const cost = c.cost ? `<span class="card-cost">${ic('powder')}<b>${c.cost}</b></span>` : '';
    return `<div class="card card--${t} ${opts.cls || ''}" data-type="${t}"><div class="card-frame"><img class="card-art" src="${cardArt(c.scene)}" alt="" decoding="async"></div><div class="card-body"><span class="card-type">${c.type}</span><span class="card-name">${c.name}</span><span class="card-big">${c.big}</span></div>${cost}</div>`;
  }

  function seaEl() {
    const s = G.sea;
    return `<section class="sea">
      <div class="sea-card"><div class="sea-frame"><img class="sea-art" src="${cardArt('tuman')}" alt=""></div><div class="sea-text"><span class="sea-k">Море · весь раунд</span><b class="sea-name">${s.name}</b><span class="sea-rule">Залпы только по кораблю напротив</span></div></div>
      <div class="sea-deck"><span class="sea-deck-n">11</span><span class="sea-deck-l">карт моря</span><span class="sea-deck-s">колода</span></div>
    </section>`;
  }

  function logEl() {
    return `<section class="log" aria-label="Журнал"><div class="log-head">${ic('log')}<span>Журнал</span><small>раунд II</small></div>
      <ol class="log-list">${LOG.map(([i, a, b]) => `<li class="log-row log-row--${i}">${ic(i)}<span><b>${a}</b><small>${b}</small></span></li>`).join('')}</ol></section>`;
  }

  function topEl(enemy) {
    return `<header class="top">
      <div class="round"><span class="round-l">Раунд</span><b class="round-n">II</b><span class="round-pips"><i class="on"></i><i class="on now"></i><i></i><i></i><i></i></span></div>
      <div class="turn ${enemy ? 'turn--enemy' : 'turn--mine'}"><span class="turn-who">${enemy ? 'Ход Компании' : 'Ваш ход'}</span><span class="turn-sub">${enemy ? '«Индевор» стреляет' : 'Пираты · Действия'}</span></div>
      <div class="top-btns"><button class="btn-icon top-rules" aria-label="Правила">${ic('rules')}</button><button class="btn-icon top-set" aria-label="Настройки">${ic('settings')}</button></div>
    </header>`;
  }

  function reactEl() {
    const c = byName('Чёрные паруса в ночи');
    return `<section class="react" role="dialog" aria-label="Окно Реакции">
      <div class="react-head"><span class="react-k">${ic('volley')}Залп по вашему кораблю</span><span class="react-timer" aria-label="осталось 12 секунд"><svg viewBox="0 0 36 36"><circle class="rt-bg" cx="18" cy="18" r="15"/><circle class="rt-fg" cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="64 100"/></svg><b>12</b></span></div>
      <div class="react-duel">
        <div class="rd-ship rd-from"><img src="${shipSrc('endeavour', false)}" alt=""><span>«Индевор»</span></div>
        <div class="rd-arrow"><span class="rd-dmg"><b>4</b><small>урона</small></span></div>
        <div class="rd-ship rd-to"><img src="${shipSrc('pearl', true)}" alt=""><span>«Жемчужина»</span></div>
      </div>
      <div class="react-terms"><span class="term">${ic('guns')}Пушки <b>3</b></span><span class="term term--plus">«Ядра» <b>+1</b></span><span class="term term--res">${ic('hull')}Корпус 9 → <b>5</b></span></div>
      <div class="react-offer"><span class="ro-k">Можно ответить</span>
        <div class="ro-card is-picked">${cardEl('Чёрные паруса в ночи', { cls: 'is-plan' })}<span class="ro-from">из Плана</span></div>
        <p class="ro-text"><b>${c.name}</b> из Плана отменяет <b>любой</b> Залп по «Жемчужине».</p></div>
    </section>`;
  }

  function table(enemy) {
    const hand = (enemy ? HAND_ENEMY : HAND).map(n => {
      const c = byName(n); let cls = '';
      if (enemy) cls = c.type === 'РЕАКЦИЯ' ? 'is-playable' : 'is-off';
      return cardEl(n, { cls });
    }).join('');
    return `${topEl(enemy)}
    <section class="fleet fleet--enemy ${enemy ? 'is-active' : ''}" data-side="company">
      <div class="fleet-head"><span class="side-name"><i class="side-flag"></i>Компания</span>${holdEl(3, 'company')}</div>
      <div class="ships">${shipEl('endeavour', false, { cls: enemy ? 'is-acting' : '' })}${shipEl('dutch', false)}</div>
    </section>
    <aside class="side">${seaEl()}${logEl()}</aside>
    ${enemy ? reactEl() : ''}
    <section class="fleet fleet--mine ${enemy ? '' : 'is-active'}" data-side="pirates">
      <div class="ships">${shipEl('pearl', true, { cls: enemy ? 'is-target' : 'is-selected' })}${shipEl('revenge', true)}</div>
      <div class="fleet-head"><span class="side-name"><i class="side-flag"></i>Пираты</span>${holdEl(5, 'pirates')}</div>
      <div class="actions"><button class="btn btn--quiet act-swap" ${enemy ? 'disabled' : ''}>${ic('swap')}<span>Перестроение</span><small class="cost">${ic('powder')}<b>1</b><span>Порох</span></small></button><button class="btn btn--quiet act-volley" ${enemy ? 'disabled' : ''}>${ic('volley')}<span>Залп</span><small class="cost">${ic('powder')}<b>1</b><span>Порох</span></small></button></div>
    </section>
    <section class="hand" aria-label="Рука">${hand}</section>
    <footer class="bar"><button class="btn-icon bar-log">${ic('log')}<span>Журнал</span></button><button class="btn-icon bar-rules">${ic('rules')}<span>Правила</span></button>
      ${enemy ? `<button class="btn btn--quiet bar-skip">Пропустить</button><button class="btn btn--accent bar-main">Ответить</button>` : `<button class="btn btn--accent bar-main">${ic('ready', 'bar-ic')}Ход окончен</button>`}</footer>`;
  }

  function bigCard(name) {
    const c = byName(name), t = TYPE_KEY[c.type];
    return `<div class="bigcard card--${t}"><div class="bigcard-frame"><img class="bigcard-art" src="${cardArt(c.scene)}" alt=""></div><div class="bigcard-body">
      <span class="card-type">${c.type} · ${c.type === 'ПРИКАЗ' ? 'в свой ход' : c.type === 'ЗАРЯД' ? 'к своему Залпу' : 'в ход противника'}</span>
      <h2 class="bigcard-name">${c.name}</h2><b class="bigcard-big">${c.big}</b><p class="bigcard-text">${c.text}</p><p class="bigcard-flavor">${c.flavor}</p>
      ${c.cost ? `<span class="bigcard-cost">${ic('powder')}<b>${c.cost}</b></span>` : ''}</div></div>`;
  }

  function sheet() {
    return `<div class="scrim"></div><section class="sheet" role="dialog" aria-label="Карта"><div class="sheet-grip"></div>
      <div class="sheet-card">${bigCard('Бочки с порохом')}</div>
      <div class="sheet-side"><p class="sheet-hint">Выберите вражеский корабль. После розыгрыша в Трюме останется <b>3</b> Пороха.</p>
      <div class="sheet-btns"><button class="btn btn--quiet">Отмена</button><button class="btn btn--accent">Разыграть</button></div></div></section>`;
  }

  function menu() {
    return `<div class="menu">
      <div class="menu-scene"><img class="menu-ship menu-ship--a" src="${shipSrc('endeavour', false)}" alt=""><img class="menu-ship menu-ship--b" src="${shipSrc('pearl', true)}" alt=""></div>
      <div class="menu-title"><span class="menu-k">Пираты против Ост-Индской компании</span><h1>Бортом к&nbsp;борту</h1></div>
      <nav class="menu-nav"><button class="btn btn--accent">${ic('volley', 'nav-ic')}Играть</button><button class="btn btn--quiet">${ic('crew', 'nav-ic')}Игра по сети</button>
        <div class="menu-row"><button class="btn btn--quiet">${ic('rules', 'nav-ic')}Правила</button><button class="btn btn--quiet">${ic('settings', 'nav-ic')}Настройки</button></div></nav>
      <p class="menu-foot">2 на 2 · Карибы, 1720-е</p></div>`;
  }

  function win() {
    const row = (i, k, v) => `<li>${ic(i)}<span>${k}</span><b>${v}</b></li>`;
    return `<div class="win">
      <div class="win-scene"><img class="win-ship win-ship--a" src="${shipSrc('revenge', true)}" alt=""><img class="win-ship win-ship--b" src="${shipSrc('pearl', true)}" alt=""></div>
      <div class="win-title"><span class="win-k">Раунд VII · флот Компании на дне</span><h1>Победа</h1><span class="win-side"><i class="side-flag"></i>Пираты</span></div>
      <ul class="win-stats">${row('volley', 'Залпов', '14')}${row('hull', 'Урона по Корпусу', '31')}${row('legend', 'Легенда', '«Джек ускользает»')}${row('fire', 'Пожаров', '3')}</ul>
      <div class="win-best"><span class="pl-ava">А</span><span><small>Лучший залп</small><b>Аня, «Месть» → «Индевор»: 6</b></span></div>
      <nav class="win-nav"><button class="btn btn--accent">Ещё бой</button><button class="btn btn--quiet">${ic('log', 'nav-ic')}Журнал</button><button class="btn btn--quiet">В меню</button></nav></div>`;
  }

  function build() {
    const L = M();
    const root = document.createElement('div');
    root.className = `game look-${STYLE} screen-${SCREEN}`;
    const body = SCREEN === 'menu' ? menu() : SCREEN === 'win' ? win() : table(SCREEN === 'enemy') + (SCREEN === 'card' ? sheet() : '');
    root.innerHTML = `<div class="decor decor--back">${L.decorBack || ''}</div>` + body + `<div class="decor decor--front">${L.decorFront || ''}</div>`;
    document.body.appendChild(root);
    if (L.after) L.after(root);
    if (window.ANIM && Q.get('anim')) window.ANIM.ready(root, Q.get('anim'));
  }

  window.LOOKKIT = { shipEl, holdEl, cardEl, seaEl, bigCard, ic, SHIPS, STYLE, SCREEN, ROOT, LOOK1, PROTO, shipSrc, cardArt, build };
  document.write(`<link rel="stylesheet" href="${ROOT}styles/${STYLE}/style.css"><script src="${ROOT}styles/${STYLE}/meta.js"><\/script>`);
})();
