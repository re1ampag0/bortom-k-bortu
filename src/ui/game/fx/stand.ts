// «Последний бой» (clips burning, stand) and the team Legend (teamLegend), wave 2. A port of
// docs/mockups/anim/level1/play-stand.js (PORTING.md). The rules are behind flags (survival.lastStand, legend3); the
// show — by the engine's events only. Fire and smoke are ready frames (2 shapes of flame swapped by opacity); the
// wrappers move — transform/opacity (docs/mockups/anim/RULES.md).
import { shipData } from '../../../engine/state';
import type { ClipPlayer } from './FxLayer';
import type { BurningClip, StandClip, TeamLegendClip } from './planFx';
import { weatherHit } from './misc';
import { boatEl, boatPart, onBoats } from './boatPoints';
import { smSplash } from './seamap';
import { currentVolley } from './volley';
import {
  A, bubbles, burst, bx, curve, flash, fly, gapBox, boardW, hint, isTop, mk, payKegs, plank, ring, sideOf, tag, visible, wait,
  type FxCtx,
} from './primitives';

const esc = (s: string) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
const nick = (ctx: FxCtx, code: string) => `«${shipData(ctx.data, code).nick}»`;
const plankOf = (ctx: FxCtx, code: string) => { const el = ctx.board.querySelector<HTMLElement>(`[data-fx-ship="${code}"]`); return visible(el) ? el : null; };

/** Two frames of the flame — one sticker in two shapes (RULES.md, 4): swapped by opacity. */
const STAND_FLAME = [
  '<svg viewBox="0 0 24 34" width="34" height="48"><defs><radialGradient id="sfA" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#ffb347"/><stop offset=".8" stop-color="#e2552f"/><stop offset="1" stop-color="#8e1f14" stop-opacity="0"/></radialGradient></defs><path d="M12 1 C15 8 22 12 21 21 C20 29 16 33 12 33 C7 33 3 29 3 22 C3 15 9 13 8 6 C10 9 11 9 12 1 Z" fill="url(#sfA)"/><path d="M12 14 C14 18 16 21 15 25 C14 29 10 29 9 25 C8 21 11 19 12 14 Z" fill="#fff3c4" opacity=".85"/></svg>',
  '<svg viewBox="0 0 24 34" width="34" height="48"><defs><radialGradient id="sfB" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#ffb347"/><stop offset=".8" stop-color="#e2552f"/><stop offset="1" stop-color="#8e1f14" stop-opacity="0"/></radialGradient></defs><path d="M13 2 C11 9 20 11 21 20 C22 28 17 33 12 33 C6 33 2 28 4 21 C5 16 10 15 11 9 C12 11 14 8 13 2 Z" fill="url(#sfB)"/><path d="M11 15 C13 19 16 22 14 26 C13 29 9 29 9 25 C9 22 12 20 11 15 Z" fill="#fff3c4" opacity=".85"/></svg>',
];
const STAND_SMOKE = '<svg viewBox="0 0 40 40" width="40" height="40"><defs><radialGradient id="ssm" cx="45%" cy="40%" r="55%"><stop offset="0" stop-color="#5a524b" stop-opacity=".75"/><stop offset=".6" stop-color="#3b3530" stop-opacity=".45"/><stop offset="1" stop-color="#2a241d" stop-opacity="0"/></radialGradient></defs><circle cx="20" cy="20" r="19" fill="url(#ssm)"/></svg>';

/** Fire on the plank: tongues of flame along the ship's picture, smoke up, embers. Returns the end. */
function standFire(ctx: FxCtx, ship: string, t0: number, hold: number) {
  const el = plank(ctx, ship), hd = bx(ctx, el.querySelector('.plank-head') || el), b = bx(ctx, el);
  const n = ctx.rich ? 4 : 2, y = hd.b + 4;
  for (let i = 0; i < n; i++) {
    const x = b.x + 18 + (i + 0.5) * ((b.w - 36) / n), s = 0.85 + (i % 2) * 0.25, d0 = t0 + i * 110;
    const tr = `translate(${x - 17}px,${y - 44}px) scale(${s})`;
    const a = mk(ctx, 'sflame', 0, 0, STAND_FLAME[0]), c = mk(ctx, 'sflame', 0, 0, STAND_FLAME[1]);
    A(ctx, a, [{ opacity: 0, transform: `translate(${x - 17}px,${y - 20}px) scale(${s * 0.4})` }, { opacity: 1, transform: tr, offset: 0.18 }, { opacity: 1, transform: tr, offset: 0.85 }, { opacity: 0, transform: tr }], hold, d0, 'ease-out');
    // the second frame blinks over the first — the flame «breathes»
    A(ctx, c, [{ opacity: 0, transform: tr }, { opacity: 1, transform: tr, offset: 0.25 }, { opacity: 0, transform: tr, offset: 0.5 }, { opacity: 1, transform: tr, offset: 0.75 }, { opacity: 0, transform: tr }], Math.max(400, hold * 0.7), d0 + 200, 'linear');
    if (ctx.rich) for (let k = 0; k < 2; k++) { const sm = mk(ctx, 'ssmoke', 0, 0, STAND_SMOKE); A(ctx, sm, [{ opacity: 0, transform: `translate(${x - 20}px,${y - 40}px) scale(.5)` }, { opacity: 0.8, offset: 0.25 }, { opacity: 0, transform: `translate(${x - 26 + k * 10}px,${y - 96}px) scale(1.12)` }], 1400, d0 + 300 + k * 420, 'ease-out'); }
  }
  if (ctx.rich) burst(ctx, 'ember', b.cx, y - 8, t0 + 250, 10, 8, 40, 900, -Math.PI * 0.95, Math.PI * 0.9);
  return t0 + hold;
}

/** «Последний бой»: Hull 0 — the ship does not sink: it burns and fights to the end of its team's turn. */
async function playBurning(c: BurningClip, ctx: FxCtx): Promise<void> {
  const el = plankOf(ctx, c.ship);
  if (!el) { await wait(ctx, 300); return; }
  const b = bx(ctx, el);
  hint(ctx, `${nick(ctx, c.ship)}: Корпус 0 — последний бой`);
  A(ctx, el, [{ transform: 'none' }, { transform: 'rotate(-1.4deg) translateY(2px)', offset: 0.3 }, { transform: 'rotate(-0.8deg) translateY(1px)' }], 700, 0, 'ease-out', 'none');
  const end = standFire(ctx, c.ship, 120, 1900);
  const bn = mk(ctx, 'banner small fire', b.cx, b.y + b.h / 2, 'Последний бой');
  A(ctx, bn, [{ opacity: 0, scale: '.85' }, { opacity: 1, scale: '1', offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], 1500, 350);
  tag(ctx, b.cx, b.b + 12, 'Горит, но стреляет до конца хода', 900, 'plus', 1300);
  await wait(ctx, end + 100);
}

const STAND_TEXT: Record<string, string> = { towed: 'На буксире', guarded: 'Прикрыт бортом', prize: 'Приз', struck: 'Флаг спущен' };
/** A tow, a guard, a prize, a flag struck: a short mark on the plank (few events — one clip). */
async function playStand(c: StandClip, ctx: FxCtx): Promise<void> {
  const code = c.ship || (c.side ? Object.keys(ctx.display.ships).find((k) => sideOf(ctx, k) === c.side && !ctx.display.ships[k].sunk) : null);
  const el = code ? plankOf(ctx, code) : null;
  if (!code || !el) { await wait(ctx, 300); return; }
  const b = bx(ctx, el);
  if (c.cost) payKegs(ctx, sideOf(ctx, code), c.cost, 0, true);
  const other = c.other ? plankOf(ctx, c.other) : null;
  if (other) {
    const o = bx(ctx, other), x0 = o.cx, y0 = o.cy, x1 = b.cx, y1 = b.cy, len = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
    const rope = mk(ctx, 'srope', 0, 0); rope.style.width = len + 'px';
    A(ctx, rope, [{ opacity: 0, transform: `translate(${x0}px,${y0}px) rotate(${ang}deg) scaleX(.05)` }, { opacity: 1, transform: `translate(${x0}px,${y0}px) rotate(${ang}deg) scaleX(1)`, offset: 0.4 }, { opacity: 1, offset: 0.8 }, { opacity: 0, transform: `translate(${x0}px,${y0}px) rotate(${ang}deg) scaleX(1)` }], 1500, 0, 'ease-out');
  }
  ring(ctx, b.cx, b.cy, 200, 1.4, c.what === 'prize' ? '#e0a800' : c.what === 'struck' ? '#efe6d2' : '#24465c');
  tag(ctx, b.cx, b.y - 12, STAND_TEXT[c.what] || c.what, 250, c.what === 'prize' ? 'gold' : '', 1300);
  hint(ctx, `${nick(ctx, code)}: ${(STAND_TEXT[c.what] || c.what).toLowerCase()}`);
  await wait(ctx, 1500);
}

const TEAM_LEGEND: Record<string, string> = { boarding: 'На абордаж всей командой', depth: 'Удар из глубины' };
const TEAM_FX: Record<string, string> = { boardWon: 'Абордаж удался', boardLost: 'Абордаж отбит', boardDraw: 'Абордаж: ничья', depth: 'Удар из глубины', ambush: 'Засада', ambushFull: 'Засада', crossfire: 'Перекрёстный огонь', smoke: 'Дымовая завеса', ransomPaid: 'Выкуп уплачен', ransomFight: 'Выкупа нет — бой', dealTaken: 'Сделка', dealRefused: 'Сделки нет', dealShot: 'Выстрел за отказ', reserve: 'Резерв', frigate: 'Фрегат', ranks: 'Строй', wagerWon: 'Пари выиграно', wagerLost: 'Пари проиграно' };


const STAND_HOOK = '<svg viewBox="0 0 32 32" width="32" height="32"><ellipse cx="18" cy="27" rx="9" ry="2.6" fill="#1d1a16" opacity=".3"/><g fill="none" stroke-linecap="round"><path d="M16 3 V20" stroke="#2a241d" stroke-width="3.2"/><path d="M16 20 C7 20 5 11 9 8 M16 20 C25 20 27 11 23 8 M16 20 C16 24 13 26 11 25" stroke="#2a241d" stroke-width="3"/><path d="M15.4 4 V19 M15 19.5 C8 19 6.5 12 9 9" stroke="#c9b89a" stroke-width=".9" opacity=".85"/></g><circle cx="16" cy="3.5" r="2.6" fill="none" stroke="#2a241d" stroke-width="1.8"/><path d="M5 6.5 l3 2.5 M27 6.5 l-3 2.5" stroke="#2a241d" stroke-width="2.4" stroke-linecap="round"/></svg>';
const STAND_SABRES = '<svg viewBox="0 0 72 72" width="72" height="72"><ellipse cx="38" cy="66" rx="20" ry="3.5" fill="#1d1a16" opacity=".28"/><g stroke-linecap="round" fill="none"><path d="M14 58 Q30 36 58 10" stroke="#5b6066" stroke-width="5.4"/><path d="M14 58 Q30 36 58 10" stroke="#e4e8ea" stroke-width="3.6"/><path d="M17 53 Q31 35 55 13" stroke="#ffffff" stroke-width="1" opacity=".9"/><path d="M58 58 Q42 36 14 10" stroke="#5b6066" stroke-width="5.4"/><path d="M58 58 Q42 36 14 10" stroke="#d3d8db" stroke-width="3.6"/><path d="M8 51 Q13 50 21 59 M64 51 Q59 50 51 59" stroke="#6b4f1f" stroke-width="5"/><path d="M8 51 Q13 50 21 59 M64 51 Q59 50 51 59" stroke="#e0bd62" stroke-width="2.6"/><path d="M11 61 l-4 4 M61 61 l4 4" stroke="#3b2414" stroke-width="4.4"/></g></svg>';
/**
 * Boarding with ships on the water (amendment №1): the attacker bears down on the target and the target is drawn in —
 * the two ships come together side to side; hooks fly across, ropes tighten, sabres cross over the target's deck, sparks;
 * then they part and go back to their places.
 */
function boardingOnBoats(ctx: FxCtx, from: string, to: string, t0: number) {
  const ea = boatEl(ctx, from)!, eb = boatEl(ctx, to)!;
  const a = boatPart(ctx, from, 'deck')!, b = boatPart(ctx, to, 'deck')!, hb = boatPart(ctx, to, 'hull')!;
  // where the attacker ends: just off the target's side (behind it when it comes from the far row, before it from the near)
  const above = a.y < b.y, gap = hb.h * 1.4 * (above ? -1 : 1);
  const tx = b.cx - a.cx, ty = b.y + gap - a.y;
  const MEET = 900, HOLD = 2200, BACK = 800, D = MEET + HOLD + BACK;
  const ka = 0.7, kb = 0.3;
  const go = (el: HTMLElement, k: number) => A(ctx, el, [
    { translate: '0 0' },
    { translate: `${(tx * k).toFixed(1)}px ${(ty * k).toFixed(1)}px`, offset: MEET / D },
    { translate: `${(tx * k * 1.02).toFixed(1)}px ${(ty * k * 1.02).toFixed(1)}px`, offset: (MEET + 160) / D },
    { translate: `${(tx * k).toFixed(1)}px ${(ty * k).toFixed(1)}px`, offset: (MEET + HOLD) / D },
    { translate: '0 0' },
  ], D, t0, 'ease-in-out', 'none');
  go(ea, ka);
  go(eb, -kb);
  // the meeting points of the two decks (where they stand together)
  const pa = { x: a.cx + tx * ka, y: a.y + ty * ka }, pb = { x: b.cx - tx * kb, y: b.y - ty * kb };
  const t1 = t0 + MEET - 200, FLY = 380, HOLDR = HOLD - 200;
  for (let i = 0; i < (ctx.rich ? 3 : 1); i++) {
    const off = i - 1, s = { x: pa.x + off * 22, y: pa.y }, e = { x: pb.x + off * 26, y: pb.y + 2 }, d0 = t1 + i * 110;
    const len = Math.max(4, Math.hypot(e.x - s.x, e.y - s.y)), ang = Math.atan2(e.y - s.y, e.x - s.x) * 180 / Math.PI;
    const rope = mk(ctx, 'srope', 0, 0); rope.style.width = len + 'px';
    A(ctx, rope, [{ opacity: 0, transform: `translate(${s.x}px,${s.y}px) rotate(${ang}deg) scaleX(.05)` }, { opacity: 1, transform: `translate(${s.x}px,${s.y}px) rotate(${ang}deg) scaleX(1)`, offset: FLY / HOLDR }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: `translate(${s.x}px,${s.y}px) rotate(${ang}deg) scaleX(1)` }], HOLDR, d0, 'cubic-bezier(.3,0,.4,1)');
    const hk = mk(ctx, 'shook', 0, 0, STAND_HOOK);
    A(ctx, hk, [{ opacity: 0, transform: `translate(${s.x - 16}px,${s.y - 16}px) scale(.5)` }, { opacity: 1, transform: `translate(${e.x - 16}px,${e.y - 16}px) scale(.7)`, offset: FLY / HOLDR }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: `translate(${e.x - 16}px,${e.y - 16}px) scale(.7)` }], HOLDR, d0, 'cubic-bezier(.3,0,.4,1)');
    flash(ctx, e.x, e.y, d0 + FLY, 0.4);
  }
  const t2 = t0 + MEET + 300, m = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
  const sw = mk(ctx, 'ssabres', 0, 0, STAND_SABRES);
  A(ctx, sw, [{ opacity: 0, transform: `translate(${m.x - 36}px,${m.y - 60}px) scale(.4) rotate(-25deg)` }, { opacity: 1, transform: `translate(${m.x - 36}px,${m.y - 60}px) scale(.9) rotate(0deg)`, offset: 0.3 }, { opacity: 1, transform: `translate(${m.x - 36}px,${m.y - 60}px) scale(.82) rotate(3deg)`, offset: 0.8 }, { opacity: 0, transform: `translate(${m.x - 36}px,${m.y - 60}px) scale(.82) rotate(3deg)` }], 1500, t2, 'cubic-bezier(.2,.9,.3,1.3)');
  for (let i = 0; i < 3; i++) { flash(ctx, m.x + (i - 1) * 14, m.y - 8, t2 + 300 + i * 260, 0.8); if (ctx.rich) burst(ctx, 'spark', m.x + (i - 1) * 14, m.y - 8, t2 + 300 + i * 260, 10, 6, 30, 420); }
  return t0 + D - 200;
}
/** Boarding: grappling hooks fly from the attacker's side, ropes trail after them; the ropes tighten, sabres cross over the target, sparks. */
function boardingFx(ctx: FxCtx, from: string, to: string, t0: number) {
  if (onBoats(ctx, from, to)) return boardingOnBoats(ctx, from, to, t0);
  const a = bx(ctx, plank(ctx, from)), b = bx(ctx, plank(ctx, to));
  const p0 = { x: a.cx, y: isTop(ctx, from) ? a.b - 4 : a.y + 4 }, p1 = { x: b.cx, y: isTop(ctx, to) ? b.b - 10 : b.y + 10 };
  const n = ctx.rich ? 3 : 1, FLY = 560, HOLD = 1900;
  for (let i = 0; i < n; i++) {
    const off = n === 1 ? 0 : (i - 1), s = { x: p0.x + off * 26, y: p0.y }, e = { x: p1.x + off * 46, y: p1.y + Math.abs(off) * 4 }, d0 = t0 + i * 110;
    const len = Math.hypot(e.x - s.x, e.y - s.y), ang = Math.atan2(e.y - s.y, e.x - s.x) * 180 / Math.PI;
    // the rope: it trails the hook (grows from the side to the target), tightens and holds till the sabres
    const rope = mk(ctx, 'srope', 0, 0); rope.style.width = len + 'px';
    A(ctx, rope, [{ opacity: 0, transform: `translate(${s.x}px,${s.y}px) rotate(${ang}deg) scaleX(.02)` }, { opacity: 1, transform: `translate(${s.x}px,${s.y}px) rotate(${ang}deg) scaleX(.04)`, offset: 0.02 }, { opacity: 1, transform: `translate(${s.x}px,${s.y}px) rotate(${ang}deg) scaleX(1)`, offset: FLY / HOLD }, { opacity: 1, transform: `translate(${s.x}px,${s.y}px) rotate(${ang}deg) scaleX(.97)`, offset: (FLY + 160) / HOLD }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: `translate(${s.x}px,${s.y}px) rotate(${ang}deg) scaleX(.97)` }], HOLD, d0, 'cubic-bezier(.3,0,.4,1)');
    const hk = mk(ctx, 'shook', 0, 0, STAND_HOOK);
    A(ctx, hk, [{ opacity: 0, transform: `translate(${s.x}px,${s.y}px) rotate(${ang - 90}deg) scale(.7)` }, { opacity: 1, offset: 0.02 }, { opacity: 1, transform: `translate(${e.x}px,${e.y}px) rotate(${ang + 90}deg) scale(1)`, offset: FLY / HOLD }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: `translate(${e.x}px,${e.y}px) rotate(${ang + 90}deg) scale(1)` }], HOLD, d0, 'cubic-bezier(.3,0,.4,1)');
    flash(ctx, e.x, e.y, d0 + FLY, 0.5);
    if (ctx.rich) burst(ctx, 'splinter', e.x, e.y, d0 + FLY, 4, 4, 16, 420);
  }
  // the ropes are tight — the target is pulled towards the attacker
  const pull = isTop(ctx, to) ? 4 : -4;
  A(ctx, plank(ctx, to), [{ transform: 'none' }, { transform: `translateY(${pull}px) rotate(${pull > 0 ? 0.6 : -0.6}deg)`, offset: 0.35 }, { transform: 'none' }], 520, t0 + FLY + 200, 'ease-out', 'none');
  const t1 = t0 + FLY + 420;
  const sw = mk(ctx, 'ssabres', 0, 0, STAND_SABRES);
  A(ctx, sw, [{ opacity: 0, transform: `translate(${p1.x - 36}px,${p1.y - 46}px) scale(.5) rotate(-25deg)` }, { opacity: 1, transform: `translate(${p1.x - 36}px,${p1.y - 46}px) scale(1.12) rotate(0deg)`, offset: 0.3 }, { opacity: 1, transform: `translate(${p1.x - 36}px,${p1.y - 46}px) scale(1) rotate(3deg)`, offset: 0.8 }, { opacity: 0, transform: `translate(${p1.x - 36}px,${p1.y - 46}px) scale(1) rotate(3deg)` }], 1300, t1, 'cubic-bezier(.2,.9,.3,1.3)');
  flash(ctx, p1.x, p1.y - 10, t1 + 300, 1.1);
  if (ctx.rich) { burst(ctx, 'spark', p1.x, p1.y - 10, t1 + 300, 14, 8, 40, 480); burst(ctx, 'spark', p1.x, p1.y - 10, t1 + 700, 8, 6, 30, 420); }
  return t1 + 1200;
}
/** A blow from the deep: rings and bubbles under the ship «under water», it surfaces (the plank jumps), a ball flies from the water at the shooter; at the target — a column of water and a flash. */
function depthFx(ctx: FxCtx, from: string | null, to: string, t0: number) {
  const el = plank(ctx, to), b = bx(ctx, el), x = b.cx, y = isTop(ctx, to) ? b.b - 6 : b.y + 6;
  let t = t0;
  const fe = from ? plankOf(ctx, from) : null;
  if (from && fe) {
    const a = bx(ctx, fe), sx = a.cx, sy = isTop(ctx, from) ? a.b - 6 : a.y + 6;
    for (let i = 0; i < 3; i++) ring(ctx, sx, sy, t + i * 150, 1.1 + i * 0.35, '#5f8fa6');
    bubbles(ctx, sx - 40, sy, 80, t + 60, ctx.rich ? 14 : 4, 46);
    smSplash(ctx, sx, sy, t + 420, 1.4); smGeyser(ctx, sx, sy, t + 360, isTop(ctx, from), 0.9);
    A(ctx, fe, [{ transform: 'translateY(6px) scale(.98)' }, { transform: 'translateY(-4px) scale(1.01)', offset: 0.55 }, { transform: 'none' }], 700, t + 300, 'cubic-bezier(.2,.9,.3,1.2)', 'none');
    t += 820;
    flash(ctx, sx, sy - 4, t, 1);
    const ball = mk(ctx, 'ball big wet', 0, 0);
    fly(ctx, ball, curve({ x: sx, y: sy }, { x, y }, 0.25, 16), 520, t + 40, { lift: 0.3 });
    t += 560;
  } else for (let i = 0; i < 3; i++) ring(ctx, x, y, t + i * 160, 1.2 + i * 0.35, '#5f8fa6');
  bubbles(ctx, x - 30, y, 60, t, ctx.rich ? 10 : 3, 40);
  smSplash(ctx, x, y, t, 1.4); smSplash(ctx, x - 22, y + 2, t + 90, 1.1); smSplash(ctx, x + 22, y + 2, t + 140, 1.1);
  smGeyser(ctx, x, y, t + 20, !isTop(ctx, to), 1.1);
  flash(ctx, x, y, t + 20, 1);
  A(ctx, el, [{ transform: 'none' }, { transform: 'translateY(-3px) rotate(.8deg)', offset: 0.3 }, { transform: 'none' }], 500, t, 'ease-out', 'none');
  return t + 900;
}
/** A column of water from below: a white column with a dark outline rises from under the plank and falls. */
function smGeyser(ctx: FxCtx, x: number, y: number, delay: number, up = true, size = 1) {
  const g = mk(ctx, 'smfx-geyser', 0, 0, '<svg viewBox="0 0 40 90" width="40" height="90"><path d="M20 2 C14 10 16 18 12 26 C8 36 11 50 7 62 C5 72 3 82 2 89 L38 89 C37 82 35 72 33 62 C29 50 32 36 28 26 C24 18 26 10 20 2Z" fill="#fbfdf8" stroke="#2f5e68" stroke-width="1.4" stroke-linejoin="round"/><path d="M17 20 C15 32 16 48 13 66 M24 26 C25 40 23 56 26 74" fill="none" stroke="#9cc3c8" stroke-width="1.3"/><circle cx="9" cy="18" r="2.6" fill="#fbfdf8" stroke="#2f5e68"/><circle cx="31" cy="12" r="2.2" fill="#fbfdf8" stroke="#2f5e68"/><circle cx="27" cy="4" r="1.6" fill="#fbfdf8" stroke="#2f5e68"/></svg>');
  const tr = (sy: number) => `translate(${x - 20 * size}px,${y - (up ? 90 : 0) * size}px) scale(${size},${up ? sy : -sy})`;
  A(ctx, g, [{ opacity: 0, transform: tr(0.15) }, { opacity: 1, transform: tr(1.05), offset: 0.3 }, { opacity: 1, transform: tr(0.95), offset: 0.6 }, { opacity: 0, transform: tr(0.4) }], 1100, delay, 'cubic-bezier(.2,.9,.3,1)');
}
/** On a narrow screen the Volley's plate covers the gap and the planks: for the team Legend it steps away and then comes back. */
function plateAside(ctx: FxCtx, boxes: { x: number; r: number; y: number; b: number }[]) {
  const pl = currentVolley()?.plate;
  if (!pl || !visible(pl)) return null;
  const p = bx(ctx, pl), hit = (q: { x: number; r: number; y: number; b: number }) => p.x < q.r && p.r > q.x && p.y < q.b && p.b > q.y;
  if (!boxes.some(hit)) return null;
  const out = A(ctx, pl, [{ opacity: 1 }, { opacity: 0 }], 220, 0, 'ease-in', 'forwards');
  return (at: number) => { const back = A(ctx, pl, [{ opacity: 0 }, { opacity: 1 }], 260, at, 'ease-out', 'forwards'); back.finished.then(() => out.cancel(), () => {}); };
}

/** The team Legend: a plate with its name, then what it does by the events (boarding, a blow from the deep, else a mark), the damage. */
async function playTeamLegend(c: TeamLegendClip, ctx: FxCtx): Promise<void> {
  const W = boardW(ctx), g = gapBox(ctx);
  const kindName = (c.legend && TEAM_LEGEND[c.legend]) || null;
  const what = c.fx.length ? c.fx[c.fx.length - 1].what : null;
  const title = kindName || (what && TEAM_FX[what]) || 'Легенда команды';
  const pir = c.side === 'ПИРАТЫ';
  const bn = mk(ctx, `tlegend ${pir ? 'p' : 'c'}`, W / 2, g.cy, `<span class="k">Легенда команды${c.full ? ' · в полную силу' : ''}</span><span class="t">${esc(title)}</span>`);
  A(ctx, bn, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.85)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.12 }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.88 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' }], g.h < 140 ? 1500 : 2600, 0, 'ease-out'); // a low gap: the plate goes before the action, it would cover it
  hint(ctx, `${c.ship ? nick(ctx, c.ship) + ': ' : ''}${title}`);
  let t = 900;
  // «Удар из глубины» hits the shooter of the Volley on; the team's ship «under water» surfaces
  const depth = c.legend === 'depth' || what === 'depth', ships = ctx.display.ships;
  const target = c.target || (c.hits[0] && c.hits[0].ship) || (depth ? currentVolley()?.shooter ?? null : null);
  const diver = depth ? c.ship || Object.keys(ships).find((k) => sideOf(ctx, k) === c.side && ships[k].submerged && !ships[k].sunk) || null : null;
  const actor = depth ? diver : c.ship || Object.keys(ships).find((k) => sideOf(ctx, k) === c.side && !ships[k].sunk) || null;
  const boxOf = (k: string | null) => { const el = k ? plankOf(ctx, k) : null; return el ? bx(ctx, el) : null; };
  const back = plateAside(ctx, [{ x: W / 2 - 140, r: W / 2 + 140, y: g.cy - 34, b: g.cy + 34 }, ...[boxOf(target), boxOf(actor)].filter((q): q is NonNullable<typeof q> => !!q)]);
  if (target && plankOf(ctx, target)) {
    if ((c.legend === 'boarding' || (what && what.startsWith('board'))) && actor && plankOf(ctx, actor)) t = boardingFx(ctx, actor, target, t);
    else if (depth) t = depthFx(ctx, diver, target, t);
  }
  if (what && TEAM_FX[what] && kindName) { const tp = target ? plankOf(ctx, target) : null; const tb = tp ? bx(ctx, tp) : { cx: W / 2, y: g.cy }; tag(ctx, tb.cx, tb.y - 12, TEAM_FX[what], t - 300, what.endsWith('Lost') || what.endsWith('Refused') ? '' : 'plus', 1300); }
  let end = t;
  c.hits.forEach((h, i) => { end = Math.max(end, weatherHit(ctx, h, t + i * 200, '#a3341f') + 700); });
  if (back) back(Math.max(end, 1800) - 280);
  await wait(ctx, Math.max(end, 1800));
}

export const PLAY_STAND = { burning: playBurning as unknown as ClipPlayer, stand: playStand as unknown as ClipPlayer, teamLegend: playTeamLegend as unknown as ClipPlayer };
