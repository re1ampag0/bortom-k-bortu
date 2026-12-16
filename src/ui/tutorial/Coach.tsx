// «Обучение первой партией» (window «Фичи онлайн 2», wave 4): the coach over the table. One short bubble at the place
// the hint is about (a ring around it, an arrow to it), gone when the player has done it. What to say — the steps of
// src/engine/tutorial.ts; here only where it stands. The coach reads the page by data-testid (no change in the table's
// code), never covers the place it points at and lets every tap through except on its own bubble.
// The look is classes and CSS variables (coach.css, `--coach-*`): any look of the site repaints it.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { coachAck, coachOver, coachSeen, coachStep, coachUpdate, newMemory, NO_FACTS, type Anchor, type CoachFacts, type CoachMemory, type CoachStep, type Lesson } from '../../engine/tutorial';
import type { Side } from '../../engine/types';
import { viewFor } from '../../engine/view';
import type { LocalGame } from '../../net/local';
import { markLesson } from './lesson';
import './coach.css';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const shown = (e: Element) => {
  const r = e.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const st = getComputedStyle(e);
  return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05;
};
const visible = (sel: string) => [...document.querySelectorAll(sel)].filter(shown);
const one = (sel: string) => visible(sel).length > 0;

/** What the screen shows: the facts the state does not hold. */
function readFacts(): CoachFacts {
  const fire = document.querySelector('[data-testid="fire"]') as HTMLButtonElement | null;
  return {
    aiming: one('[data-testid="volley-panel"]'),
    targetChosen: !!fire && shown(fire) && !fire.disabled && fire.getAttribute('aria-disabled') !== 'true',
    seaSheet: one('[data-testid="sea-sheet"]'),
    seaChart: one('[data-testid="sea-map"]'),
    alarm: one('[data-testid="alarm"]'),
    plans: one('[data-testid="plans-panel"]'),
    choice: one('[data-testid="choice-panel"]'),
    sheet: visible('.sheet, .decision-sheet').some((e) => !OWN_SHEETS.some((t) => e.matches(t) || e.closest(t) || e.querySelector(t))),
  };
}

/** Sheets the coach speaks about itself; any other open sheet or decision silences it. */
const OWN_SHEETS = ['[data-testid="volley-panel"]', '[data-testid="plans-panel"]', '[data-testid="choice-panel"]', '[data-testid="sea-map"]', '[data-testid="sea-sheet"]'];

/**
 * The elements of an anchor (by data-testid and the classes of the sea chart). A list is tried in order: the first
 * selector with something on screen wins (the sea card while it is shown big, then its plaque at the top).
 */
function anchorSelector(a: Anchor, side: Side, enemies: string[], chart: boolean): string | string[] {
  const ships = (codes: string[]) => codes.map((c) => `[data-testid="plank-${c}"], [data-testid="plate-${c}"]`).join(', ');
  switch (a.kind) {
    case 'ship':
      return ships([a.ship!]);
    case 'volley':
      return `[data-testid="volley-${a.ship}"]`;
    case 'seaMove':
      return `[data-testid="sea-move-${a.ship}"], [data-testid="sea-map-open"]`;
    case 'enemies':
      return chart ? enemies.map((c) => `[data-testid="sea-map"] [data-ship="${c}"]`).join(', ') : ships(enemies);
    case 'hold':
      return `[data-testid="team-${side}"] .hold-label, [data-testid="team-${side}"] .powder-dots, [data-testid="team-${side}"] .hold-n`;
    case 'sea':
      return ['.seacard .sc-face', '[data-testid="sea-info"]'];
    case 'end':
      return '[data-testid="end-turn"]';
    case 'fire':
      return '[data-testid="fire"]';
    case 'hand':
      return '[data-testid="hand"] [data-testid="hand-card"]';
    case 'alarm':
      return '[data-testid="alarm"]';
    case 'plans':
      return '[data-testid="no-plans"]';
    case 'choice':
      return '[data-testid="choice-panel"] .oak-btn';
    case 'zones':
      return '[data-testid="sea-map"] .sm-hex.sm-can';
    case 'reef':
    case 'current':
    case 'fort':
      return `[data-testid="sea-map"] .sm-hex.sm-${a.kind}`;
  }
}

/** The box around every visible element of the anchor, inside the screen; null when nothing is on screen. */
function anchorBox(sel: string | string[]): Box | null {
  if (Array.isArray(sel)) {
    for (const x of sel) {
      const b = anchorBox(x);
      if (b) return b;
    }
    return null;
  }
  if (!sel) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const e of visible(sel)) {
    const r = e.getBoundingClientRect();
    if (r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh) continue;
    x0 = Math.min(x0, r.left);
    y0 = Math.min(y0, r.top);
    x1 = Math.max(x1, r.right);
    y1 = Math.max(y1, r.bottom);
  }
  if (!Number.isFinite(x0)) return null;
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(vw, x1);
  y1 = Math.min(vh, y1);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const GAP = 12;
const MARGIN = 8;

/** Where the bubble stands: below the anchor when there is room, else above; never over it. */
function place(anchor: Box | null, bubble: { w: number; h: number }): { left: number; top: number; arrow: 'up' | 'down' | null; arrowX: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(bubble.w, vw - 2 * MARGIN);
  if (!anchor) return { left: (vw - w) / 2, top: Math.max(MARGIN, vh * 0.3 - bubble.h / 2), arrow: null, arrowX: 0 };
  const cx = anchor.x + anchor.w / 2;
  const left = Math.min(Math.max(MARGIN, cx - w / 2), vw - w - MARGIN);
  const below = anchor.y + anchor.h + GAP;
  const above = anchor.y - GAP - bubble.h;
  const roomBelow = vh - below - MARGIN >= bubble.h;
  const roomAbove = above >= MARGIN;
  // Big anchors (the hand, the chart's zones) prefer the side with more room.
  const preferAbove = anchor.y + anchor.h / 2 > vh / 2;
  let top: number;
  let arrow: 'up' | 'down' | null;
  if ((preferAbove && roomAbove) || (!roomBelow && roomAbove)) {
    top = above;
    arrow = 'down';
  } else if (roomBelow) {
    top = below;
    arrow = 'up';
  } else {
    // No room on either side (a tall anchor): over its top edge, inside the screen.
    top = Math.max(MARGIN, Math.min(anchor.y + MARGIN, vh - bubble.h - MARGIN));
    arrow = null;
  }
  return { left, top, arrow, arrowX: Math.min(Math.max(18, cx - left), w - 18) };
}

export default function Coach({ game, lesson, onEnd }: { game: LocalGame; lesson: Lesson; onEnd?: () => void }) {
  const side: Side = game.setup.players.ПИРАТЫ === 'human' ? 'ПИРАТЫ' : 'КОМПАНИЯ';
  const seats = useMemo(() => game.data.ships.filter((x) => x.side === side).map((x) => x.code), [game, side]);
  const enemies = useMemo(() => game.data.ships.filter((x) => x.side !== side).map((x) => x.code), [game, side]);
  const memRef = useRef<CoachMemory>(newMemory());
  const [step, setStep] = useState<CoachStep | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [skipped, setSkipped] = useState(false);
  const [size, setSize] = useState({ w: 300, h: 110 });
  const bubbleRef = useRef<HTMLDivElement>(null);
  const factsRef = useRef<CoachFacts>(NO_FACTS);

  useEffect(() => {
    if (skipped) return;
    let alive = true;
    const tick = () => {
      if (!alive) return;
      const facts = readFacts();
      factsRef.current = facts;
      const view = viewFor(game.state, seats);
      let mem = coachUpdate(lesson, view, game.data, side, facts, memRef.current);
      const next = coachStep(lesson, view, game.data, side, facts, mem);
      if (next) mem = coachSeen(mem, next.id);
      memRef.current = mem;
      if (coachOver(lesson, mem)) markLesson(lesson, 'done');
      setStep((prev) => (prev?.id === next?.id && prev?.text === next?.text ? prev : next));
      const sel: string | string[] = next ? anchorSelector(next.anchor, side, enemies.filter((c) => !game.state.ships[c]?.sunk), facts.seaChart) : '';
      const b = next ? anchorBox(sel) : null;
      setBox((prev) => (prev && b && Math.abs(prev.x - b.x) < 1 && Math.abs(prev.y - b.y) < 1 && Math.abs(prev.w - b.w) < 1 && Math.abs(prev.h - b.h) < 1 ? prev : b));
      if (game.state.winner) markLesson(lesson, 'done');
    };
    tick();
    const unsub = game.subscribe(tick);
    // The page changes without the game (a sheet opens, the Volley panel, an animation ends): look again 4 times a second.
    const timer = window.setInterval(tick, 250);
    window.addEventListener('resize', tick);
    return () => {
      alive = false;
      unsub();
      window.clearInterval(timer);
      window.removeEventListener('resize', tick);
    };
  }, [game, lesson, side, seats, enemies, skipped]);

  useEffect(() => {
    const e = bubbleRef.current;
    if (!e) return;
    const r = e.getBoundingClientRect();
    if (Math.abs(r.width - size.w) > 1 || Math.abs(r.height - size.h) > 1) setSize({ w: r.width, h: r.height });
  });

  if (skipped || !step) return null;
  const p = place(box, size);
  const ack = () => {
    memRef.current = coachAck(memRef.current, step.id);
    if (step.last) {
      markLesson(lesson, 'done');
      onEnd?.();
    }
    setStep(coachStep(lesson, viewFor(game.state, seats), game.data, side, factsRef.current, memRef.current));
  };
  const skip = () => {
    markLesson(lesson, 'skipped');
    setSkipped(true);
    onEnd?.();
  };
  const pad = 5;
  return (
    <div className="coach" data-testid="coach" data-step={step.id} data-lesson={lesson}>
      {box && (
        <div
          className="coach-ring"
          data-testid="coach-ring"
          style={{ left: box.x - pad, top: box.y - pad, width: box.w + 2 * pad, height: box.h + 2 * pad } as CSSProperties}
          aria-hidden
        />
      )}
      <div
        ref={bubbleRef}
        className={`coach-bubble${p.arrow ? ` coach-arrow-${p.arrow}` : ''}`}
        data-testid="coach-bubble"
        role="status"
        aria-live="polite"
        style={{ left: p.left, top: p.top, ['--coach-arrow-x' as string]: `${p.arrowX}px` } as CSSProperties}
      >
        <b className="coach-title">{step.title}</b>
        <span className="coach-text">{step.text}</span>
        <span className="coach-foot">
          <button type="button" className="coach-skip" data-testid="coach-skip" onClick={skip}>
            Пропустить обучение
          </button>
          {step.ack && (
            <button type="button" className="coach-ack" data-testid="coach-ack" onClick={ack}>
              {step.ack}
            </button>
          )}
        </span>
      </div>
    </div>
  );
}
