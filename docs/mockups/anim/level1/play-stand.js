/* =====================================================================================================
   play-stand.js — эталон, вторая волна: «Последний бой» (клипы burning, stand) и Легенда команды (teamLegend).
   Правила — за флагами (survival.lastStand, legend3), анимация — только по событиям движка.
   Огонь и дым — готовые кадры (2 формы пламени сменяются прозрачностью), движутся обёртки — transform/opacity.
   Переносится в игру как src/ui/game/fx/stand.ts.
   ===================================================================================================== */

/** Два кадра пламени — одна и та же наклейка в двух формах (RULES.md, 4): смена через opacity. */
const STAND_FLAME = [
  '<svg viewBox="0 0 24 34" width="34" height="48"><defs><radialGradient id="sfA" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#ffb347"/><stop offset=".8" stop-color="#e2552f"/><stop offset="1" stop-color="#8e1f14" stop-opacity="0"/></radialGradient></defs><path d="M12 1 C15 8 22 12 21 21 C20 29 16 33 12 33 C7 33 3 29 3 22 C3 15 9 13 8 6 C10 9 11 9 12 1 Z" fill="url(#sfA)"/><path d="M12 14 C14 18 16 21 15 25 C14 29 10 29 9 25 C8 21 11 19 12 14 Z" fill="#fff3c4" opacity=".85"/></svg>',
  '<svg viewBox="0 0 24 34" width="34" height="48"><defs><radialGradient id="sfB" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#ffb347"/><stop offset=".8" stop-color="#e2552f"/><stop offset="1" stop-color="#8e1f14" stop-opacity="0"/></radialGradient></defs><path d="M13 2 C11 9 20 11 21 20 C22 28 17 33 12 33 C6 33 2 28 4 21 C5 16 10 15 11 9 C12 11 14 8 13 2 Z" fill="url(#sfB)"/><path d="M11 15 C13 19 16 22 14 26 C13 29 9 29 9 25 C9 22 12 20 11 15 Z" fill="#fff3c4" opacity=".85"/></svg>',
];
const STAND_SMOKE = '<svg viewBox="0 0 40 40" width="40" height="40"><defs><radialGradient id="ssm" cx="45%" cy="40%" r="55%"><stop offset="0" stop-color="#5a524b" stop-opacity=".75"/><stop offset=".6" stop-color="#3b3530" stop-opacity=".45"/><stop offset="1" stop-color="#2a241d" stop-opacity="0"/></radialGradient></defs><circle cx="20" cy="20" r="19" fill="url(#ssm)"/></svg>';

/** Пожар на планшете: языки пламени по ширине рисунка корабля, дым вверх, угли. Возвращает конец. */
function standFire(ship, t0, hold, run) {
  const el = plank(ship), hd = bx(el.querySelector('.plank-head') || el), b = bx(el);
  const n = RICH ? 4 : 2, y = hd.b + 4;
  for (let i = 0; i < n; i++) {
    const x = b.x + 18 + (i + 0.5) * ((b.w - 36) / n), s = 0.85 + (i % 2) * 0.25, d0 = t0 + i * 110;
    const tr = `translate(${x - 17}px,${y - 44}px) scale(${s})`;
    const a = mk('sflame', 0, 0, STAND_FLAME[0]), c = mk('sflame', 0, 0, STAND_FLAME[1]);
    A(a, [{ opacity: 0, transform: `translate(${x - 17}px,${y - 20}px) scale(${s * 0.4})` }, { opacity: 1, transform: tr, offset: 0.18 }, { opacity: 1, transform: tr, offset: 0.85 }, { opacity: 0, transform: tr }], hold, d0, 'ease-out');
    // второй кадр мигает поверх первого — пламя «дышит»
    A(c, [{ opacity: 0, transform: tr }, { opacity: 1, transform: tr, offset: 0.25 }, { opacity: 0, transform: tr, offset: 0.5 }, { opacity: 1, transform: tr, offset: 0.75 }, { opacity: 0, transform: tr }], Math.max(400, hold * 0.7), d0 + 200, 'linear');
    if (RICH) for (let k = 0; k < 2; k++) { const sm = mk('ssmoke', 0, 0, STAND_SMOKE); A(sm, [{ opacity: 0, transform: `translate(${x - 20}px,${y - 40}px) scale(.5)` }, { opacity: 0.8, offset: 0.25 }, { opacity: 0, transform: `translate(${x - 26 + k * 10}px,${y - 96}px) scale(1.12)` }], 1400, d0 + 300 + k * 420, 'ease-out'); }
  }
  if (RICH) burst('ember', b.cx, y - 8, t0 + 250, 10, 8, 40, 900, -Math.PI * 0.95, Math.PI * 0.9);
  return t0 + hold;
}

/** «Последний бой»: Корпус 0 — корабль не тонет, а горит и воюет до конца хода своей команды. */
PLAY.burning = async (c, run) => {
  const el = plank(c.ship), b = bx(el);
  hint(`${nick(c.ship)}: Корпус 0 — последний бой`);
  A(el, [{ transform: 'none' }, { transform: 'rotate(-1.4deg) translateY(2px)', offset: 0.3 }, { transform: 'rotate(-0.8deg) translateY(1px)' }], 700, 0, 'ease-out', 'none');
  const end = standFire(c.ship, 120, 1900, run);
  const bn = mk('banner small fire', b.cx, b.y + b.h / 2, 'Последний бой');
  A(bn, [{ opacity: 0, scale: '.85' }, { opacity: 1, scale: '1', offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], 1500, 350);
  tag(b.cx, b.b + 12, 'Горит, но стреляет до конца хода', 900, 'plus', 1300);
  await wait(end + 100, run);
};

const STAND_TEXT = { towed: 'На буксире', guarded: 'Прикрыт бортом', prize: 'Приз', struck: 'Флаг спущен' };
/** Буксир, прикрытие, приз, спущенный флаг: короткая метка на планшете (событий мало — общий клип). */
PLAY.stand = async (c, run) => {
  const code = c.ship || (c.side ? Object.keys(D.ships).find((k) => sideOf(k) === c.side && !D.ships[k].sunk) : null);
  if (!code) { await wait(300, run); return; }
  const b = bx(plank(code));
  if (c.cost) payKegs(sideOf(code), c.cost, 0, true);
  if (c.other && plank(c.other)) {
    const o = bx(plank(c.other)), x0 = o.cx, y0 = o.cy, x1 = b.cx, y1 = b.cy, len = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
    const rope = mk('srope', 0, 0); rope.style.width = len + 'px';
    A(rope, [{ opacity: 0, transform: `translate(${x0}px,${y0}px) rotate(${ang}deg) scaleX(.05)` }, { opacity: 1, transform: `translate(${x0}px,${y0}px) rotate(${ang}deg) scaleX(1)`, offset: 0.4 }, { opacity: 1, offset: 0.8 }, { opacity: 0, transform: `translate(${x0}px,${y0}px) rotate(${ang}deg) scaleX(1)` }], 1500, 0, 'ease-out');
  }
  ring(b.cx, b.cy, 200, 1.4, c.what === 'prize' ? '#e0a800' : c.what === 'struck' ? '#efe6d2' : '#24465c');
  tag(b.cx, b.y - 12, STAND_TEXT[c.what] || c.what, 250, c.what === 'prize' ? 'gold' : '', 1300);
  hint(`${nick(code)}: ${(STAND_TEXT[c.what] || c.what).toLowerCase()}`);
  await wait(1500, run);
};

const TEAM_LEGEND = { boarding: 'На абордаж всей командой', depth: 'Удар из глубины' };
const TEAM_FX = { boardWon: 'Абордаж удался', boardLost: 'Абордаж отбит', boardDraw: 'Абордаж: ничья', depth: 'Удар из глубины', ambush: 'Засада', ambushFull: 'Засада', crossfire: 'Перекрёстный огонь', smoke: 'Дымовая завеса', ransomPaid: 'Выкуп уплачен', ransomFight: 'Выкупа нет — бой', dealTaken: 'Сделка', dealRefused: 'Сделки нет', dealShot: 'Выстрел за отказ', reserve: 'Резерв', frigate: 'Фрегат', ranks: 'Строй', wagerWon: 'Пари выиграно', wagerLost: 'Пари проиграно' };

/** Абордаж: крючья летят от корабля к цели, абордажные сабли скрещиваются у цели. */
function boardingFx(from, to, t0, run) {
  const a = bx(plank(from)), b = bx(plank(to));
  const p0 = { x: a.cx, y: isTop(from) ? a.b : a.y }, p1 = { x: b.cx, y: isTop(to) ? b.b - 8 : b.y + 8 };
  for (let i = 0; i < (RICH ? 3 : 1); i++) {
    const hk = mk('shook', 0, 0, '<svg viewBox="0 0 20 20" width="20" height="20"><path d="M10 2 V12 M10 12 C4 12 3 6 6 4 M10 12 C16 12 17 6 14 4" fill="none" stroke="#3b2e22" stroke-width="2.2" stroke-linecap="round"/><path d="M10 2 V12" stroke="#c9b89a" stroke-width=".8"/></svg>');
    fly(hk, curve({ x: p0.x + (i - 1) * 16, y: p0.y }, { x: p1.x + (i - 1) * 20, y: p1.y }, 0.3, 16), 520, t0 + i * 90, { lift: 0.4, fadeEnd: false, spin: 180 });
  }
  const sw = mk('ssabres', 0, 0, '<svg viewBox="0 0 44 44" width="44" height="44"><g stroke-linecap="round"><path d="M8 36 L34 8" stroke="#d9dde0" stroke-width="3"/><path d="M8 36 L34 8" stroke="#ffffff" stroke-width="1" opacity=".8"/><path d="M36 36 L10 8" stroke="#d9dde0" stroke-width="3"/><path d="M5 31 L13 39 M31 39 L39 31" stroke="#a8812e" stroke-width="3.2"/></g></svg>');
  A(sw, [{ opacity: 0, transform: `translate(${p1.x - 22}px,${p1.y - 22}px) scale(.6) rotate(-20deg)` }, { opacity: 1, transform: `translate(${p1.x - 22}px,${p1.y - 22}px) scale(1.1) rotate(0deg)`, offset: 0.35 }, { opacity: 1, offset: 0.75 }, { opacity: 0, transform: `translate(${p1.x - 22}px,${p1.y - 22}px) scale(1) rotate(0deg)` }], 1000, t0 + 560, 'cubic-bezier(.2,.9,.3,1.3)');
  flash(p1.x, p1.y, t0 + 620, 0.9);
  if (RICH) burst('spark', p1.x, p1.y, t0 + 640, 10, 6, 26, 420);
  return t0 + 1300;
}
/** Удар из глубины: круги и пузыри под целью, столб воды снизу. */
function depthFx(to, t0, run) {
  const b = bx(plank(to)), x = b.cx, y = isTop(to) ? b.b - 6 : b.y + 6;
  for (let i = 0; i < 3; i++) ring(x, y, t0 + i * 160, 1.2 + i * 0.35, '#9cc3da');
  bubbles(x - 30, y, 60, t0 + 100, RICH ? 12 : 4, 50);
  splash(x, y, t0 + 600); splash(x - 18, y + 2, t0 + 680); splash(x + 18, y + 2, t0 + 720);
  A(plank(to), [{ transform: 'none' }, { transform: 'translateY(-3px) rotate(.8deg)', offset: 0.3 }, { transform: 'none' }], 500, t0 + 600, 'ease-out', 'none');
  return t0 + 1200;
}

/** Легенда команды: плашка с именем, потом её действие по событиям (абордаж, удар из глубины, прочее — метка), урон. */
PLAY.teamLegend = async (c, run) => {
  const W = board.clientWidth, g = gapBox();
  const kindName = (c.legend && TEAM_LEGEND[c.legend]) || null;
  const what = c.fx.length ? c.fx[c.fx.length - 1].what : null;
  const title = kindName || (what && TEAM_FX[what]) || 'Легенда команды';
  const pir = c.side === P;
  const bn = mk(`tlegend ${pir ? 'p' : 'c'}`, W / 2, g.cy, `<span class="k">Легенда команды${c.full ? ' · в полную силу' : ''}</span><span class="t">${esc(title)}</span>`);
  A(bn, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.85)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.2 }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' }], 1700, 0, 'ease-out');
  hint(`${c.ship ? nick(c.ship) + ': ' : ''}${title}`);
  let t = 900;
  const target = c.target || (c.hits[0] && c.hits[0].ship) || null;
  if (target && plank(target)) {
    if (c.legend === 'boarding' || (what && what.startsWith('board'))) t = boardingFx(c.ship || Object.keys(D.ships).find((k) => sideOf(k) === c.side && !D.ships[k].sunk), target, t, run);
    else if (c.legend === 'depth' || what === 'depth') t = depthFx(target, t, run);
  }
  if (what && TEAM_FX[what] && kindName) { const tb = target && plank(target) ? bx(plank(target)) : { cx: W / 2, y: g.cy }; tag(tb.cx, tb.y - 12, TEAM_FX[what], t - 300, what.endsWith('Lost') || what.endsWith('Refused') ? '' : 'plus', 1300); }
  let end = t;
  c.hits.forEach((h, i) => { end = Math.max(end, weatherHit(h, t + i * 200, run, '#a3341f', '') + 700); });
  await wait(Math.max(end, 1800), run);
};
