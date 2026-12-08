// One engine for every prototype style: builds the same screens from shared/data.js (copied from data/game-data.json).
// A style only adds CSS (styles/<x>/tokens.css + style.css) and, if it wants, window.STYLE = { icons, decor() }.
// ?screen=01-menu … 11-end   ?notch=1 (emulated cut-outs)   ?q=low (cheap mode)   ?motion=off
(function () {
  'use strict';
  const G = window.GAME, S = window.STYLE || {};
  const P = new URLSearchParams(location.search);
  const R = document.documentElement;
  R.dataset.notch = P.get('notch') === '1' ? '1' : '0';
  R.dataset.quality = P.get('q') === 'low' ? 'low' : (R.dataset.quality || 'high');
  if (P.get('motion') === 'off') R.dataset.motion = 'off';
  const SCREEN = P.get('screen') || '03-table-my';
  R.dataset.screen = SCREEN;
  const A = S.assets || '../../assets/';
  const app = document.getElementById('app') || document.body.appendChild(Object.assign(document.createElement('main'), { id: 'app', className: 'app' }));

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const plain = (html) => String(html).replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '');
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const SHORT = { 'Ж': 'Жемчужина', 'М': 'Месть', 'И': 'Индевор', 'Г': 'Голландец' };
  const KEY = { 'Ж': 'pearl', 'М': 'revenge', 'И': 'endeavour', 'Г': 'dutch' };
  const TYPE = {
    'ЗАРЯД': { key: 'charge', when: 'к своему Залпу' }, 'ПРИКАЗ': { key: 'order', when: 'в свой ход' },
    'РЕМОНТ': { key: 'repair', when: 'в свой ход' }, 'РЕАКЦИЯ': { key: 'reaction', when: 'в ход противника' },
  };
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

  // Own line icons (24×24, currentColor) — for small sizes; the printed engraved SVGs are used from 24 px up when a style asks.
  const PATHS = {
    hull: 'M3 14h18l-2.6 5.5H5.6z M12 3v11 M12 4.5l6 7.5h-6',
    sails: 'M7 3v17 M7 4c6 1.5 10 6 10.5 13H7',
    guns: 'M3.5 13.5l11-5.5 2.6 3.2-10.4 6z M7.5 19.5a2.2 2.2 0 1 0 .01 0 M17.5 8.5l3-1.2',
    crew: 'M12 3.5a3.2 3.2 0 1 0 .01 0 M5.5 20.5c0-4.2 3-6.6 6.5-6.6s6.5 2.4 6.5 6.6',
    powder: 'M7.2 3.5h9.6c1.7 4.5 1.7 12.5 0 17H7.2c-1.7-4.5-1.7-12.5 0-17z M5.8 9h12.4 M5.8 15h12.4',
    cards: 'M4.5 7h10v13.5h-10z M8.5 3.5h11V17',
    legend: 'M12 3l2.6 5.6 6.1.7-4.5 4.1 1.2 6L12 16.5l-5.4 2.9 1.2-6L3.3 9.3l6.1-.7z',
    sea: 'M2 9.5c3-3 5 3 8 0s5 3 8 0 3-1 4-1 M2 15.5c3-3 5 3 8 0s5 3 8 0 3-1 4-1',
    book: 'M3.5 5c3.2-1 6.2-.8 8.5 1 2.3-1.8 5.3-2 8.5-1v14c-3.2-1-6.2-.8-8.5 1-2.3-1.8-5.3-2-8.5-1z M12 6v14',
    log: 'M6 3.5h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z M9.5 8.5h6 M9.5 12.5h6 M9.5 16.5h3.5',
    menu: 'M4 7h16 M4 12h16 M4 17h16',
    eye: 'M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12z M12 9.3a2.7 2.7 0 1 0 .01 0',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    reaction: 'M12 3l7.5 3v5.2c0 5-3.2 8.2-7.5 9.8-4.3-1.6-7.5-4.8-7.5-9.8V6z',
    volley: 'M3 15.5l10.5-5.5 2.4 3.2L6 18.5z M17.5 9l2.2-3.2 M19.2 12.2h3.3 M18.2 15.4l2.4 2',
    swap: 'M6 8h12.5l-3.5-3.5 M18 16H5.5L9 19.5',
    bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l2 2H4z M10 20.5a2 2 0 0 0 4 0',
    close: 'M6 6l12 12M18 6L6 18',
    fire: 'M12 3c1.2 4.2 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4.4 3-6.2 1 2 2 2.2 3 2.2 0-3-1.2-5 0-7z',
    anchor: 'M12 4.5a2 2 0 1 0 .01 0 M12 6.5v14 M5 13c0 4.2 3 7.5 7 7.5s7-3.3 7-7.5 M8 10h8',
    back: 'M15 5l-7 7 7 7',
    up: 'M6 15l6-6 6 6',
    flag: 'M5.5 21V4 M5.5 4.5h12l-2.4 4 2.4 4h-12',
    users: 'M9 4a3 3 0 1 0 .01 0 M3 19.5c0-3.6 2.7-5.7 6-5.7s6 2.1 6 5.7 M16.5 5.2a2.6 2.6 0 1 1 0 5 M17.5 13.8c2.2.4 3.8 2.2 3.8 5.2',
    gear: 'M12 8.7a3.3 3.3 0 1 0 .01 0 M12 2.8v2.6 M12 18.6v2.6 M2.8 12h2.6 M18.6 12h2.6 M5.5 5.5l1.8 1.8 M16.7 16.7l1.8 1.8 M5.5 18.5l1.8-1.8 M16.7 7.3l1.8-1.8',
    sliders: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 5v4 M9 15v4',
    wheel: 'M12 7.5a4.5 4.5 0 1 0 .01 0 M12 2.5v19 M2.5 12h19 M5.3 5.3l13.4 13.4 M18.7 5.3L5.3 18.7',
    share: 'M8 12h8 M12 8v8 M5 4.5h14v15H5z',
    skull: 'M12 3.5c-4.4 0-7.5 3-7.5 7 0 2.4 1.2 4 2.8 5v3.5h9.4V15.5c1.6-1 2.8-2.6 2.8-5 0-4-3.1-7-7.5-7z M9.2 11.2a1.3 1.3 0 1 0 .01 0 M14.8 11.2a1.3 1.3 0 1 0 .01 0',
    sound: 'M4 9.5h4l5-4v13l-5-4H4z M16.5 9a4 4 0 0 1 0 6 M19 6.5a7.5 7.5 0 0 1 0 11',
  };
  const PRINT = { hull: 'hull', sails: 'sails', guns: 'guns', crew: 'crew', powder: 'powder', legend: 'legend', reaction: 'reaction', volley: 'volley', cards: 'cards', sea: 'seaCard', fire: 'fire' };
  function icon(name, size = 20, cls = '') {
    if (S.icons === 'print' && size >= 24 && PRINT[name]) return `<img class="ico pi ${cls}" src="${A}svg/icon-${PRINT[name]}.svg" width="${size}" height="${size}" alt="" decoding="async">`;
    return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name] || ''}"/></svg>`;
  }
  const btn = (attrs, inner) => `<button type="button" ${attrs}>${inner}</button>`;

  // ---------- the game state shown in every shot ----------
  const ship = (c) => G.ships.find((s) => s.code === c);
  const ST = {
    round: 2, turn: 'my', sheet: 'none', sel: null, tableOnly: false, aiming: false, target: null,
    hold: { mine: 5, enemy: 3 }, played: 0, phase: 'pirates', seaOpen: true,
    slots: { e1: 'И', e2: 'Г', m1: 'Ж', m2: 'М' },
    hp: { 'Ж': { hull: 9, sails: 3, guns: 2, crew: 3 }, 'М': { hull: 9, sails: 2, guns: 3, crew: 3, fires: 1 }, 'И': { hull: 10, sails: 1, guns: 3, crew: 2 }, 'Г': { hull: 8, sails: 3, guns: 2, crew: 2, souls: 1 } },
    who: { 'Ж': 'Вы', 'М': 'Союзник', 'И': 'Игрок 3', 'Г': 'Игрок 4' },
    hand: G.hand.slice(), log: [
      ['sea', 'Раунд II · Море: «Туман» — весь раунд, только напротив'],
      ['powder', 'Пираты: +3 Пороха в Трюм (2 → 5)'],
      ['cards', '«Жемчужина» добирает 2 карты, «Месть» — 1'],
      ['volley', 'Раунд I · «Голландец» → «Месть»: 2 урона, Пожар'],
      ['volley', 'Раунд I · «Месть» → «Голландец»: 3 урона'],
    ],
  };
  const isMine = (c) => ship(c).side === 'ПИРАТЫ';

  // ---------- small pieces ----------
  function cells(n, max, cls = '') { let h = ''; for (let i = 1; i <= max; i++) h += `<i class="${i <= n ? 'on' : 'off'}${i === max ? ' start' : ''}"></i>`; return `<span class="cells ${cls}" aria-hidden="true">${h}</span>`; }
  function costBadge(cost, big = false) { return `<span class="cost${big ? ' big' : ''}" aria-label="Цена ${cost} Пороха"><b>${cost}</b></span>`; }
  function typeTag(t) { return `<span class="ttag t-${TYPE[t] ? TYPE[t].key : 'sea'}">${t === 'МОРЕ' ? 'Море' : t.charAt(0) + t.slice(1).toLowerCase()}</span>`; }

  // Printed card face, assembled in HTML (text stays sharp; scenes are the printed illustrations).
  function face(c, opts = {}) {
    const t = c.type === 'МОРЕ' ? 'sea' : (c.legend ? 'legend' : TYPE[c.type].key);
    const deck = c.deck ? KEY[c.deck] : 'sea';
    const when = c.type === 'МОРЕ' ? c.when : (TYPE[c.type] ? TYPE[c.type].when : '');
    const art = c.scene ? `<img class="f-art" src="${A}cards/scene-${c.scene}.webp" alt="" decoding="async">` : `<div class="f-art f-noart">${icon('legend', 48)}</div>`;
    return `<article class="face f-${t} d-${deck}${opts.cls ? ' ' + opts.cls : ''}" aria-label="Карта «${esc(c.name)}»">
      <div class="f-frame">${art}
        ${c.type === 'МОРЕ' ? `<span class="f-medal sea">${icon('sea', 22)}</span>` : `<span class="f-medal">${costBadge(c.cost, true)}</span>`}
        <div class="f-glass">
          <h3 class="f-name">${esc(c.name)}</h3>
          <div class="f-ribbon">${c.legend ? 'Легенда · ' : ''}${c.type === 'МОРЕ' ? 'Море' : esc(c.type.charAt(0) + c.type.slice(1).toLowerCase())} · ${esc(when)}</div>
          <div class="f-big">${esc(c.big)}</div>
          <p class="f-text">${c.text}</p>
          ${c.flavor ? `<p class="f-flavor">${esc(c.flavor)}</p>` : ''}
        </div>
        <div class="f-deck">${c.deck ? esc(ship(c.deck).short) : 'Колода моря'}</div>
      </div></article>`;
  }
  // Russian soft hyphens (V-CV rule) so long card names break inside 66 px chips instead of being cut.
  function hy(word) {
    if (word.length < 8) return word;
    const V = 'аеёиоуыэюяАЕЁИОУЫЭЮЯ'; let out = '';
    for (let i = 0; i < word.length; i++) { out += word[i]; if (i >= 2 && i < word.length - 3 && V.includes(word[i]) && !V.includes(word[i + 1]) && V.includes(word[i + 2])) out += '\u00AD'; }
    return out;
  }
  const hyph = (t) => t.split(' ').map(hy).join(' ');
  function chip(c, i) {
    const t = TYPE[c.type].key;
    return `<button type="button" class="chip t-${t}" data-card="${i}" aria-label="${esc(c.name)}, ${esc(c.type.toLowerCase())}, цена ${c.cost}">
      <img class="art" src="${A}cards/scene-${c.scene}.webp" alt="" decoding="async">${costBadge(c.cost)}
      <span class="tband"></span><span class="nm">${esc(hyph(c.name))}</span><span class="text">${esc(plain(c.text))}</span><span class="bg-line">${esc(c.big)}</span></button>`;
  }
  function stat(name, label, v, max) { return `<span class="stat s-${name}" title="${label}">${icon(name, R.dataset.size === 'pc' ? 24 : 18)}<span class="sv"><b>${v}</b>${max != null ? `<small>/${max}</small>` : ''}</span><span class="sl">${label}</span></span>`; }
  function berth(slot) {
    const c = ST.slots[slot], s = ship(c), hp = ST.hp[c], key = KEY[c];
    const mineSide = isMine(c), you = c === 'Ж';
    const acts = you && ST.turn === 'my' ? `<div class="acts">${btn('class="b-volley" data-act="volley"', `${icon('volley', 20)}<span>Залп</span>${costBadge(1)}`)}</div>` : '';
    const extra = hp.fires ? `<span class="mark fire" title="Пожар">${icon('fire', 16)}${hp.fires}</span>` : (hp.souls != null ? `<span class="mark souls" title="Души">${icon('skull', 16)}${hp.souls}/5</span>` : '');
    const sunk = ST.sunk && ST.sunk.includes(c);
    return `<div class="berth side-${mineSide ? 'pirates' : 'company'}${you ? ' you' : ''}${sunk ? ' sunk' : ''}" data-slot="${slot}" data-ship="${c}">
      <button type="button" class="ship k-${key}" data-act="ship" data-code="${c}" aria-label="${esc(s.name)}: Корпус ${hp.hull} из ${s.hull}">
        <img class="token" src="${A}art/${sunk ? 'wreck' : 'token-ship'}-${key}.webp" alt="" decoding="async">
        <span class="sname"><span class="full">${esc(s.name.replace(/[«»]/g, ''))}</span><span class="short">${SHORT[c]}</span></span>
        <span class="hull">${cells(sunk ? 0 : hp.hull, s.hull)}<b class="hv">${sunk ? 0 : hp.hull}<small>/${s.hull}</small></b></span>
        <span class="stats">${stat('sails', 'Паруса', hp.sails, s.sails)}${stat('guns', 'Пушки', hp.guns)}${stat('crew', 'Команда', hp.crew, s.crew)}</span>
        <span class="who">${esc(ST.who[c])}${extra}</span>
        <span class="legend-slot" title="Легенда «${esc(s.legend)}» — не сыграна">${icon('legend', 14)}</span>
      </button>${acts}</div>`;
  }
  function holdHtml(side) {
    const n = ST.hold[side], mine = side === 'mine';
    let sockets = ''; for (let i = 1; i <= 8; i++) sockets += `<i class="${i <= n ? 'full' : ''}${ST.newPowder && mine && i > n - ST.newPowder && i <= n ? ' new' : ''}"></i>`;
    return `<div class="hold ${side}" role="group" aria-label="Трюм ${mine ? 'Пиратов' : 'Компании'}: ${n} из 8 Пороха">
      ${mine ? icon('powder', 22, 'hold-ico') : ''}<span class="hl">${mine ? 'Трюм Пиратов' : 'Трюм<span class="long"> Компании</span>'}</span><span class="sockets">${sockets}</span><span class="count"><b>${n}</b>/8</span></div>`;
  }
  const STEPS = [['powder', 'Порох', '+3'], ['fire', 'Пожары', '1'], ['cards', 'Добор', 'до 5'], ['volley', 'Действия', ''], ['bell', 'Ход окончен', '']];
  function stepsHtml() {
    if (ST.phase === 'sea') return [['sea', 'Карта моря', 'сейчас'], ['flag', 'Ход Пиратов', ''], ['flag', 'Ход Компании', '']].map(([ic, name], i) => `<div class="step round-step ${i === 0 ? 'now' : 'todo'}"><span class="sn">${i + 1}</span><span class="st">${name}</span></div>`).join('');
    const now = ST.turn === 'enemy' ? 3 : (ST.stepNow ?? 3);
    return STEPS.map(([ic, name, note], i) => {
      const st = i < now ? 'done' : i === now ? 'now' : 'todo';
      return `<div class="step ${st}" aria-current="${st === 'now' ? 'step' : 'false'}"><span class="sn">${st === 'done' ? icon(ic, 15) : i + 1}</span><span class="st">${name}</span>${note && st !== 'todo' ? `<span class="note">${note}</span>` : ''}</div>`;
    }).join('');
  }
  function phaseHtml() {
    const cur = ST.phase;
    const coin = (k, label, ic) => `<span class="coin c-${k}${cur === k ? ' now' : ''}${(k === 'sea' && cur !== 'sea') || (k === 'pirates' && cur === 'company') ? ' done' : ''}" title="${label}">${icon(ic, 16)}<span class="sr">${label}</span></span>`;
    return `<div class="phase" aria-label="Раунд ${ST.round}"><span class="round">Раунд <b>${ROMAN[ST.round]}</b></span>${coin('sea', 'Карта моря', 'sea')}${coin('pirates', 'Ходят Пираты', 'flag')}${coin('company', 'Ходит Компания', 'flag')}</div>`;
  }
  function turnHtml() {
    if (ST.phase === 'sea') return `<div class="turn t-sea" role="status">${icon('sea', 20)}<span><b>Карта моря</b><small>начало раунда</small></span></div>`;
    if (ST.ended) return `<div class="turn t-end" role="status">${icon('flag', 20)}<span><b>Бой окончен</b><small>раунд ${ROMAN[ST.round]}</small></span></div>`;
    return ST.turn === 'my'
      ? `<div class="turn t-mine" role="status">${icon('bell', 20)}<span><b>Ваш ход</b><small>Пираты<span class="long"> · вы — «Жемчужина»</span></small></span></div>`
      : `<div class="turn t-enemy" role="status">${icon('bell', 20)}<span><b>Ходит Компания</b><small>Компания<span class="long"> · «Индевор» даёт Залп</span></small></span></div>`;
  }
  function seaChip() {
    const s = G.sea;
    if (!ST.seaOpen) return `<button type="button" class="sea empty" data-act="sea-reveal" aria-label="Открыть карту моря"><span class="sea-art sea-back"></span><span class="sea-t"><b>Карта моря</b><small>откройте</small></span></button>`;
    return `<button type="button" class="sea" data-act="seacard" aria-label="Карта моря: ${esc(s.name)}, ${esc(s.big)}">
      <img class="sea-art" src="${A}cards/scene-${s.scene}.webp" alt="" decoding="async"><span class="sea-t"><small>Море · ${esc(s.when.toLowerCase())}</small><b>${esc(s.name)}</b><em>${esc(s.big)}</em></span></button>`;
  }
  function linesSvg() {
    // opposite = same column; diagonal = across (−1 damage); «Туман» crosses the diagonals out.
    return `<svg class="lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path class="ln opp" d="M25 0V100"/><path class="ln opp" d="M75 0V100"/>
      <path class="ln diag off" d="M25 0L75 100"/><path class="ln diag off" d="M75 0L25 100"/></svg>`;
  }
  function roseSvg() {
    let ticks = ''; for (let i = 0; i < 32; i++) { const a = i * 11.25 * Math.PI / 180, r1 = i % 4 ? 44 : 40; ticks += `<path d="M${50 + Math.sin(a) * r1} ${50 - Math.cos(a) * r1}L${50 + Math.sin(a) * 47} ${50 - Math.cos(a) * 47}"/>`; }
    return `<svg class="rose" viewBox="0 0 100 100" aria-hidden="true"><circle class="r-ring" cx="50" cy="50" r="47"/><circle class="r-ring2" cx="50" cy="50" r="38"/><g class="r-ticks">${ticks}</g>
      <path class="r-s" d="M50 8L56 44 50 50 44 44z M50 92L44 56 50 50 56 56z M8 50L44 44 50 50 44 56z M92 50L56 56 50 50 56 44z"/>
      <path class="r-d" d="M50 8L50 50 56 44z M50 92L50 50 44 56z M8 50L50 50 44 44z M92 50L50 50 56 56z"/>
      <path class="r-s2" d="M22 22L47 47 50 50 47 53z M78 78L53 53 50 50 53 47z M78 22L53 47 50 50 47 47z M22 78L47 53 50 50 53 53z"/><circle class="r-hub" cx="50" cy="50" r="4"/>
      <text class="r-n" x="50" y="6.5" text-anchor="middle">N</text></svg>`;
  }

  // ---------- the table ----------
  function gameHtml() {
    const D = S.decor || {};
    return `<div class="game" data-sheet="none" data-turn="${ST.turn}" data-tableonly="0" data-aiming="0">
      <div class="bg" aria-hidden="true"><div class="bg-a"></div><div class="bg-b"></div><div class="bg-c"></div>${D.bg ? D.bg() : ''}</div>
      <header class="top">${phaseHtml()}${turnHtml()}${btn('class="menu-btn" data-act="menu" aria-label="Меню"', icon('menu', 24))}</header>
      <nav class="steps" aria-label="Ход команды по шагам">${stepsHtml()}</nav>
      <section class="scheme" aria-label="Схема боя">
        ${D.scheme ? D.scheme() : ''}
        <div class="s-head"><span class="rib enemy">${icon('flag', 14)}Компания</span>${holdHtml('enemy')}</div>
        ${berth('e1')}${berth('e2')}
        <div class="mid">${linesSvg()}${seaChip()}<div class="rose-wrap">${roseSvg()}</div>
          <div class="seadeck" aria-label="Колода моря: 11 карт"><span class="pile"></span><span class="sd-t"><b>11</b><small>Колода моря</small></span></div></div>
        ${berth('m1')}${berth('m2')}
        ${btn('class="regroup" data-act="regroup" aria-label="Перестроение: поменять местами «Жемчужину» и «Месть», бесплатно"', `${icon('swap', 20)}<span>Перестроение<small>бесплатно</small></span>`)}
        <div class="s-foot"><span class="rib mine">${icon('flag', 14)}Пираты</span><span class="s-note">${icon('legend', 14)}Легенды не сыграны</span></div>
      </section>
      <aside class="side-right" aria-label="Памятка шага и журнал">${memoHtml()}${logHtml(true)}</aside>
      <div class="holds">${holdHtml('mine')}</div>
      <div class="hand" aria-label="Рука «Жемчужины»: ${ST.hand.length} карт">${ST.hand.map(chip).join('')}</div>
      <footer class="bar">
        ${btn('class="tool" data-act="log"', `${icon('log', 24)}<span class="lbl">Журнал</span>`)}
        ${btn('class="tool" data-act="rules"', `${icon('book', 24)}<span class="lbl">Правила</span>`)}
        ${btn('class="tool only" data-act="tableonly" aria-pressed="false"', `${icon('eye', 24)}<span class="lbl">Стол</span>`)}
        ${btn('class="volley-land" data-act="volley"', `${icon('volley', 20)}<span>Залп</span>`)}
        ${btn('class="end" data-act="end"', `${icon('bell', 22)}<span>Ход окончен</span>`)}
      </footer>
      <div class="veil" aria-hidden="true"></div>
      <section class="sheet" role="dialog" aria-modal="false" aria-label="">
        <button type="button" class="grip" data-act="tab"><span class="handle"></span><span class="title"></span><span class="x" data-act="close" role="button" aria-label="Закрыть">${icon('close', 22)}</span></button>
        <div class="body"></div><div class="acts-row"></div></section>
      <div class="fx" aria-hidden="true"></div>
    </div>`;
  }
  function memoHtml() {
    return `<div class="memo"><h3>${icon('book', 20)}Шаг 4 · Действия</h3>
      <p>Каждый корабль играет карты (не больше своей <b>Команды</b>) и один раз даёт <b>Залп</b> — 1 Порох.</p>
      <ul><li><b>Напротив</b> — полный урон Пушками.</li><li><b>По диагонали</b> — на 1 меньше. Сейчас «Туман»: нельзя.</li><li><b>Перестроение</b> меняет ваши корабли местами — кто окажется напротив.</li></ul>
      <p class="hint">Совместный залп по одной цели: +1 урон.</p></div>`;
  }
  function logHtml(short) {
    return `<div class="log"><h3>${icon('log', 20)}Судовой журнал</h3><ol>${ST.log.slice(0, short ? 4 : 99).map(([ic, t]) => `<li>${icon(ic, 18)}<span>${esc(t)}</span></li>`).join('')}</ol></div>`;
  }

  // ---------- sheets ----------
  const SHEETS = {
    peek() {
      const c = ST.hand[ST.sel];
      const st = ST.played < 3;
      return { title: `${c.name} · ${typeTagText(c)}`, body: `<div class="peek">${face(c, { cls: 'mini' })}<div class="peek-t">
          <div class="peek-head">${typeTag(c.type)}<span class="peek-cost">${costBadge(c.cost)} ${c.cost ? c.cost + ' Пороха' : 'бесплатно'}</span></div>
          <p class="peek-big">${esc(c.big)}</p><p class="peek-text">${c.text}</p>
          <p class="peek-meta">Команда «Жемчужины»: сыграно ${ST.played} из 3 · в Трюме ${ST.hold.mine}</p></div></div>`,
        acts: btn('class="ghost" data-act="sell"', 'Продать +1') + btn('class="ghost" data-act="card"', 'Подробнее') + btn(`class="main" data-act="play" ${st ? '' : 'disabled'}`, `${icon('check', 20)}Разыграть`) };
    },
    card() {
      const c = ST.sel != null ? ST.hand[ST.sel] : ST.hand[1];
      return { title: `Карта · ${c.name}`, wide: true, body: `<div class="cardwin">${face(c, { cls: 'large' })}<div class="cw-explain">
          <h4>Как читать карту</h4>
          <dl><dt>${costBadge(c.cost)}</dt><dd>Цена — ${c.cost ? c.cost + ' Пороха из Трюма команды' : 'бесплатно'}.</dd>
          <dt>${typeTag(c.type)}</dt><dd>${esc(c.type.charAt(0) + c.type.slice(1).toLowerCase())} — играется ${esc(TYPE[c.type].when)}.</dd>
          <dt class="dt-big">${esc(c.big)}</dt><dd>Крупная строка — суть карты одним взглядом.</dd></dl>
          <p class="cw-deck">Колода «${esc(ship(c.deck).name.replace(/[«»]/g, ''))}» · считается в лимит Команды</p></div></div>`,
        acts: btn('class="ghost" data-act="close"', 'Назад') + btn('class="main" data-act="play"', `${icon('check', 20)}Разыграть`) };
    },
    ship() {
      const c = ST.shipCode || 'Ж', s = ship(c), hp = ST.hp[c];
      const track = (k, label, v, max, start) => `<div class="trk k-${k}">${icon(k, 28)}<span class="tl">${label}</span><span class="tcells">${Array.from({ length: max }, (_, i) => `<i class="${i < v ? 'on' : ''}${i === start - 1 ? ' star' : ''}"><small>${i + 1}</small></i>`).join('')}</span><b class="tv">${v}</b></div>`;
      const lg = G.legends[c];
      return { title: s.name, wide: true, body: `<div class="shipwin k-${KEY[c]}">
          <header class="sw-head"><img class="sw-crest" src="${A}icons/crest-${KEY[c]}.webp" alt="" decoding="async"><div><h3>${esc(s.name)}</h3><p>${esc(s.captain)} · <span class="side-tag ${isMine(c) ? 'pirates' : 'company'}">${esc(s.side.charAt(0) + s.side.slice(1).toLowerCase())}</span></p></div><img class="sw-token" src="${A}art/token-ship-${KEY[c]}.webp" alt="" decoding="async"></header>
          <p class="sw-motto">${esc(s.motto)}</p>
          <div class="tracks">${track('hull', 'Корпус', hp.hull, s.hull, s.hull)}${track('sails', 'Паруса', hp.sails, s.sails, s.sails)}${track('guns', 'Пушки', hp.guns, s.guns, s.guns)}${track('crew', 'Команда', hp.crew, s.crew, s.crew)}</div>
          <p class="sw-star">${icon('legend', 14)} звезда — клетка, с которой шкала начинает партию (на бумаге там лежит маркер).</p>
          <h4>Особенности</h4>${s.abilities.map((a) => `<div class="abil"><b>${esc(a.name)}</b><p>${a.text}</p></div>`).join('')}
          <h4>Легенда · раз за игру</h4><div class="sw-legend">${face(lg, { cls: 'mini' })}<p><b>${esc(lg.name)}</b> — ещё не сыграна. ${esc(plain(lg.text))}</p></div>
          <h4>Совет</h4><p class="sw-tip">${esc(s.tips[0])}</p></div>`,
        acts: btn('class="ghost" data-act="close"', 'Закрыть') + (c === 'Ж' ? btn('class="main" data-act="volley"', `${icon('volley', 20)}Залп · 1`) : '') };
    },
    rules() {
      const ch = G.rulesBook;
      const cur = ST.rulesCh ?? ch.findIndex((x) => x.title.startsWith('5.'));
      return { title: 'Правила', full: true, body: `<div class="rules">
          <nav class="toc" aria-label="Оглавление">${ch.map((x, i) => btn(`class="toc-i${i === cur ? ' now' : ''}" data-act="ch" data-ch="${i}"`, esc(x.title))).join('')}</nav>
          <article class="rpage"><h2>${esc(ch[cur].title)}</h2>${md(ch[cur].md)}</article>
          <aside class="turnmemo"><h3>Памятка хода</h3><ol>${STEPS.map(([ic, n], i) => `<li>${icon(ic, 20)}<b>${n}</b><span>${['Команда получает 3 Пороха (не больше 8)', 'Горящий корабль: 1 урон за Пожар', 'Каждый корабль — до 5 карт', 'Карты до Команды, один Залп', 'Планы «Жемчужины», ход переходит'][i]}</span></li>`).join('')}</ol>
            <p><b>Залп</b> — 1 Порох. Урон = Пушки; по диагонали −1; оба корабля в одну цель +1.</p></aside></div>`,
        acts: '' };
    },
    seacard() {
      return { title: `Карта моря · ${G.sea.name}`, wide: true, body: `<div class="cardwin sea-win">${face({ ...G.sea, type: 'МОРЕ', cost: 0 }, { cls: 'large' })}<div class="cw-explain">
          <h4>Действует ${esc(G.sea.when.toLowerCase())}</h4><p>${G.sea.text}</p><p>На Схеме боя диагонали перечёркнуты: стрелять можно только в корабль напротив.</p>
          <p class="cw-deck">В Колоде моря ещё 11 карт · следующая — в начале раунда III</p></div></div>`, acts: btn('class="main" data-act="close"', 'Понятно') };
    },
    sea() {
      return { title: `Раунд ${ROMAN[ST.round]} · Карта моря`, wide: true, body: `<div class="sea-reveal">
          <div class="flip"><div class="flip-in">${face({ ...G.sea, type: 'МОРЕ', cost: 0 }, { cls: 'large' })}<div class="back-sea"><img src="${A}cards/back-sea.webp" alt=""></div></div></div>
          <div class="sr-t"><p class="kicker">Шаг раунда 1 из 3 · перед ходом Пиратов</p><h3>${esc(G.sea.name)} — ${esc(G.sea.big)}</h3><p>${G.sea.text}</p><p class="sr-n">Действует ${esc(G.sea.when.toLowerCase())}. Карта ложится в центр Схемы боя и лежит там до следующего раунда.</p></div></div>`,
        acts: btn('class="main" data-act="sea-put"', `${icon('sea', 20)}Положить на стол`) };
    },
    react() {
      const rs = ST.hand.filter((c) => c.type === 'РЕАКЦИЯ');
      return { title: 'Залп по «Жемчужине» — ответить?', body: `<div class="react">
          <p class="r-what"><b>«Индевор»</b> даёт Залп напротив: <b class="dmg">3 урона</b> по Корпусу «Жемчужины» (9 → 6).</p>
          <ul class="r-list">${rs.map((c) => `<li>${face(c, { cls: 'tiny' })}<div><b>${esc(c.name)}</b><span>${esc(c.big)} · ${c.cost ? c.cost + ' Пороха' : 'бесплатно'}</span></div>${btn('class="main" data-act="react-play"', 'Сыграть')}</li>`).join('')}</ul>
          <p class="r-limit">${icon('sails', 18)} Паруса «Жемчужины»: Реакций в этот ход 0 из 3 · Трюм ${ST.hold.mine}</p></div>`,
        acts: btn('class="ghost" data-act="close"', 'Пропустить — принять урон') };
    },
    volley() {
      const tgt = ship(ST.target || 'И');
      return { title: `Залп «Жемчужины» → ${tgt.name}`, body: `<div class="volley-sum">
          <p><b>Напротив</b> · Пушки 2 = <b class="dmg">2 урона</b> по Корпусу ${esc(tgt.name)} (${ST.hp[tgt.code].hull} → ${ST.hp[tgt.code].hull - 2}).</p>
          <p>Цена: ${costBadge(1)} 1 Порох из Трюма (${ST.hold.mine} → ${ST.hold.mine - 1}). Заряд можно добавить картой из руки.</p>
          <p class="hint">«Месть» может ударить туда же — совместный залп даёт +1.</p></div>`,
        acts: btn('class="ghost" data-act="aim-cancel"', 'Отмена') + btn('class="main fire" data-act="fire"', `${icon('volley', 20)}Огонь`) };
    },
    log() { return { title: 'Судовой журнал', body: logHtml(false), acts: '' }; },
    menu() {
      return { title: 'Меню партии', body: `<div class="gmenu">
          ${btn('class="mi" data-act="close"', `${icon('anchor', 22)}<span>Продолжить бой</span>`)}
          ${btn('class="mi" data-act="tableonly"', `${icon('eye', 22)}<span>Только стол<small>спрятать руку и панели</small></span>`)}
          ${btn('class="mi" data-act="quality"', `${icon('sliders', 22)}<span>Качество: <b class="qv">${R.dataset.quality === 'low' ? 'экономное' : 'полное'}</b><small>экономное — без размытий, частиц и живых теней</small></span>`)}
          ${btn('class="mi" data-act="rules"', `${icon('book', 22)}<span>Правила</span>`)}
          ${btn('class="mi" data-act="noop"', `${icon('sound', 22)}<span>Звук и анимации</span>`)}
          ${btn('class="mi danger" data-act="concede"', `${icon('flag', 22)}<span>Сдаться<small>команда признаёт поражение — нужно согласие союзника</small></span>`)}</div>`, acts: '' };
    },
    end() {
      const row = (c, dmg, cards, note) => `<tr><th>${esc(ship(c).name)}</th><td>${dmg}</td><td>${cards}</td><td>${note}</td></tr>`;
      return { title: 'Итог боя', wide: true, body: `<div class="endwin">
          <div class="verdict"><span class="v-k">Раунд VII · оба корабля Компании на дне</span><h2>Победа Пиратов</h2><p>«Жемчужина» и «Месть» держали строй до конца.</p></div>
          <table class="stats-t"><thead><tr><th>Корабль</th><th>Урон</th><th>Карт</th><th></th></tr></thead><tbody>
          ${row('Ж', 14, 11, 'лучший капитан')}${row('М', 19, 9, '3 Пожара')}${row('И', 12, 10, 'затонул в VI')}${row('Г', 9, 12, 'затонул в VII')}</tbody></table>
          <p class="end-n">Совместных залпов: Пираты 5, Компания 2 · Перестроений: 3 · Порох сгорел сверх 8: 1</p></div>`,
        acts: btn('class="ghost" data-act="noop"', 'Журнал') + btn('class="ghost" data-act="noop"', 'В меню') + btn('class="main" data-act="noop"', 'Ещё партия') };
    },
  };
  function typeTagText(c) { return c.type.charAt(0) + c.type.slice(1).toLowerCase(); }
  function md(src) {
    const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/«(.+?)»/g, '«$1»');
    const out = []; let list = null;
    for (const line of src.split('\n')) {
      const l = line.trim();
      const m = l.match(/^(\d+)\.\s+(.*)$/) || l.match(/^[-*]\s+(.*)$/);
      if (m) { const ord = /^\d/.test(l); if (!list) { list = ord ? 'ol' : 'ul'; out.push(`<${list}>`); } out.push(`<li>${inline(m[m.length - 1])}</li>`); continue; }
      if (list) { out.push(`</${list}>`); list = null; }
      if (!l) continue;
      if (l.startsWith('>')) out.push(`<blockquote>${inline(l.replace(/^>\s*/, ''))}</blockquote>`);
      else if (l.startsWith('|')) continue;
      else out.push(`<p>${inline(l)}</p>`);
    }
    if (list) out.push(`</${list}>`);
    return out.join('');
  }

  // ---------- behaviour ----------
  let game;
  function setSheet(name) {
    const sh = $('.sheet', game);
    if (name === 'none') { sh.classList.remove('open', 'tab'); game.dataset.sheet = 'none'; game.dataset.aiming = ST.aiming ? '1' : '0'; $$('.chip.sel', game).forEach((c) => c.classList.remove('sel')); ST.sheet = 'none'; return; }
    const d = SHEETS[name]();
    ST.sheet = name;
    sh.classList.toggle('wide', !!d.wide); sh.classList.toggle('full', !!d.full);
    sh.setAttribute('aria-label', d.title);
    $('.title', sh).textContent = d.title;
    $('.body', sh).innerHTML = d.body;
    $('.acts-row', sh).innerHTML = d.acts;
    $('.acts-row', sh).hidden = !d.acts;
    game.dataset.sheet = name;
    sh.classList.remove('tab');
    sh.classList.add('open');
  }
  function toast(html, where = 'hold') {
    const t = document.createElement('div');
    t.className = `toast toast-${where}`; t.setAttribute('role', 'status'); t.innerHTML = html;
    game.appendChild(t);
    if (!R.dataset.keepToast) setTimeout(() => t.classList.add('out'), 2400), setTimeout(() => t.remove(), 2900);
    return t;
  }
  function updateHold() { $('.holds', game).innerHTML = holdHtml('mine'); $('.s-head .hold', game).outerHTML = holdHtml('enemy'); }
  function updateBerth(c) { const slot = Object.keys(ST.slots).find((k) => ST.slots[k] === c); const el = $(`.berth[data-ship="${c}"]`, game); if (el) el.outerHTML = berth(slot); }
  function regroup() {
    // FLIP: read both rects, swap, write transforms (reads before writes).
    const a = $('.berth[data-slot="m1"]', game), b = $('.berth[data-slot="m2"]', game);
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    [ST.slots.m1, ST.slots.m2] = [ST.slots.m2, ST.slots.m1];
    a.dataset.slot = 'm2'; b.dataset.slot = 'm1';
    const dx = ra.left - rb.left;
    a.style.transform = `translateX(${dx}px)`; b.style.transform = `translateX(${-dx}px)`;
    a.style.willChange = b.style.willChange = 'transform';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      a.style.transition = b.style.transition = 'transform 420ms var(--ease-inertia)';
      a.style.transform = b.style.transform = '';
      setTimeout(() => { a.style.transition = b.style.transition = a.style.willChange = b.style.willChange = ''; }, 460);
    }));
    toast(`${icon('swap', 22)}<span><b>Перестроение</b> — теперь напротив: «${ship(ST.slots.m1).name.replace(/[«»]/g, '')}» ↔ «Индевор», «${ship(ST.slots.m2).name.replace(/[«»]/g, '')}» ↔ «Голландец»</span>`, 'scheme');
  }
  function aim(on) {
    ST.aiming = on; game.dataset.aiming = on ? '1' : '0';
    $$('.berth', game).forEach((b) => b.classList.remove('target', 'aimable', 'blocked'));
    if (!on) return;
    const col = ST.slots.m1 === 'Ж' ? 'e1' : 'e2', diag = col === 'e1' ? 'e2' : 'e1';
    $(`.berth[data-slot="${col}"]`, game).classList.add('aimable');
    $(`.berth[data-slot="${diag}"]`, game).classList.add('blocked');
    game.dataset.aimcol = col === 'e1' ? 'left' : 'right';
  }
  function fire() {
    const c = ST.target || 'И';
    setSheet('none'); aim(false);
    ST.hold.mine -= 1; ST.hp[c].hull -= 2; updateHold();
    const el = $(`.berth[data-ship="${c}"]`, game);
    const shot = document.createElement('div'); shot.className = 'shot'; game.appendChild(shot);
    const from = $('.berth[data-ship="Ж"] .token', game).getBoundingClientRect(), to = el.querySelector('.token').getBoundingClientRect(), g = game.getBoundingClientRect();
    shot.style.left = from.left - g.left + from.width / 2 + 'px'; shot.style.top = from.top - g.top + 'px';
    shot.style.setProperty('--dx', `${to.left - from.left}px`); shot.style.setProperty('--dy', `${to.top - from.top + to.height / 2}px`);
    shot.classList.add('go');
    setTimeout(() => {
      shot.remove(); updateBerth(c);
      const nb = $(`.berth[data-ship="${c}"]`, game); nb.classList.add('hit');
      const dmg = document.createElement('b'); dmg.className = 'dmg-float'; dmg.textContent = '−2'; nb.appendChild(dmg);
      if (R.dataset.quality !== 'low') $('.scheme', game).classList.add('shake');
      setTimeout(() => { nb.classList.remove('hit'); dmg.remove(); $('.scheme', game).classList.remove('shake'); }, 900);
    }, 520);
  }
  function powderDrop() {
    ST.stepNow = 0; ST.hold.mine = 2; updateHold();
    $('.steps', game).innerHTML = stepsHtml();
    setTimeout(() => {
      ST.hold.mine = 5; ST.newPowder = 3; updateHold();
      toast(`<span class="tb">${icon('powder', 26)}<b>+3</b></span><span><b>Порох в Трюм</b><small>Трюм Пиратов: 2 → 5 из 8 · шаг 1 из 5</small></span>`, 'hold');
      if (!R.dataset.keepToast) setTimeout(() => { ST.stepNow = 1; $('.steps', game).innerHTML = stepsHtml(); }, 2400);
    }, R.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400);
  }
  function onClick(e) {
    const t = e.target.closest('[data-act], .chip');
    if (!t || !game.contains(t)) return;
    if (t.matches('[disabled]')) return;
    if (t.classList.contains('chip')) {
      if (ST.turn === 'enemy' && t.classList.contains('dim')) return;
      $$('.chip.sel', game).forEach((c) => c.classList.remove('sel')); t.classList.add('sel');
      ST.sel = +t.dataset.card; setSheet('peek'); return;
    }
    const act = t.dataset.act;
    e.stopPropagation();
    switch (act) {
      case 'ship': if (ST.aiming) { const c = t.dataset.code; if (t.closest('.aimable')) { ST.target = c; setSheet('volley'); } return; } ST.shipCode = t.dataset.code; setSheet('ship'); break;
      case 'close': if (ST.aiming) aim(false); setSheet('none'); break;
      case 'tab': { const sh = $('.sheet', game); if (sh.classList.contains('open')) sh.classList.toggle('tab'); break; }
      case 'card': setSheet('card'); break;
      case 'seacard': setSheet('seacard'); break;
      case 'rules': setSheet('rules'); break;
      case 'log': setSheet('log'); break;
      case 'menu': setSheet('menu'); break;
      case 'ch': ST.rulesCh = +t.dataset.ch; setSheet('rules'); break;
      case 'volley': setSheet('none'); aim(true); toast(`${icon('volley', 22)}<span><b>Выберите цель</b><small>подсвечен корабль напротив · «Туман»: диагонали закрыты</small></span>`, 'scheme'); break;
      case 'aim-cancel': aim(false); setSheet('none'); break;
      case 'fire': fire(); break;
      case 'regroup': regroup(); break;
      case 'play': { const c = ST.hand[ST.sel ?? 1]; ST.hand.splice(ST.sel ?? 1, 1); ST.hold.mine -= c.cost; ST.played++; ST.sel = null; setSheet('none'); $('.hand', game).innerHTML = ST.hand.map(chip).join(''); updateHold(); toast(`${icon('check', 22)}<span><b>Сыграно: ${esc(c.name)}</b><small>${esc(c.big)}</small></span>`, 'hold'); break; }
      case 'sell': { const c = ST.hand[ST.sel]; ST.hand.splice(ST.sel, 1); ST.hold.mine = Math.min(8, ST.hold.mine + 1); ST.sel = null; setSheet('none'); $('.hand', game).innerHTML = ST.hand.map(chip).join(''); updateHold(); toast(`${icon('powder', 22)}<span><b>Продано: ${esc(c.name)}</b><small>+1 Порох в Трюм</small></span>`, 'hold'); break; }
      case 'tableonly': { setSheet('none'); const on = game.dataset.tableonly !== '1'; game.dataset.tableonly = on ? '1' : '0'; $('.tool.only', game).setAttribute('aria-pressed', on); break; }
      case 'quality': R.dataset.quality = R.dataset.quality === 'low' ? 'high' : 'low'; setSheet('menu'); break;
      case 'end': if (ST.turn === 'my') { ST.turn = 'enemy'; game.dataset.turn = 'enemy'; $('.top .turn', game).outerHTML = turnHtml(); $('.steps', game).innerHTML = stepsHtml(); enemyHand(); setTimeout(() => setSheet('react'), 300); } break;
      case 'sea-reveal': case 'sea-put': ST.seaOpen = true; ST.phase = 'pirates'; setSheet('none'); game.dataset.phase = 'pirates'; $('.mid .sea', game).outerHTML = seaChip(); $('.top .phase', game).outerHTML = phaseHtml(); $('.top .turn', game).outerHTML = turnHtml(); $('.mid .sea', game).classList.add('landed'); break;
      case 'react-play': setSheet('none'); toast(`${icon('reaction', 22)}<span><b>Чёрные паруса в ночи</b><small>Залп «Индевора» отменён · Порох им не вернётся</small></span>`, 'scheme'); break;
      case 'concede': toast(`${icon('flag', 22)}<span><b>Сдаться?</b><small>Союзник получил вопрос — сдаёмся, если он согласится</small></span>`, 'scheme'); break;
      default: break;
    }
  }
  function enemyHand() { $$('.chip', game).forEach((c) => c.classList.toggle('dim', ST.hand[+c.dataset.card].type !== 'РЕАКЦИЯ')); const end = $('.bar .end', game); end.setAttribute('aria-disabled', 'true'); end.innerHTML = `${icon('bell', 22)}<span>Ход Компании</span>`; }

  // ---------- menu & lobby ----------
  function menuHtml() {
    const D = S.decor || {};
    const mode = (id, ic, t, p) => btn(`class="mode" data-mode="${id}"`, `<span class="m-ico">${icon(ic, 30)}</span><span class="m-t"><b>${t}</b><small>${p}</small></span>${icon('back', 20, 'chev')}`);
    return `<div class="page menu">
      <div class="bg" aria-hidden="true"><div class="bg-a"></div><div class="bg-b"></div><div class="bg-c"></div>${D.menuBg ? D.menuBg() : ''}</div>
      <header class="m-title">${D.title ? D.title() : ''}<p class="m-k">Пираты против Ост-Индской компании</p><h1>Бортом к борту</h1><p class="m-sub">Морской бой два на два · Карибы</p></header>
      <div class="m-ships" aria-hidden="true"><img src="${A}art/token-ship-pearl.webp" alt=""><img src="${A}art/token-ship-revenge.webp" alt=""><span class="vs">против</span><img src="${A}art/token-ship-endeavour.webp" alt=""><img src="${A}art/token-ship-dutch.webp" alt=""></div>
      <nav class="modes" aria-label="Режим игры">
        ${mode('net', 'users', 'Игра по сети', 'Каждый со своего телефона · комната по коду')}
        ${mode('bots', 'anchor', 'Против ботов', 'Вы командуете одной стороной')}
        ${mode('duo', 'cards', 'На одном экране', 'Вдвоём, передавая устройство')}</nav>
      <nav class="m-links" aria-label="Ещё">${btn('class="ml"', `${icon('book', 24)}<span>Правила</span>`)}${btn('class="ml"', `${icon('cards', 24)}<span>Карты</span>`)}${btn('class="ml"', `${icon('gear', 24)}<span>Настройки</span>`)}</nav>
      <footer class="m-foot">Версия прототипа · ${esc(S.name || '')}</footer></div>`;
  }
  function lobbyHtml() {
    const D = S.decor || {};
    const seat = (c, who, ready, bot) => `<div class="seat k-${KEY[c]}${ready ? ' ready' : ''}${who ? '' : ' free'}"><img class="token" src="${A}art/token-ship-${KEY[c]}.webp" alt=""><span class="st-t"><b>${esc(ship(c).name.replace(/[«»]/g, ''))}</b><small>${who ? esc(who) : 'место свободно'}</small></span>${who ? `<span class="rd">${ready ? icon('check', 18) + 'готов' : 'ждём'}</span>` : btn('class="bot"', 'Бот')}</div>`;
    return `<div class="page lobby">
      <div class="bg" aria-hidden="true"><div class="bg-a"></div><div class="bg-b"></div><div class="bg-c"></div>${D.menuBg ? D.menuBg() : ''}</div>
      <header class="l-head">${btn('class="back" aria-label="Назад"', icon('back', 24))}<div><p class="m-k">Комната</p><h1>Бухта <span class="code">K7·4F</span></h1></div>${btn('class="share" aria-label="Пригласить"', icon('share', 22))}</header>
      <div class="teams">
        <section class="team pirates"><h2>${icon('flag', 18)}Пираты <small>ходят первыми</small></h2>${seat('Ж', 'Вы', true)}${seat('М', 'Игрок 2', true)}</section>
        <div class="vs-k" aria-hidden="true">против</div>
        <section class="team company"><h2>${icon('flag', 18)}Компания <small>ходит второй</small></h2>${seat('И', 'Игрок 3', false)}${seat('Г', '', false)}</section></div>
      <section class="variant"><h3>Вариант партии</h3><div class="seg">${btn('class="sg now" aria-pressed="true"', 'Обычная')}${btn('class="sg" aria-pressed="false"', 'Первая партия')}${btn('class="sg" aria-pressed="false"', 'Быстрый бой')}</div>
        <div class="toggles"><label class="tg"><input type="checkbox" checked><span>Колода моря</span></label><label class="tg"><input type="checkbox" checked><span>Легенды</span></label></div></section>
      <footer class="l-foot">${btn('class="ready-btn" aria-pressed="true"', `${icon('check', 20)}Я готов`)}${btn('class="start" disabled', `Начать бой<small>ждём 2 места</small>`)}</footer></div>`;
  }

  // ---------- screens ----------
  function setup() {
    const size = innerWidth >= 1000 && innerHeight >= 600 ? 'pc' : (innerWidth > innerHeight ? 'land' : 'phone');
    R.dataset.size = size;
    if (SCREEN === '01-menu') { app.innerHTML = menuHtml(); return; }
    if (SCREEN === '02-lobby') { app.innerHTML = lobbyHtml(); return; }
    if (SCREEN === '04-table-enemy') ST.turn = 'enemy';
    if (SCREEN === '10-sea') { ST.seaOpen = false; ST.phase = 'sea'; }
    if (SCREEN === '11-end') { ST.ended = true; ST.round = 7; ST.sunk = ['И', 'Г']; ST.hp['Ж'].hull = 4; ST.hp['М'].hull = 2; ST.hand = ST.hand.slice(0, 3); }
    app.innerHTML = gameHtml();
    game = $('.game', app);
    game.dataset.phase = ST.phase;
    game.addEventListener('click', onClick);
    const go = {
      '04-table-enemy': () => { enemyHand(); $('.berth[data-ship="И"]', game).classList.add('attacker'); $('.berth[data-ship="Ж"]', game).classList.add('under-fire'); game.dataset.aimcol = 'left'; setSheet('react'); },
      '05-hand': () => { $('.chip', game).classList.add('sel'); ST.sel = 0; setSheet('peek'); },
      '06-card': () => { ST.sel = 1; setSheet('card'); },
      '07-ship': () => { ST.shipCode = 'Ж'; setSheet('ship'); },
      '08-rules': () => setSheet('rules'),
      '09-powder': () => { R.dataset.keepToast = '1'; powderDrop(); },
      '10-sea': () => { setSheet('sea'); },
      '11-end': () => setSheet('end'),
    }[SCREEN];
    if (go) go();
    if (S.after) S.after(game, ST);
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && game) { aim(false); setSheet('none'); } });
  setup();
  // ready for the capture script: fonts + every image decoded
  Promise.all([document.fonts.ready, ...[...document.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })))]).then(() => setTimeout(() => { R.dataset.ready = '1'; }, SCREEN === '09-powder' ? 700 : 60));
  window.PROTO = { ST, setSheet, regroup, fire, aim, powderDrop, toast, get game() { return game; } };
})();
