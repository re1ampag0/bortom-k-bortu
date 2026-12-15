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
    dusk: { manner: 'line', ink: '#fff6e8', weight: 1.35, fill: .24, hues: { wood: '#e0a060', cloth: '#ffe7c4', cloth2: '#ffcf96', iron: '#b9c4cf', skin: '#ffcf9e', hat: '#ffb066', side: '#ff6b4a', side2: '#7cbcff', fire: '#ff7a3a', fire2: '#ffd36a', ghost: '#9fe6d2', gold: '#ffc95e', gold2: '#fff0b8', red: '#ff6b4a', good: '#78e0a0', paper: '#f4e6cc', brass: '#ffc95e', ink: '#0b1820' } },
    poster: { manner: 'line', ink: '#1b2a41', weight: 1.3, fill: .16, hues: { wood: '#c8783a', cloth: '#f3e2b8', cloth2: '#2f6f73', iron: '#3f5466', skin: '#eec98a', hat: '#1b2a41', side: '#d9472b', side2: '#3a6ea5', fire: '#d9472b', fire2: '#eec98a', ghost: '#8ad0c0', gold: '#e0a040', gold2: '#f3e2b8', red: '#d9472b', good: '#2f6f73', paper: '#f3e2b8', brass: '#e0a040', ink: '#1b2a41' } }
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
  else if (LOOK === 'poster') bd.innerHTML = `${window.ART.posterSky()}<div class="psea">${window.ART.posterSea()}</div><div class="tone"></div>`;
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
      const m = el('modal'); ev('menu'); const L = `look=${LOOK}${/[?&]fps=1/.test(location.search) ? '&fps=1' : ''}`;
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
      ss(sel); if (GRID) drawGrid();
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

  // ——— the field: a real sea map of window «Поле и мир» (format v2: zones drawn from fine hexes, shared/maps.js) ———
  // This is the place and the look only: the table's rules stay ux-2's; the ships stand on the map's start zones.
  const GRID = Q.get('field') === 'grid';
  const LAST = Q.get('last') === '1';
  let MAPV = null;
  function zoneMap(m) {
    const hexes = m.zones.map(() => []), land = [], zi = {}; m.zones.forEach((z, i) => { zi[z.id] = i; });
    const at = (x, y) => (y < 0 || y >= m.h || x < 0 || x >= m.w) ? ' ' : m.cells[y][x];
    m.cells.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '.') land.push([x, y]); else if (ch !== ' ') hexes[zi[ch]].push([x, y]); }));
    const ODD = [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]], EVEN = [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];
    const nb = (x, y, k) => { const [dx, dy] = (y % 2 ? ODD : EVEN)[k]; return [x + dx, y + dy]; };
    const adj = m.zones.map(() => new Set());
    hexes.forEach((hs, i) => hs.forEach(([x, y]) => { for (let k = 0; k < 6; k++) { const [nx, ny] = nb(x, y, k), c = at(nx, ny); if (c !== ' ' && c !== '.' && zi[c] !== i) adj[i].add(zi[c]); } }));
    const dist = from => { const d = m.zones.map(() => 99); d[from] = 0; const q = [from]; while (q.length) { const i = q.shift(); for (const j of adj[i]) if (d[j] > d[i] + 1) { d[j] = d[i] + 1; q.push(j); } } return d; };
    return { m, hexes, land, zi, at, nb, dist };
  }
  function loadMaps(then) {
    if (window.SEA_MAPS) return then();
    const t = document.createElement('script'); t.src = 'shared/maps.js'; t.onload = then; document.head.appendChild(t);
  }
  function drawGrid() {
    const mid = document.getElementById('mid'); if (!mid) return;
    if (!window.SEA_MAPS) return loadMaps(drawGrid);
    const id = Q.get('map') || 'open-sea';
    if (!MAPV || MAPV.m.id !== id) MAPV = zoneMap(SEA_MAPS[id] || SEA_MAPS['open-sea']);
    const { m, hexes, land, zi, at, nb, dist } = MAPV;
    const W = mid.clientWidth, H = mid.clientHeight; if (!W || !H) return;
    const r = Math.min(W / (Math.sqrt(3) * (m.w + .5)), (H - 16) / (1.5 * m.h + .5));
    const hw = Math.sqrt(3) * r, ox = (W - hw * (m.w + .5)) / 2 + hw / 2, oy = 16 + (H - 16 - (1.5 * m.h + .5) * r) / 2 + r;
    const cx = (x, y) => ox + x * hw + (y % 2 ? hw / 2 : 0), cy = y => oy + y * 1.5 * r;
    const corner = (x, y, k, rr = r) => { const a = Math.PI / 180 * (60 * k - 30); return [cx(x, y) + rr * Math.cos(a), cy(y) + rr * Math.sin(a)]; };
    const hex = (x, y) => { let d = ''; for (let k = 0; k < 6; k++) { const [a, b] = corner(x, y, k, r + .4); d += (k ? 'L' : 'M') + a.toFixed(1) + ' ' + b.toFixed(1); } return d + 'Z'; };
    const centre = i => { const hs = hexes[i]; return [hs.reduce((n, [x, y]) => n + cx(x, y), 0) / hs.length, hs.reduce((n, [, y]) => n + cy(y), 0) / hs.length]; };
    // where the ships stand: the map's start zones (pirates and company in table order)
    const pos = { pearl: zi[m.starts['ПИРАТЫ'][0]], revenge: zi[m.starts['ПИРАТЫ'][1]], endeavour: zi[m.starts['КОМПАНИЯ'][0]], dutch: zi[m.starts['КОМПАНИЯ'][1]] };
    const sel = S.sel && S.sel.kind === 'ship' ? S.sel.id : (S.sel && S.sel.kind === 'card' ? S.active : null);
    const reach = sel && pos[sel] !== undefined ? dist(pos[sel]) : null;
    const fog = m.zones.some(z => z.type === 'fog');
    let g = '';
    hexes.forEach((hs, i) => { const t = m.zones[i].type; const fogged = reach && (t === 'fog' || m.zones[pos[sel]].type === 'fog'); // zK: into or out of fog — only the next zone
      const rc = reach ? (reach[i] === 0 ? ' r0' : reach[i] <= (fogged ? 1 : 2) ? ' r12' : '') : '';
      g += `<path class="hx ${t}${rc}" d="${hs.map(([x, y]) => hex(x, y)).join('')}"/>`; });
    const ld = land.map(([x, y]) => hex(x, y)).join('');
    g += `<defs><pattern id="landh" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="lh" d="M0 0V5"/></pattern></defs><path class="hx land" d="${ld}"/><path d="${ld}" fill="url(#landh)"/>`;
    // zone borders: an edge between two different zones (or the coast)
    let e = '', coast = '';
    hexes.forEach((hs, i) => hs.forEach(([x, y]) => { for (let k = 0; k < 6; k++) { const [nx, ny] = nb(x, y, k), c = at(nx, ny); if (c === m.zones[i].id) continue; if (c !== ' ' && c !== '.' && zi[c] < i) continue;
      const [a, b] = corner(x, y, k), [c2, d2] = corner(x, y, (k + 1) % 6); const seg = `M${a.toFixed(1)} ${b.toFixed(1)}L${c2.toFixed(1)} ${d2.toFixed(1)}`; if (c === '.' || c === ' ') coast += seg; else e += seg; } }));
    g += `<path class="zb" d="${e}"/><path class="coast" d="${coast}"/>`;
    // marks: currents (arrow to the next zone), fort, reefs, shoals
    m.zones.forEach((z, i) => { const [x, y] = centre(i);
      if (z.type === 'current' && z.to !== undefined) { const [x2, y2] = centre(zi[z.to]); const dx = x2 - x, dy = y2 - y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, s = r * 1.6;
        g += `<path class="cur" d="M${(x - ux * s).toFixed(1)} ${(y - uy * s).toFixed(1)}L${(x + ux * s).toFixed(1)} ${(y + uy * s).toFixed(1)}M${(x + ux * s - ux * r * .7 - uy * r * .5).toFixed(1)} ${(y + uy * s - uy * r * .7 + ux * r * .5).toFixed(1)}L${(x + ux * s).toFixed(1)} ${(y + uy * s).toFixed(1)}L${(x + ux * s - ux * r * .7 + uy * r * .5).toFixed(1)} ${(y + uy * s - uy * r * .7 - ux * r * .5).toFixed(1)}"/>`; }
      if (z.type === 'fort') g += `<g class="fort" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(r / 10).toFixed(2)})"><path d="M-7 5V-3h3v-3h2v3h4v-3h2v3h3v8z"/></g>`;
      if (z.type === 'reef' || z.type === 'shoal') g += `<text class="zt" x="${x.toFixed(1)}" y="${(y + r * 1.1).toFixed(1)}">${z.type === 'reef' ? 'рифы' : 'мель'}</text>`;
    });
    // ships: up to two in a zone stand side by side
    let toks = ''; const inZone = {};
    for (const sid of ['pearl', 'revenge', 'endeavour', 'dutch']) { const s = S.ships[sid]; if (!s || s.sunk || pos[sid] === undefined) continue; (inZone[pos[sid]] = inZone[pos[sid]] || []).push(sid); }
    for (const [zid, list] of Object.entries(inZone)) { const [x0, y0] = centre(+zid);
      list.forEach((sid, k) => { const s = S.ships[sid], x = x0 + (list.length > 1 ? (k ? 1 : -1) * r * .8 : 0), y = y0 - r * .2;
        toks += `<g class="tok ${s.team}${isMine(sid) ? ' me' : ''}${sel === sid ? ' sel' : ''}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * .72).toFixed(1)}"/><text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${s.name[0]}</text></g>`; }); }
    const leg = reach ? `<text class="seaname" x="${W / 2}" y="12"><tspan class="k0">■</tspan> в упор · <tspan class="k12">■</tspan> на дистанции (1–2 зоны, в тумане 1; −1)</text>` : `<text class="seaname" x="${W / 2}" y="12">${m.name} · ${SEA.name}: ${SEA.big}</text>`;
    mid.innerHTML = `<svg class="hexmap" viewBox="0 0 ${W} ${H}" role="img" aria-label="Морская карта «${m.name}»">${g}${toks}${leg}</svg><span class="gridnote">ПОЛЕ «ПОЛЯ И МИРА» · ${window.SEA_MAPS_SRC || ''}</span>`;
  }
  if (GRID) document.getElementById('app').classList.add('grid');
  // a lesson from «Обучение → Новое в правилах» opens the table with its hint in the coach line
  const TUT = { r2: '<b>Урок · Манёвр (набор 09.12).</b> Дайте первый Залп, потом тяните свой корабль на союзника: корабли поменяются местами бесплатно.',
    leg: '<b>Урок · Легенда команды.</b> Звезда с зарядами — в полосе Пороха. Тяните её на свой корабль, чтобы сыграть.',
    last: '<b>Урок · «Последний бой».</b> «Месть» с Корпусом 0 горит, но воюет до конца хода Пиратов, и её Залпы +1. Её плитка — в красной рамке с надписью «Последний бой».' };
  window.LOOK_START = function () {
    const tu = TUT[Q.get('tut')]; if (tu) setTimeout(() => { S.coachHold = true; setCoach(tu); setTimeout(() => { S.coachHold = false; }, 8000); }, Q.get('at') ? 500 : 5500);
    if (Q.get('sheet') === 'card') setTimeout(() => openCardSheet(Q.get('card') || 'yadra'), Q.get('at') ? 300 : 5200);
  };
})();
