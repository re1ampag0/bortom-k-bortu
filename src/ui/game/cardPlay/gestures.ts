// The gestures of a hand card (wave 4): a long press shows the card big (in «Перетащить» and «Коснуться»); in «Перетащить»
// pulling a card up lifts it out of the fan, a rope runs from it to the finger, the targets glow, the one under the finger
// glows brighter; let go on a target — it flies there and the engine plays it (the same actions as the window); let go
// elsewhere — it springs back. One listener on the strip (delegation), one frame of drawing at a time.
import { useEffect, useRef } from 'react';
import type { GameData } from '../../../engine/types';
import type { PlayHow } from './setting';
import {
  boxIn, centreOf, clearMarks, drawRope, dropRope, faceEl, flyTo, frameOf, hotAt, inside, makeGhost, makeRope, markTargets, missHint, place, pointIn, springBack,
  type Box, type Frame, type Ghost, type Marks, type Rope,
} from './layer';

/** What a card of the hand can do now, as the table decides it (Game.tsx). null — it is not played from the hand now. */
export interface PickInfo {
  /** target — a ship to tap/drop on; charge — the target of the Volley it goes into; free — no target (the middle of the
   *  table); params — more to choose (the panel of the card opens after the drop). */
  kind: 'target' | 'charge' | 'free' | 'params';
  targets: string[];
}
export interface CardPlayApi {
  how: PlayHow;
  instant: boolean;
  info: (seat: string, code: string) => PickInfo | null;
  /** The engine side of the drop (after the flight). */
  play: (seat: string, code: string, target: string | null) => void;
  /** A long press: the card big (the window of the card). */
  long: (seat: string, code: string) => void;
}

const LONG_MS = 450;
const MOVE = 8;
const isPhone = () => typeof matchMedia !== 'undefined' && matchMedia('(max-width: 700px)').matches;

interface Drag {
  id: number;
  code: string;
  card: HTMLElement;
  sx: number;
  sy: number;
  timer: number;
  /** after a long press or a drag the click that follows is not a tap */
  ate: boolean;
  live: null | {
    f: Frame;
    g: Ghost;
    home: Box;
    rope: Rope;
    marks: Marks;
    info: PickInfo;
    px: number;
    py: number;
    vx: number;
    lastX: number;
    raf: number;
  };
}

export function useCardGestures(rowRef: { current: HTMLElement | null }, seat: string, data: GameData, api: CardPlayApi | null | undefined): void {
  const apiRef = useRef(api);
  apiRef.current = api;
  const seatRef = useRef(seat);
  seatRef.current = seat;
  const on = !!api && api.how !== 'window';
  useEffect(() => {
    const row = rowRef.current;
    if (!row || !on) return;
    let d: Drag | null = null;

    const end = () => {
      if (!d) return;
      clearTimeout(d.timer);
      d = null;
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', up, true);
      removeEventListener('pointercancel', cancel, true);
    };
    const eatClick = () => {
      const eat = (e: Event) => {
        e.stopPropagation();
        e.preventDefault();
      };
      addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', eat, { capture: true }), 400);
    };

    const start = (e: PointerEvent): boolean => {
      const a = apiRef.current;
      if (!d || !a || a.how !== 'drag') return false;
      const info = a.info(seatRef.current, d.code);
      if (!info) return false;
      const f = frameOf(row);
      if (!f) return false;
      // all the reads first: the card, the ships, the middle; then only writes
      const home = boxIn(f, faceEl(d.card));
      const marks = markTargets(f, info.kind === 'target' || info.kind === 'charge' ? info.targets : [], info.kind === 'free' || info.kind === 'params');
      const g = makeGhost(f, data, d.code, home, d.card.classList.contains('plan'));
      g.at.s = 1.12;
      g.at.y -= home.h * 0.18;
      place(g);
      d.card.classList.add('cp-src');
      const rope = makeRope(f);
      const p = pointIn(f, e.clientX, e.clientY);
      d.live = { f, g, home, rope, marks, info, px: p.x, py: p.y, vx: 0, lastX: p.x, raf: 0 };
      try {
        d.card.setPointerCapture(e.pointerId);
      } catch {
        /* the pointer is gone */
      }
      draw();
      return true;
    };

    // one frame: the card leans towards the finger (a quarter of the way), tilts with the motion, the rope to the finger
    const draw = () => {
      const l = d?.live;
      if (!l) return;
      l.raf = 0;
      const h = centreOf(l.home);
      l.vx = l.vx * 0.7 + (l.px - l.lastX) * 0.3;
      l.lastX = l.px;
      l.g.at.x = h.x + (l.px - h.x) * 0.28;
      l.g.at.y = h.y - l.home.h * 0.18 + Math.min(0, (l.py - h.y) * 0.22);
      l.g.at.r = Math.max(-14, Math.min(14, l.vx * 0.9));
      place(l.g);
      drawRope(l.rope, { x: l.g.at.x, y: l.g.at.y - (l.g.h * l.g.at.s) / 2 + 6 }, { x: l.px, y: l.py });
      hotAt(l.marks, l.px, l.py);
    };

    const down = (e: PointerEvent) => {
      if (e.button !== 0 || d) return;
      const card = (e.target as Element | null)?.closest<HTMLElement>('.hcard[data-card]');
      if (!card || !row.contains(card) || card.classList.contains('lift-open')) return;
      const code = card.dataset.card!;
      d = { id: e.pointerId, code, card, sx: e.clientX, sy: e.clientY, timer: 0, ate: false, live: null };
      d.timer = window.setTimeout(() => {
        if (!d || d.live) return;
        d.ate = true;
        eatClick();
        apiRef.current?.long(seatRef.current, d.code);
        end();
      }, LONG_MS);
      addEventListener('pointermove', move, true);
      addEventListener('pointerup', up, true);
      addEventListener('pointercancel', cancel, true);
    };
    const move = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id) return;
      if (!d.live) {
        const dx = e.clientX - d.sx,
          dy = e.clientY - d.sy;
        if (Math.hypot(dx, dy) < MOVE) return;
        clearTimeout(d.timer);
        // a phone: a sideways move scrolls the strip (the browser takes it), only a move up takes the card
        if ((isPhone() && !(dy < 0 && -dy > Math.abs(dx) * 0.8)) || !start(e)) {
          end();
          return;
        }
        d.ate = true;
      }
      e.preventDefault();
      const l = d.live!;
      const p = pointIn(l.f, e.clientX, e.clientY);
      l.px = p.x;
      l.py = p.y;
      if (!l.raf) l.raf = requestAnimationFrame(draw);
    };
    const up = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id) return;
      const l = d.live;
      if (!l) {
        end();
        return;
      }
      if (l.raf) cancelAnimationFrame(l.raf);
      const p = pointIn(l.f, e.clientX, e.clientY);
      // the target under the finger; else the one lit last (what the person saw glow when letting go)
      const over = l.marks.boxes.find((b) => inside(b.box, p.x, p.y, 6)) ?? (l.marks.hot !== null ? l.marks.boxes.find((b) => b.code === l.marks.hot) : null) ?? null;
      const card = d.card,
        code = d.code,
        a = apiRef.current;
      clearMarks(l.marks);
      dropRope(l.rope);
      eatClick();
      end();
      if (over && a) {
        const target = over.code || null;
        flyTo(l.g, over.box, () => {
          card.classList.remove('cp-src');
          a.play(seatRef.current, code, target);
        }, a.instant);
      } else {
        springBack(l.g, l.home, () => card.classList.remove('cp-src'), !!a?.instant);
        const middle = l.marks.boxes.some((b) => b.code === '');
        missHint(l.f, p.x, p.y, middle && l.marks.boxes.length === 1 ? 'Отпустите на середине стола' : 'Отпустите на светящейся цели');
      }
    };
    const cancel = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id) return;
      const l = d.live,
        card = d.card;
      end();
      if (!l) return;
      if (l.raf) cancelAnimationFrame(l.raf);
      clearMarks(l.marks);
      dropRope(l.rope);
      springBack(l.g, l.home, () => card.classList.remove('cp-src'), !!apiRef.current?.instant);
    };
    const noDrag = (e: Event) => e.preventDefault();
    const noMenu = (e: Event) => {
      if ((e.target as Element | null)?.closest('.hcard[data-card]')) e.preventDefault();
    };

    row.addEventListener('pointerdown', down);
    row.addEventListener('dragstart', noDrag);
    row.addEventListener('contextmenu', noMenu);
    return () => {
      row.removeEventListener('pointerdown', down);
      row.removeEventListener('dragstart', noDrag);
      row.removeEventListener('contextmenu', noMenu);
      const l = d?.live;
      if (l) {
        clearMarks(l.marks);
        dropRope(l.rope);
        l.g.el.remove();
        d!.card.classList.remove('cp-src');
      }
      end();
    };
  }, [rowRef, on, data]);
}
