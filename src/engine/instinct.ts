// «Чую, куда ударит» (docs/ideas/fishki-sayta-27-12.md, idea 3; proba «sayt»): in the enemy's turn the player guesses which
// ship their first Volley goes at, or that there will be none. Only open events are read (the Volley as it is declared,
// the ends of the turns), so a guess tells nothing that is hidden. Pure functions; nothing goes to the server.
import type { GameEvent, GameState } from './state';
import type { Side } from './types';

/** The code of a ship, or «обойдётся». */
export type Guess = string;
export const NO_VOLLEY: Guess = 'none';

export interface Instinct {
  /** The guess for the turn that goes or comes; null — none yet. */
  guess: Guess | null;
  /** The first Volley of this turn is fired: no more guesses till the next one. */
  closed: boolean;
  right: number;
  total: number;
  /** Guessed in a row now, and the most of this game. */
  streak: number;
  best: number;
  /** The last answer: shown for a moment. `n` counts the answers. */
  last: { n: number; ok: boolean; was: Guess } | null;
}

export const newInstinct = (): Instinct => ({ guess: null, closed: false, right: 0, total: 0, streak: 0, best: 0, last: null });

/** The ships of the team the enemy can aim at. With one ship left it is that ship or no Volley. */
export const guessOptions = (s: GameState, defender: Side): Guess[] => [
  ...Object.values(s.ships).filter((x) => x.side === defender && !x.sunk).sort((a, b) => a.pos - b.pos).map((x) => x.code),
  NO_VOLLEY,
];

export const makeGuess = (m: Instinct, guess: Guess): Instinct => (m.closed ? m : { ...m, guess: m.guess === guess ? null : guess });

function answer(m: Instinct, was: Guess): Instinct {
  if (m.guess === null) return { ...m, closed: true };
  const ok = m.guess === was;
  const streak = ok ? m.streak + 1 : 0;
  return { guess: m.guess, closed: true, right: m.right + (ok ? 1 : 0), total: m.total + 1, streak, best: Math.max(m.best, streak), last: { n: m.total + 1, ok, was } };
}

/** After the events of one action. `defender` — the team that guesses; its own Volleys and a shot in its own turn do not count. */
export function instinctAfter(m: Instinct, events: readonly GameEvent[], ships: GameState['ships'], defender: Side, active: Side): Instinct {
  let out = m;
  let turn = active;
  for (const e of events) {
    if (e.type === 'turnStarted') turn = e.side;
    if (e.type === 'volley' && !out.closed && turn !== defender && ships[e.ship].side !== defender && ships[e.target]?.side === defender) out = answer(out, e.target);
    else if (e.type === 'turnEnded' && e.side !== defender) {
      if (!out.closed) out = answer(out, NO_VOLLEY);
      out = { ...out, guess: null, closed: false };
    }
  }
  return out;
}

/** «Чутьё: 4 из 6, подряд до 3». Null — no guess was made. */
export const instinctLine = (m: Instinct): string | null => (m.total === 0 ? null : `Чутьё: ${m.right} из ${m.total}${m.best > 1 ? `, подряд до ${m.best}` : ''}`);
