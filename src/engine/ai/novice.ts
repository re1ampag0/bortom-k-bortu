// Window «Боты и баланс»: the level «Новичок» of the site's ladder «Новичок / Обычный / Сильный» — the site's bot that
// slips. Each decision (a step of its turn or an answer) is the site's bot's, but with the chance `slip` it is a random
// other move the rules allow (another target, another card, no Reaction, the turn ended early…). So a beginner has
// someone who plays the game correctly but not well. For a Web Worker or the main thread: no React, no Node API, no DOM.
//
// On the site (src/net/local.ts botStep): take the base bot's action as now (botTurn's next value or botAnswer), then
//   const action = noviceSlip(state, data, baseAction, { slip: NOVICE_SLIP, seed });
// and apply that; feed the state back to botTurn as now — the base bot goes on from where the slip left it.
// Not baseNext step by step: a fresh base turn at every step plays ~13 points stronger than the site's bot (the slip
// would then hide a stronger bot, not make a weaker one).
//
// Like strongMove, the random moves come from a guess made from what the deciding side sees (determinizeFor).
import { applyAction } from '../engine';
import { createRng } from '../rng';
import type { Action, GameState } from '../state';
import { answerCandidates, determinizeFor, pendingSide, turnCandidates } from './ahead';
import { newBotMemory, type BotOff } from './bot';
import type { GameData } from '../types';

export interface NoviceOptions {
  /** The chance of a random move instead of the base bot's, 0…1 (default NOVICE_SLIP). */
  slip?: number;
  /** Seed of the bot's own chances; the same state and seed give the same action. */
  seed?: number;
  /** The base bot's switches, as in the simulator (the site plays with none). */
  off?: BotOff;
}

/** The slip of the site's «Новичок»: the site's bot beats it ~74 % (main game, 1000 × 2 sides; docs/rules-2/smart-bots-2.md, «Лестница»). */
export const NOVICE_SLIP = 0.3;

/**
 * The novice's action instead of the site's bot's `base` in `state`: `base` itself, or with the chance `slip` a random
 * other move the real game allows (if there is one). Answers to a pending decision and steps of the turn alike.
 */
export function noviceSlip(state: GameState, data: GameData, base: Action, opts: NoviceOptions = {}): Action {
  if (state.winner) return base;
  const slip = opts.slip ?? NOVICE_SLIP;
  // Not from state.rng (the hidden generator of the game): the seed comes from what everyone sees, as in strongMove.
  const seed = ((opts.seed ?? 1) * 104729) ^ (state.round << 8) ^ (state.active === 'ПИРАТЫ' ? 1 : 2) ^
    (state.teams.ПИРАТЫ.powder << 4) ^ (state.teams.КОМПАНИЯ.powder << 12) ^ (visible(state) << 16);
  const rng = createRng(seed);
  if (rng.next() >= slip) return base;
  if (state.pending) {
    const guess = determinizeFor(state, pendingSide(state), rng, data);
    return randomOther(state, data, answerCandidates(guess, data, newBotMemory(seed)).map((c) => c.action), base, rng) ?? base;
  }
  const guess = determinizeFor(state, state.active, rng, data);
  return randomOther(state, data, turnCandidates(guess, data, opts.off ?? new Set()).map((c) => c.action), base, rng) ?? base;
}

/** A random move of `moves` other than `base` that the real game allows; null if there is none. */
function randomOther(state: GameState, data: GameData, moves: Action[], base: Action, rng: { next(): number }): Action | null {
  const key = JSON.stringify(base);
  const left = moves.filter((a) => JSON.stringify(a) !== key);
  while (left.length) {
    const [a] = left.splice(Math.floor(rng.next() * left.length), 1);
    if (allowed(state, data, a)) return a;
  }
  return null;
}

/** A number from what both sides see (hulls, hand sizes, this turn's Volleys), so the chances move within a turn. */
function visible(s: GameState): number {
  let n = Object.keys(s.turn.volleys).length;
  for (const x of Object.values(s.ships)) n = (n * 31 + x.tracks.hull * 7 + x.hand.length) | 0;
  return n & 0x7fff;
}

function allowed(state: GameState, data: GameData, a: Action): boolean {
  try {
    applyAction(structuredClone(state), a, data);
    return true;
  } catch {
    return false;
  }
}
