// «Шаги хода» and «Не забыли?»: the turn as the rules list it, over the top of the open sea, on the player's own
// turn with the hints on. The engine answers every question (turnSteps.ts); this only draws it. Playtests: tables
// forgot to open the sea card and to take the Powder of the Hold, and ended the turn with a Volley not given.
import {memo, useLayoutEffect, useRef, useState} from 'react';
import type {GameState} from '../../engine/state';
import type {GameData, Side} from '../../engine/types';
import {forgotten, turnSteps, type StepKey} from '../../engine/turnSteps';
import {loadComfort} from '../../net/comfort';
import './turn-steps.css';

const MARK: Record<string, string> = {done: 'сделано', open: 'впереди', skip: 'не нужно'};

/**
 * R-01 of the Reviewer (window «Фичи онлайн 2»): on a phone the strip is wider than the sea and scrolls by a finger
 * with no scrollbar — which edge still hides steps, for the fade of that edge (turn-steps.css, docs/ui/RULES.md §3).
 */
function useMoreEdges() {
  const ref = useRef<HTMLOListElement>(null);
  const [more, setMore] = useState<'' | 'left' | 'right' | 'both'>('');
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    const check = () => {
      const left = row.scrollLeft > 1;
      const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
      setMore(left && right ? 'both' : left ? 'left' : right ? 'right' : '');
    };
    check();
    row.addEventListener('scroll', check, {passive: true});
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    ro?.observe(row);
    return () => {
      row.removeEventListener('scroll', check);
      ro?.disconnect();
    };
  });
  return {ref, more};
}

export const TurnSteps = memo(function TurnSteps({s, data, side}: {s: GameState; data: GameData; side: Side}) {
  const [open, setOpen] = useState<StepKey | null>(null);
  const edges = useMoreEdges();
  const steps = turnSteps(s, data, side).filter((x) => x.status !== 'skip' && x.key !== 'end');
  const warn = forgotten(s, data, side, loadComfort()).find((x) => x.level === 'warn');
  const shown = steps.find((x) => x.key === open);
  if (steps.length === 0) return null;
  return (
    <div className="turn-steps" data-testid="turn-steps">
      <ol className="ts-row" aria-label="Шаги хода" ref={edges.ref} data-more={edges.more || undefined}>
        {steps.map((x) => (
          <li key={x.key}>
            <button
              type="button"
              className={`ts-chip ts-${x.status}${x.auto ? ' ts-auto' : ''}${open === x.key ? ' ts-on' : ''}`}
              data-step={x.key}
              aria-pressed={open === x.key}
              aria-label={`${x.title}: ${MARK[x.status]}. ${x.detail}`}
              onClick={() => setOpen(open === x.key ? null : x.key)}
            >
              <i aria-hidden />{x.title}
            </button>
          </li>
        ))}
      </ol>
      {shown ? (
        <p className="ts-line" data-testid="turn-step-detail"><b>{shown.title}:</b> {shown.detail}</p>
      ) : warn ? (
        <p className="ts-line ts-warn" data-testid="turn-forgot"><b>Не забыли?</b> {warn.text}</p>
      ) : null}
    </div>
  );
});
