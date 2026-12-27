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
import { place, union, type Box } from './place';
import './coach.css';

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
    seaPlan: one('[data-testid="sea-plan-go"]'),
    alarm: one('[data-testid="alarm"]'),
    plans: one('[data-testid="plans-panel"]'),
    choice: one('[data-testid="choice-panel"], [data-testid="tortuga-panel"]'),
    endReady: visible('[data-testid="end-turn"]').some((e) => e.getAttribute('aria-disabled') !== 'true' && !(e as HTMLButtonElement).disabled),
    seaPop: one('.seacard .sc-face'),
    sheet: visible('.sheet, .decision-sheet').some((e) => !OWN_SHEETS.some((t) => e.matches(t) || e.closest(t) || e.querySelector(t))),
  };
}

/** Sheets the coach speaks about itself; any other open sheet or decision silences it. */
const OWN_SHEETS = ['[data-testid="volley-panel"]', '[data-testid="plans-panel"]', '[data-testid="choice-panel"]', '[data-testid="tortuga-panel"]', '[data-testid="sea-map"]', '[data-testid="sea-sheet"]'];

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
      return [`[data-testid="sea-move-${a.ship}"]`, '[data-testid="sea-map-open"]'];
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
      return '[data-testid="choice-panel"] .oak-btn, [data-testid="tortuga-panel"] .oak-btn';
    case 'zones':
      // The zones meant first (from which an enemy is in reach), all the legal ones when the chart shows another ship.
      return [
        ...(a.zones?.length ? [a.zones.map((z) => `[data-testid="sea-map"] .sm-hex.sm-can[data-zone="${z}"]`).join(', ')] : []),
        '[data-testid="sea-map"] .sm-hex.sm-can',
      ];
    case 'reef':
    case 'current':
    case 'fort':
      return `[data-testid="sea-map"] .sm-hex.sm-${a.kind}`;
    case 'back':
      // «К столу» when it is whole on the screen, else the ✕ of the chart: with «Флаг над фортом» in the foot «К столу»
      // stood off a phone's screen (17.12; «Поле и мир 2» pinned it to the right in PR #136).
      return [...(wholeOnScreen(BACK) ? [BACK] : []), '[data-testid="sea-map"] .close'];
    case 'go':
      return '[data-testid="sea-plan-go"]';
    case 'none':
      return '';
    case 'kinds':
      return ['reef', 'current', 'fort'].map((k) => `[data-testid="sea-map"] .sm-hex.sm-${k}`).join(', ');
  }
}

/** «К столу» of the sea chart. */
const BACK = '[data-testid="sea-map"] .sheet-foot .btn.primary';

/** The first element of a selector is on screen whole (not cut by its edge). */
function wholeOnScreen(sel: string): boolean {
  const e = visible(sel)[0];
  if (!e) return false;
  const r = e.getBoundingClientRect();
  return r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight;
}

/** Anchors on the zones of the sea chart: drawn as the outlines of their hexes, not as rings. */
const ZONES = new Set(['zones', 'reef', 'current', 'fort', 'kinds']);

/** The hexes of a zone anchor in screen points, with the kind of their zone (for the colour). */
function zoneShapes(sel: string, byKind = true): { points: string; kind: string; zone: string }[] {
  const out: { points: string; kind: string; zone: string }[] = [];
  for (const e of visible(sel)) {
    if (!(e instanceof SVGPolygonElement)) continue;
    const m = e.getScreenCTM();
    if (!m) continue;
    const pts = [...Array(e.points.numberOfItems)].map((_, i) => {
      const p = e.points.getItem(i);
      const q = new DOMPoint(p.x, p.y).matrixTransform(m);
      return `${Math.round(q.x * 10) / 10},${Math.round(q.y * 10) / 10}`;
    });
    // The zones of a move are one colour: a reef zone in red read as «danger» (17.12).
    const kind = (byKind && ['reef', 'current', 'fort'].find((k) => e.classList.contains(`sm-${k}`))) || 'can';
    out.push({ points: pts.join(' '), kind, zone: e.getAttribute('data-zone') ?? '' });
  }
  return out;
}

/** Anchors of one thing: the first one on screen is enough (a button can be drawn twice, for the phone and the PC). */
const SINGLE = new Set(['ship', 'volley', 'seaMove', 'end', 'fire', 'sea', 'plans', 'back', 'go']);

/** The sheet around an anchor: the bubble stands outside it, not over the cards it shows (the novice, 17.12). */
const AROUND: Partial<Record<Anchor['kind'], string>> = {
  fire: '[data-testid="volley-panel"]',
  choice: '[data-testid="choice-panel"], [data-testid="tortuga-panel"]',
  plans: '[data-testid="plans-panel"]',
};

/**
 * The rings of an anchor, inside the screen: one ring per zone of the sea chart or per ship (data-zone, data-ship),
 * one ring around everything else; [] when nothing is on screen. A list of selectors: the first one with something on
 * screen wins.
 */
function anchorRings(sel: string | string[], single: boolean, each = false): Box[] {
  if (Array.isArray(sel)) {
    for (const x of sel) {
      const r = anchorRings(x, single, each);
      if (r.length > 0) return r;
    }
    return [];
  }
  if (!sel) return [];
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const groups = new Map<string, Box[]>();
  const els = visible(sel);
  for (const e of single ? els.slice(0, 1) : els) {
    const r = e.getBoundingClientRect();
    if (r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh) continue;
    const x = Math.max(0, r.left);
    const y = Math.max(0, r.top);
    const key = each ? String(groups.size) : (e.getAttribute('data-zone') ?? e.closest('[data-ship]')?.getAttribute('data-ship') ?? '*');
    groups.set(key, [...(groups.get(key) ?? []), { x, y, w: Math.min(vw, r.right) - x, h: Math.min(vh, r.bottom) - y }]);
  }
  return [...groups.values()].map((bs) => union(bs)!);
}

/** Hints that go away by themselves after so many milliseconds. */
const SELF_HIDE: Record<string, number> = { wait: 5000 };

/** The buttons a bubble must never cover: the ✕ of a sheet and the buttons at its foot (the novice, round 2). */
const KEEP_CLEAR = '.sheet .close, .sheet-foot button, .sheet-foot .btn';

/** The ships of both sides, on the table and on the open chart (a sunk one may be covered). */
const SHIPS = '[data-testid^="plank-"], [data-testid^="plate-"], [data-testid="sea-map"] [data-ship]';

export default function Coach({ game, lesson, onEnd }: { game: LocalGame; lesson: Lesson; onEnd?: () => void }) {
  const side: Side = game.setup.players.ПИРАТЫ === 'human' ? 'ПИРАТЫ' : 'КОМПАНИЯ';
  const seats = useMemo(() => game.data.ships.filter((x) => x.side === side).map((x) => x.code), [game, side]);
  const enemies = useMemo(() => game.data.ships.filter((x) => x.side !== side).map((x) => x.code), [game, side]);
  const memRef = useRef<CoachMemory>(newMemory());
  const [step, setStep] = useState<CoachStep | null>(null);
  const [rings, setRings] = useState<{ boxes: Box[]; around: Box | null; zones: { points: string; kind: string; zone: string }[]; keep: Box[]; ships: Box[] }>({ boxes: [], around: null, zones: [], keep: [], ships: [] });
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
      const zoneAnchor = !!next && ZONES.has(next.anchor.kind);
      const found = next ? anchorRings(sel, SINGLE.has(next.anchor.kind)) : [];
      // The zones: their hexes are outlined; the bubble keeps out of all of them.
      const zones = zoneAnchor ? ((Array.isArray(sel) ? sel : [sel]).map((x) => zoneShapes(x, next!.anchor.kind !== 'zones')).find((x) => x.length > 0) ?? []) : [];
      const boxes = zoneAnchor && zones.length > 0 ? [] : found;
      const aroundSel = next ? AROUND[next.anchor.kind] : undefined;
      const around = zoneAnchor ? union(found) : aroundSel ? union(anchorRings(aroundSel, false)) : null;
      const round = (b: Box | null) => b && [Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h)];
      const keep = next ? anchorRings(KEEP_CLEAR, false, true) : [];
      const ships = next ? anchorRings(SHIPS, false, true) : [];
      const key = JSON.stringify([boxes.map(round), round(around), zones, keep.map(round), ships.map(round)]);
      setRings((prev) => (JSON.stringify([prev.boxes.map(round), round(prev.around), prev.zones, prev.keep.map(round), prev.ships.map(round)]) === key ? prev : { boxes, around, zones, keep, ships }));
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

  // «Ход врага» only tells what goes on: it goes away by itself, the enemy's turn is long (the novice, round 2).
  const stepId = step?.id;
  useEffect(() => {
    if (!stepId || !SELF_HIDE[stepId]) return;
    const t = window.setTimeout(() => {
      memRef.current = coachAck(memRef.current, stepId);
      setStep((prev) => (prev?.id === stepId ? null : prev));
    }, SELF_HIDE[stepId]);
    return () => window.clearTimeout(t);
  }, [stepId]);

  if (skipped || !step) return null;
  const box = union(rings.boxes) ?? rings.around;
  const p = place({ screen: { w: window.innerWidth, h: window.innerHeight }, bubble: size, target: box, around: rings.around, buttons: rings.keep, ships: rings.ships });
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
      {rings.zones.length > 0 && (
        <svg className="coach-zones" data-testid="coach-zones" width="100%" height="100%" aria-hidden>
          {rings.zones.map((z, i) => (
            <polygon key={i} className="coach-zone" data-kind={z.kind} data-zone={z.zone} points={z.points} />
          ))}
        </svg>
      )}
      {rings.boxes.map((b, i) => (
        <div
          key={i}
          className="coach-ring"
          data-testid="coach-ring"
          style={{ left: b.x - pad, top: b.y - pad, width: b.w + 2 * pad, height: b.h + 2 * pad } as CSSProperties}
          aria-hidden
        />
      ))}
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
