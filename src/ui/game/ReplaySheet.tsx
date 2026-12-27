// «Повтор партии» — the minimal view (the logic is src/engine/replayer.ts): the finished game step by step, every card
// open. The ships' numbers, the Hold of each team, the lines of the turn up to this step; steps and turns back and
// forth, the key moments of the victory sheet as jumps. The design of the new table may show the frames on the table.
import { useEffect, useMemo, useState } from 'react';
import type { MatchRecord, MatchSetup } from '../../engine/match';
import { frameOfAction, frameTitle, moveTo, replayFrames, type Move } from '../../engine/replayer';
import { seaCardByCode, shipData, TRACK_NAME, type Action } from '../../engine/state';
import { teamReport } from '../../engine/teamPlay';
import type { GameData, Track } from '../../engine/types';
import { ForkSheet } from './sayt/Fork';
import './replay.css';

const TRACKS: Track[] = ['hull', 'sails', 'guns', 'crew'];

export function ReplaySheet({ data, record, onClose, fork = false, onFork }: {
  data: GameData;
  record: { setup: MatchSetup; actions: Action[] };
  onClose: () => void;
  /** «Играть отсюда» (proba «sayt»); without `onFork` it opens in a new tab. */
  fork?: boolean;
  onFork?: (record: MatchRecord) => void;
}) {
  const frames = useMemo(() => replayFrames(data, record.setup, record.actions), [data, record]);
  const moments = useMemo(() => teamReport(data, record.setup, record.actions).moments, [data, record]);
  const [at, setAt] = useState(0);
  const [forking, setForking] = useState(false);
  const go = (move: Move) => setAt((i) => moveTo(frames, i, move));

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (forking) return;
      if (e.key === 'ArrowRight') go(e.shiftKey ? 'nextTurn' : 'next');
      else if (e.key === 'ArrowLeft') go(e.shiftKey ? 'prevTurn' : 'prev');
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const f = frames[at];
  const s = f.state;
  // The lines of the turn up to this step: from the frame where the turn started.
  let start = at;
  while (start > 0 && !frames[start].turnStart) start--;
  const lines = frames.slice(start, at + 1).flatMap((x) => x.lines);

  return (
    <div className="replay" role="dialog" aria-label="Повтор партии" data-testid="replay">
      <header className="replay-head">
        <b data-testid="replay-title">{frameTitle(frames, at)}</b>
        <button type="button" className="replay-close" onClick={onClose}>
          Закрыть
        </button>
      </header>
      <div className="replay-ships">
        {Object.values(s.ships).map((x) => (
          <div key={x.code} className={`replay-ship${x.sunk ? ' sunk' : ''}${x.side === s.active ? ' active' : ''}`} data-testid={`replay-ship-${x.code}`}>
            <b>«{shipData(data, x.code).nick}»</b>
            <span>{x.sunk ? 'на дне' : TRACKS.map((t) => `${TRACK_NAME[t]} ${x.tracks[t]}`).join(' · ')}</span>
            {!x.sunk && x.fires > 0 && <span>Пожар × {x.fires}</span>}
          </div>
        ))}
        <div className="replay-hold">
          Трюм: Пираты {s.teams.ПИРАТЫ.powder} · Компания {s.teams.КОМПАНИЯ.powder}
          {s.sea?.current ? ` · Море: «${seaCardByCode(data, s.sea.current).name}»` : ''}
        </div>
      </div>
      <ol className="replay-log" data-testid="replay-log">
        {lines.map((l, i) => (
          <li key={i} className={`k-${l.kind}${i >= lines.length - f.lines.length ? ' now' : ''}`}>
            {l.text}
          </li>
        ))}
      </ol>
      <nav className="replay-nav">
        <button type="button" onClick={() => go('first')} disabled={at === 0}>
          В начало
        </button>
        <button type="button" onClick={() => go('prevTurn')} disabled={at === 0} data-testid="replay-prev-turn">
          ← Ход
        </button>
        <button type="button" onClick={() => go('prev')} disabled={at === 0}>
          ← Шаг
        </button>
        <button type="button" onClick={() => go('next')} disabled={at === frames.length - 1} data-testid="replay-next">
          Шаг →
        </button>
        <button type="button" onClick={() => go('nextTurn')} disabled={at === frames.length - 1} data-testid="replay-next-turn">
          Ход →
        </button>
        {fork && (
          <button type="button" className="replay-fork" onClick={() => setForking(true)} disabled={!!s.winner} data-testid="replay-fork">
            Играть отсюда
          </button>
        )}
      </nav>
      {moments.length > 0 && (
        <div className="replay-moments">
          {moments.map((m) => (
            <button key={`${m.kind}-${m.action}`} type="button" onClick={() => setAt(frameOfAction(m.action))} data-testid="replay-moment">
              {m.text}
            </button>
          ))}
        </div>
      )}
      {forking && <ForkSheet data={data} source={record} n={f.n} state={s} onFork={onFork} onClose={() => setForking(false)} />}
    </div>
  );
}
