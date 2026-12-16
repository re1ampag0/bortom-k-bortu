// Wave 4, amendment №1: what a hit does to a ship on the water, on the ship itself (boatPoints.ts gives the places).
//   the Hull  — a burst at the planks, splinters flying, a board falls into the sea (the holes stay: the ship's drawing);
//   the Sails — rags of cloth torn out and blown downwind, a dark tear in the cloth while the clip lasts (then the drawing
//               of the torn sails);
//   the Crew  — a cloud of smoke on the deck and a sailor or two thrown overboard, a splash where they fall;
//   the Guns  — sparks at the ports, a gun barrel tumbling into the sea.
// The number of the damage rises over the ship; a fire starts on its deck. Only transform and opacity move
// (docs/mockups/anim/RULES.md); the small SVG of a sailor and of a tear are drawn once and reused.
import type { Track } from '../../../engine/types';
import { boatEl, boatPart, boatPt, boatTop } from './boatPoints';
import { A, at, burst, bx, flameEl, mk, pill, puff, splash, sparksSvg, splintersSvg, tag, type FxCtx, type Pt } from './primitives';

/** The table has ships on the water now (v3, d1, d3): the plate becomes a caption, the cards go to the ships. */
export function anyBoats(ctx: FxCtx): boolean {
  return !!ctx.board.querySelector('[data-fx-boat]:not(.wreck)');
}

const SAILOR = '<svg viewBox="-6 -12 12 16" width="12" height="16"><circle cx="0" cy="-9" r="2.2" fill="#2a1d14"/><path d="M-2.6 -6.4 L2.6 -6.4 L2.2 0 L-2.2 0 Z" fill="#3a2a1e"/><path d="M-2.6 -6 L-5.4 -2.6 M2.6 -6 L5.6 -8.6 M-1.4 0 L-2.8 4 M1.4 0 L3 3.6" stroke="#2a1d14" stroke-width="1.5" stroke-linecap="round"/><path d="M-2.2 -10.6 h4.4" stroke="#8a2420" stroke-width="1.2"/></svg>';
const TEAR = '<svg viewBox="-10 -12 20 24" width="20" height="24"><path d="M-6 -8 L-2 -10 L1 -7 L5 -9 L7 -3 L4 0 L6 5 L1 6 L-1 10 L-4 5 L-7 2 L-5 -3 Z" fill="#0d0b09" opacity=".88"/><path d="M-1 10 L-2 16 M4 6 L5 11" stroke="#d8ccb0" stroke-width="1.2" stroke-linecap="round" opacity=".8"/></svg>';

/** A sailor thrown off the deck: up and out, a turn in the air, down into the water with a splash. */
function sailorOverboard(ctx: FxCtx, from: Pt, toWater: number, dir: number, delay: number): void {
  const el = mk(ctx, 'fx-sailor', 0, 0, SAILOR);
  const x1 = from.x + dir * (18 + Math.random() * 14), top = from.y - 16 - Math.random() * 8;
  A(ctx, el, [
    { opacity: 1, transform: `translate(${from.x - 6}px,${from.y - 14}px) rotate(0deg)` },
    { opacity: 1, transform: `translate(${(from.x + x1) / 2 - 6}px,${top - 14}px) rotate(${dir * 140}deg)`, offset: 0.35 },
    { opacity: 1, transform: `translate(${x1 - 6}px,${toWater - 10}px) rotate(${dir * 300}deg)`, offset: 0.92 },
    { opacity: 0, transform: `translate(${x1 - 6}px,${toWater - 2}px) rotate(${dir * 320}deg)` },
  ], 900, delay, 'cubic-bezier(.3,.2,.6,1)');
  splash(ctx, x1, toWater, delay + 830);
}

/** The effect of one ball that hits the ship of `code` at `p` for the track `t`. `svg` — the clip's particle layer. */
export function boatImpact(ctx: FxCtx, svg: Element, code: string, t: Track, p: Pt, delay: number, i: number): void {
  const water = boatPart(ctx, code, 'waterline');
  const wy = water ? water.y : p.y + 30;
  const el = boatEl(ctx, code);
  const awayX = el && el.dataset.fxBow === 'right' ? -1 : 1;
  if (t === 'hull') {
    splintersSvg(ctx, svg, p.x, p.y, 9, delay);
    if (i % 2 === 0) puff(ctx, p.x, p.y - 4, delay + 60);
  } else if (t === 'sails') {
    burst(ctx, 'shred', p.x, p.y, delay, 9, 16, 40, 800, -Math.PI / 2, Math.PI);
    const tear = mk(ctx, 'fx-tear', 0, 0, TEAR);
    A(ctx, tear, [{ opacity: 0, transform: `translate(${p.x - 10}px,${p.y - 12}px) scale(.3)` }, { opacity: 1, transform: `translate(${p.x - 10}px,${p.y - 12}px) scale(1)`, offset: 0.12 }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: `translate(${p.x - 10}px,${p.y - 12}px) scale(1)` }], 2200, delay, 'ease-out');
  } else if (t === 'crew') {
    puff(ctx, p.x, p.y - 6, delay);
    puff(ctx, p.x + 8, p.y - 10, delay + 90);
    if (i < 3) sailorOverboard(ctx, p, wy + 4, i % 2 ? -awayX : awayX, delay + 40);
  } else {
    sparksSvg(ctx, svg, p.x, p.y, 12, delay);
    burst(ctx, 'dust', p.x, p.y, delay, 6, 8, 22, 700);
    if (i === 0) {
      const barrel = mk(ctx, 'fx-barrel', 0, 0, '<svg viewBox="-9 -2.5 18 5" width="18" height="5"><rect x="-9" y="-2.2" width="18" height="4.4" rx="2" fill="#2c2a28" stroke="#0f0e0d" stroke-width=".6"/><rect x="5" y="-2.6" width="3" height="5.2" rx="1" fill="#1d1c1b"/></svg>');
      A(ctx, barrel, [{ opacity: 1, transform: `translate(${p.x - 9}px,${p.y - 2}px) rotate(0deg)` }, { opacity: 1, transform: `translate(${p.x + awayX * 10 - 9}px,${wy - 4}px) rotate(${awayX * 200}deg)`, offset: 0.9 }, { opacity: 0, transform: `translate(${p.x + awayX * 12 - 9}px,${wy + 2}px) rotate(${awayX * 220}deg)` }], 700, delay + 40, 'cubic-bezier(.4,0,.8,1)');
      splash(ctx, p.x + awayX * 12, wy, delay + 700);
    }
  }
}

const WORD: Record<Track, string> = { hull: 'Корпус', sails: 'Паруса', guns: 'Пушки', crew: 'Команда' };

/** The number of the damage over the ship: «−3 Паруса», and under it the overflow into the Hull. */
export function boatPill(ctx: FxCtx, code: string, t: Track, n: number, toHull: number, delay: number, good = false): boolean {
  const top = boatTop(ctx, code);
  if (!top) return false;
  const sign = good ? '+' : '−';
  if (n > 0) { const pl = pill(ctx, top.x, top.y, `${sign}${n} ${WORD[t]}`, delay, `boat ${good ? 'good' : ''}${n >= 4 ? ' huge' : ''}`); pl.style.marginLeft = `${-pl.offsetWidth / 2}px`; }
  if (toHull > 0) { const pl = pill(ctx, top.x, top.y + 30, `${sign}${toHull} Корпус`, delay + 100, 'boat'); pl.style.marginLeft = `${-pl.offsetWidth / 2}px`; }
  return true;
}

/** A fire starts on the deck of the ship: flames grow at the masts' feet, the word «Пожар» by the ship. */
export function boatFire(ctx: FxCtx, code: string, delay: number): boolean {
  const deck = boatPart(ctx, code, 'deck');
  if (!deck) return false;
  for (let k = 0; k < 3; k++) {
    const x = deck.x + deck.w * (0.3 + k * 0.2), f = flameEl(ctx, x, deck.y + 2, 20 + k * 4);
    ctx.layer.appendChild(f);
    A(ctx, f, [{ opacity: 0, scale: '.3' }, { opacity: 1, scale: '1', offset: 0.25 }, { opacity: 1, offset: 0.85 }, { opacity: 0, scale: '1' }], 1500, delay + k * 120, 'ease-out');
  }
  const top = boatTop(ctx, code);
  if (top) tag(ctx, top.x, deck.y - 30, 'Пожар', delay + 300, 'plus', 1200);
  return true;
}

/** The shooter's ship heels away from its own broadside, then rights itself. */
export function boatRecoil(ctx: FxCtx, code: string, toward: Pt, delay: number, d = 420): void {
  const el = boatEl(ctx, code);
  if (!el) return;
  const c = boatPt(ctx, code, 'hull');
  const away = c && toward.y < c.y ? 1 : -1;
  A(ctx, el, [{ rotate: '0deg' }, { rotate: `${away * 1.6}deg`, offset: 0.18 }, { rotate: '0deg' }], d, delay, 'ease-out', 'none');
}

/** A short shake of the ship that is hit. */
export function boatShake(ctx: FxCtx, code: string, delay: number, amp = 3): void {
  const el = boatEl(ctx, code);
  if (!el) return;
  A(ctx, el, [{ translate: '0 0' }, { translate: `${amp}px 1px`, offset: 0.2 }, { translate: `${-amp}px 0`, offset: 0.45 }, { translate: `${amp * 0.5}px 0`, offset: 0.7 }, { translate: '0 0' }], 320, delay, 'ease-out', 'none');
  void at;
}

/**
 * The ship goes under at its own waterline: the picture inside the ship's box lists bow first and sinks, the part under
 * the waterline is cut off (a mask on the box, which stays put). Returns the undo, called when the table shows the wreck.
 */
export function boatSinkUnder(ctx: FxCtx, code: string, delay: number, d: number): () => void {
  const el = boatEl(ctx, code), wl = boatPart(ctx, code, 'waterline');
  const inner = el?.querySelector<HTMLElement>('.d3-bob') ?? el?.querySelector<HTMLElement>('img');
  if (!el || !wl || !inner) return () => {};
  const bb = bx(ctx, el), share = Math.min(0.98, Math.max(0.3, (wl.y - bb.y) / Math.max(1, bb.h)));
  const pct = (share * 100).toFixed(1);
  const bowRight = el.dataset.fxBow === 'right' || el.classList.contains('far'), dir = bowRight ? 1 : -1;
  at(ctx, delay, () => {
    const mask = `linear-gradient(to bottom, #000 0, #000 calc(${pct}% + 1px), transparent calc(${pct}% + 6px))`;
    el.style.setProperty('mask-image', mask);
    el.style.setProperty('-webkit-mask-image', mask);
    inner.style.transformOrigin = `50% ${pct}%`;
  });
  const anim = A(ctx, inner, [
    { transform: 'translateY(0) rotate(0deg)' },
    { transform: `translateY(2%) rotate(${dir * 5}deg)`, offset: 0.22 },
    { transform: `translateY(${(100 - +pct) * 0.6 + 14}%) rotate(${dir * 11}deg)`, offset: 0.58 },
    { transform: `translateY(${+pct + 4}%) rotate(${dir * 17}deg)` },
  ], d, delay, 'cubic-bezier(.42,0,.78,1)', 'forwards');
  return () => { anim?.cancel(); el.style.removeProperty('mask-image'); el.style.removeProperty('-webkit-mask-image'); inner.style.transformOrigin = ''; };
}
