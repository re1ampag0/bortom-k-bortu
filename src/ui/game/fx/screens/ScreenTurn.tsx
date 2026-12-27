// Window «Анимации», wave 3, reserve: the transitions between the screens. The app changes its screen at once (App.tsx,
// the window «Интеграция»); this layer plays over the new screen so that the change reads as a page of the ship's log
// turned over («page») or a sea chart unrolled from its middle («scroll», going into a game). Only transform and opacity,
// never takes a press (pointer-events: none), nothing with «Меньше движения» or prefers-reduced-motion, nothing on the
// first screen. Use: `<ScreenTurn turnKey={screen.k} kind={screen.k === 'game' ? 'scroll' : 'page'} />` next to the screen.
import { useEffect, useRef, useState } from 'react';
import './screenTurn.css';

export type TurnKind = 'page' | 'scroll';

/** How long a transition lasts (ms): the layer is gone after it. */
export const TURN_MS: Record<TurnKind, number> = { page: 620, scroll: 760 };

function still(): boolean {
  if (typeof document === 'undefined') return true;
  return document.documentElement.dataset.v3Motion === 'less' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function ScreenTurn({ turnKey, kind = 'page' }: { turnKey: string; kind?: TurnKind }) {
  const first = useRef(turnKey);
  const [run, setRun] = useState<{ n: number; kind: TurnKind } | null>(null);
  useEffect(() => {
    if (turnKey === first.current) return;
    first.current = turnKey;
    if (still()) return;
    setRun((r) => ({ n: (r?.n ?? 0) + 1, kind }));
  }, [turnKey, kind]);
  useEffect(() => {
    if (!run) return;
    const t = setTimeout(() => setRun(null), TURN_MS[run.kind] + 40);
    return () => clearTimeout(t);
  }, [run]);
  if (!run) return null;
  return run.kind === 'page' ? (
    <div className="sturn sturn-page" key={run.n} aria-hidden data-testid="screen-turn">
      <div className="sturn-leaf">
        <div className="sturn-face" />
        <div className="sturn-shade" />
      </div>
      <div className="sturn-cast" />
    </div>
  ) : (
    <div className="sturn sturn-scroll" key={run.n} aria-hidden data-testid="screen-turn">
      <div className="sturn-sheet l" />
      <div className="sturn-sheet r" />
      <div className="sturn-roll l" />
      <div className="sturn-roll r" />
    </div>
  );
}
