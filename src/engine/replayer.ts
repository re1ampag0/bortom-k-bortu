// «Повтор партии» (docs/ideas/online-features.md, ideas 11 and 12): a finished game step by step — every action with
// the state after it and its lines of the log, forward and back, by turns and by the key moments. Built from the record
// (setup + actions) after the end of the game, when every card is open, as «Скачать партию» gives it; nothing is hidden
// here, so it must not be shown before the end of a network game.
import { withWhy } from './ai/why';
import { decider } from './hints';
import { describe, rewind, type LogLine } from './log';
import { applyAction, createGame } from './engine';
import type { MatchSetup } from './match';
import type { Action, GameState } from './state';
import type { GameData, Side } from './types';

export interface Frame {
  /** Actions applied: 0 — the game as created. */
  n: number;
  round: number;
  active: Side;
  state: GameState;
  /** The action that led here (null for the start). */
  action: Action | null;
  /** The lines of the log this step added. */
  lines: LogLine[];
  /** A turn of a team started in this step. */
  turnStart: boolean;
}

/** Every step of the game: frames[0] is the start, frames[i] the state after the action i − 1. */
export function replayFrames(data: GameData, setup: MatchSetup, actions: readonly Action[]): Frame[] {
  const created = createGame(data, setup.game);
  let state = created.state;
  const frames: Frame[] = [
    {
      n: 0,
      round: state.round,
      active: state.active,
      state,
      action: null,
      lines: describe(data, rewind(created.state, created.events), null, created.events, -1),
      turnStart: true,
    },
  ];
  actions.forEach((action, i) => {
    const r = applyAction(state, action, data);
    // The reasons of the bots' moves, as in the log of the game (src/engine/ai/why.ts).
    const side = decider(state)?.side;
    const byBot = action.type !== 'concede' && !!side && setup.players[side] === 'bot';
    frames.push({
      n: i + 1,
      round: r.state.round,
      active: r.state.active,
      state: r.state,
      action,
      lines: describe(data, state, action, byBot ? withWhy(data, state, action, r.events) : r.events, i),
      turnStart: r.events.some((e) => e.type === 'turnStarted'),
    });
    state = r.state;
  });
  return frames;
}

export type Move = 'next' | 'prev' | 'nextTurn' | 'prevTurn' | 'first' | 'last';

/** The frame to go to from `at`. A turn is entered at the frame where it started. */
export function moveTo(frames: readonly Frame[], at: number, move: Move): number {
  const last = frames.length - 1;
  const i = Math.max(0, Math.min(at, last));
  switch (move) {
    case 'first':
      return 0;
    case 'last':
      return last;
    case 'next':
      return Math.min(i + 1, last);
    case 'prev':
      return Math.max(i - 1, 0);
    case 'nextTurn': {
      for (let k = i + 1; k <= last; k++) if (frames[k].turnStart) return k;
      return last;
    }
    case 'prevTurn': {
      // From inside a turn — to its start; from its start — to the start of the turn before.
      let start = i;
      while (start > 0 && !frames[start].turnStart) start--;
      if (start < i) return start;
      for (let k = i - 1; k >= 0; k--) if (frames[k].turnStart) return k;
      return 0;
    }
  }
}

/** The frame after an action of the record (moments of teamPlay.ts name actions): the moment as it happened. */
export const frameOfAction = (action: number): number => action + 1;

/** «Раунд 3 · ход Компании · шаг 41 из 120». */
export function frameTitle(frames: readonly Frame[], at: number): string {
  const f = frames[at];
  const side = f.active === 'ПИРАТЫ' ? 'Пиратов' : 'Компании';
  return `Раунд ${f.round} · ход ${side} · шаг ${f.n} из ${frames.length - 1}`;
}
