// «Сложность ботов: Обычный / Сильный» (window «Фичи онлайн 2», item 2). The strong bot is «Наперёд» of the window
// «Боты и баланс» (src/engine/ai/strongMove.ts). It thinks in a Web Worker (strongBot.worker.ts), so the table answers
// while it thinks, within a time limit of a whole turn: past the limit the rest of the turn is played by the base bot.
//
// strongStep is pure (no DOM): the worker runs it, and the tests and the measuring bench run it directly.
import { baseNext } from '../engine/ai/ahead';
import { botAnswer, newBotMemory } from '../engine/ai/bot';
import { cleanBotLevel, type BotLevel } from '../engine/ai/levels';
import { strongMove } from '../engine/ai/strongMove';
import type { Action, GameState } from '../engine/state';
import type { GameData } from '../engine/types';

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

/** strongStep that always answers: an error in the search gives the base bot's action, so the game never waits for nothing. */
export function safeStrongStep(state: GameState, data: GameData, leftMs: number, seed: number): Action | null {
  try {
    return strongStep(state, data, leftMs, seed);
  } catch {
    return strongStep(state, data, 0, seed);
  }
}

/** «?bots=novice|normal|skilled|strong» in the address: the level of the bots for the games of this page without their own. */
export function urlBotLevel(): BotLevel | null {
  if (typeof location === 'undefined') return null;
  return cleanBotLevel(new URLSearchParams(location.search).get('bots'));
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
  /** The questions the worker has not answered yet: `here` answers without it. */
  private waiting = new Map<number, { done: (a: StrongAnswer) => void; here: () => StrongAnswer }>();

  constructor(private readonly data: GameData) {
    if (typeof Worker === 'undefined') return;
    try {
      this.worker = new Worker(new URL('./strongBot.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ id: number } & StrongAnswer>) => {
        const question = this.waiting.get(e.data.id);
        this.waiting.delete(e.data.id);
        question?.done({ action: e.data.action, ms: e.data.ms });
      };
      // The worker did not load (the network is gone, an old browser) or broke: it will never answer. Without this the
      // table would show «Бот думает…» for ever.
      this.worker.onerror = () => this.drop();
      this.worker.onmessageerror = () => this.drop();
      this.worker.postMessage({ type: 'data', data });
    } catch {
      this.worker = null;
    }
  }

  ask(state: GameState, leftMs: number, seed: number): Promise<StrongAnswer> {
    const here = (): StrongAnswer => {
      const t = performance.now();
      const action = safeStrongStep(state, this.data, leftMs, seed);
      return { action, ms: performance.now() - t };
    };
    if (!this.worker) return Promise.resolve(here());
    const id = this.next++;
    return new Promise((resolve) => {
      this.waiting.set(id, { done: resolve, here });
      this.worker!.postMessage({ type: 'move', id, state, leftMs, seed });
    });
  }

  /** Goes on without the worker: the open questions are answered here, the next ones too. */
  private drop(): void {
    this.worker?.terminate();
    this.worker = null;
    const open = [...this.waiting.values()];
    this.waiting.clear();
    for (const q of open) q.done(q.here());
  }

  close(): void {
    this.worker?.terminate();
    this.worker = null;
    this.waiting.clear();
  }
}
