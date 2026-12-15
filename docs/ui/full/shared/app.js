// «Бортом к борту» — full UI prototype: every screen except the table (table.html). Hash routing: app.html#menu.
// URL: ?look=chart|dusk  ?pc=1  ?still=1 (no living sea, for screenshots). Settings persist in localStorage (bkb-ui).
(function () {
  const Q = new URLSearchParams(location.search);
  const EV = window.__ev = []; const ev = (type, detail = '') => EV.push({ t: Math.round(performance.now()), type, detail });
  const $ = (s, el = document) => el.querySelector(s);
  const A = window.ART, pic = A.pic;
  const html = document.documentElement;
  const KEY = 'bkb-ui';
  const S = Object.assign({ look: 'chart', text: 'normal', contrast: false, motion: false, music: 60, fx: 80, turnSound: true,
    hints: true, nowLine: true, steps: true, skipAnim: false, bots: 'normal', botSpeed: 'normal',
    seaMap: false, seaMapId: 'open-sea', set0912: false, legend3: false, lastStand: false, lessons: 1, mode: 'bots' }, JSON.parse(localStorage.getItem(KEY) || '{}'));
  if (Q.get('look')) S.look = Q.get('look');
  const tableURL = (extra = '') => `table.html?look=${S.look}${S.set0912 || S.legend3 ? '&r2=1' : ''}${S.lastStand ? '&last=1' : ''}${S.seaMap ? `&field=grid&map=${S.seaMapId}` : ''}${/[?&]fps=1/.test(location.search) ? '&fps=1' : ''}${extra}`;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };
  const apply = () => {
    if (S.look === 'poster' && !document.getElementById('poster-css')) document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" id="poster-css" href="shared/poster.css">');
    html.dataset.look = S.look; html.dataset.text = S.text; html.dataset.contrast = S.contrast ? 'high' : 'normal'; html.dataset.motion = S.motion ? 'reduce' : 'full';
  };
  apply();
  const PC = Q.get('pc') === '1' || (Q.get('pc') !== '0' && innerWidth > 700);
  document.body.classList.toggle('pc', PC);

  // ——— game icons (look2/kit/icons.js) in the manner of the look ———
  const ICON_P = {
    chart: { manner: 'brass', ink: '#20170a', hues: { wood: '#c9a24a', cloth: '#e8d6a8', cloth2: '#c9a24a', iron: '#9aa3a6', skin: '#d8b48a', hat: '#5b4a2c', side: '#c8452c', side2: '#3f8fb8', fire: '#d8b25a', fire2: '#c8452c', ghost: '#d8b25a', gold: '#d8b25a', gold2: '#f5e2a8', red: '#b8392a', good: '#c9a24a', paper: '#e8d6a8', brass: '#c9a24a', ink: '#20170a' }, enamel: ['fire2', 'side', 'side2', 'red'], mark: '#1f5c3c' },
    dusk: { manner: 'line', ink: '#fff6e8', weight: 1.35, fill: .24, hues: { wood: '#e0a060', cloth: '#ffe7c4', cloth2: '#ffcf96', iron: '#b9c4cf', skin: '#ffcf9e', hat: '#ffb066', side: '#ff6b4a', side2: '#7cbcff', fire: '#ff7a3a', fire2: '#ffd36a', ghost: '#9fe6d2', gold: '#ffc95e', gold2: '#fff0b8', red: '#ff6b4a', good: '#78e0a0', paper: '#f4e6cc', brass: '#ffc95e', ink: '#0b1820' } },
    poster: { manner: 'line', ink: '#1b2a41', weight: 1.3, fill: .16, hues: { wood: '#c8783a', cloth: '#f3e2b8', cloth2: '#2f6f73', iron: '#3f5466', skin: '#eec98a', hat: '#1b2a41', side: '#d9472b', side2: '#3a6ea5', fire: '#d9472b', fire2: '#eec98a', ghost: '#8ad0c0', gold: '#e0a040', gold2: '#f3e2b8', red: '#d9472b', good: '#2f6f73', paper: '#f3e2b8', brass: '#e0a040', ink: '#1b2a41' } }
  };
  const gi = (name, cls = '') => window.ICONS ? window.ICONS.icon(name, ICON_P[S.look] || ICON_P.chart, cls) : `<svg class="ic" aria-hidden="true"></svg>`;
  // game icons are not needed for the first paint of the menu: load them after it, then redraw the screen
  let iconsP = null;
  const loadIcons = () => iconsP || (iconsP = new Promise(res => { const s = document.createElement('script'); s.src = '../look2/kit/icons.js'; s.onload = res; document.head.appendChild(s); }));

  // ——— backdrop: the same sea under every screen; living ships only on splash and menu ———
  function backdrop() {
    const bd = $('#bd');
    const still = Q.get('still') === '1' || S.motion;
    const ships = [
      { k: 'pir', w: 210, y: 64, t: 95, d: -40, b: 5.2 },
      { k: 'com', w: 150, y: 56, t: 130, d: -90, b: 6.1 },
      { k: 'pir', w: 120, y: 52, t: 160, d: -20, b: 5.7, o: { torn: true } },
      { k: 'ghost', w: 96, y: 49, t: 200, d: -150, b: 6.8 }
    ];
    const shipHTML = ships.map((s, i) => `<div class="ship-wrap" style="width:${s.w * (PC ? 1.35 : 1)}px;top:calc(var(--hz,34%) + ${(s.y - 48) * (PC ? 7 : 5)}px - ${s.w * .55}px);--t:${s.t}s;animation-delay:${s.d}s;--x0:-${s.w + 40}px;--x1:${PC ? 1400 : 460}px;z-index:${s.y}">
      <div class="ship-bob" style="--b:${s.b}s">${A.ship(s.k, s.o || {})}</div></div>`).join('');
    const waves = [0, 1, 2].map(i => `<div class="wave-row" style="top:calc(var(--hz,34%) + ${18 + i * 22}%);height:${22 + i * 8}px;--t:${18 + i * 7}s;opacity:${.5 + i * .2}">${A.waveStrip('', 4 + i * 2)}</div>`).join('');
    if (S.look === 'dusk') bd.innerHTML = `${A.duskSky()}<div class="sea"></div><div class="glit"></div><div class="live">${waves}${shipHTML}</div><div class="low"></div><div class="vig"></div>`;
    else if (S.look === 'poster') bd.innerHTML = `${A.posterSky()}<div class="psea">${A.posterSea()}</div><div class="live">${shipHTML}</div><div class="tone"></div><div class="frame"></div>`;
    else bd.innerHTML = `${A.chartLines()}<div class="lamp"></div>${A.rose()}<div class="live">${waves}${shipHTML}</div><div class="vig"></div>`;
    bd.style.setProperty('--hz', PC ? '44%' : '36%');
    bd.classList.toggle('paused', still);
  }
  const live = on => { const l = $('#bd .live'); if (l) l.style.display = on ? '' : 'none'; };
  document.addEventListener('visibilitychange', () => $('#bd').classList.toggle('paused', document.hidden || S.motion || Q.get('still') === '1'));

  // ——— small builders ———
  const hd = (title, sub = '', back = '#menu', right = '') => `<div class="hd"><a class="ib" href="${back}" aria-label="Назад">${pic('back')}</a><h2>${title}${sub ? `<span class="sub">${sub}</span>` : ''}</h2>${right}</div>`;
  const sw = (key, label, expl, extra = '') => `<div class="row"><div class="lbl"><b>${label}${extra}</b>${expl ? `<span>${expl}</span>` : ''}</div><button class="sw" role="switch" data-k="${key}" aria-checked="${!!S[key]}" aria-label="${label}"><span class="swt"></span></button></div>`;
  const seg = (key, opts, wide = false) => `<div class="seg${wide ? ' seg--wide' : ''}" data-k="${key}">${opts.map(([v, l]) => `<button aria-pressed="${S[key] === v}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const shipOf = code => (window.GD ? window.GD.ships.find(s => s.code === code) : null);
  const SHIPS = { Ж: { nick: 'Жемчужина', k: 'pir', side: 'pir' }, М: { nick: 'Месть', k: 'pir', side: 'pir' }, И: { nick: 'Индевор', k: 'com', side: 'com' }, Г: { nick: 'Голландец', k: 'ghost', side: 'com' } };
  const STATS = { Ж: [9, 3, 2, 3], М: [11, 2, 3, 3], И: [12, 1, 3, 2], Г: [11, 3, 2, 3] };
  const stats = c => { const [h, s, g, cr] = STATS[c]; return `<span class="stats"><span>${gi('hull')}${h}</span><span>${gi('sails')}${s}</span><span>${gi('guns')}${g}</span><span>${gi('crew')}${cr}</span></span>`; };

  // ——— screens ———
  const SCR = {};
  SCR.splash = () => `<div class="logo"><small>Пираты против Ост-Индской компании</small><b>Бортом<br>к борту</b><i>2 на 2 · Карибы, 1720-е</i></div><div class="splash-bar"><i></i></div>`;

  SCR.menu = () => `<div class="logo"><small>Пираты против Ост-Индской компании</small><b>Бортом<br>к борту</b><i>2 на 2 · Карибы, 1720-е</i></div>
    <div class="menu-btns">
      <a class="btn btn--ghost cont" href="${tableURL('&at=actions')}"><span class="col"><span>Продолжить партию</span><small>Раунд II · ваш ход · Пираты</small></span>${pic('play')}</a>
      <a class="btn btn--main" href="#modes">${pic('swords')}Играть</a>
      <a class="btn btn--ghost" href="#tutorial">${pic('cap')}Обучение</a>
      <a class="btn btn--ghost" href="#rules">${pic('book')}Правила</a>
      <a class="btn btn--ghost" href="#collection">${pic('cards')}Справочник</a>
      <a class="btn btn--ghost" href="#settings">${pic('spark')}Настройки</a>
    </div><div class="menu-foot">Прототип интерфейса · игра на сайте не менялась</div>`;

  SCR.modes = () => `${hd('Новая партия', 'Как играем?')}<div class="body">
    <div class="choices">
      ${[['bots', 'bot', 'С ботами', 'Вы и 1–3 бота. Сложность — в настройках.'], ['local', 'phone', 'За одним экраном', '2–4 человека, телефон по кругу. Чужие карты скрыты.'], ['net', 'net', 'По сети', 'Комната с кодом из 4 букв. Друзья — со своих телефонов.']]
      .map(([v, p, t, s]) => `<div class="panel${S.mode === v ? ' is-sel' : ''}"><button class="choice" style="background:none;color:inherit" data-mode="${v}" aria-pressed="${S.mode === v}">${pic(p)}<span><b>${t}</b><span>${s}</span></span><i class="picked">${pic('check')}выбрано</i></button></div>`).join('')}
    </div>
    <div class="caps sect">Правила партии</div>
    <div class="panel">${rulesetRow()}</div>
  </div><div class="foot"><a class="btn btn--main" id="modeGo" href="${S.mode === 'net' ? '#lobby' : '#sides'}">Дальше</a></div>`;
  const anyFlag = () => S.seaMap || S.set0912 || S.legend3 || S.lastStand;
  const rulesetRow = () => `<div class="row"><div class="lbl"><b>${anyFlag() ? 'Предложения 2.0' : 'Обычные правила'}</b><span>${anyFlag() ? [S.seaMap && 'морская карта', S.set0912 && 'набор 09.12', S.legend3 && 'Легенда команды', S.lastStand && '«Последний бой»'].filter(Boolean).join(' · ') : 'Как в своде правил 0.3. Предложения — в настройках, раздел «Правила партии».'}</span></div><a class="btn btn--sec" href="#settings-rules" style="min-height:40px">Изменить</a></div>`;

  SCR.sides = () => {
    const who = { Ж: 'me', М: S.mode === 'bots' ? 'bot' : 'human', И: 'bot', Г: 'bot' };
    const seat = c => `<div class="panel seat"><div class="shipmini">${A.ship(SHIPS[c].k)}</div><div class="who"><b>${SHIPS[c].nick}</b>${stats(c)}<span>${{ Ж: 'Перестроение команды бесплатно · Планы рубашкой', М: 'Пожары на врагах · меняет врагов местами', И: 'Ещё карта за 2 Пороха · второй Залп «Голландца»', Г: 'Души за урон по Команде · уходит под воду' }[c]}</span></div>
      <div class="seg" style="flex-direction:column" data-seat="${c}">${[['me', 'Вы'], ['human', 'Человек'], ['bot', 'Бот']].map(([v, l]) => `<button aria-pressed="${who[c] === v}" data-v="${v}">${l}</button>`).join('')}</div></div>`;
    return `${hd('Стороны и места', S.mode === 'local' ? 'За одним экраном' : S.mode === 'net' ? 'По сети · комната КРЮК' : 'С ботами', S.mode === 'net' ? '#lobby' : '#modes')}<div class="body"><div class="teams">
      <div><div class="team-h"><i class="flag flag--pir"></i><span class="caps">Пираты · ходят первыми</span></div><div class="team">${seat('Ж')}${seat('М')}</div></div>
      <div><div class="team-h"><i class="flag flag--com"></i><span class="caps">Ост-Индская компания</span></div><div class="team">${seat('И')}${seat('Г')}</div></div></div>
      <div class="tip" style="margin-top:var(--sp-3)">${pic('star')}<span>Корабль = место за столом. Один человек может вести два корабля своей команды — выберите «Вы» дважды.</span></div>
    </div><div class="foot"><a class="btn btn--ghost" href="#settings-rules" style="flex:.6">${pic('flag')}Правила</a><a class="btn btn--main" href="${tableURL()}">В бой</a></div>`;
  };

  SCR.lobby = () => `${hd('По сети', 'Комната на 4 места')}<div class="body">
    <div class="tabs" role="tablist"><button role="tab" aria-selected="true">Создать комнату</button><button role="tab" aria-selected="false">Войти по коду</button></div>
    <div class="panel" style="text-align:center"><div class="caps dim">Код комнаты</div><div class="code"><b>К</b><b>Р</b><b>Ю</b><b>К</b></div>
      <div class="dim" style="font-size:var(--fs-s)">Скажите код друзьям или отправьте ссылку</div>
      <div style="display:flex;gap:var(--sp-2);margin-top:var(--sp-3)"><button class="btn btn--sec" style="flex:1">${pic('copy')}Скопировать ссылку</button></div></div>
    <div class="caps sect">Места · 3 из 4 готовы</div>
    <div class="panel">${[['Ж', 'Вы', 'ok', 'готов'], ['М', 'Аня', 'ok', 'готова'], ['И', 'Ольга', 'ok', 'готова'], ['Г', 'ждём игрока', 'wait', 'место свободно — или бот']].map(([c, n, st, t]) => `<div class="row"><span class="dot ${st}"></span><div class="lbl"><b>${n}</b><span>${SHIPS[c].nick} · ${t}</span></div>${st === 'wait' ? '<button class="btn btn--sec" style="min-height:38px">Посадить бота</button>' : `<span class="pill">${c === 'Ж' ? 'хозяин' : 'в сети'}</span>`}</div>`).join('')}</div>
    <div class="tip" style="margin-top:var(--sp-3)">${pic('net')}<span>Связь пропала — места держатся 2 минуты. Вернулся — «Аня вернулась», ход продолжается с того же места.</span></div>
  </div><div class="foot"><a class="btn btn--main" href="#sides">Начать · 3 из 4</a></div>`;

  SCR.settings = () => `${hd('Настройки', '', '#menu')}<div class="body"><div class="set-cols">
    <div>
    <div class="caps sect">Удобство</div>
    <div class="panel">
      <div class="row"><div class="lbl"><b>Стиль</b><span>Меняется сразу, на всех экранах</span></div>${seg('look', [['chart', 'Лоция'], ['dusk', 'Закат'], ['poster', 'Плакат']])}</div>
      ${sw('textLarge', 'Крупный шрифт', 'Текст и кнопки на 15 % больше')}
      ${sw('contrast', 'Высокий контраст', 'Сплошные панели, яркие линии')}
      ${sw('motion', 'Меньше движения', 'Море стоит, окна без выезда')}
    </div>
    <div class="caps sect">Звук</div>
    <div class="panel">
      <div class="row">${pic('sound')}<div class="lbl"><b>Музыка</b></div><input class="rng" type="range" min="0" max="100" value="${S.music}" aria-label="Музыка"></div>
      <div class="row">${gi('volley')}<div class="lbl"><b>Эффекты</b><span>Залп, волны, монеты Пороха</span></div><input class="rng" type="range" min="0" max="100" value="${S.fx}" aria-label="Эффекты"></div>
      ${sw('turnSound', 'Сигнал «ваш ход»', 'Короткий звон, когда ход переходит к вам')}
    </div>
    <div class="caps sect">Подсказки</div>
    <div class="panel">
      ${sw('steps', 'Шаги хода на столе', 'Море → Трюм → Действия → Ход окончен; забытый шаг подсвечен')}
      ${sw('hints', 'Первые подсказки', 'Призрачный палец показывает жест один раз')}
      ${sw('nowLine', 'Строка «что можно сейчас»', 'Над рукой, всегда одна строка')}
      ${sw('skipAnim', 'Пропуск анимации касанием', 'Касание стола сразу заканчивает клип')}
    </div>
    <div class="caps sect">Боты</div>
    <div class="panel">
      <div class="row"><div class="lbl"><b>Сложность</b><span>Сильные боты перебирают планы и доигрывают их</span></div>${seg('bots', [['normal', 'Обычные'], ['strong', 'Сильные']])}</div>
      <div class="row"><div class="lbl"><b>Скорость ходов ботов</b></div>${seg('botSpeed', [['slow', 'Медл.'], ['normal', 'Обычн.'], ['fast', 'Быстро']])}</div>
    </div>
    </div><div id="settings-rules">
    <div class="caps sect">Правила партии <span class="pill" style="margin-left:6px">предложения</span></div>
    <div class="panel">
      ${sw('seaMap', 'Морская карта', 'Карта из морских зон («Поле и мир»): корабли стоят в зонах; в своей зоне — в упор, за 1–2 зоны — на дистанции', ' ')}
      <div class="row"><div class="lbl"><b>Какая карта</b><span>Открытое море · Пролив с фортом · Архипелаг</span></div>${seg('seaMapId', [['open-sea', 'Море'], ['fort-strait', 'Форт'], ['archipelago', 'Острова']])}</div>
      ${sw('set0912', 'Набор 09.12', 'Манёвр после первого Залпа бесплатно · «Месть» отвечает выстрелом · Порох — одним шагом с картой моря')}
      ${sw('legend3', 'Легенда команды', '+1 заряд в начале хода и за каждые 3 потерянных Корпуса: «На абордаж всей командой» / «Удар из глубины»')}
      ${sw('lastStand', '«Последний бой»', 'Корабль с Корпусом 0 горит и воюет до конца хода своей команды, его Залпы +1')}
      <div class="row"><div class="lbl"><span>${pic('lock', 'sm')} Меняются до начала партии. Это предложения к правилам, решение — за автором игры.</span></div></div>
    </div></div></div></div>`;

  const LESSONS = [
    ['Шаги хода', 'Море → Трюм → Действия → «Ход окончен»'],
    ['Залп', 'Тяните свой корабль на врага · совместный залп +1'],
    ['Карты', 'Заряд, Продать в Трюм, Передать союзнику, План'],
    ['Ответ в ход врага', 'Карта-ответ на стрелку врага или «Не отвечать»'],
    ['Легенда и корабль', 'Звезда на корабле · особенности · Перестроение']
  ];
  // the author said «можно» to these three candidates (board, 15.12): their showing, hints and lessons come first.
  // Texts are the same as on the table and in the settings; the rules themselves are not changed here.
  const NEWS_ = () => [
    ['swords', 'Набор 09.12: Манёвр', 'Корабли меняются местами бесплатно, раз в ход, между двумя Залпами. «Месть» отвечает выстрелом. Порох — одним шагом с картой моря.', `table.html?look=${S.look}&r2=1&at=actions&tut=r2`],
    ['star', 'Легенда команды', '+1 заряд в начале хода команды и за каждые 3 потерянных Корпуса. 3 заряда — слабая версия, 5 — полная. Сыграть: тянуть звезду на свой корабль.', `table.html?look=${S.look}&r2=1&at=actions&tut=leg`],
    ['spark', '«Последний бой»', 'Корабль с Корпусом 0 горит и воюет до конца ближайшего хода своей команды. Его Залпы +1. Бить его можно только Залпом и только по Пушкам.', `table.html?look=${S.look}&last=1&r2=1&at=actions&tut=last`]
  ];
  let NEWS = [];
  SCR.tutorial = () => (NEWS = NEWS_(), '') + `${hd('Обучение', '5 уроков по 1–2 минуты · 3 новых правила')}<div class="body"><div class="tut">
    <div class="lessons">${LESSONS.map(([t, s], i) => `<div class="panel" style="margin:0;padding:var(--sp-2) var(--sp-3)"><button class="lesson${i < S.lessons ? ' done' : ''}" style="background:none;color:inherit"><span class="n">${i < S.lessons ? pic('check') : i + 1}</span><span><b>${t}</b><span>${s}</span></span>${i === S.lessons ? pic('play') : ''}</button></div>`).join('')}</div>
    <div><div class="caps sect" style="margin-top:${PC ? 0 : 'var(--sp-4)'}">Урок 2 · Залп</div>
      <div class="demo" id="demo"><div style="position:absolute;left:8%;bottom:10%;width:38%">${A.ship('pir')}</div><div style="position:absolute;right:6%;top:6%;width:34%;transform:scaleX(-1)">${A.ship('com')}</div>
        <svg viewBox="0 0 100 60" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%"><path d="M30 44Q52 20 72 18" fill="none" stroke="var(--accent)" stroke-width=".8" stroke-dasharray="2 2"/></svg>
        <div class="finger" style="position:absolute;width:44px;height:44px;border-radius:50%;border:3px solid var(--text);background:color-mix(in srgb,var(--text) 25%,transparent);left:24%;top:62%;animation:fing 2.4s var(--ease-out) infinite"></div></div>
      <div class="steps4"><i class="done">МОРЕ</i><i class="done">ТРЮМ</i><i class="on">ДЕЙСТВИЯ</i><i>ХОД ОКОНЧЕН</i></div>
      <p style="margin:var(--sp-3) 0 0">Тяните <b>свой корабль</b> на <b>вражеский</b>. Пока тянете, на цели написан итог: «−3 Корпус». Отпустили мимо — ничего не случилось.</p></div>
    <div class="news"><div class="caps sect" style="margin-top:var(--sp-4)">Новое в правилах · предложения автору</div>
      ${NEWS.map(([ic, t, d, url]) => `<div class="panel nw"><span class="nwi">${pic(ic)}</span><span class="nwt"><b>${t}</b><span>${d}</span></span><a class="btn btn--sec" href="${url}">Попробовать</a></div>`).join('')}
      <p class="nwn">Это варианты правил «за флагом»: в обычной партии их нет. Включить для своих партий — Настройки → «Правила партии».</p></div>
  </div></div><div class="foot"><a class="btn btn--main" href="${tableURL('&tut=2')}">Начать урок 2</a></div>`;

  SCR.rules = () => {
    const R = window.GD ? window.GD.rules : [];
    const toc = R.map(r => `<a href="#rules-${r.n}" data-sec="${r.n}">${r.n}. ${r.title}</a>`).join('');
    const doc = R.map(r => `<section id="rules-${r.n}"><h3>${r.n}. ${r.title}</h3>${r.paras.map(p => `<p>${p}</p>`).join('')}${[5, 10, 12].includes(r.n) ? `<button class="show">${pic('eye')}Показать на столе</button>` : ''}</section>`).join('');
    return `${hd('Правила', 'Свод правил 0.3 · полный текст')}<div class="body"><label class="search">${pic('search')}<input id="q" placeholder="Найти: Залп, Пожар, Порох…" aria-label="Поиск по правилам"><button class="ib qx" id="qx" aria-label="Очистить поиск" hidden>${pic('close')}</button></label>
      <div id="found" class="found" hidden></div>
      <a class="tip" href="#collection-tokens" style="margin-bottom:var(--sp-2)">${pic('star')}<span><b>Жетоны, маркеры и звёзды на шкалах</b> — коротко, с картинками, в Справочнике</span></a>
      <div class="rules"><details class="tocwrap" ${PC ? 'open' : ''}><summary class="caps">Оглавление · 19 разделов</summary><nav class="toc">${toc}</nav></details><div class="rules-doc" id="rdoc">${doc}</div></div></div>`;
  };

  SCR.collection = () => {
    const tab = SCR._ctab || 'ships';
    const G = window.GD || { ships: [], cards: [], sea: [] };
    const TY = { 'ЗАРЯД': 'charge', 'РЕАКЦИЯ': 'reaction', 'ПРИКАЗ': 'order', 'РЕМОНТ': 'repair' };
    let body = '';
    if (tab === 'ships') body = `<div class="grid" style="grid-template-columns:1fr">${G.ships.map(s => `<div class="panel"><div style="display:flex;gap:var(--sp-3);align-items:center"><div style="width:120px;flex:none" class="cc"><div class="art" style="height:80px">${A.ship(SHIPS[s.code].k)}</div></div>
      <div><span class="caps dim">${s.side === 'ПИРАТЫ' ? 'Пираты' : 'Компания'}</span><h3>${s.name}</h3>${stats(s.code)}</div></div>
      ${s.abilities.map(a => `<p style="margin:var(--sp-2) 0 0;font-size:var(--fs-s)"><b>${a.name}.</b> ${a.text}</p>`).join('')}
      <p style="margin:var(--sp-2) 0 0;font-size:var(--fs-s)">${gi('legend')} <b>Легенда «${s.legend.name}»</b> · ${s.legend.type.toLowerCase()} · ${s.legend.cost} Пороха. ${s.legend.text}</p></div>`).join('')}</div>`;
    if (tab === 'cards') { const seen = new Set(); body = `<div class="grid">${G.cards.filter(c => !seen.has(c.name) && seen.add(c.name)).slice(0, 40).map(c => `<button class="panel cc"><span class="ty ty--${TY[c.type]}">${c.type.toLowerCase()} · ${SHIPS[c.ship].nick}</span><b>${c.name}</b><span>${c.big}</span><span class="num" style="margin-top:auto">${c.cost ? c.cost + ' Пороха' : 'бесплатно'}</span></button>`).join('')}</div>`; }
    if (tab === 'sea') body = `<div class="grid">${G.sea.map(c => `<div class="panel cc"><span class="ty" style="color:inherit">${c.when}</span><b>${c.name}</b><span>${c.text}</span></div>`).join('')}</div>`;
    if (tab === 'tokens') body = `<div class="grid" style="grid-template-columns:1fr">${[
      ['legend', 'Звезда на шкале', 'Стоит на стартовом значении шкалы корабля (Корпус, Паруса, Пушки, Команда). Это и предел Ремонта: выше звезды починить нельзя.'],
      ['powder', 'Порох', 'Общий для команды, лежит в Трюме. В начале хода команды +3 (в первый ход Пиратов +2). Платите им за Залп, карты и Перестроение.'],
      ['fire', 'Пожар', 'Ставит «Месть». В начале хода своей команды корабль получает 1 урон по Корпусу за каждый свой Пожар. Тушат, сбрасывая карты.'],
      ['souls', 'Души', 'Шкала «Голландца», до 5. +1 Душа за каждый вражеский корабль, получивший от него урон по Команде.'],
      ['hull', 'Под водой', 'Жетон «Голландца»: вместо Залпа он уходит под воду, его Пожары гаснут.'],
      ['ready', 'Жетон корабля', 'Показывает, чей это корабль и место за столом. Корабль = игрок.']
    ].map(([i, t, p]) => `<div class="panel tok"><span class="t">${gi(i)}</span><div><b>${t}</b><p>${p}</p></div></div>`).join('')}</div>`;
    return `${hd('Справочник', 'Корабли, карты, карты моря, жетоны и звёзды')}<div class="tabs" role="tablist">${[['ships', 'Корабли'], ['cards', 'Карты'], ['sea', 'Карты моря'], ['tokens', 'Жетоны и звёзды']].map(([k, l]) => `<button role="tab" data-ctab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div><div class="body">${body}</div>`;
  };

  SCR.pause = () => `<div class="wash"></div><div class="dlg panel" style="padding:var(--sp-4)"><h2>Пауза</h2>
    <a class="btn btn--main" href="${tableURL('&at=actions')}">Продолжить</a>
    <a class="btn btn--ghost" href="#rules">${pic('book')}Правила</a>
    <a class="btn btn--ghost" href="#settings">${pic('spark')}Настройки</a>
    <a class="btn btn--ghost" href="#confirm">${pic('flag')}Сдаться</a>
    <a class="btn btn--ghost" href="#menu">${pic('exit')}Выйти в меню<small style="margin-left:6px">партия сохранится</small></a></div>`;
  SCR.confirm = () => `<div class="wash"></div><div class="dlg panel" style="padding:var(--sp-4)"><h2 style="font-family:var(--font-display);font-size:var(--fs-xl);margin-bottom:var(--sp-2)">Сдаться?</h2>
    <p style="margin:0 0 var(--sp-4)">Партия закончится победой Компании. Аня («Месть») тоже проиграет. Отменить нельзя.</p>
    <a class="btn btn--hot" href="#results">Сдаться</a><a class="btn btn--ghost" href="#pause">Нет, играть дальше</a></div>`;
  SCR.handoff = () => `<div class="wash" style="background:var(--bg)"></div><div class="dlg panel handoff-card">${A.ship('pir')}<div class="caps dim">Ход Пиратов · Раунд II</div>
    <h2>Передайте телефон</h2><p><b style="font-size:var(--fs-l)">Аня · «Месть»</b><br><span class="dim">Карты скрыты, пока Аня не нажмёт.</span></p>
    <a class="btn btn--main" href="${tableURL()}">Я Аня — показать карты</a></div>`;

  SCR.results = () => `${hd('Итоги партии', '', '#menu', `<a class="ib" href="#menu" aria-label="В меню">${pic('close')}</a>`)}<div class="body"><div class="res"><div>
    <div class="win"><div class="caps k">Раунд VII · флот Компании на дне</div><h1>Победа</h1><div class="who"><i class="flag flag--pir"></i>Пираты · Вы и Аня</div></div>
    <div class="fleet"><div>${A.ship('pir')}</div><div>${A.ship('pir', { torn: true })}</div></div>
    <div class="kpi">${[['volley', 14, 'Залпов команды'], ['hull', 31, 'урона по Корпусу'], ['fire', 3, 'Пожара поставлено'], ['legend', 1, 'Легенда сыграна']].map(([i, n, t]) => `<div class="panel">${gi(i)}<b>${n}</b><span>${t}</span></div>`).join('')}</div></div>
    <div><div class="caps sect" style="margin-top:${PC ? 0 : 'var(--sp-4)'}">Лучший залп</div><div class="panel"><b>«Месть» → «Индевор»: 6 урона</b><div class="dim" style="font-size:var(--fs-s)">Раунд V · Ядра + совместный залп + «Туман» не помешал: стояли напротив</div></div>
    <div class="caps sect">Корабли</div><div class="panel"><table class="tbl"><tr><th>Корабль</th><th>Урон</th><th>Залпы</th><th>Корпус</th></tr>
      <tr><td>Жемчужина</td><td>12</td><td>6</td><td>4/9</td></tr><tr><td>Месть</td><td>19</td><td>8</td><td>2/11</td></tr>
      <tr class="sunk"><td>Индевор</td><td>14</td><td>6</td><td>0/12</td></tr><tr class="sunk"><td>Голландец</td><td>9</td><td>5</td><td>0/11</td></tr></table></div></div></div>
  </div><div class="foot"><a class="btn btn--ghost" href="#rules" style="flex:.7">${gi('log')}Журнал</a><a class="btn btn--main" href="#sides">Ещё бой</a></div>`;

  // ——— router ———
  const OVER = ['pause', 'confirm', 'handoff'];
  function show() {
    let id = (location.hash || '#splash').slice(1);
    let anchor = null;
    if (id.startsWith('rules-')) { anchor = id; id = 'rules'; }
    if (id === 'settings-rules') { anchor = id; id = 'settings'; }
    if (id === 'collection-tokens') { SCR._ctab = 'tokens'; id = 'collection'; }
    if (!SCR[id]) id = 'menu';
    ev('screen', id);
    if ((id === 'rules' || id === 'collection') && !window.GD) { loadData().then(show); return; }
    if (!window.ICONS && !['menu', 'splash'].includes(id)) { loadIcons().then(show); return; }
    const el = $('.scr');
    el.className = 'scr on' + (OVER.includes(id) ? ' overlay' : '');
    el.id = id;
    el.innerHTML = SCR[id]();
    el.scrollTop = 0;
    live(id === 'menu' || id === 'splash');
    if (window.SND && id !== 'menu' && id !== 'splash') SND.seaOff();
    if (id === 'splash') setTimeout(() => { if (location.hash === '' || location.hash === '#splash') location.hash = '#menu'; }, 1300);
    if (anchor) { const a = document.getElementById(anchor); if (a) a.scrollIntoView({ block: 'start' }); }
    document.documentElement.dataset.scr = id;
    document.title = `Бортом к борту · ${({ splash: 'Заставка', menu: 'Меню', modes: 'Режим', sides: 'Стороны', lobby: 'Лобби', settings: 'Настройки', tutorial: 'Обучение', rules: 'Правила', collection: 'Справочник', pause: 'Пауза', confirm: 'Сдаться?', handoff: 'Передача хода', results: 'Итоги' })[id]}`;
  }
  let dataP = null;
  const loadData = () => dataP || (dataP = new Promise(res => { const s = document.createElement('script'); s.src = 'shared/data.js'; s.onload = res; document.head.appendChild(s); }));

  // ——— events (one delegated listener) ———
  document.addEventListener('click', e => {
    const t = e.target.closest('button,a'); if (!t) return;
    if (window.SND) { SND.play(t.matches('.sw,.seg button,.tabs button') ? 'wood' : 'tap'); if (document.querySelector('.scr').id === 'menu') SND.seaOn(); }
    if (t.matches('.sw')) {
      const k = t.dataset.k;
      if (['seaMap', 'set0912', 'legend3', 'lastStand'].includes(k) || ['turnSound', 'hints', 'nowLine', 'steps', 'skipAnim'].includes(k)) S[k] = !S[k];
      if (k === 'textLarge') S.text = S.text === 'large' ? 'normal' : 'large';
      if (k === 'contrast') S.contrast = !S.contrast;
      if (k === 'motion') { S.motion = !S.motion; $('#bd').classList.toggle('paused', S.motion); }
      t.setAttribute('aria-checked', k === 'textLarge' ? S.text === 'large' : !!S[k]);
      ev('set', k); save(); apply(); return;
    }
    const sg = t.closest('.seg[data-k]');
    if (sg && t.dataset.v) { S[sg.dataset.k] = t.dataset.v; sg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === t)); ev('set', sg.dataset.k); save(); if (sg.dataset.k === 'look') { apply(); backdrop(); live(false); } return; }
    const seat = t.closest('.seg[data-seat]');
    if (seat) { ev('seat', t.dataset.v); seat.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === t)); return; }
    if (t.dataset.mode) { ev('mode', t.dataset.mode); S.mode = t.dataset.mode; save(); document.querySelectorAll('[data-mode]').forEach(b => { b.setAttribute('aria-pressed', b === t); b.parentNode.classList.toggle('is-sel', b === t); }); $('#modeGo').href = S.mode === 'net' ? '#lobby' : '#sides'; return; }
    if (t.dataset.ctab) { ev('tab', t.dataset.ctab); SCR._ctab = t.dataset.ctab; show(); return; }
    if (t.id === 'qx') { const q = $('#q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); q.focus(); return; }
    if (t.matches('.fd')) { e.preventDefault(); ev('toc', t.dataset.sec); const s = document.getElementById('rules-' + t.dataset.sec); const m = s && (s.querySelector('mark') || s); if (m) m.scrollIntoView({ block: 'center' }); return; }
    if (t.matches('.toc a')) { e.preventDefault(); ev('toc', t.dataset.sec); const s = document.getElementById('rules-' + t.dataset.sec); if (s) s.scrollIntoView({ behavior: S.motion ? 'auto' : 'smooth', block: 'start' }); return; }
    if (t.matches('.show')) { location.href = `${tableURL()}`; }
  });
  document.addEventListener('input', e => {
    if (e.target.matches('.rng')) { S[e.target.getAttribute('aria-label') === 'Музыка' ? 'music' : 'fx'] = +e.target.value; save(); return; }
    if (e.target.id !== 'q') return;
    const q = e.target.value.trim().toLowerCase(); ev('search', q);
    $('#qx').hidden = !q;
    document.querySelectorAll('#rdoc section').forEach(sec => {
      sec.querySelectorAll('p').forEach(p => { p.innerHTML = p.innerHTML.replace(/<\/?mark>/g, ''); if (q.length > 2) p.innerHTML = p.innerHTML.replace(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>'); });
      sec.style.display = !q || q.length < 3 || sec.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
    const f = $('#found');
    if (q.length < 3) { f.hidden = true; return; }
    // novice round 2: show the matching sentence itself, so the answer is visible without opening the section
    const snip = sec => { const m = sec.querySelector('p mark'); if (!m) return ''; const tx = m.closest('p').textContent, i = tx.toLowerCase().indexOf(q); let a = 0, z = tx.length; if (z > 120) { a = Math.max(0, tx.lastIndexOf(' ', Math.max(0, i - 45)) + 1); if (a < 8) a = 0; z = tx.indexOf(' ', Math.min(tx.length, a + 115)); if (z < 0) z = tx.length; } const w = (a ? '…' : '') + tx.slice(a, z).trim() + (z < tx.length ? '…' : ''); return w.replace(/</g, '&lt;').replace(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>'); };
    const hits = [...document.querySelectorAll('#rdoc section')].filter(x => x.style.display !== 'none').map(x => [x.id.slice(6), x.querySelector('h3').textContent, x.querySelectorAll('mark').length, snip(x)]);
    f.hidden = false; f.innerHTML = hits.length ? `<span class="caps">Найдено в ${hits.length} разд.:</span>` + hits.map(([n, t, k, w]) => `<a href="#rules-${n}" data-sec="${n}" class="fd"><span>${t} <b>${k}</b></span>${w ? `<small>${w}</small>` : ''}</a>`).join('') : '<span>Ничего не нашлось. Попробуйте другое слово: «Порох», «Залп», «Пожар».</span>';
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && location.hash !== '#menu') { const b = document.querySelector('.hd .ib'); if (b) location.hash = b.getAttribute('href'); else location.hash = '#menu'; } });
  addEventListener('hashchange', show);
  backdrop(); show();
  addEventListener('load', () => setTimeout(loadIcons, 300));
})();
