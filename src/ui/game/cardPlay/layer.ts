// The layer of card play (wave 4, «розыгрыш карт без окна подтверждения»): the card lifted by a finger, its rope to the
// finger, the glow of the targets and the flight onto the target. Imperative (no React render while a finger moves): one
// read of the table when the gesture starts, then only transform and opacity (docs/mockups/anim/RULES.md). The layer
// `.cp-layer[data-fx-hand]` lies in the board: a card that has landed keeps `data-fx-card`, so the clip of the played card
// (fx/misc.ts, cardOrigin) takes it from where it lies and goes on from there — one card, not two.
import type { GameData } from '../../../engine/types';
import { cardByCode } from '../../../engine/state';
import { faceHtml, specOf } from '../../print-card/face';
import { ensurePrintCardCss } from '../../print-card/css';
import './card-play.css';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const centreOf = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export const inside = (b: Box, x: number, y: number, pad = 0) => x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;

/** The board's own units: the stage may scale the whole table (stageK), the layer lives in the board's unscaled box. */
export interface Frame {
  board: HTMLElement;
  layer: HTMLElement;
  left: number;
  top: number;
  k: number;
}
export function frameOf(from: Element): Frame | null {
  const board = from.closest<HTMLElement>('.board') ?? document.querySelector<HTMLElement>('.game .board');
  const layer = board?.querySelector<HTMLElement>(':scope > .cp-layer');
  if (!board || !layer) return null;
  const r = board.getBoundingClientRect();
  return { board, layer, left: r.left, top: r.top, k: board.offsetWidth ? r.width / board.offsetWidth : 1 };
}
export const boxIn = (f: Frame, el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: (r.left - f.left) / f.k, y: (r.top - f.top) / f.k, w: r.width / f.k, h: r.height / f.k };
};
export const pointIn = (f: Frame, cx: number, cy: number) => ({ x: (cx - f.left) / f.k, y: (cy - f.top) / f.k });

/** The visible card of a hand card (the printed face inside the hit box, or the whole white card). */
export function faceEl(card: Element): Element {
  return card.querySelector('.pc-host') ?? card;
}

export interface Ghost {
  el: HTMLElement;
  w: number;
  h: number;
  /** Where it lies now (the centre, the tilt, the scale). */
  at: { x: number; y: number; r: number; s: number };
}
const tf = (a: Ghost['at'], g: Ghost, flip = 0) =>
  `translate(${(a.x - g.w / 2).toFixed(1)}px,${(a.y - g.h / 2).toFixed(1)}px) rotate(${a.r.toFixed(2)}deg) scale(${a.s.toFixed(3)})${flip ? ` rotateY(${flip}deg)` : ''}`;
export function place(g: Ghost): void {
  g.el.style.transform = tf(g.at, g);
}

/** A copy of the hand card in the layer, over the card itself (the card in the hand hides: .cp-src). */
export function makeGhost(f: Frame, data: GameData, code: string, from: Box, plan = false): Ghost {
  ensurePrintCardCss();
  const el = document.createElement('div');
  el.className = 'cp-ghost';
  el.dataset.fxCard = code;
  el.style.width = `${from.w}px`;
  el.style.height = `${from.h}px`;
  const face = faceHtml(specOf(data, cardByCode(data, code)), { mode: 'hand', plan });
  el.innerHTML = `<div class="cp-shadow"></div><div class="cp-face"><div class="pc-host">${face}</div></div><div class="cp-back"></div>`;
  f.layer.appendChild(el);
  const c = centreOf(from);
  const g: Ghost = { el, w: from.w, h: from.h, at: { x: c.x, y: c.y, r: 0, s: 1 } };
  place(g);
  return g;
}

export const motionOff = (instant: boolean) =>
  instant || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * The flight onto the target: it flies, turns over once on the way and lies down by the ship (a small bounce). `then` runs
 * when it lands — the engine plays the card, the clip of the card (fx) picks the ghost up from here. Without motion — at once.
 */
export function flyTo(g: Ghost, to: Box, then: () => void, instant: boolean): void {
  const end = { x: to.x + to.w / 2, y: to.y + to.h / 2, r: 0, s: Math.min(1, (to.h * 0.9) / g.h) };
  if (motionOff(instant)) {
    g.el.remove();
    then();
    return;
  }
  g.el.classList.add('flying');
  const mid = { x: (g.at.x + end.x) / 2, y: Math.min(g.at.y, end.y) - 40, r: 0, s: Math.max(end.s, 1) * 1.12 };
  const a = g.el.animate(
    [
      { transform: `perspective(900px) ${tf(g.at, g, 0)}`, offset: 0 },
      { transform: `perspective(900px) ${tf(mid, g, 180)}`, offset: 0.5 },
      { transform: `perspective(900px) ${tf({ ...end, s: end.s * 1.08 }, g, 360)}`, offset: 0.85 },
      { transform: `perspective(900px) ${tf(end, g, 360)}`, offset: 1 },
    ],
    { duration: 520, easing: 'cubic-bezier(.3,.7,.35,1)', fill: 'forwards' },
  );
  g.at = end;
  a.finished.then(
    () => {
      g.el.style.transform = tf(end, g);
      a.cancel();
      g.el.classList.remove('flying');
      g.el.classList.add('landed');
      then();
      // the clip of the card hides it (visibility) as it takes it; if no clip comes (an instant table), it fades by itself
      const out = g.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, delay: 1100, fill: 'forwards' });
      out.finished.then(() => g.el.remove(), () => g.el.remove());
    },
    () => g.el.remove(),
  );
}

/** A miss: the card springs back into its place in the hand. */
export function springBack(g: Ghost, home: Box, done: () => void, instant: boolean): void {
  const c = centreOf(home);
  if (motionOff(instant)) {
    g.el.remove();
    done();
    return;
  }
  const a = g.el.animate([{ transform: tf(g.at, g) }, { transform: tf({ x: c.x, y: c.y, r: 0, s: 1 }, g) }], {
    duration: 340,
    easing: 'cubic-bezier(.34,1.56,.64,1)',
    fill: 'forwards',
  });
  a.finished.then(
    () => {
      g.el.remove();
      done();
    },
    () => {
      g.el.remove();
      done();
    },
  );
}

/** Glows over the targets, a veil over the other ships, the middle of the table for a card without a target. */
export interface Marks {
  root: HTMLElement;
  boxes: { code: string; box: Box; el: HTMLElement }[];
  hot: string | null;
}
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

export function markTargets(f: Frame, targets: readonly string[], middle: boolean): Marks {
  const root = document.createElement('div');
  root.className = 'cp-marks';
  const boxes: Marks['boxes'] = [];
  const add = (code: string, box: Box, cls: string, label = '') => {
    const el = document.createElement('div');
    el.className = cls;
    el.style.width = `${box.w}px`;
    el.style.height = `${box.h}px`;
    el.style.transform = `translate(${box.x}px,${box.y}px)`;
    if (label) el.innerHTML = `<span>${label}</span>`;
    root.appendChild(el);
    if (cls.startsWith('cp-glow')) boxes.push({ code, box, el });
  };
  for (const p of f.board.querySelectorAll<HTMLElement>('[data-fx-ship]')) {
    const code = p.dataset.fxShip!;
    const box = boxIn(f, p);
    if (box.w < 4 || box.h < 4) continue;
    add(code, box, targets.includes(code) ? 'cp-glow' : 'cp-veil', targets.includes(code) ? 'цель' : '');
  }
  // the ship itself where a look draws it (on the water, on the chart — `data-fx-boat`): a target too
  for (const p of f.board.querySelectorAll<HTMLElement>('[data-fx-boat]')) {
    const code = p.dataset.fxBoat!;
    if (!targets.includes(code)) continue;
    const box = boxIn(f, p);
    if (box.w < 4 || box.h < 4) continue;
    // drawn inside its own plank (d1): the plank's glow already covers it, a second frame would only clutter
    const plank = boxes.find((b) => b.code === code && !b.el.classList.contains('cp-boat'));
    if (plank && overlap(plank.box, box) >= 0.8 * box.w * box.h) continue;
    add(code, box, 'cp-glow cp-boat');
  }
  if (middle) {
    const gap = f.board.querySelector('[data-fx-gap]');
    if (gap) {
      const b = boxIn(f, gap);
      const box = { x: b.x + b.w * 0.08, y: b.y + 4, w: b.w * 0.84, h: Math.max(60, b.h - 8) };
      add('', box, 'cp-glow cp-middle', 'Сюда — сыграть');
    }
  }
  f.layer.appendChild(root);
  return { root, boxes, hot: null };
}
export function hotAt(m: Marks, x: number, y: number): string | null {
  const hit = m.boxes.find((b) => inside(b.box, x, y, 6));
  const code = hit ? hit.code : null;
  if (code !== m.hot) {
    for (const b of m.boxes) b.el.classList.toggle('hot', b === hit);
    m.hot = code;
  }
  return hit ? hit.code : null;
}
export function overAny(m: Marks, x: number, y: number): boolean {
  return m.boxes.some((b) => inside(b.box, x, y, 6));
}
export function clearMarks(m: Marks | null): void {
  if (!m) return;
  const r = m.root;
  if (!r.isConnected) return;
  r.classList.add('out');
  setTimeout(() => r.remove(), 200);
}

/**
 * The rope from the card to the finger: a long twisted cord in a box that turns about the card and shows only as much
 * as the distance (its own box never changes size — transform only), a ring under the finger.
 */
export interface Rope {
  el: HTMLElement;
  cord: HTMLElement;
  ring: HTMLElement;
}
export const ROPE_MAX = 2400;
export function makeRope(f: Frame): Rope {
  const el = document.createElement('div');
  el.className = 'cp-rope';
  el.innerHTML = `<div class="cp-cord"></div>`;
  const ring = document.createElement('div');
  ring.className = 'cp-ring';
  f.layer.append(el, ring);
  return { el, cord: el.firstElementChild as HTMLElement, ring };
}
export function drawRope(r: Rope, from: { x: number; y: number }, to: { x: number; y: number }): void {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const len = Math.min(ROPE_MAX, Math.hypot(dx, dy));
  const a = (Math.atan2(dy, dx) * 180) / Math.PI;
  r.el.style.transform = `translate(${from.x.toFixed(1)}px,${from.y.toFixed(1)}px) rotate(${a.toFixed(2)}deg)`;
  r.cord.style.transform = `translateX(${(len - ROPE_MAX).toFixed(1)}px)`;
  r.ring.style.transform = `translate(${to.x.toFixed(1)}px,${to.y.toFixed(1)}px)`;
}
export function dropRope(r: Rope | null): void {
  if (!r) return;
  r.el.remove();
  r.ring.remove();
}

/** A drop beside the targets: a short line at the finger says where to let go (fades by itself). */
export function missHint(f: Frame, x: number, y: number, text: string): void {
  const el = document.createElement('div');
  el.className = 'cp-miss';
  el.textContent = text;
  el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  f.layer.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}
