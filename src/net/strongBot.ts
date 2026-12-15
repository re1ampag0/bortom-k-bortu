// «Сложность ботов: Обычный / Сильный» (window «Фичи онлайн 2», item 2). The strong bot is «Наперёд» of the window
// «Боты и баланс» (src/engine/ai/strongMove.ts). It thinks in a Web Worker (strongBot.worker.ts), so the table answers
// while it thinks, within a time limit of a whole turn: past the limit the rest of the turn is played by the base bot.
//
// strongStep is pure (no DOM): the worker runs it, and the tests and the measuring bench run it directly.
import { baseNext } from '../engine/ai/ahead';
import { botAnswer, newBotMemory } from '../engine/ai/bot';
import { strongMove } from '../engine/ai/strongMove';
import type { Action, GameState } from '../engine/state';
import type { GameData } from '../engine/types';

export type BotLevel = 'normal' | 'strong';

/** The thinking time of a whole turn of the strong bot, ms (the task: ~3 s a turn on a slow phone). */
export const STRONG_TURN_MS = 3000;
/** The thinking time of an answer in the other team's turn (a Reaction and the like), ms. */
export const STRONG_ANSWER_MS = 1500;
/**
 * A strong decision is begun only with this much time left: the bot prepares its candidates before the time-limited
 * search, and on a slow phone that alone takes up to ~1.2 s («Боты и баланс», boty--entry: max 1.16 s at CPU×4).
 */
export const STRONG_RESERVE_MS = 1200;
/** The longest search of one decision, ms: the turn's time goes to several decisions, not to the first. */
export const STRONG_SEARCH_MS = 800;

/**
 * One action of the strong bot for the side that must act now, with `leftMs` of thinking left in this turn (or for
 * this answer). With too little time left — the base bot's action, at once. Null when the game is over.
 */
export function strongStep(state: GameState, data: GameData, leftMs: number, seed: number): Action | null {
  if (state.winner) return null;
  if (leftMs >= STRONG_RESERVE_MS) {
    return strongMove(state, data, { msPerMove: Math.min(STRONG_SEARCH_MS, leftMs - STRONG_RESERVE_MS), seed });
  }
  if (state.pending) return botAnswer(state, data, newBotMemory(seed));
  return baseNext(state, data, new Set()) ?? { type: 'endTurn', side: state.active };
}

/** «?bots=strong» in the address: the strong bots for the games of this page (until the setup field is drawn). */
export function urlBotLevel(): BotLevel | null {
  if (typeof location === 'undefined') return null;
  const v = new URLSearchParams(location.search).get('bots');
  return v === 'strong' || v === 'normal' ? v : null;
}

export interface StrongAnswer {
  action: Action | null;
  /** The thinking time of this action, ms (measured where it ran). */
  ms: number;
}

/** Asks the worker (or, where there is no Worker — the tests, the server — thinks right here). */
export class StrongBotClient {
  private worker: Worker | null = null;
  private next = 1;
  private waiting = new Map<number, (a: StrongAnswer) => void>();

  constructor(private readonly data: GameData) {
    if (typeof Worker === 'undefined') return;
    try {
      this.worker = new Worker(new URL('./strongBot.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ id: number } & StrongAnswer>) => {
        const done = this.waiting.get(e.data.id);
        this.waiting.delete(e.data.id);
        done?.({ action: e.data.action, ms: e.data.ms });
      };
      this.worker.postMessage({ type: 'data', data });
    } catch {
      this.worker = null;
    }
  }

  ask(state: GameState, leftMs: number, seed: number): Promise<StrongAnswer> {
    if (!this.worker) {
      const t = performance.now();
      const action = strongStep(state, this.data, leftMs, seed);
      return Promise.resolve({ action, ms: performance.now() - t });
    }
    const id = this.next++;
    return new Promise((resolve) => {
      this.waiting.set(id, resolve);
      this.worker!.postMessage({ type: 'move', id, state, leftMs, seed });
    });
  }

  close(): void {
    this.worker?.terminate();
    this.worker = null;
    this.waiting.clear();
  }
}
