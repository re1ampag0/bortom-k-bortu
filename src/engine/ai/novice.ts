// Window «Боты и баланс»: the level «Новичок» of the site's ladder «Новичок / Обычный / Сильный» — the site's bot that
// slips. Each decision (a step of its turn or an answer) is the base bot's, but with the chance `slip` it is a random
// other move the rules allow (another target, another card, no Reaction, the turn ended early…). So a beginner has
// someone who plays the game correctly but not well. For a Web Worker or the main thread: no React, no Node API, no DOM.
//
//   const action = noviceMove(state, data, { slip: 0.5 });   // the next action of the side that must act now
//
// Like strongMove, the random moves come from a guess made from what the deciding side sees (determinizeFor).
import { applyAction } from '../engine';
import { createRng } from '../rng';
import type { Action, GameState } from '../state';
import { answerCandidates, baseNext, determinizeFor, pendingSide, turnCandidates } from './ahead';
import { botAnswer, newBotMemory, type BotOff } from './bot';
import type { GameData } from '../types';

export interface NoviceMoveOptions {
  /** The chance of a random move instead of the base bot's, 0…1 (default NOVICE_SLIP). */
  slip?: number;
  /** Seed of the bot's own chances; the same state and seed give the same action. */
  seed?: number;
  /** The base bot's switches, as in the simulator (the site plays with none). */
  off?: BotOff;
}

/** The slip of the site's «Новичок» (window «Боты и баланс», the ladder in docs/rules-2/smart-bots-2.md). */
export const NOVICE_SLIP = 0.5;

/**
 * The novice's next action for the side that must act in `state`, or null when the game is over. Each call is
 * independent: the site calls it again after applying the action.
 */
export function noviceMove(state: GameState, data: GameData, opts: NoviceMoveOptions = {}): Action | null {
  if (state.winner) return null;
  const off = opts.off ?? new Set<string>();
  const slip = opts.slip ?? NOVICE_SLIP;
  // Not from state.rng (the hidden generator of the game): the seed comes from what everyone sees, as in strongMove.
  const seed = ((opts.seed ?? 1) * 104729) ^ (state.round << 8) ^ (state.active === 'ПИРАТЫ' ? 1 : 2) ^
    (state.teams.ПИРАТЫ.powder << 4) ^ (state.teams.КОМПАНИЯ.powder << 12) ^ (visible(state) << 16);
  const rng = createRng(seed);
  const mem = newBotMemory(seed);
  if (state.pending) {
    const base = botAnswer(state, data, mem);
    if (rng.next() >= slip) return base;
    const guess = determinizeFor(state, pendingSide(state), rng, data);
    return randomOther(state, data, answerCandidates(guess, data, mem).map((c) => c.action), base, rng) ?? base;
  }
  const base = baseNext(state, data, off) ?? { type: 'endTurn', side: state.active };
  if (rng.next() >= slip) return base;
  const guess = determinizeFor(state, state.active, rng, data);
  return randomOther(state, data, turnCandidates(guess, data, off).map((c) => c.action), base, rng) ?? base;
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
