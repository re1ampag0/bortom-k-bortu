// «Чую, куда ударит» (proba «sayt», src/engine/instinct.ts): a strip over the sea while the enemy's turn comes and goes —
// which ship their first Volley goes at. It never holds the game up. The state is a small store beside the table: a guess
// draws only the strip, not the table (docs/ui/RULES.md, 7).
import { useEffect, useState, useSyncExternalStore } from 'react';
import { guessOptions, instinctAfter, makeGuess, newInstinct, NO_VOLLEY, type Guess, type Instinct } from '../../../engine/instinct';
import { shipData, type GameState } from '../../../engine/state';
import type { GameData, Side } from '../../../engine/types';
import type { Recent } from '../../../net/local';
import './sayt.css';

interface Source {
  recent: readonly Recent[];
  state: GameState;
  subscribe: (cb: () => void) => () => void;
}

export interface InstinctStore {
  get: () => Instinct;
  subscribe: (cb: () => void) => () => void;
  guess: (g: Guess) => void;
  /** The number of the last answer told: the strip leaves the table while a Reaction is chosen, the answer waits for it. */
  told: { current: number };
}

const other = (side: Side): Side => (side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ');

/**
 * The guesses of this device. `side` — the player's team; null — nobody plays here (a match of the bots): the room guesses
 * for the team that is fired at. Off — no store at all, so a table without the proba does nothing.
 */
export function useInstinct(game: Source, on: boolean, side: Side | null): InstinctStore | null {
  const [store, setStore] = useState<InstinctStore | null>(null);
  useEffect(() => {
    if (!on) return setStore(null);
    let now = newInstinct();
    let last = game.recent.at(-1)?.n ?? -1;
    let active = game.state.active;
    const fns = new Set<() => void>();
    const set = (next: Instinct) => {
      if (next === now) return;
      now = next;
      fns.forEach((f) => f());
    };
    const off = game.subscribe(() => {
      let next = now;
      for (const r of game.recent) {
        if (r.n <= last) continue;
        last = r.n;
        next = instinctAfter(next, r.events, game.state.ships, side ?? other(active), active);
        for (const e of r.events) if (e.type === 'turnStarted') active = e.side;
      }
      set(next);
    });
    setStore({
      get: () => now,
      subscribe: (f) => {
        fns.add(f);
        return () => fns.delete(f);
      },
      guess: (g) => set(makeGuess(now, g)),
      told: { current: 0 },
    });
    return off;
  }, [game, on, side]);
  return store;
}

/** The answer stays this long. */
const HOLD = 4500;

export function InstinctStrip({ store, s, data, defender, open, busy }: { store: InstinctStore; s: GameState; data: GameData; defender: Side; open: boolean; busy: boolean }) {
  const m = useSyncExternalStore(store.subscribe, store.get);
  // The answer waits for the show of the Volley: it must not tell the shot before the smoke.
  const [told, setTold] = useState<Instinct['last']>(null);
  useEffect(() => {
    if (!m.last || m.last.n === store.told.current || busy) return;
    store.told.current = m.last.n;
    setTold(m.last);
  }, [m.last, busy, store]);
  useEffect(() => {
    if (!told) return;
    const t = setTimeout(() => setTold(null), HOLD);
    return () => clearTimeout(t);
  }, [told]);
  if (told) {
    const what = told.was === NO_VOLLEY ? 'обошлось без Залпа' : `первый Залп по «${shipData(data, told.was).nickDative}»`;
    return (
      <div className="turn-steps instinct" data-testid="instinct">
        <p className={`ts-line ${told.ok ? 'in-ok' : 'ts-warn'}`} data-testid="instinct-answer" role="status">
          <b>{told.ok ? 'Чуяли верно' : 'Не угадали'}:</b> {what}.{m.streak > 1 && told.ok ? ` Подряд: ${m.streak}.` : ` Верно ${m.right} из ${m.total}.`}
        </p>
      </div>
    );
  }
  if (!open || m.closed) return null;
  return (
    <div className="turn-steps instinct" data-testid="instinct">
      <p className="ts-line in-ask">{m.guess ? 'Посмотрим…' : 'Чуете, куда ударят первым?'}</p>
      <ol className="ts-row" aria-label="Куда ударят первым">
        {guessOptions(s, defender).map((g) => (
          <li key={g}>
            <button type="button" className={`ts-chip${m.guess === g ? ' ts-on' : ''}`} aria-pressed={m.guess === g} data-testid={`instinct-${g}`} onClick={() => store.guess(g)}>
              {g === NO_VOLLEY ? 'Обойдётся' : `«${shipData(data, g).nick}»`}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
