// UX prototype of the table: layout R2 + gestures. Plain JS, no build.
// Models: A = drag only (taps only highlight and explain), B = drag + "tap card, tap target".
// On PC (mouse) click-click works in both models; keyboard: 1-5, Tab, Enter, Esc, Space.
// Rules are not implemented in general: only what the scripted scenario needs (docs/ui/ux/JOURNAL.md).
(() => {
  'use strict';
  const q = new URLSearchParams(location.search);
  const MODEL = (q.get('model') || 'B').toUpperCase() === 'A' ? 'A' : 'B';
  const CASE = q.get('case') || '';
  let SPEED = Number(q.get('speed') || 1);
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms * SPEED));
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  let S = window.MOCK(CASE);
  const ENEMY = ['dutch', 'endeavour'];
  const OURS = ['pearl', 'revenge'];
  const STAT = { hull: 'Корпус', sails: 'Паруса', guns: 'Пушки', crew: 'Команда' };
  const STAT_ACC = { hull: 'Корпус', sails: 'Паруса', guns: 'Пушки', crew: 'Команду' };
  const sh = (id) => S.ships[id];
  const me = () => sh(S.me);
  const ally = () => sh(S.me === 'pearl' ? 'revenge' : 'pearl');
  const fog = () => S.sea.open && S.sea.name === 'Туман';
  const opposite = (a, b) => a.col === b.col;
  const inQ = (n, a) => `«${n}»`.replace('««', '«');
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const FINGER = q.get('finger') === '1';
  const isMouse = { v: false };
  const ico = (n, cls = '') => `<svg class="ic ${cls}"><use href="#i-${n}"/></svg>`;
  const SHIP_IMG = { pearl: 'ship_pearl', revenge: 'ship_revenge', endeavour: 'ship_endeavour', dutch: 'ship_dutch' };

  // ---------- log ----------
  function log(t) { S.log.push(t); renderSheet(); }

  // ---------- rules helpers (only what the scenario needs) ----------
  function myTurn() { return S.phase === 'pirates' && S.step === 2 && !S.ready.me && !S.busy; }
  function cardsLeft(s) { return s.crew - s.played; }
  function salvoCheck(from, target, charge, fromPlan) {
    if (!myTurn()) return no('сейчас не ваш шаг «Действия»');
    if (from.salvo) return no('Залп уже дан в этот ход');
    if (from.guns <= 0) return no('Пушки 0');
    if (S.hold.pirates < 1) return no('нет Пороха на Залп');
    if (target.sunk) return no('утонул');
    if (target.under) return no('под водой: нельзя выбрать целью');
    if (fog() && !opposite(from, target)) return no('Туман: только напротив');
    if (charge && cardsLeft(from) <= 0) return no(`лимит карт: Команда ${from.crew}`);
    const diag = !opposite(from, target);
    const parts = [`Пушки ${from.guns}`];
    let dmg = from.guns;
    if (diag) { dmg -= 1; parts.push('−1 диагональ'); }
    let stat = 'hull';
    if (charge) {
      if (charge.id === 'yadra') { const b = fromPlan ? 2 : 1; dmg += b; parts.push(`+${b} Ядра`); }
      if (charge.id === 'knip') { stat = 'sails'; parts.push('по Парусам'); }
    }
    const joint = S.firstTarget === target.id && S.firstShooter !== from.id && !S.jointUsed;
    if (joint) { dmg += 1; parts.push('+1 совместный'); }
    dmg = Math.max(0, dmg);
    const res = preview(target, stat, dmg);
    return { ok: true, dmg, stat, joint, parts, res,
      lab: `${target.name} ${res.short}${joint ? '<br>вместе +1' : ''}`, calc: parts.join(' '),
      banner: `Залп ${inQ(from.name)}${charge ? ' с ' + inQ(charge.name) : ''} → ${inQ(target.name)}: ${parts.join(' ')} = <b>${res.long}</b>`,
      irrev: 'Необратимо: Порох −1, Компания может ответить Реакцией' };
  }
  function no(why) { return { ok: false, why }; }
  // what damage does to a ship: shows overflow to hull
  function preview(t, stat, n) {
    const min = stat === 'crew' ? 1 : 0;
    const can = Math.max(0, Math.min(n, t[stat] - min));
    const over = n - can;
    const out = [];
    if (can || !over) out.push(`−${can} ${STAT[stat]} (${t[stat]}→${t[stat] - can})`);
    if (over && stat !== 'hull') out.push(`−${over} Корпус (${t.hull}→${t.hull - over})`);
    const short = `−${n} ${stat === 'hull' ? 'Корпус' : STAT[stat]}`;
    return { can, over, short, long: out.join(', ') };
  }
  function hit(t, stat, n) {
    const p = preview(t, stat, n);
    t[stat] -= p.can;
    if (p.over && stat !== 'hull') t.hull -= p.over;
    if (t.hull <= 0) { t.hull = 0; t.sunk = true; }
  }
  function regroupCheck(src, dst) {
    if (!myTurn()) return no('сейчас не ваш шаг «Действия»');
    if (S.regroupDone) return no('Перестроение уже было в этот ход');
    const cost = sh('pearl').sunk ? 1 : 0;
    if (S.hold.pirates < cost) return no('нет Пороха');
    if (src.sails <= 0 || (!dst.sunk && dst.sails <= 0)) return no('Паруса 0');
    if (S.sea.open && S.sea.name === 'Штиль') return no('Штиль: Перестроение нельзя');
    const enemyFacing = (col) => ENEMY.map(sh).find((e) => !e.sunk && e.col === col);
    const nowFace = enemyFacing(dst.col);
    return { ok: true, cost,
      lab: dst.sunk ? 'Перейти на<br>пустое место' : `Перестроение<br>${cost ? '1 Порох' : 'бесплатно'}`,
      banner: `Перестроение: ${inQ(src.name)} ↔ ${inQ(dst.name)}${nowFace ? `. ${inQ(src.name)} встанет напротив ${inQ(nowFace.name)}` : ''}. ${cost ? 'Порох −1' : 'Бесплатно, пока «Жемчужина» на плаву'}`,
      irrev: 'Можно вернуть, пока никто не стрелял' };
  }

  // action for a source dropped on a target key
  function actionFor(src, key) {
    if (!src) return no('');
    const m = me();
    if (src.kind === 'ship') {
      if (ENEMY.includes(key)) {
        const c = salvoCheck(m, sh(key), null);
        return c.ok ? { ...c, run: () => doSalvo(m, sh(key), null) } : c;
      }
      if (OURS.includes(key) && key !== S.me && !S.twoShips) {
        const c = regroupCheck(m, sh(key));
        return c.ok ? { ...c, run: () => doRegroup(c.cost) } : c;
      }
      return no('');
    }
    const card = src.card;
    const fromPlan = src.from === 'plan';
    const pending = src.from === 'pending';
    if (pending) {
      if (key === 'plan' || key === 'planStack') return { ok: true, lab: 'Вернуть в руку', banner: `${inQ(card.name)} — обратно в руку`, irrev: 'Планы кладут в конце хода: до этого можно передумать', run: () => unplan(card) };
      return no('карта лежит в Планах до конца хода');
    }
    if (!myTurn()) return no('сейчас не ваш шаг «Действия»');
    if (ENEMY.includes(key)) {
      const t = sh(key);
      if (card.type === 'ЗАРЯД') {
        const c = salvoCheck(m, t, card, fromPlan);
        return c.ok ? { ...c, run: () => doSalvo(m, t, card, fromPlan) } : c;
      }
      if (card.type === 'РЕАКЦИЯ') return no('Реакция — только в ход врага');
      return no(card.id === 'grab' ? 'эта карта — на Трюм врага' : 'не цель для этой карты');
    }
    if (key === S.me) {
      if (card.type === 'РЕМОНТ') {
        if (cardsLeft(m) <= 0) return no(`лимит карт: Команда ${m.crew}`);
        const r = repairPlan(m, 2);
        if (!r.n) return no('все шкалы на старте');
        const banner = `${inQ(card.name)} → ${inQ(m.name)}: <b>${r.text}</b>` + (m.fires ? ' · или потушить Пожар сбросом' : '');
        return { ok: true, lab: `Ремонт<br>${r.short}`, banner, irrev: 'Карта уйдёт в сброс', run: () => doRepair(card, fromPlan) };
      }
      if (m.fires && !fromPlan) return { ok: true, lab: 'Потушить Пожар', banner: `Сбросить ${inQ(card.name)}: −1 Пожар`, irrev: 'Карта уйдёт в сброс', run: () => doDouse(card) };
      return no(card.type === 'ЗАРЯД' ? 'Заряд — на вражеский корабль' : 'не цель для этой карты');
    }
    if (OURS.includes(key) && key !== S.me) {
      const a = sh(key);
      if (fromPlan) return no('Планы не передают');
      if (a.sunk) return no('корабль утонул');
      if (S.passed) return no('передать можно раз в ход');
      return { ok: true, lab: `Передать<br>${a.name}`, banner: `Передать ${inQ(card.name)} союзнику ${inQ(a.name)} (раз в ход)`, irrev: 'Необратимо: карта уйдёт союзнику', run: () => doPass(card, a) };
    }
    if (key === 'enemyHold') {
      if (card.id !== 'grab') return no('');
      if (cardsLeft(m) <= 0) return no(`лимит карт: Команда ${m.crew}`);
      if (S.hold.company <= 0) return no('у Компании нет Пороха');
      return { ok: true, lab: 'Забрать 1 Порох', banner: `${inQ(card.name)}: Трюм Компании ${S.hold.company}→${S.hold.company - 1}, ваш ${S.hold.pirates}→${Math.min(S.cap, S.hold.pirates + 1)}`, irrev: 'Необратимо: Компания может ответить Реакцией', run: () => doGrab(card, fromPlan) };
    }
    if (key === 'sell' || key === 'ourHold') {
      if (fromPlan) return no('Планы не продают');
      if (S.sold) return no('продать можно раз в ход');
      const to = Math.min(S.cap, S.hold.pirates + 1);
      return { ok: true, lab: 'Продать +1', banner: `Продать ${inQ(card.name)}: Трюм ${S.hold.pirates}→${to}${S.hold.pirates >= S.cap ? ' (Трюм полон, Порох сгорит)' : ''}`, irrev: 'Необратимо: карта уйдёт в сброс', run: () => doSell(card) };
    }
    if (key === 'plan' || key === 'planStack') {
      if (S.me !== 'pearl') return no('Планы — только у «Жемчужины»');
      if (fromPlan) return no('уже в Плане');
      if (S.plans.length >= 2) return no('Планов уже 2');
      return { ok: true, lab: 'В План', banner: `${inQ(card.name)} — в План рубашкой вверх (в конце хода)`, irrev: 'До конца хода можно вернуть в руку', run: () => doPlan(card) };
    }
    return no('');
  }
  function repairPlan(s, n) {
    const order = ['hull', 'sails', 'guns', 'crew'];
    const add = {}; let left = n;
    for (const k of order) { const room = s.start[k] - s[k]; const d = Math.min(room, left); if (d > 0) { add[k] = d; left -= d; } }
    const keys = Object.keys(add);
    return { n: n - left, add, short: keys.map((k) => `+${add[k]} ${STAT[k]}`).join(' '), text: keys.map((k) => `+${add[k]} ${STAT[k]} (${s[k]}→${s[k] + add[k]})`).join(', ') };
  }

  // ---------- actions ----------
  function takeCard(card) {
    let i = S.hand.findIndex((c) => c.id === card.id);
    if (i >= 0) { S.hand.splice(i, 1); return; }
    i = S.plans.findIndex((c) => c.id === card.id);
    if (i >= 0) S.plans.splice(i, 1);
  }
  async function doSalvo(from, t, card, fromPlan) {
    const c = salvoCheck(from, t, card, fromPlan);
    S.busy = true;
    S.hold.pirates -= 1; from.salvo = true; S.regroupUndo = null;
    if (card) { takeCard(card); from.played += 1; }
    if (!S.firstTarget) { S.firstTarget = t.id; S.firstShooter = from.id; }
    if (c.joint) S.jointUsed = true;
    log(`${inQ(from.name)}: Залп по ${inQ(t.name)}${card ? ' с ' + inQ(card.name) : ''} (Порох −1).`);
    S.waitFoe = 'Ждём ответа Компании: она может сыграть Реакцию…';
    render(); drawAim(from.id, t.id, 'mine');
    await sleep(1200);
    S.waitFoe = null;
    hit(t, c.stat, c.dmg);
    floatDmg(t.id, c.res.short + (c.joint ? ' · вместе +1' : ''));
    log(`Компания не ответила. ${inQ(t.name)}: ${c.res.long}${c.joint ? ' (совместный залп +1)' : ''}.`);
    clearAim(); S.busy = false; render();
  }
  function doRegroup(cost) {
    const a = sh('pearl'), b = sh('revenge');
    [a.col, b.col] = [b.col, a.col];
    S.hold.pirates -= cost; S.regroupDone = true; S.regroupUndo = { cost };
    log(`Перестроение: «Жемчужина» ↔ «Месть»${cost ? ' (Порох −1)' : ' (бесплатно)'}. Союзник видит это событием.`);
    S.allyFlash = '«Жемчужина» перестроилась: теперь вы напротив ' + inQ(ENEMY.map(sh).find((e) => e.col === b.col).name);
    render();
    announce('Перестроение', `«Жемчужина» теперь напротив ${inQ(ENEMY.map(sh).find((e) => e.col === a.col).name)}. Вернуть можно, пока никто не стрелял.`, 2400);
  }
  function undoRegroup() {
    if (!S.regroupUndo) return;
    const a = sh('pearl'), b = sh('revenge');
    [a.col, b.col] = [b.col, a.col];
    S.hold.pirates += S.regroupUndo.cost; S.regroupDone = false; S.regroupUndo = null; S.allyFlash = null;
    log('Перестроение отменено: корабли вернулись на места.');
    render();
  }
  function doRepair(card) {
    const m = me(); const r = repairPlan(m, 2);
    for (const k in r.add) m[k] += r.add[k];
    takeCard(card); m.played += 1;
    log(`${inQ(m.name)}: ${inQ(card.name)} ${r.text}.`); render();
  }
  function doDouse(card) { const m = me(); m.fires -= 1; takeCard(card); log(`${inQ(m.name)}: сброшена ${inQ(card.name)}, Пожар −1.`); render(); }
  function doPass(card, a) { takeCard(card); S.passed = true; a.hand += 1; log(`${inQ(card.name)} передана ${inQ(a.name)}.`); render(); }
  async function doGrab(card) {
    const m = me(); takeCard(card); m.played += 1; S.busy = true;
    S.waitFoe = 'Ждём ответа Компании…'; render();
    await sleep(1000); S.waitFoe = null;
    S.hold.company -= 1; S.hold.pirates = Math.min(S.cap, S.hold.pirates + 1);
    log(`${inQ(m.name)}: ${inQ(card.name)} — 1 Порох из Трюма Компании.`); S.busy = false; render();
  }
  function doSell(card) { takeCard(card); S.sold = true; S.hold.pirates = Math.min(S.cap, S.hold.pirates + 1); log(`Продана ${inQ(card.name)}: Порох +1.`); flyCoins('hand', 'ourBar', 1); render(); }
  function doPlan(card) { takeCard(card); S.plans.push({ ...card, committed: false }); log(`${inQ(card.name)} — в План (лягет рубашкой в конце хода).`); render(); }
  function unplan(card) { const i = S.plans.findIndex((c) => c.id === card.id); if (i >= 0) { S.plans.splice(i, 1); S.hand.push(card); } render(); }

  // ---------- scripted timeline ----------
  async function openSea() {
    if (S.sea.open) return;
    S.sea.open = true;
    log(`Раунд II: карта моря — «${S.sea.name}» (${S.sea.when.toLowerCase()}): ${S.sea.text}`);
    renderSeaOver(true);
    await sleep(1400);
    $('seaOver').classList.remove('on');
    render();
    await startPirates();
  }
  async function startPirates() {
    S.phase = 'pirates'; S.step = 0; render();
    announce('Ваш ход · шаг 1: Порох', 'Порох — общие деньги команды: Залп стоит 1, карты с монетой — сколько на ней. +3 каждый ход, Трюм до 8.', 2600);
    await sleep(350);
    const before = S.hold.pirates; const after = Math.min(S.cap, before + S.income);
    await flyCoins('top', 'ourBar', S.income);
    S.hold.pirates = after;
    log(`Ход Пиратов: Порох +${S.income} (Трюм ${before}→${after}). Пожаров на ваших кораблях нет.`);
    S.step = 1; render();
    await sleep(600);
    log('Добор: рука 4 + План 1 = 5, добирать нечего.');
    S.step = 2; render();
    announce('Ваш ход · шаг 3: Действия', 'Карты (не больше Команды) и один Залп. Союзник ходит одновременно с вами.', 1800);
    if (!S.twoShips && !ally().sunk) allyBot();
  }
  async function allyBot() {
    const r = sh('revenge');
    S.allyStatus = 'смотрит карты…'; render();
    await sleep(900);
    const t = ENEMY.map(sh).find((e) => opposite(e, r) && !e.sunk);
    S.allyStatus = `целится в ${inQ(t.name)}`; render(); drawAim('revenge', t.id, 'ally');
    await sleep(1300);
    const c = { dmg: r.guns };
    S.hold.pirates -= 1; r.salvo = true;
    if (!S.firstTarget) { S.firstTarget = t.id; S.firstShooter = 'revenge'; }
    hit(t, 'hull', c.dmg); floatDmg(t.id, `−${c.dmg} Корпус`); clearAim();
    S.regroupUndo = null;
    S.allyStatus = `Залп по ${inQ(t.name)} −${c.dmg}`;
    log(`Союзник ${inQ(r.name)}: Залп по ${inQ(t.name)} −${c.dmg} Корпус (Порох −1).`); render();
    await sleep(1200);
    const e = sh('endeavour');
    if (!opposite(e, me()) && S.phase === 'pirates') {
      S.allyStatus = 'Меч Тритона: Индевор ↔ Голландец';
      const d = sh('dutch'); [d.col, e.col] = [e.col, d.col]; S.hold.pirates -= 1;
      log('Союзник «Месть»: Меч Тритона (Порох −1) — «Индевор» и «Голландец» поменялись местами.'); render();
      await sleep(1000);
    }
    S.allyStatus = 'думает… · не готов'; render();
  }
  function toggleReady() {
    if (S.phase !== 'pirates' || S.step !== 2 || S.busy) return;
    if (!S.ready.me) {
      S.ready.me = true; S.selected = null;
      log('Вы: «Готов».'); render();
      if (S.twoShips || ally().sunk) { endTurn(); return; }
      const token = (S.readyToken = (S.readyToken || 0) + 1);
      setTimeout(() => { if (S.ready.me && S.readyToken === token) { S.ready.ally = true; S.allyStatus = 'готов'; log('Союзник «Месть»: «Готов».'); render(); setTimeout(endTurn, 500 * SPEED); } }, 2200 * SPEED);
    } else if (!S.ready.ally) {
      S.ready.me = false; log('Вы сняли «Готов».'); render();
    }
  }
  async function endTurn() {
    if (S.phase !== 'pirates') return;
    const n = S.plans.filter((p) => !p.committed).length;
    S.plans.forEach((p) => { p.committed = true; });
    if (n) log(`Конец хода: «Жемчужина» кладёт ${n} карт${n === 1 ? 'у' : 'ы'} в План рубашкой вверх.`);
    S.regroupUndo = null; S.ready = { me: false, ally: false };
    OURS.forEach((id) => { sh(id).salvo = false; sh(id).played = 0; }); S.allyFlash = null;
    S.phase = 'company'; S.step = 0; S.allyStatus = 'ход врага';
    log('Ход окончен. Ход Компании.'); render();
    announce('Ход Компании', 'Смотрите, что делает враг. Если он выстрелит в вас — появится вопрос «Ответить?».', 2000);
    await enemyBot();
  }
  async function enemyBot() {
    const e = sh('endeavour'), d = sh('dutch'), p = me();
    await sleep(500);
    const before = S.hold.company; S.hold.company = Math.min(S.cap, before + S.income);
    await flyCoins('top', 'enemyBar', S.income);
    log(`Компания: Порох +${S.income} (Трюм ${before}→${S.hold.company}).`);
    if (d.fires) { hit(d, 'hull', d.fires); floatDmg('dutch', `−${d.fires} Пожар`); log(`Пожар на «Голландце»: −${d.fires} Корпус.`); }
    S.step = 2; render();
    await sleep(1000);
    if (!opposite(e, p)) {
      e.status = 'Перестроение (Порох −1)';
      [d.col, e.col] = [e.col, d.col]; S.hold.company -= 1;
      log('Компания: Перестроение (Порох −1) — «Индевор» встал напротив «Жемчужины». Под «Туманом» иначе не достать.'); render();
      await sleep(1100);
    }
    e.status = 'целится в «Жемчужину»'; render(); drawAim('endeavour', p.id, 'foe');
    await sleep(1300);
    S.hold.company -= 1; e.salvo = true;
    e.status = 'Залп по «Жемчужине»';
    S.pendingSalvo = { from: 'endeavour', to: p.id, dmg: e.guns, stat: 'hull', diag: !opposite(e, p) };
    log(`«Индевор» объявляет Залп по «Жемчужине» без Заряда: ${e.guns} урона (Порох −1). Ответ — до урона.`);
    render();
    openReaction();
  }

  // ---------- reaction window (enemy turn) ----------
  let reactTimer = null;
  function reactOptions() {
    const p = me(); const ps = S.pendingSalvo;
    const list = [];
    S.plans.filter((c) => c.type === 'РЕАКЦИЯ').forEach((c) => list.push({ card: c, from: 'plan', ok: true, why: 'из Плана: отменит любой Залп · сверх Парусов' }));
    S.hand.filter((c) => c.type === 'РЕАКЦИЯ').forEach((c) => {
      const ok = c.id.startsWith('sails') ? ps.diag : true;
      const lim = S.reactUsed >= p.sails;
      list.push({ card: c, from: 'hand', ok: ok && !lim, why: !ok ? 'из руки: только Залп по диагонали' : lim ? `лимит Парусов ${p.sails}` : 'отменит Залп' });
    });
    return list;
  }
  function openReaction() {
    const opts = reactOptions();
    if (!opts.some((o) => o.ok) || S.hold.pirates < 0) { resolveSalvo(false); return; }
    S.reactUsed = S.reactUsed || 0;
    S.react = { opts, i: opts.findIndex((o) => o.ok) };
    renderReact(); $('react').classList.add('on');
    const t0 = performance.now(), T = 25000;
    S.allyReact = 'думает…'; setTimeout(() => { S.allyReact = 'нет подходящих карт · пропускает'; renderReact(); }, 1600 * SPEED);
    clearInterval(reactTimer);
    reactTimer = setInterval(() => {
      const k = Math.max(0, 1 - (performance.now() - t0) / (T * Math.max(SPEED, 0.05)));
      const bar = document.querySelector('#react .timer i'); if (bar) bar.style.transform = `scaleX(${k})`;
      const sec = document.getElementById('rsec'); if (sec) sec.textContent = Math.ceil(k * T / 1000);
      if (k <= 0) { closeReaction(false); }
    }, 250);
  }
  function closeReaction(play) {
    clearInterval(reactTimer);
    const o = S.react && S.react.opts[S.react.i];
    $('react').classList.remove('on');
    if (play && o && o.ok) {
      takeCard(o.card); if (o.from === 'hand') S.reactUsed += 1;
      log(`Вы: ${inQ(o.card.name)}${o.from === 'plan' ? ' из Плана (сверх Парусов)' : ''} — Залп «Индевора» отменён.`);
      resolveSalvo(true);
    } else { log('Вы не ответили.'); resolveSalvo(false); }
    S.react = null;
  }
  async function resolveSalvo(cancelled) {
    const ps = S.pendingSalvo; if (!ps) return;
    const t = sh(ps.to);
    clearAim();
    if (cancelled) { floatDmg(t.id, 'Залп отменён'); sh(ps.from).status = 'Залп отменён'; }
    else { const r = preview(t, ps.stat, ps.dmg); hit(t, ps.stat, ps.dmg); floatDmg(t.id, r.short); log(`«${t.name}»: ${r.long}.`); sh(ps.from).status = 'Залп дан'; }
    S.pendingSalvo = null; render();
    await sleep(1500);
    S.phase = 'done'; render(); showEnd();
  }
  function showEnd() {
    const fx = $('fx');
    const d = document.createElement('div');
    d.className = 'endcard'; d.style.pointerEvents = 'auto';
    d.innerHTML = '<b>Сценарий пройден.</b><br>Дальше в игре — ход Компании продолжается.<br><button type="button" id="restart">Начать заново</button>';
    fx.appendChild(d);
    d.querySelector('button').addEventListener('click', () => location.reload());
  }

  // ---------- rendering ----------
  // replace markup only when it changed: a background render must not break a press or a drag in progress
  function setHtml(el, html) { if (el._h !== html) { el.innerHTML = html; el._h = html; } }
  function shipTile(id) {
    let el = document.getElementById('ship-' + id);
    if (!el) {
      el = document.createElement('div');
      el.id = 'ship-' + id; el.className = 'ship'; el.dataset.target = id;
      if (S.ships[id].team === 'pirates') { el.dataset.drag = 'ship'; el.dataset.id = id; el.tabIndex = 0; }
      el.dataset.peek = 'ship:' + id;
      (ENEMY.includes(id) ? $('rowEnemy') : $('rowOurs')).appendChild(el);
    }
    return el;
  }
  function renderShips() {
    for (const id of [...ENEMY, ...OURS]) {
      const s = sh(id); const el = shipTile(id);
      const mine = id === S.me || (S.twoShips && OURS.includes(id));
      el.classList.toggle('me', mine); el.classList.toggle('sunk', !!s.sunk); el.classList.toggle('foe', s.team === 'company');
      el.style.setProperty('--col', S.previewSwap && S.previewSwap.includes(id) ? 1 - s.col : s.col);
      el.style.opacity = S.previewSwap && S.previewSwap.includes(id) ? '.7' : '';
      if (!mine) { el.removeAttribute('tabindex'); delete el.dataset.drag; }
      else { el.tabIndex = 0; el.dataset.drag = 'ship'; el.dataset.id = id; }
      const role = mine ? 'ВЫ' : s.team === 'pirates' ? 'союзник' : '';
      const head = `<div class="hd"><img class="sil" src="../../../mockups/menus/assets/ships/${SHIP_IMG[id]}.svg" alt="" draggable="false"><b>${s.name}</b>${role ? `<span class="role">${role}</span>` : ''}</div>`;
      if (s.sunk) {
        setHtml(el, `${head}<div class="status live" style="position:static;margin-top:8px;white-space:normal">Утонул. Капитан на борту «${me().name}»: 1 карта за корабль союзника и 1 Реакция сверх его Парусов.</div><div class="tgt"><span class="lab"></span></div>`);
        continue;
      }
      const pct = Math.round(100 * s.hull / s.start.hull);
      const mini = (k) => `<span class="mi${s[k] < s.start[k] ? ' low' : ''}" data-explain="${k}">${ico(k)}<b>${s[k]}</b><small>${STAT[k]}</small></span>`;
      const badges = [];
      if (s.salvo) badges.push(`<span class="bd on" data-explain="burst">${ico('burst')}Залп дан</span>`);
      else if (s.team === 'pirates') badges.push(`<span class="bd" data-explain="burst">${ico('burst')}Залп</span>`);
      if (s.fires) badges.push(`<span class="bd fire" data-explain="fire">${ico('fire')}${s.fires}/3</span>`);
      if (id === 'dutch') { badges.push(`<span class="bd" data-explain="soul">${ico('soul')}${s.souls}/5</span>`); if (s.under) badges.push('<span class="bd on">Под водой</span>'); }
      badges.push(`<span class="bd" data-explain="star">${ico(s.legend.played ? 'star0' : 'star')}</span>`);
      if (s.team === 'company') badges.push(`<span class="bd" data-explain="card">${ico('card')}${s.hand}</span>`);
      if (s.team === 'pirates') badges.push(`<span class="bd" data-explain="card">${ico('card')}${s.played}/${s.crew}</span>`);
      if (id === 'pearl') badges.push(`<span class="bd plans" data-explain="plans">${[0, 1].map((i) => `<i class="plan${S.plans[i] ? (S.plans[i].committed ? '' : ' pending') : ' empty'}"></i>`).join('')}</span>`);
      let status = '';
      if (mine && S.phase === 'pirates' && S.step === 2 && !S.ready.me && !s.salvo) status = 'тяните на врага — Залп';
      if (!mine && s.team === 'pirates') {
        status = S.allyFlash && S.phase === 'pirates' ? 'видит: ' + S.allyFlash : `сейчас: ${S.allyStatus}`;
        if (S.phase === 'pirates' && S.firstShooter === id && !S.jointUsed) status = `${ico('target')}бьёт «${sh(S.firstTarget).name}» · туда же +1`;
      }
      if (s.team === 'company' && s.status) status = 'сейчас: ' + s.status;
      setHtml(el, `${head}
        <div class="hullrow" data-explain="hull">${ico('hull')}<b class="hv">${s.hull}</b><small>/${s.start.hull} Корпус</small><span class="hbar"><i style="transform:scaleX(${pct / 100})"></i></span></div>
        <div class="minis">${mini('guns')}${mini('sails')}${mini('crew')}</div>
        <div class="badges">${badges.join('')}</div>
        <div class="status${!mine && (s.team === 'pirates' || s.status) ? ' live' : ''}">${status}</div>
        <div class="tgt"><span class="lab"></span></div>`);
    }
    // regroup button between own ships; undo while nobody has fired
    let w = document.getElementById('swap');
    if (!w) { w = document.createElement('button'); w.id = 'swap'; w.className = 'swapbtn'; w.type = 'button'; }
    const ob = $('ourBar').querySelector('.right'); if (ob && w.parentNode !== ob) ob.appendChild(w);
    const rc = regroupCheck(me(), ally());
    const showSwap = true;
    w.style.display = showSwap ? '' : 'none';
    w.classList.toggle('done', !!S.regroupDone); w.classList.toggle('can', !!rc.ok);
    setHtml(w, S.regroupUndo && !S.ready.me ? `${ico('swap')}<span>Вернуть места</span>` : S.regroupDone ? `${ico('swap')}<span>Перестроение было</span>` : `${ico('swap')}<span>Перестроение · ${rc.ok ? (rc.cost ? '1 Порох' : 'бесплатно') : S.phase === 'pirates' && S.step === 2 && !S.busy ? 'нельзя' : 'в ваш ход'}</span>`);
    w.setAttribute('aria-label', 'Перестроение: поменять свои корабли местами');
  }
  function renderLines() {
    const svg = $('lines');
    // rows: enemy row centre ~ y 20, ours ~ y 80 (percent of the rows box)
    svg.classList.toggle('fog', fog());
    svg.innerHTML = '<line x1="25" y1="22" x2="25" y2="78"/><line x1="75" y1="22" x2="75" y2="78"/>' +
      '<line class="diag" x1="25" y1="22" x2="75" y2="78"/><line class="diag" x1="75" y1="22" x2="25" y2="78"/>';
  }
  function renderSea() {
    const t = $('seaTile');
    if (!S.sea.open) { t.className = 'sea closed'; t.innerHTML = '<b>Карта моря</b>закрыта'; return; }
    t.className = 'sea'; t.dataset.peek = 'sea';
    t.innerHTML = `<b>${S.sea.name}</b>${S.sea.big}`;
  }
  function coins(n) { return `<span class="coins">${Array.from({ length: S.cap }, (_, i) => `<i class="coin${i < n ? ' on' : ''}"></i>`).join('')}</span>`; }
  function renderBars() {
    const eh = ENEMY.map(sh).filter((s) => !s.sunk).map((s) => s.hand).join('+');
    $('enemyBar').innerHTML = `<b>Компания</b> Трюм ${coins(S.hold.company)}<span class="n">${S.hold.company}/8</span><span class="right"><span class="chip">в руках ${eh}</span>${S.phase === 'company' ? '<span class="chip on">ходит</span>' : ''}</span>`;
    const ob = $('ourBar');
    if (!ob.querySelector('.left')) ob.innerHTML = '<span class="left"></span><span class="right"></span>';
    ob.querySelector('.left').dataset.explain = 'hold';
    setHtml(ob.querySelector('.left'), `<b>Пираты</b> Трюм ${coins(S.hold.pirates)}<span class="n">${S.hold.pirates}/8</span>`);
  }
  function renderTop() {
    const who = S.phase === 'sea' ? 'Начало раунда' : S.phase === 'pirates' ? 'Ваш ход' : S.phase === 'company' ? 'Ход Компании' : 'Конец сценария';
    const steps = ['Порох', 'Добор', 'Действия', 'Готов'];
    const cur = S.phase === 'sea' ? -1 : S.ready.me ? 3 : S.step;
    $('top').innerHTML = `<span class="who">Раунд II · ${who}</span><span class="steps">${S.phase === 'sea' ? '<span class="st now">Карта моря</span>' : steps.map((t, i) => i === cur ? `<span class="st now">${i + 1} ${t}</span>` : `<span class="dot${i < cur ? ' done' : ''}" title="${t}">${i + 1}</span>`).join('')}</span>`;
  }
  // the strip above the hand: hint at rest, targets when a card or the ship is chosen, live calculation while dragging
  function renderCoach() {
    const c = $('coach'); let t = ''; let wait = false; let cls = '';
    const m = me();
    const src = S.dragSrc || S.selected;
    if (S.ann && !S.dragSrc && !S.selected) {
      setHtml(c, `<span><b>${S.ann.title}.</b> ${S.ann.text}</span>`); c.className = 'coach ann'; return;
    }
    if (S.planList && !S.dragSrc && !S.selected) {
      setHtml(c, `<span><b>Планы ${S.plans.length}/2:</b> ${S.plans.map((p) => p.committed ? `${inQ(p.name)} (${p.type.toLowerCase()}, рубашкой)` : `${inQ(p.name)} <button type="button" class="mini" data-unplan="${p.id}">вернуть в руку</button>`).join(' · ') || 'пусто'}</span>`); c.className = 'coach'; return;
    }
    if (S.dragSrc) {
      const a = S.hot ? actionFor(S.dragSrc, S.hot) : null;
      if (a && a.ok) { t = `${a.banner}<span class="irrev">${a.irrev}</span>`; cls = 'calc'; }
      else if (a && a.why) { t = `Нельзя: ${a.why}`; cls = 'calc bad'; }
      else t = S.dragSrc.kind === 'ship' ? 'Ведите к цели: враг — Залп, союзник — Перестроение. Отпустите мимо — ничего не будет.' : 'Ведите к подсвеченной цели. Отпустите мимо — карта вернётся.';
    } else if (S.selected && (MODEL === 'B' || isMouse.v)) {
      const main = [...ENEMY, ...OURS, 'enemyHold'].filter((k) => !(src.kind === 'ship' && k === S.me) && !(src.kind === 'card' && OURS.includes(k) && k !== S.me))
        .map((k) => ({ k, a: actionFor(src, k) })).filter((x) => x.a.ok || (x.a.why && ENEMY.includes(x.k)));
      main.sort((x, y) => (y.a.ok ? 1 : 0) - (x.a.ok ? 1 : 0));
      const cells = main.slice(0, 3).map(({ k, a }) => `<button type="button" class="tb ${a.ok ? 'ok' : 'no'}" data-t="${k}"><b>${a.ok ? stripLabel(k, a) : esc(tname(k))}</b><small>${a.ok ? (a.calc || a.irrev) : esc(a.why)}</small></button>`);
      // last cell: free actions as small buttons
      if (src.kind === 'card') {
        const fr = [['sell', 'Продать +1'], ['plan', 'В План'], [OURS.find((k) => k !== S.me), 'Передать']].map(([k, l]) => { const a = actionFor(src, k); return `<button type="button" class="fa ${a.ok ? 'ok' : 'no'}" data-t="${k}" ${a.ok ? '' : 'aria-disabled="true"'}>${l}</button>`; }).join('');
        cells.push(`<div class="frees">${fr}</div>`);
      }
      t = `<div class="tbs n${cells.length}">${cells.join('') || '<span>Для этой карты сейчас нет целей.</span>'}</div>`;
      cls = 'targets';
    } else if (S.selected) t = `<b>Тяните</b> ${S.selected.kind === 'card' ? inQ(S.selected.card.name) : 'корабль'} на подсвеченную цель.`;
    else if (S.waitFoe) { t = S.waitFoe; wait = true; }
    else if (S.phase === 'sea') t = '<b>Начало раунда.</b> Откройте карту моря.';
    else if (S.phase === 'pirates' && S.step < 2) t = S.step === 0 ? '<b>Порох</b> приходит сам: +3 в Трюм.' : '<b>Добор</b> до 5 карт.';
    else if (S.phase === 'pirates' && S.ready.me) { t = 'Вы готовы. <b>Ждём «Месть»</b>… Коснитесь «Готов», чтобы снять.'; wait = true; }
    else if (S.phase === 'pirates') {
      if (!m.salvo) t = MODEL === 'A' ? '<span><b>Тяните карту</b> на цель, <b>свой корабль</b> — на врага. Продать — карту на Трюм.</span>' : '<span><b>Коснитесь карты</b> — здесь появятся цели. Или тяните её на цель.</span>';
      else if (!S.regroupDone) t = `<span>Залп дан. Можно <b>Перестроение</b> (кнопка под кораблями) или <b>«Готов»</b>.</span>`;
      else t = '<span>Можно положить карту <b>в План</b> (стопка справа в руке). Потом — <b>«Готов»</b>.</span>';
    } else if (S.phase === 'company') { t = '<b>Ход Компании.</b> Смотрите, что делает враг.'; wait = true; }
    else t = 'Сценарий пройден.';
    setHtml(c, t); c.className = 'coach ' + cls + (wait ? ' wait' : '');
  }
  function tname(k) { return k === 'sell' ? 'Продать' : k === 'plan' ? 'В План' : k === 'enemyHold' ? 'Трюм Компании' : sh(k) ? sh(k).name : k; }
  function stripLabel(k, a) {
    if (ENEMY.includes(k) || OURS.includes(k)) return a.lab.replace('<br>', ' · ');
    return a.lab.replace('<br>', ' ');
  }
  function cardHtml(c, from) {
    const note = from === 'plan' ? 'План (ваш)' : from === 'pending' ? 'в План — в конце хода' : '';
    return `<div class="ty"><span>${c.type}</span><span class="cost">${c.cost}</span></div><div class="cn">${esc(c.name)}</div><div class="big">${esc(c.big)}</div>${note ? `<div class="note">${note}</div>` : ''}`;
  }
  function handItems() {
    const items = S.hand.map((c) => ({ c, from: 'hand' }));
    if (S.me === 'pearl' && S.showPlans) S.plans.forEach((c) => items.push({ c, from: c.committed ? 'plan' : 'pending' }));
    return items;
  }
  function renderHand() {
    const m = me();
    const tabs = S.twoShips ? `<span class="handtabs">${OURS.map((id) => `<button type="button" data-tab="${id}" class="${S.me === id ? 'on' : ''}">Рука ${sh(id).name}</button>`).join('')}</span>` : '';
    $('handHead').innerHTML = `${tabs || `<span>Рука <b>${S.hand.length}</b>${S.me === 'pearl' ? ` · Планы <b>${S.plans.length}/2</b>` : ''}</span>`}<span>сыграно <b>${m.played} из ${m.crew}</b> (Команда)</span>`;
    const h = $('hand');
    const stack = S.me !== 'pearl' ? '' : `<div class="stack" id="planStack" data-target="planStack" data-peek="plans"><b>План</b><span>${[0, 1].map((i) => `<i class="plan${S.plans[i] ? (S.plans[i].committed ? '' : ' pending') : ' empty'}"></i>`).join('')}</span><small>${S.plans.length}/2</small><div class="tgt"><span class="lab"></span></div></div>`;
    setHtml(h, handItems().map(({ c, from }, i) => `<div class="card${from !== 'hand' ? ' plan' : ''}${S.selected && S.selected.kind === 'card' && S.selected.card.id === c.id ? ' sel' : ''}" tabindex="0" data-drag="card" data-id="${c.id}" data-from="${from}" data-peek="card:${c.id}" data-key="${i + 1}">${cardHtml(c, from)}</div>`).join('') + stack);
    h.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { S.me = b.dataset.tab; S.hand = S.hands[S.me]; render(); }));
    $('handHead').querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { S.me = b.dataset.tab; S.hand = S.hands[S.me]; render(); }));
  }
  function renderBar() {
    const b = $('readyBtn'); const sv = $('salvoBtn'); const m = me();
    const salvoOk = MODEL === 'B' && myTurn() && !m.salvo && m.guns > 0 && S.hold.pirates > 0;
    sv.style.display = salvoOk ? '' : 'none';
    sv.innerHTML = `${ico('burst')}<span>Залп<small>выбрать цель</small></span>`;
    sv.classList.toggle('on', !!(S.selected && S.selected.kind === 'ship'));
    b.classList.toggle('half', salvoOk);
    if (S.phase !== 'pirates' || S.step < 2) { b.className = 'ready off'; b.innerHTML = S.phase === 'company' ? 'Ход Компании<small>ждите своего хода</small>' : S.phase === 'done' ? 'Сценарий пройден' : 'Подождите<small>начало хода</small>'; }
    else if (S.ready.me) b.className = 'ready on', b.innerHTML = `<span><i class="bell"></i>Вы готовы</span><small>${S.ready.ally ? 'союзник готов — ход окончен' : 'ждём «Месть» · снять'}</small>`;
    else b.className = 'ready' + (salvoOk ? ' half' : ''), b.innerHTML = `<span><i class="bell"></i>Готов</span><small>${salvoOk ? 'закончить ход' : `закончить ход · «Месть»: ${S.ready.ally ? 'готов' : 'ещё ходит'}`}</small>`;
    $('zSell').innerHTML = `Продать +1 Порох<small>${S.sold ? 'уже было в этот ход' : 'раз в ход · или на Трюм'}</small>`;
    const src = S.dragSrc || S.selected;
    const pend = src && src.kind === 'card' && src.from === 'pending';
    $('zPlan').innerHTML = S.me !== 'pearl' ? 'Планы<small>только «Жемчужина»</small>' : pend ? 'Вернуть в руку<small>из Плана</small>' : `В План ${S.plans.length}/2<small>рубашкой, в конце хода</small>`;
  }
  let sheetTab = 'log';
  function renderSheet() {
    const head = $('sheetHead');
    head.innerHTML = `<span class="tab${sheetTab === 'log' ? ' on' : ''}" data-tab="log">Журнал</span><span class="tab${sheetTab === 'memo' ? ' on' : ''}" data-tab="memo">Памятка</span><span class="last">${esc(S.log[S.log.length - 1] || '')}</span>`;
    const body = $('sheetBody');
    if (sheetTab === 'log') body.innerHTML = '<ol>' + S.log.slice().reverse().map((t) => `<li>${esc(t)}</li>`).join('') + '</ol>';
    else body.innerHTML = `<h4>Раунд</h4><ol><li>Карта моря (смахнуть).</li><li>Ход Пиратов.</li><li>Ход Компании.</li></ol>
      <h4>Ход команды (оба игрока одновременно)</h4><ol><li>Порох +3 — приходит сам. Потом Пожары бьют свои корабли.</li><li>Добор до 5 (Планы считаются).</li><li>Действия: карты (не больше Команды) и один Залп.</li><li>«Готов» — ход кончится, когда готовы оба.</li></ol>
      <h4>Жесты</h4><ul><li>Карту — на цель: враг = Залп с Зарядом, свой = Ремонт, союзник = передать, «Продать», «В План».</li><li>Свой корабль — на врага = Залп, на союзника = Перестроение.</li><li>Долгое нажатие — прочитать. Отпустили мимо — ничего не случилось.</li>${MODEL === 'B' ? '<li>Или коснитесь карты, затем цели.</li>' : ''}</ul>
      <h4>Свободные действия</h4><ul><li>Продать карту +1 Порох — раз в ход.</li><li>Передать карту союзнику — раз в ход.</li><li>Перестроение — раз в ход, Пиратам бесплатно, пока «Жемчужина» на плаву.</li><li>Потушить Пожар — сбросить карту.</li></ul>`;
  }
  function renderSeaOver(face) {
    const o = $('seaOver');
    o.innerHTML = `<div class="seatitle">Раунд II начинается</div>
      <div class="seacard${face ? ' face' : ''}" id="seaCard" data-drag="sea">${face ? `${S.sea.name}<small>${S.sea.when}: ${S.sea.text}</small>` : 'Карта моря<small>рубашкой вверх</small>'}</div>
      <div class="seahint">${face ? 'Действует весь раунд' : `Смахните карту, чтобы открыть${MODEL === 'B' ? '<small>или коснитесь её</small>' : ''}`}${face ? '' : '<i class="arrow"></i>'}</div>`;
    o.classList.add('on');
  }
  function renderReact() {
    const r = S.react; if (!r) return;
    const p = me(); const ps = S.pendingSalvo;
    const o = r.opts[r.i];
    $('react').innerHTML = `<div class="panel">
      <h3>Враг стреляет — ответить?</h3>
      <div class="sub">«${sh(ps.from).name}» → «${p.name}»: −${ps.dmg} Корпус · <span id="rsec">25</span> с</div>
      <div class="timer"><i></i></div>
      <div class="cards">${r.opts.map((x, i) => `<div class="rc ${x.ok ? 'yes' : 'no'}" ${x.ok ? 'data-drag="react"' : ''} data-i="${i}" data-peek="card:${x.card.id}">
        <div class="ty">${x.card.type} · ${x.from === 'plan' ? 'из Плана' : 'из руки'}</div><div class="cn">${esc(x.card.name)}</div><div class="why">${x.why}</div></div>`).join('')}
        <div class="rinfo"><div>Реакций: ${S.reactUsed} из ${p.sails} (Паруса)</div><div>План — сверх Парусов</div><div>Порох: ${S.hold.pirates}, продавать нельзя</div><div class="sw">${o && o.ok ? 'карту вверх — сыграть, вниз — пропустить' : ''}</div></div></div>
      <div class="btns"><button type="button" class="skip" id="rSkip">Пропустить</button><button type="button" class="play" id="rPlay">Сыграть</button></div>
      <div class="ally">Союзник «Месть»: ${S.allyReact || 'думает…'} · Компания видит: «ждём ответа Пиратов»</div></div>`;
    $('rSkip').addEventListener('click', () => closeReaction(false));
    $('rPlay').addEventListener('click', () => closeReaction(true));
  }
  function render() {
    renderTop(); renderBars(); renderShips(); renderLines(); renderSea(); renderCoach(); renderHand(); renderBar();
    renderTargets();
  }

  // ---------- targets highlight ----------
  const TARGET_KEYS = () => [...ENEMY, ...OURS, 'enemyHold', 'ourHold', 'sell', 'plan', 'planStack'];
  function targetEl(key) { return key === 'planStack' ? $('planStack') : key === 'enemyHold' ? $('enemyBar') : key === 'ourHold' ? $('ourBar') : key === 'sell' ? $('zSell') : key === 'plan' ? $('zPlan') : document.getElementById('ship-' + key); }
  function renderTargets() {
    const src = S.dragSrc || S.selected;
    app.classList.toggle('dragmode', !!S.dragSrc);
    app.classList.toggle('selmode', !!S.selected && !S.dragSrc);
    for (const k of TARGET_KEYS()) {
      const el = targetEl(k); if (!el) continue;
      el.classList.remove('cand', 'nogo', 'hot');
      const lab = el.querySelector('.tgt .lab');
      if (!src) continue;
      if (src.kind === 'ship' && k === S.me) continue;
      const a = actionFor(src, k);
      if (a.ok) { el.classList.add('cand'); if (lab) lab.innerHTML = `<i class="ico"></i>${a.lab}`; }
      else if (a.why && (ENEMY.includes(k) || OURS.includes(k))) { el.classList.add('nogo'); if (lab) lab.innerHTML = `<i class="ico"></i>${a.why}`; }
      else if (a.why && (k === 'sell' || k === 'plan')) el.classList.add('nogo');
      if (S.hot === k) el.classList.add('hot');
    }
    renderCoach();
  }

  // ---------- aim arrow ----------
  function centerOf(el, box) { const r = el.getBoundingClientRect(); return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top]; }
  function drawAim(fromId, toId, kind, pt) {
    const svg = $('aim'); const box = svg.getBoundingClientRect();
    const a = centerOf(document.getElementById('ship-' + fromId), box);
    const b = pt ? [pt[0] - box.left, pt[1] - box.top] : centerOf(document.getElementById('ship-' + toId), box);
    const col = kind === 'foe' ? '#8b1f1f' : kind === 'ally' ? '#666' : '#1d6b3a';
    const dash = kind === 'ally' ? ' stroke-dasharray="8 6"' : '';
    svg.innerHTML = `<defs><marker id="ah-${kind}" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="${col}"/></marker></defs><path d="M${a[0]},${a[1]} L${b[0]},${b[1]}" stroke="${col}"${dash} marker-end="url(#ah-${kind})"/>`;
  }
  function clearAim() { $('aim').innerHTML = ''; }

  // ---------- small effects ----------
  async function flyCoins(fromId, toId, n) {
    if (SPEED === 0) return;
    const fx = $('fx'); const box = fx.getBoundingClientRect();
    const a = $(fromId).getBoundingClientRect(); const b = $(toId).getBoundingClientRect();
    const dots = [];
    for (let i = 0; i < n; i++) {
      const d = document.createElement('i'); d.className = 'fly';
      d.style.left = (a.left + a.width / 2 - box.left - 9) + 'px'; d.style.top = (a.top + a.height / 2 - box.top - 9) + 'px';
      fx.appendChild(d); dots.push(d);
    }
    await raf(); await raf();
    dots.forEach((d, i) => { d.style.transitionDelay = i * 120 + 'ms'; d.style.transform = `translate(${b.left + 120 + i * 18 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px)`; });
    await sleep(600 + n * 120);
    dots.forEach((d) => d.remove());
  }
  function floatDmg(id, text) {
    if (SPEED === 0) return;
    const fx = $('fx'); const box = fx.getBoundingClientRect();
    const r = document.getElementById('ship-' + id).getBoundingClientRect();
    const d = document.createElement('div'); d.className = 'dmg'; d.textContent = text;
    d.style.left = (r.left - box.left + 10) + 'px'; d.style.top = (r.top - box.top + r.height / 2 - 14) + 'px';
    fx.appendChild(d);
    requestAnimationFrame(() => requestAnimationFrame(() => { d.style.transform = 'translateY(-34px)'; d.style.opacity = '0'; }));
    setTimeout(() => d.remove(), 1400);
  }

  // ---------- peek (long press / hover) ----------
  function peekHtml(key) {
    const [k, id] = key.split(':');
    if (k === 'ship') {
      const s = sh(id);
      return `<div class="t">${s.team === 'pirates' ? 'ПИРАТЫ' : 'КОМПАНИЯ'} · ${s.col === 0 ? 'слева' : 'справа'}</div><h3>${s.full}</h3>
        <div>Корпус ${s.hull}/${s.start.hull} · Паруса ${s.sails}/${s.start.sails} · Пушки ${s.guns}/${s.start.guns} · Команда ${s.crew}/${s.start.crew}</div>
        <p>${s.abilities.map(esc).join('<br>')}</p><p>Легенда «${s.legend.name}»: ${s.legend.played ? 'сыграна' : 'не сыграна'}.</p>`;
    }
    if (k === 'plans') return `<div class="t">ПЛАНЫ «ЖЕМЧУЖИНЫ» · ${S.plans.length}/2</div><h3>Планы</h3>${S.plans.map((c) => `<p><b>${esc(c.name)}</b> (${c.type.toLowerCase()}${c.committed ? '' : ', ляжет в конце хода'}): ${esc(c.text)}</p>`).join('') || '<p>Пусто</p>'}`;
    if (k === 'sea') return `<div class="t">КАРТА МОРЯ · ${S.sea.when.toUpperCase()}</div><h3>${S.sea.name}</h3><p>${S.sea.text}</p>`;
    const c = [...S.hand, ...S.plans].find((x) => x.id === id) || (S.react && S.react.opts.map((o) => o.card).find((x) => x.id === id));
    if (!c) return '';
    return `<div class="t">${c.type} · стоимость ${c.cost}</div><h3>${esc(c.name)}</h3><p><b>${esc(c.big)}</b></p><p>${esc(c.text)}</p>`;
  }
  function showPeek(key) { const p = $('peek'); const h = peekHtml(key); if (!h) return; p.innerHTML = h; p.classList.add('on'); }
  function hidePeek() { $('peek').classList.remove('on'); }

  // ---------- pointer engine ----------
  const DRAG_START = 9, HOLD_MS = 450, EDGE = 14;
  let P = null; // current pointer gesture
  function srcFromEl(el) {
    if (el.dataset.drag === 'card') {
      const it = handItems().find(({ c }) => c.id === el.dataset.id);
      return it && { kind: 'card', card: it.c, from: it.from, el };
    }
    if (el.dataset.drag === 'ship') return { kind: 'ship', id: el.dataset.id, el };
    return null;
  }
  function cacheRects() {
    const out = [];
    for (const k of TARGET_KEYS()) { const el = targetEl(k); if (el) { const r = el.getBoundingClientRect(); out.push({ k, r }); } }
    return out;
  }
  function hitKey(x, y, g = P) {
    if (!g || !g.rects) return null;
    for (const { k, r } of g.rects) if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return k;
    return null;
  }
  app.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    isMouse.v = e.pointerType === 'mouse' && !FINGER;
    const el = e.target.closest('[data-drag],[data-peek]');
    hideHover();
    if (!el) { P = { none: true, x0: e.clientX, y0: e.clientY, target: e.target }; return; }
    const box = app.getBoundingClientRect();
    P = { el, id: e.pointerId, x0: e.clientX, y0: e.clientY, dragging: false, peeked: false, down: e.target,
      edge: e.clientX - box.left < EDGE || box.right - e.clientX < EDGE };
    if (el.dataset.peek) P.holdT = setTimeout(() => { if (P && !P.dragging) { P.peeked = true; showPeek(el.dataset.peek); } }, HOLD_MS);
    if (el.dataset.drag) { try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } }
  });
  app.addEventListener('pointermove', (e) => {
    if (!P || P.none) return;
    const dx = e.clientX - P.x0, dy = e.clientY - P.y0;
    if (!P.dragging) {
      if (Math.hypot(dx, dy) < DRAG_START || P.peeked || P.edge || !P.el.dataset.drag) return;
      clearTimeout(P.holdT);
      startDrag(e);
    }
    moveDrag(e, dx, dy);
  });
  app.addEventListener('pointerup', (e) => {
    if (!P) return;
    clearTimeout(P.holdT);
    const g = P; P = null;
    if (g.none) { const ex = g.target.closest('[data-explain]'); if (ex && !S.selected && !g.target.closest('#ourBar .right') && explain(ex.dataset.explain)) return; tapEmpty(e, g); return; }
    if (g.peeked) { hidePeek(); return; }
    if (g.dragging) { endDrag(e, g); return; }
    const ex = g.down && g.down.closest('[data-explain]');
    if (ex && !S.selected && explain(ex.dataset.explain)) return;
    tap(g.el, e);
  });
  app.addEventListener('pointercancel', () => { if (P) { clearTimeout(P.holdT); if (P.dragging) cancelDrag(); hidePeek(); P = null; } });
  app.addEventListener('contextmenu', (e) => { e.preventDefault(); if (P && P.dragging) { cancelDrag(); P = null; } else if (S.selected) { S.selected = null; render(); } });

  function startDrag(e) {
    P.dragging = true;
    const kind = P.el.dataset.drag;
    if (kind === 'sea' || kind === 'react') return;
    const src = srcFromEl(P.el);
    if (!src) { P.dragging = false; P.el = null; return; }
    if (src.kind === 'ship' && src.id !== S.me) { S.me = src.id; if (S.hands) S.hand = S.hands[S.me]; }
    S.selected = null; S.dragSrc = src; S.hot = null;
    renderBar(); renderTargets();
    P.rects = cacheRects();
    const g = $('ghost');
    g.innerHTML = src.kind === 'card' ? `<div class="card">${cardHtml(src.card, src.from)}</div>` : '<div class="pin"></div>';
    g.classList.add('on');
    P.box = app.getBoundingClientRect();
    if (src.kind === 'card') src.el.classList.add('dragging');
  }
  function moveDrag(e, dx, dy) {
    const kind = P.el && P.el.dataset.drag;
    if (kind === 'sea') { P.el.style.transform = `translate(${dx}px,${dy}px) rotate(${dx / 12}deg)`; return; }
    if (kind === 'react') { P.el.style.transform = `translateY(${Math.max(-140, Math.min(140, dy))}px)`; P.el.style.opacity = String(1 - Math.min(Math.abs(dy), 140) / 300); return; }
    if (!S.dragSrc) return;
    const g = $('ghost'); const x = e.clientX - P.box.left, y = e.clientY - P.box.top;
    g.style.transform = S.dragSrc.kind === 'card' ? `translate(${x - 62}px,${y - 96}px)` : `translate(${x - 42}px,${y - 60}px)`;
    const k = hitKey(e.clientX, e.clientY);
    if (k !== S.hot) { S.hot = k; hotChanged(); }
    if (S.dragSrc.kind === 'ship') drawAim(S.me, null, 'mine', [e.clientX, e.clientY]);
  }
  function hotChanged() {
    const src = S.dragSrc || S.selected;
    const a = src && S.hot ? actionFor(src, S.hot) : null;
    // regroup preview: ghosts swap places, lines stay
    const want = a && a.ok && src.kind === 'ship' && OURS.includes(S.hot) ? ['pearl', 'revenge'] : null;
    if (String(want) !== String(S.previewSwap)) { S.previewSwap = want; renderShips(); }
    if (a && a.ok && src.kind === 'card' && ENEMY.includes(S.hot) && src.card.type === 'ЗАРЯД') drawAim(S.me, S.hot, 'mine');
    else if (src && src.kind === 'card') clearAim();
    renderTargets();
  }
  function endDrag(e, g) {
    const kind = g.el && g.el.dataset.drag;
    if (kind === 'sea') {
      const d = Math.hypot(e.clientX - g.x0, e.clientY - g.y0);
      if (d > 60) { g.el.style.opacity = '0'; openSea(); } else g.el.style.transform = '';
      return;
    }
    if (kind === 'react') {
      const dy = e.clientY - g.y0;
      if (S.react) S.react.i = Number(g.el.dataset.i);
      if (dy < -60) closeReaction(true); else if (dy > 60) closeReaction(false); else { g.el.style.transform = ''; g.el.style.opacity = ''; }
      return;
    }
    const src = S.dragSrc; const k = hitKey(e.clientX, e.clientY, g);
    const a = src && k ? actionFor(src, k) : null;
    finishDrag();
    if (a && a.ok) a.run(); else render();
  }
  function finishDrag() {
    const src = S.dragSrc;
    if (src && src.el) src.el.classList.remove('dragging');
    S.dragSrc = null; S.hot = null; S.previewSwap = null;
    $('ghost').classList.remove('on'); clearAim();
  }
  function cancelDrag() { finishDrag(); render(); }

  // taps: select (B, and mouse click-click in both), explain (A on touch)
  function tap(el, e) {
    const kind = el.dataset.drag;
    if (kind === 'sea') { if (MODEL === 'B' || isMouse.v) openSea(); else { el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle'); } return; }
    if (el.id === 'planStack') { if (S.selected) { tapTarget('planStack'); return; } S.planList = !S.planList; renderCoach(); return; }
    if (kind === 'react') { const i = Number(el.dataset.i); if (S.react && S.react.opts[i].ok) { S.react.i = i; renderReact(); } return; }
    const commitByTap = MODEL === 'B' || isMouse.v;
    // tapping a target while something is selected
    if (S.selected) {
      const key = el.dataset.target;
      if (key && !(S.selected.kind === 'ship' && key === S.me)) { tapTarget(key); return; }
    }
    const src = srcFromEl(el);
    if (src && (src.kind === 'card' || myTurn())) {
      if (src.kind === 'ship' && src.id !== S.me) return;
      const same = S.selected && ((S.selected.kind === 'card' && src.kind === 'card' && S.selected.card.id === src.card.id) || (S.selected.kind === 'ship' && src.kind === 'ship'));
      S.selected = same ? null : src; S.hot = null;
      render();
      if (!commitByTap && S.selected) flashToast('Тяните на подсвеченную цель');
    }
  }
  function tapTarget(key) {
    const a = actionFor(S.selected, key);
    if (MODEL === 'A' && !isMouse.v) { flashToast(a.ok ? 'В этой модели играют тягой: тяните карту сюда' : 'Нельзя: ' + a.why); return; }
    if (!a.ok) { flashToast(a.why ? 'Нельзя: ' + a.why : 'Не цель'); return; }
    S.selected = null; S.hot = null; a.run(); render();
  }
  function tapEmpty(e, g) {
    const t = g.target;
    const fa = t.closest('.fa'); if (fa) { if (S.selected && fa.classList.contains('ok')) tapTarget(fa.dataset.t); else flashToast('Нельзя: ' + (actionFor(S.selected, fa.dataset.t).why || '')); return; }
    const tb = t.closest('.tb'); if (tb) { if (S.selected && tb.classList.contains('ok')) tapTarget(tb.dataset.t); else if (tb.classList.contains('no')) flashToast('Нельзя: ' + tb.querySelector('small').textContent); return; }
    if (t.closest('#swap')) { tapSwap(); return; }
    if (t.closest('#salvoBtn')) { if (myTurn()) { S.selected = S.selected && S.selected.kind === 'ship' ? null : { kind: 'ship', id: S.me }; render(); } return; }
    if (t.closest('#ourBar')) { if (S.selected) tapTarget('ourHold'); return; }
    if (t.closest('#zSell')) { if (S.selected) tapTarget('sell'); return; }
    const pb = t.closest('[data-unplan]'); if (pb) { const c = S.plans.find((x) => x.id === pb.dataset.unplan); if (c) { unplan(c); S.planList = false; renderCoach(); } return; }
    if (t.closest('#zPlan')) { if (S.selected) tapTarget('plan'); return; }
    if (t.closest('#enemyBar')) { if (S.selected) tapTarget('enemyHold'); return; }
    if (t.closest('#readyBtn')) { toggleReady(); return; }
    if (t.closest('#grip') || t.closest('.sheethead .last')) { $('sheet').classList.toggle('open'); return; }
    const tab = t.closest('.sheethead .tab'); if (tab) { sheetTab = tab.dataset.tab; renderSheet(); $('sheet').classList.add('open'); return; }
    if (t.closest('button')) return;
    if (t.closest('.sheet')) return;
    if (S.selected) { S.selected = null; render(); }
    if ($('sheet').classList.contains('open') && !t.closest('.sheet') && !matchMedia('(min-width:900px)').matches) $('sheet').classList.remove('open');
  }
  function tapSwap() {
    if (S.regroupUndo && !S.ready.me) { undoRegroup(); return; }
    const c = regroupCheck(me(), ally());
    if (!c.ok) { flashToast('Перестроение: ' + c.why); return; }
    S.selected = null; doRegroup(c.cost);
  }
  let annT = null;
  function announce(title, text, ms) {
    S.ann = { title, text }; renderCoach();
    const dot = document.querySelector('.top .st.now'); if (dot) { dot.classList.remove('pulse'); void dot.offsetWidth; dot.classList.add('pulse'); }
    clearTimeout(annT); annT = setTimeout(() => { S.ann = null; renderCoach(); }, ms * Math.max(SPEED, 0.01));
  }
  const EXPLAIN = {
    hull: 'Корпус — прочность. 0 — корабль тонет. Ремонт не выше старта.',
    guns: 'Пушки — урон Залпа. По диагонали −1, вместе с союзником по той же цели +1.',
    sails: 'Паруса — сколько Реакций корабль может сыграть в ход врага.',
    crew: 'Команда — сколько карт корабль может сыграть в свой ход.',
    fire: 'Пожар — в начале хода своей команды 1 урон по Корпусу за каждый. Тушат сбросом карты. Не больше 3.',
    soul: 'Души «Голландца» — за урон по Команде врага, до 5. Тратятся на ремонт и Кракена.',
    star: 'Легенда корабля — можно сыграть один раз за игру. Пустая звезда — уже сыграна.',
    card: 'Карты: у врага — сколько в руке; у вас — сыграно из лимита Команды.',
    burst: 'Залп — раз в ход на корабль, стоит 1 Порох.',
    plans: 'Планы «Жемчужины» — до 2 карт рубашкой вверх. Реакцию из Плана можно сыграть сверх Парусов.',
    hold: 'Трюм — общий Порох команды (0–8). Сюда же можно бросить карту: Продать +1 Порох, раз в ход.',
  };
  function explain(key) { if (!EXPLAIN[key]) return false; announce('Подсказка', EXPLAIN[key], 2600); return true; }
  let toastT = null;
  function flashToast(t) {
    const el = $('toast'); el.className = 'toast on bad'; el.innerHTML = t;
    clearTimeout(toastT); toastT = setTimeout(() => { if (!S.dragSrc) el.className = 'toast'; }, 1600);
  }

  // ---------- hover tooltips (mouse) ----------
  let hoverT = null;
  app.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || P || FINGER) return;
    const el = e.target.closest('[data-peek]'); if (!el) return;
    clearTimeout(hoverT); hoverT = setTimeout(() => showPeek(el.dataset.peek), 380);
    if ((S.selected) && el.dataset.target) { S.hot = el.dataset.target; renderTargets(); }
  });
  app.addEventListener('pointerout', (e) => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('[data-peek]'); if (!el) return; hideHover(); if (S.selected && S.hot) { S.hot = null; renderTargets(); } });
  function hideHover() { clearTimeout(hoverT); if (!(P && P.peeked)) hidePeek(); }

  // ---------- keyboard (PC) ----------
  let kbFocus = -1;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (S.dragSrc) cancelDrag(); S.selected = null; S.hot = null; hidePeek(); render(); return; }
    if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); if ($('react').classList.contains('on')) return; toggleReady(); return; }
    if (S.phase === 'sea' && (e.key === 'Enter')) { openSea(); return; }
    if ($('react').classList.contains('on')) { if (e.key === 'Enter') closeReaction(true); return; }
    if (/^[1-5]$/.test(e.key)) { const el = document.querySelector(`#hand [data-key="${e.key}"]`); if (el) { isMouse.v = true; tap(el); kbFocus = -1; } return; }
    if (e.key === 'Tab' && S.selected) {
      e.preventDefault();
      const keys = TARGET_KEYS().filter((k) => actionFor(S.selected, k).ok);
      if (!keys.length) return;
      kbFocus = (kbFocus + (e.shiftKey ? -1 : 1) + keys.length) % keys.length;
      S.hot = keys[kbFocus]; document.querySelectorAll('.target-focus').forEach((x) => x.classList.remove('target-focus'));
      targetEl(S.hot).classList.add('target-focus'); renderTargets(); return;
    }
    if (e.key === 'Enter') {
      if (S.selected && S.hot) { isMouse.v = true; tapTarget(S.hot); kbFocus = -1; document.querySelectorAll('.target-focus').forEach((x) => x.classList.remove('target-focus')); return; }
      const f = document.activeElement; if (f && f.dataset && f.dataset.drag) { isMouse.v = true; tap(f); }
    }
  });

  // ---------- start / jump for screenshots ----------
  async function jump(to) {
    const keep = SPEED; SPEED = 0;
    if (to === 'sea-open') { S.sea.open = true; renderSeaOver(true); render(); SPEED = keep; return; }
    S.sea.open = true; $('seaOver').classList.remove('on');
    await startPirates(); await new Promise((r) => setTimeout(r, 30));
    if (to === 'actions') { SPEED = keep; render(); return; }
    const m = me();
    const y = S.hand.find((c) => c.id === 'yadra');
    if (y) { await doSalvo(m, sh('endeavour'), y); }
    if (to === 'after-salvo') { SPEED = keep; render(); return; }
    doRegroup(0);
    const k = S.hand.find((c) => c.id === 'plotnik'); if (k) doPlan(k);
    if (to === 'planned') { SPEED = keep; render(); return; }
    S.ready.ally = true; S.ready.me = true;
    await endTurn();
    SPEED = keep; render();
    setTimeout(() => { if (S.pendingSalvo) drawAim(S.pendingSalvo.from, S.pendingSalvo.to, 'foe'); }, 400);
  }
  render(); renderSheet();
  if (matchMedia('(min-width:900px)').matches) $('sheet').classList.add('open');
  const at = q.get('at');
  if (at) jump(at); else if (CASE) { S.sea.open = true; jump('actions'); } else renderSeaOver(false);
  window.__ux = { S: () => S, jump };
})();
