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
import { A, at, burst, bx, fireGroup, fireWall, flameEl, fxSvg, isPhone, mk, pill, puff, ringSvg, rnd, room, setTrack, shownTrack, smokeColumn, splash, sparksSvg, splintersSvg, steam, sv, tag, trackMark, waterColumn, type FxCtx, type Pt } from './primitives';
import { T } from './timing';

/** The table has ships on the water now (v3, d1, d3): the plate becomes a caption, the cards go to the ships. */
export function anyBoats(ctx: FxCtx): boolean {
  return !!ctx.board.querySelector('[data-fx-boat]:not(.wreck)');
}

const SAILOR = '<svg viewBox="-6 -12 12 16" width="12" height="16"><circle cx="0" cy="-9" r="2.2" fill="#2a1d14"/><path d="M-2.6 -6.4 L2.6 -6.4 L2.2 0 L-2.2 0 Z" fill="#3a2a1e"/><path d="M-2.6 -6 L-5.4 -2.6 M2.6 -6 L5.6 -8.6 M-1.4 0 L-2.8 4 M1.4 0 L3 3.6" stroke="#2a1d14" stroke-width="1.5" stroke-linecap="round"/><path d="M-2.2 -10.6 h4.4" stroke="#8a2420" stroke-width="1.2"/></svg>';
// the hole in a sail (blind review, round 2: «a flat black blot»): a scorched ragged rim, the dark hole through it, light
// flaps of canvas bent out of it and loose threads hanging — the canvas reads as cloth, the hole as torn, not painted
const TEAR = '<svg viewBox="-14 -14 28 30" width="28" height="30"><path d="M-9 -9 L-4 -12 L0 -9 L5 -12 L9 -6 L7 -1 L10 4 L5 7 L2 11 L-3 7 L-8 8 L-10 2 L-7 -3 Z" fill="#6b4a26" opacity=".55"/><path d="M-6 -7 L-2 -9 L1 -6 L5 -8 L6 -3 L4 0 L6 4 L2 5 L0 8 L-3 4 L-6 5 L-7 0 L-5 -3 Z" fill="#120d09" opacity=".92"/><path d="M-6 -7 L-2 -9 L1 -6 L5 -8 L6 -3 L4 0 L6 4 L2 5 L0 8 L-3 4 L-6 5 L-7 0 L-5 -3 Z" fill="none" stroke="#2a1a0c" stroke-width="1.1"/><g class="flap"><path d="M1 -6 L5 -8 L8 -12 L3 -11 Z" fill="#efe3c6" stroke="#9c8a66" stroke-width=".5"/><path d="M-6 5 L-3 4 L-5 11 L-9 9 Z" fill="#e3d4b2" stroke="#9c8a66" stroke-width=".5"/><path d="M6 4 L2 5 L6 10 L9 7 Z" fill="#f3e9d0" stroke="#9c8a66" stroke-width=".5"/></g><path d="M0 8 L-1 15 M-3 6 L-4 12 M2 6 L4 13 M4 1 L7 8" stroke="#e8dcc0" stroke-width=".7" stroke-linecap="round" opacity=".9"/></svg>';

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
    // the hole in the sail: big enough to read at the size of the ship, it stays while the ragged edges flap in the wind
    const k = 1.6;
    A(ctx, tear, [{ opacity: 0, transform: `translate(${p.x - 14}px,${p.y - 14}px) scale(.3)` }, { opacity: 1, transform: `translate(${p.x - 14}px,${p.y - 14}px) scale(${k})`, offset: 0.1 }, { opacity: 1, transform: `translate(${p.x - 14}px,${p.y - 14}px) scale(${k * 0.94},${k * 1.04})`, offset: 0.3 }, { opacity: 1, transform: `translate(${p.x - 14}px,${p.y - 14}px) scale(${k})`, offset: 0.5 }, { opacity: 1, transform: `translate(${p.x - 14}px,${p.y - 14}px) scale(${k * 0.95},${k * 1.03})`, offset: 0.8 }, { opacity: 0, transform: `translate(${p.x - 14}px,${p.y - 14}px) scale(${k})` }], 2600, delay, 'ease-out');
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
  // over the sails, not on them: the number must not cover the hit it tells of (blind review, round 2); two numbers —
  // side by side in one row
  const top = boatTop(ctx, code), s = boatPart(ctx, code, 'sails');
  if (!top || !s) return false;
  const sign = good ? '+' : '−', y = Math.max(16, s.y - 22);
  const a = n > 0 ? pill(ctx, top.x, y, `${sign}${n} ${WORD[t]}`, delay, `boat ${good ? 'good' : ''}${n >= 4 ? ' huge' : ''}`) : null;
  const b = toHull > 0 ? pill(ctx, top.x, y, `${sign}${toHull} Корпус`, delay + 100, 'boat') : null;
  const wa = a ? a.offsetWidth : 0, wb = b ? b.offsetWidth : 0, gap = a && b ? 6 : 0, x0 = -(wa + gap + wb) / 2;
  if (a) a.style.marginLeft = `${x0}px`;
  if (b) b.style.marginLeft = `${x0 + wa + gap}px`;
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
  // a fire also smokes and lights the sea (blind review, round 2: «one flame, no smoke, no glow on the water»): dark
  // smoke rises off the deck; a warm light flickers on the water under the ship
  const svg = fxSvg(ctx), wl = boatPart(ctx, code, 'waterline');
  smokeColumn(ctx, svg, deck.cx, deck.y - 6, isPhone(ctx) ? 0.6 : 0.8, 3, 450, delay + 200);
  if (wl) {
    const glow = sv(svg, `<g><ellipse rx="${(deck.w * 0.55).toFixed(1)}" ry="9" fill="#ff9a3c" opacity=".2"/><ellipse rx="${(deck.w * 0.32).toFixed(1)}" ry="5" fill="#ffc46a" opacity=".3"/></g>`);
    const p = `translate(${deck.cx.toFixed(1)}px,${(wl.y + 6).toFixed(1)}px)`;
    A(ctx, glow, [{ transform: `${p} scale(.4,.6)`, opacity: 0 }, { transform: `${p} scale(1)`, opacity: 1, offset: 0.2 }, { transform: `${p} scale(.92,1)`, opacity: 0.6, offset: 0.4 }, { transform: `${p} scale(1.05,1)`, opacity: 1, offset: 0.6 }, { transform: `${p} scale(.95,1)`, opacity: 0.7, offset: 0.8 }, { transform: `${p} scale(1)`, opacity: 0 }], 1700, delay, 'linear');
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
  const r0 = getComputedStyle(el).rotate, base = !r0 || r0 === 'none' ? '0deg' : r0;
  A(ctx, el, [{ rotate: base }, { rotate: `calc(${base} + ${away * 1.6}deg)`, offset: 0.18 }, { rotate: base }], d, delay, 'ease-out', 'none');
}

/** A short shake of the ship that is hit. */
export function boatShake(ctx: FxCtx, code: string, delay: number, amp = 3): void {
  const el = boatEl(ctx, code);
  if (!el) return;
  // on top of the ship's own `translate` (v3 centres its ship with translate: -50%): replacing it threw the ship half its
  // width aside, out of the frame (the blind review, round 2)
  const base = getComputedStyle(el).translate, [b0 = '0px', b1 = '0px'] = !base || base === 'none' ? [] : base.split(' ');
  const tr = (x: number, y: number) => `calc(${b0} + ${x}px) calc(${b1} + ${y}px)`;
  A(ctx, el, [{ translate: tr(0, 0) }, { translate: tr(amp, 1), offset: 0.2 }, { translate: tr(-amp, 0), offset: 0.45 }, { translate: tr(amp * 0.5, 0), offset: 0.7 }, { translate: tr(0, 0) }], 320, delay, 'ease-out', 'none');
  void at;
}

type Under = 'sink' | 'dive' | 'rise';
/**
 * The ship goes under (or comes up) at its own waterline: the picture inside the ship's box moves, the part under the
 * waterline is cut off by a mask on the box, which stays put. 'sink' — lists bow first and goes down for good; 'dive' —
 * rocks and settles straight down to its masts; 'rise' — comes up from there with a bob. Returns the undo (the mask off,
 * the animation cancelled), called when the table shows the new state of the ship.
 */
export function boatUnder(ctx: FxCtx, code: string, delay: number, d: number, how: Under): () => void {
  const el = boatEl(ctx, code), wl = boatPart(ctx, code, 'waterline');
  // the part that goes under: [data-fx-bob] (any look: the picture with its holes and fire), else d3's bob, else the picture
  const inner = el?.querySelector<HTMLElement>('[data-fx-bob]') ?? el?.querySelector<HTMLElement>('.d3-bob') ?? el?.querySelector<HTMLElement>('img');
  if (!el || !wl || !inner) return () => {};
  const bb = bx(ctx, el), share = Math.min(0.98, Math.max(0.3, (wl.y - bb.y) / Math.max(1, bb.h)));
  const pct = +(share * 100).toFixed(1);
  const bowRight = el.dataset.fxBow === 'right' || el.classList.contains('far'), dir = bowRight ? 1 : -1;
  const mask = `linear-gradient(to bottom, #000 0, #000 calc(${pct}% + 1px), transparent calc(${pct}% + 6px))`;
  const on = () => { el.style.setProperty('mask-image', mask); el.style.setProperty('-webkit-mask-image', mask); inner.style.transformOrigin = `50% ${pct}%`; };
  if (how === 'rise') on(); else at(ctx, delay, on);
  // how deep a ship under water stands: the steady look of the table (d3.css .d3-ship.under, table-v3.css .v3-boat.under)
  const v3 = el.classList.contains('v3-boat'), deep = v3 ? 22 : pct * 0.3, dim = v3 ? 0.28 : 0.75;
  if (how === 'rise') el.classList.add('fx-rising');
  const kf: Keyframe[] = how === 'sink' ? [
    { transform: 'translateY(0) rotate(0deg)' },
    { transform: `translateY(2%) rotate(${dir * 7}deg)`, offset: 0.22 },
    { transform: `translateY(${(100 - pct) * 0.6 + 14}%) rotate(${dir * 18}deg)`, offset: 0.58 },
    { transform: `translateY(${pct + 4}%) rotate(${dir * 28}deg)` },
  ] : how === 'dive' ? [
    { transform: 'translateY(0) rotate(0deg)' },
    { transform: `translateY(2%) rotate(${dir * 2}deg)`, offset: 0.25 },
    { transform: `translateY(${deep * 0.5}%) rotate(${-dir * 1.5}deg)`, offset: 0.6 },
    { transform: `translateY(${deep}%) rotate(0deg)`, opacity: dim },
  ] : [
    { transform: `translateY(${deep}%) rotate(0deg)`, opacity: dim },
    { transform: `translateY(-3%) rotate(${dir * 1.5}deg)`, opacity: 1, offset: 0.62 },
    { transform: 'translateY(1%) rotate(0deg)', offset: 0.82 },
    { transform: 'translateY(0) rotate(0deg)' },
  ];
  const anim = A(ctx, inner, kf, d, delay, how === 'rise' ? 'cubic-bezier(.2,.7,.3,1)' : 'cubic-bezier(.42,0,.78,1)', 'forwards');
  const undo = () => { anim.cancel(); el.style.removeProperty('mask-image'); el.style.removeProperty('-webkit-mask-image'); inner.style.transformOrigin = ''; el.classList.remove('fx-rising'); };
  // the undo waits for the table to show the new state of the ship (its class changes), so no frame shows the old one
  return () => {
    const want = how === 'dive' ? el.classList.contains('under') : how === 'rise' ? !el.classList.contains('under') : true;
    if (want || !el.isConnected) { undo(); return; }
    const mo = new MutationObserver(() => { mo.disconnect(); clearTimeout(tm); undo(); });
    const tm = setTimeout(() => { mo.disconnect(); undo(); }, 4000);
    mo.observe(el, { attributes: true, attributeFilter: ['class'] });
  };
}
/** The sinking: the ship goes under for good (see boatUnder). */
export const boatSinkUnder = (ctx: FxCtx, code: string, delay: number, d: number) => boatUnder(ctx, code, delay, d, 'sink');

/** The water closing over a ship that dives (blind review, round 2: «hard white rings»): a slow whirl drawn flat on the
 *  sea and lumps of foam drifting out round it and thinning; only transform and opacity move. */
export function foamWhirl(ctx: FxCtx, svg: Element, cx: number, y: number, w: number, d: number, delay: number): void {
  const R = w / 2, pts: string[] = [];
  for (let t = 0; t <= 1.0001; t += 0.04) { const a = t * Math.PI * 5, r = 3 + t * R; pts.push(`${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`); }
  const wh = sv(svg, `<path d="M${pts.join(' L')}" fill="none" stroke="#e4f3f6" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>`);
  const at0 = (rot: number, k: number) => `translate(${cx.toFixed(1)}px,${y.toFixed(1)}px) scale(${k},${(k * 0.28).toFixed(3)}) rotate(${rot}deg)`;
  A(ctx, wh, [{ transform: at0(0, 0.4), opacity: 0 }, { transform: at0(-120, 0.85), opacity: 0.85, offset: 0.3 }, { transform: at0(-300, 1.05), opacity: 0 }], d, delay + 200, 'ease-out');
  for (let i = 0, m = room(ctx, 12); i < m; i++) {
    const a = (i / m) * Math.PI * 2 + rnd(-0.2, 0.2), r0 = R * rnd(0.15, 0.4), r1 = R * rnd(0.7, 1.05), rx = rnd(5, 11);
    const f = sv(svg, `<ellipse rx="${rx.toFixed(1)}" ry="${(rx * 0.38).toFixed(1)}" fill="#f2fafb" opacity=".8"/>`);
    const p = (r: number, da: number) => `translate(${(cx + Math.cos(a + da) * r).toFixed(1)}px,${(y + Math.sin(a + da) * r * 0.28).toFixed(1)}px)`;
    A(ctx, f, [{ transform: `${p(r0, 0)} scale(.4)`, opacity: 0 }, { transform: `${p((r0 + r1) / 2, -0.5)} scale(1)`, opacity: 0.9, offset: 0.3 }, { transform: `${p(r1, -1)} scale(1.5,1.2)`, opacity: 0 }], d * rnd(0.85, 1.1), delay + 120 + i * 30, 'ease-out');
  }
}
/**
 * The dive of «Летучий голландец» (up = false) and its surfacing (up = true) on the ship: rings and bubbles at its
 * waterline, the ship settles under to its masts, the fires go out in steam; coming up the water runs off its sails, two
 * spouts at its sides, a green ring. Returns when the clip may end (T.dive as the plank's dive).
 */
export function boatDive(ctx: FxCtx, code: string, delay: number, up: boolean): number {
  const D = T.dive, svg = fxSvg(ctx), wl = boatPart(ctx, code, 'waterline')!, sails = boatPart(ctx, code, 'sails')!, deck = boatPart(ctx, code, 'deck')!;
  const top = boatTop(ctx, code) ?? { x: wl.cx, y: sails.y };
  if (!up) {
    const undo = boatUnder(ctx, code, delay, D.down + 300, 'dive');
    foamWhirl(ctx, svg, wl.cx, wl.y + 2, Math.min(200, wl.w * 0.8), D.down + 500, delay);
    for (let i = 0, m = room(ctx, 18); i < m; i++) {
      const x = wl.x + rnd(0, wl.w), c = sv(svg, `<circle r="${rnd(1.6, 4).toFixed(1)}" fill="rgba(220,244,248,.2)" stroke="#e8f8fb" stroke-width="1"/>`);
      A(ctx, c, [{ transform: `translate(${x.toFixed(1)}px,${(wl.y + 4).toFixed(1)}px)`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translate(${(x + rnd(-8, 8)).toFixed(1)}px,${(wl.y - rnd(14, 40)).toFixed(1)}px)`, opacity: 0 }], rnd(900, 1500), delay + rnd(150, D.down + 400));
    }
    for (let i = 0; i < 3; i++) splash(ctx, wl.x + wl.w * (0.25 + i * 0.25), wl.y, delay + 300 + i * 220);
    const plankEl = boatEl(ctx, code)?.closest('[data-fx-ship]');
    const fb = plankEl?.querySelector('[data-fx-fires]');
    if (fb || (boatEl(ctx, code)?.querySelector('.d3-fire, .v3-boat-fire'))) { steam(ctx, deck.cx, deck.y, delay + 450); tag(ctx, deck.cx, deck.y - 26, 'Пожары гаснут', delay + 550, 'good', 1200); }
    tag(ctx, top.x, top.y - 26, 'Под водой', delay + 500, '', 1400);
    const end = delay + Math.max(D.hold, D.down + 400);
    at(ctx, end, undo);
    return end;
  }
  const undo = boatUnder(ctx, code, delay + 200, D.rise + 300, 'rise');
  for (let i = 0, m = room(ctx, 20); i < m; i++) {
    const x = sails.x + rnd(0, sails.w), c = sv(svg, `<path d="M0 0 v${rnd(6, 12).toFixed(1)}" stroke="#cfe8ef" stroke-width="1.3" stroke-linecap="round"/>`);
    A(ctx, c, [{ transform: `translate(${x.toFixed(1)}px,${(sails.y + rnd(0, sails.h * 0.7)).toFixed(1)}px)`, opacity: 0.9 }, { transform: `translate(${x.toFixed(1)}px,${(wl.y + rnd(0, 6)).toFixed(1)}px)`, opacity: 0 }], rnd(600, 1000), delay + rnd(700, 1400), 'ease-in');
  }
  waterColumn(ctx, svg, wl.x + wl.w * 0.12, wl.y, 36, delay + 500);
  waterColumn(ctx, svg, wl.r - wl.w * 0.12, wl.y, 30, delay + 580);
  ringSvg(ctx, svg, wl.cx, wl.y + 2, 20, Math.min(180, wl.w * 0.7), '#7fd59a', D.glow, delay + 1300, 3);
  tag(ctx, top.x, top.y - 26, 'Всплытие: первый Залп +1 и без Реакций', delay + 500, 'plus', 1600);
  const end = delay + 1300 + D.glow;
  at(ctx, delay + 200 + D.rise + 320, undo);
  return end;
}

/**
 * A Fire burns the Hull on the ship (burnFx of the planks): flames run along the deck and lick the hull, black smoke
 * goes up, sparks and embers where the planks burn through; the Hull number goes down, the loss rises over the ship.
 */
export function boatBurn(ctx: FxCtx, code: string, n: number, delay: number): number {
  const F = T.fire, svg = fxSvg(ctx), small = isPhone(ctx), group = fireGroup(ctx);
  const deck = boatPart(ctx, code, 'deck')!, hull = boatPart(ctx, code, 'hull')!;
  fireWall(ctx, svg, deck.x + deck.w * 0.12, deck.r - deck.w * 0.12, deck.y + 2, small ? 16 : 22, { delay, spread: 22, embers: small ? 10 : 20, life: F.glow, host: group });
  [0.3, 0.55, 0.78].forEach((k, i) => fireWall(ctx, svg, hull.x + hull.w * k - 10, hull.x + hull.w * k + 10, hull.y + hull.h * 0.5, small ? 12 : 16, { delay: delay + 150 + i * F.spot, spread: 24, embers: 4, life: F.glow - 150 - i * F.spot, host: group }));
  smokeColumn(ctx, svg, deck.cx - deck.w * 0.2, deck.y - 8, small ? 0.7 : 1, 5, 600, delay);
  smokeColumn(ctx, svg, deck.cx + deck.w * 0.18, deck.y - 8, small ? 0.6 : 0.9, 5, 650, delay);
  const cur = shownTrack(ctx, code, 'hull');
  for (let k = 0; k < n; k++) {
    const t = delay + F.spread + k * F.cellStep, x = hull.x + hull.w * (0.25 + 0.5 * ((k * 0.37) % 1));
    sparksSvg(ctx, svg, x, hull.y + hull.h * 0.4, 6, t + F.cell * 0.6, ['#ffd27a', '#ff8a2a', '#3a2412']);
  }
  const burnt = delay + F.spread + Math.max(0, n - 1) * F.cellStep + F.cell * 0.8;
  at(ctx, burnt, () => setTrack(ctx, code, 'hull', Math.max(0, cur - n), '#F2913D'));
  trackMark(ctx, code, 'hull', n, burnt + 30);
  boatPill(ctx, code, 'hull', n, 0, burnt);
  const end = burnt + F.hold;
  A(ctx, group, [{ opacity: 1 }, { opacity: 0 }], F.out, end, 'ease-in', 'forwards');
  return end + F.out;
}
