// «Бортом к борту» — dresses the ux-2 table in a look. Called by table.html right before the game starts
// (window.LOOK_HOOK). Wraps ux-2's render functions; game logic and gestures stay ux-2's.
// URL: ?look=chart|dusk · ?sheet=card[&card=yadra] (open the card sheet) · ?field=grid (the slot for the sea map of cells)
(function () {
  const Q = new URLSearchParams(location.search);
  const html = document.documentElement;
  const UI = JSON.parse(localStorage.getItem('bkb-ui') || '{}');
  html.dataset.look = Q.get('look') || UI.look || 'chart';
  html.dataset.text = UI.text || 'normal';
  html.dataset.contrast = UI.contrast ? 'high' : 'normal';
  const LOOK = html.dataset.look;
  const ICON_P = {
    chart: { manner: 'brass', ink: '#20170a', hues: { wood: '#c9a24a', cloth: '#e8d6a8', cloth2: '#c9a24a', iron: '#9aa3a6', skin: '#d8b48a', hat: '#5b4a2c', side: '#c8452c', side2: '#3f8fb8', fire: '#d8b25a', fire2: '#c8452c', ghost: '#d8b25a', gold: '#d8b25a', gold2: '#f5e2a8', red: '#b8392a', good: '#c9a24a', paper: '#e8d6a8', brass: '#c9a24a', ink: '#20170a' }, enamel: ['fire2', 'side', 'side2', 'red'], mark: '#1f5c3c' },
    dusk: { manner: 'line', ink: '#fff6e8', weight: 1.35, fill: .24, hues: { wood: '#e0a060', cloth: '#ffe7c4', cloth2: '#ffcf96', iron: '#b9c4cf', skin: '#ffcf9e', hat: '#ffb066', side: '#ff6b4a', side2: '#7cbcff', fire: '#ff7a3a', fire2: '#ffd36a', ghost: '#9fe6d2', gold: '#ffc95e', gold2: '#fff0b8', red: '#ff6b4a', good: '#78e0a0', paper: '#f4e6cc', brass: '#ffc95e', ink: '#0b1820' } }
  };
  // game icons are drawn once per name and reused (icons.js makes unique gradient ids per call)
  const ICACHE = {};
  const gi = name => ICACHE[name] || (ICACHE[name] = window.ICONS.icon(name, ICON_P[LOOK], 'gi'));
  const SWAP = { sails: 'sails', guns: 'guns', crew: 'crew', fire: 'fire', soul: 'souls', star: 'legend' };
  const swapIcons = h => h.replace(/<svg class="ic"><use href="#i-(\w+)"\/><\/svg>/g, (m, k) => SWAP[k] ? gi(SWAP[k]) : m);
  const KIND = { pearl: 'pir', revenge: 'pir', endeavour: 'com', dutch: 'ghost' };
  const SHIPART = {}; const shipArt = id => SHIPART[id] || (SHIPART[id] = window.ART.ship(KIND[id], { torn: id === 'pearl' }));
  const ART = { yadra: 'yadra', plotnik: 'plotnik', grab: 'ograblenie-banka', knip: 'knippeli', sails: 'chernye-parusa-v-nochi' };
  const artURL = id => ART[id] ? new URL(`../proto/assets/cards/scene-${ART[id]}.webp`, location.href).href : "";

  // backdrop
  const bd = document.getElementById('tbd');
  if (LOOK === 'dusk') bd.innerHTML = `${window.ART.duskSky()}<div class="sea"></div><div class="glit"></div><div class="low"></div>`;
  else bd.innerHTML = `${window.ART.chartLines()}<div class="vig"></div>`;

  window.LOOK_HOOK = function () {
    const o = { tileHTML: window.tileHTML, cardHTML: window.cardHTML, renderStrips: window.renderStrips, showPeek: window.showPeek, renderTiles: window.renderTiles };
    window.tileHTML = id => {
      let h = swapIcons(o.tileHTML(id)).replace('<svg class="sil"><use href="#sil"/></svg>', '<i class="tflag"></i>');
      if (!S.ships[id].sunk) h = `<span class="tart">${shipArt(id)}</span>` + h;
      if (S.ships[id].last) h = h.replace('<div class="badges">', '<div class="badges"><span class="lastb" data-info="last">Последний бой · Залп +1</span>');
      return h;
    };
    window.cardHTML = (id, cls) => {
      const c = CARDS[id];
      const lng = c.name.split(' ').some(w => w.length > 9) ? 'long ' : '';
      return o.cardHTML(id, cls).replace('<div class="card ', `<div data-type="${c.type}" class="card ${lng}`).replace('<span class="ty">', `<span class="cart" style="--img:url(${artURL(id)})"></span><span class="ty">`);
    };
    // sounds by the table's own events (shared/sound.js); the picture never waits for them
    const ev0 = window.ev; window.ev = (type, detail = '') => { ev0(type, detail); if (!window.SND) return;
      const d = String(detail);
      if (type === 'done' && d.startsWith('volley')) { SND.play('cannon'); setTimeout(() => SND.play('hit'), 380); }
      else if (type === 'done' && /sell|order|rob|powder/.test(d)) SND.play('coin');
      else if (type === 'done' && /regroup|maneuver/.test(d)) SND.play('swap');
      else if (type === 'done' && d === 'react') SND.play('splash');
      else if (type === 'done') SND.play('wood');
      else if (type === 'phase' && d === 'actions') SND.play('bell');
      else if (type === 'phase' && d === 'react') SND.play('cannon');
      else if (type === 'drop' || type === 'select') SND.play('tap'); };
    const rt = window.renderTop; window.renderTop = () => { rt(); const b = el('menuBtn'); if (b) b.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M7 4v12M13 4v12" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg><span>Меню</span>'; };
    // the enemy's banner sits on the Holds strip, not over the enemy names
    // (the gap is taken by the «−3 Корпус · ответить?» label, so the banner covers the Holds strip for its 1.4 s)
    const bn = window.banner; window.banner = t => { const m = el('estrip'); if (m) { const r = m.getBoundingClientRect(); document.body.style.setProperty('--banTop', (r.top + r.height / 2) + 'px'); } bn(t); };
    window.renderStrips = () => { o.renderStrips(); for (const n of ['estrip', 'ostrip']) { const e = document.getElementById(n); const h = swapIcons(e.innerHTML); if (h !== e.innerHTML) e.innerHTML = h; } };
    window.renderTiles = () => { o.renderTiles();
      const inc = S.phase === 'react' && S.incoming && !S.incoming.answered ? S.incoming : null;
      document.querySelectorAll('.tile[data-ship]').forEach(t => t.classList.toggle('dimmed', !!inc && t.dataset.ship !== inc.from && t.dataset.ship !== inc.to)); const md = document.getElementById('mid'); if (md) md.classList.toggle('dimmed', !!inc); if (LAST) { const t = document.querySelector('.tile[data-ship=revenge]'); if (t) t.classList.toggle('last', !!S.ships.revenge.last); } if (GRID) drawGrid(); };
    INFO.last = '«Последний бой» (предложение, флаг): корабль с Корпусом 0 горит и воюет до конца ближайшего хода своей команды. Его Залпы +1. Бить его можно только Залпом и только по Пушкам.';
    if (LAST) { Object.assign(S.ships.revenge, { hull: 0, last: true }); S.status.revenge = 'горит · воюет до конца хода Пиратов'; }

    // the table's ••• menu is the Pause screen of MAP.md: continue, memo, rules, settings, surrender, leave
    window.openMenu = () => {
      const m = el('modal'); ev('menu'); const L = `look=${LOOK}`;
      el('modalBox').innerHTML = '<h3>Пауза</h3><p>Партия сохраняется сама.</p><div class="act" style="flex-direction:column">' +
        '<button type="button" data-k="nav" class="yes" id="mBack">Продолжить</button><button type="button" data-k="nav" id="mMemo">Памятка: жесты и шаги хода</button>' +
        `<button type="button" data-k="nav" onclick="location.href='app.html?${L}#rules'">Правила</button><button type="button" data-k="nav" onclick="location.href='app.html?${L}#settings'">Настройки</button>` +
        `<button type="button" data-k="button" id="mGive">Сдаться…</button><button type="button" data-k="nav" onclick="location.href='app.html?${L}#menu'">Выйти в главное меню</button></div>`;
      m.classList.add('on'); el('mBack').onclick = closeModal; el('mMemo').onclick = () => { closeModal(); openSheet('memo'); };
      el('mGive').onclick = () => confirmBox('Сдаться?', 'Партия закончится победой Компании. Это нельзя отменить.', () => { location.href = `app.html?${L}#results`; });
    };
    // the card sheet: long press on a card opens it and it stays; elsewhere ux-2's peek
    window.showPeek = node => { if (node.dataset.card && !PC) openCardSheet(node.dataset.card); else o.showPeek(node); };
    const hp = window.hidePeek; window.hidePeek = () => { if (!SHEET) hp(); };
    // novice round 2: a tapped card did not show its text; offer it right in the coach line
    const ss = window.setSel; window.setSel = sel => {
      ss(sel);
      if (sel && sel.kind === 'card' && !PC) el('coach').insertAdjacentHTML('beforeend', ` <button type="button" class="cread" data-read="${sel.id}">Текст карты</button>`);
    };
    el('coach').addEventListener('click', e => { const b = e.target.closest('.cread'); if (b) { e.stopPropagation(); openCardSheet(b.dataset.read); } });
  };

  // ——— card sheet ———
  let SHEET = null;
  const wash = document.createElement('div'); wash.id = 'cwash'; document.body.appendChild(wash);
  const sh = document.createElement('section'); sh.id = 'csheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-label', 'Карта'); document.body.appendChild(sh);
  const TYC = { 'ЗАРЯД': 'var(--card-charge)', 'РЕМОНТ': 'var(--card-repair)', 'ПРИКАЗ': 'var(--card-order)', 'РЕАКЦИЯ': 'var(--card-reaction)' };
  const TYD = { 'ЗАРЯД': '#ff9a6a', 'РЕМОНТ': '#8fe0a0', 'ПРИКАЗ': '#c9a8ff', 'РЕАКЦИЯ': '#8cc8ff' };
  const FLAV = { yadra: 'Чугун — лучший аргумент в любом споре.', plotnik: 'Стук молотка слышно даже сквозь канонаду.', grab: 'Компания богата. Была.', knip: 'Без парусов и пушки бесполезны: не догонишь.' };
  const DROPNAME = d => d.startsWith('ship:') ? '«' + S.ships[d.slice(5)].name + '»' : d === 'hold:p' ? 'ваш Трюм' : d === 'hold:c' ? 'Трюм Компании' : d === 'plans' ? 'стопка Планов' : d === 'field' ? 'поле' : d;
  function openCardSheet(id) {
    const c = CARDS[id]; if (!c) return;
    const T = (S.phase === 'actions' && handOf(S.active).includes(id)) ? targetsFor({ kind: 'card', id, owner: S.active }).filter(t => !t.quiet) : [];
    SHEET = id;
    sh.style.setProperty('--ty', LOOK === 'dusk' ? TYD[c.type] : TYC[c.type]);
    sh.innerHTML = `<div class="grip"><span></span></div><div class="cs-card"><div class="cs-art" style="--img:url(${artURL(id)})"><b>${c.cost}</b></div>
      <div><div class="cs-ty">${c.type} · ${c.cost ? c.cost + ' Пороха' : 'бесплатно'}</div><h3>${c.name}</h3><div class="cs-big">${c.big}</div><p class="cs-txt">${c.text}</p>${FLAV[id] ? `<p class="cs-fl">${FLAV[id]}</p>` : ''}</div></div>
      ${T.length ? `<div class="cs-where"><div class="caps" style="border:0;min-height:22px;font-size:11px;letter-spacing:.1em;font-weight:700">Куда положить — что будет</div>${T.map(t => `<div class="${t.ok ? '' : 'no'}"><span>${DROPNAME(t.drop)}</span><i>${t.lbl}</i></div>`).join('')}</div>` : `<p class="cs-where">${S.phase === 'actions' ? 'Эту карту сейчас сыграть нельзя.' : 'Карту можно сыграть в свой ход, на шаге «Действия».'}</p>`}
      <div class="act"><button class="no" type="button" data-k="nav" id="csNo">Закрыть</button>${T.some(t => t.ok) ? `<button class="go" type="button" data-k="nav" id="csGo">Выбрать цель</button>` : ''}</div>`;
    sh.classList.add('on'); wash.classList.add('on');
    document.getElementById('csNo').onclick = closeCardSheet;
    const go = document.getElementById('csGo');
    if (go) go.onclick = () => { closeCardSheet(); setSel({ kind: 'card', id, owner: S.active }); };
    if (window.ev) ev('sheet', id);
  }
  function closeCardSheet() { SHEET = null; sh.classList.remove('on'); wash.classList.remove('on'); }
  wash.addEventListener('pointerup', e => { e.stopPropagation(); closeCardSheet(); });
  let y0 = null;
  sh.addEventListener('pointerdown', e => { y0 = e.clientY; });
  sh.addEventListener('pointerup', e => { if (y0 !== null && e.clientY - y0 > 60) closeCardSheet(); y0 = null; });
  window.openCardSheet = openCardSheet;

  // ——— the field of cells: a hex sea map in the CONTRACTS §2 draft format (until «Поле и мир» ships ?seaMap) ———
  const GRID = Q.get('field') === 'grid';
  const LAST = Q.get('last') === '1';
  const MAP = { id: 'demo-strait', name: 'Пролив (черновик формата)', grid: 'hex', w: 7, h: 5,
    cells: ['~~~~~~~', '~~#~~~~', '~~~^~~~', '~~~~#~~', '~~~~~~~'], legend: { '~': 'sea', '#': 'reef', '^': 'isle' },
    at: { endeavour: [2, 0], dutch: [4, 0], pearl: [2, 4], revenge: [4, 4] } };
  function drawGrid() {
    const mid = document.getElementById('mid'); if (!mid) return;
    const W = mid.clientWidth, H = mid.clientHeight; if (!W || !H) return;
    const { w, h } = MAP; const r = Math.min(W / (Math.sqrt(3) * (w + .5)), H / (1.5 * h + .5));
    const hw = Math.sqrt(3) * r, ox = (W - hw * (w + .5)) / 2 + hw / 2, oy = (H - (1.5 * h + .5) * r) / 2 + r;
    const cx = (x, y) => ox + x * hw + (y % 2 ? hw / 2 : 0), cy = y => oy + y * 1.5 * r;
    const hex = (x, y) => { let d = ''; for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); d += (i ? 'L' : 'M') + (cx(x, y) + r * .96 * Math.cos(a)).toFixed(1) + ' ' + (cy(y) + r * .96 * Math.sin(a)).toFixed(1); } return d + 'Z'; };
    let g = '';
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = MAP.legend[MAP.cells[y][x]]; g += `<path class="hx ${t}" d="${hex(x, y)}"/>`; }
    const sel = S.sel && S.sel.kind === 'ship' ? S.sel.id : null;
    let toks = '';
    for (const [id, [x, y]] of Object.entries(MAP.at)) { const s = S.ships[id]; if (s.sunk) continue;
      toks += `<g class="tok ${s.team}${isMine(id) ? ' me' : ''}"><circle cx="${cx(x, y)}" cy="${cy(y)}" r="${r * .62}"/><text x="${cx(x, y)}" y="${cy(y)}">${s.name[0]}</text></g>`; }
    mid.innerHTML = `<svg class="hexmap" viewBox="0 0 ${W} ${H}">${g}${toks}<text class="seaname" x="${W / 2}" y="14">${SEA.name} · ${SEA.big}</text></svg><span class="gridnote">МЕСТО ПОД ПОЛЕ ИЗ КЛЕТОК · формат CONTRACTS §2, hex 7×5</span>`;
  }
  if (GRID) document.getElementById('app').classList.add('grid');
  window.LOOK_START = function () {
    if (Q.get('sheet') === 'card') setTimeout(() => openCardSheet(Q.get('card') || 'yadra'), Q.get('at') ? 300 : 5200);
  };
})();
