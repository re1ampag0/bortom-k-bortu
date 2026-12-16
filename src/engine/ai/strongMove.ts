// Window «Боты и баланс» (docs/rules-2/smart-bots-2.md, «Сильный бот на сайте»): the entry point of the strong bot
// «Наперёд» for the site — one call, one action, with a time limit. For a Web Worker: no React, no Node API, no DOM.
//
//   const action = strongMove(state, data, { msPerMove: 1500 });   // the next action of the side that must act now
//
// The bot does not read hidden cards: every guess is made from what the deciding side sees (determinizeFor).
import { createRng } from '../rng';
import type { Action, GameState } from '../state';
import type { GameData } from '../types';
import { applyAction } from '../engine';
import { AHEAD_DEFAULT, answerCandidates, baseNext, choose, determinizeFor, pendingSide, prune, turnDecision, type AheadOptions } from './ahead';
import { botAnswer, newBotMemory, type BotOff } from './bot';

export interface StrongMoveOptions {
  /** Thinking time of this one action, ms (default 1500). Past it the bot takes the best of what it has tried. */
  msPerMove?: number;
  /** Rollouts per decision (48). Barely acts below ~128: every candidate gets 2 guesses a round at least. */
  budget?: number;
  /** Turns looked ahead (2). 1 — ~1,3× faster. */
  horizon?: number;
  /** Candidates tried per decision (16). 6 — ~1,4× faster; with horizon 1 — ~2× faster. */
  maxCandidates?: number;
  /** Seed of the bot's own guesses; the same state and seed give the same action when the time limit is not hit. */
  seed?: number;
  /** The base bot's switches, as in the simulator (the site plays with none). */
  off?: BotOff;
}

/**
 * The strong bot's next action for the side that must act in `state` (a pending answer or a step of its turn), or null
 * when the game is over. Each call is independent: the site calls it again after applying the action.
 */
export function strongMove(state: GameState, data: GameData, opts: StrongMoveOptions = {}): Action | null {
  if (state.winner) return null;
  const off = opts.off ?? new Set<string>();
  const o: AheadOptions = {
    ...AHEAD_DEFAULT,
    budget: opts.budget ?? AHEAD_DEFAULT.budget,
    horizon: opts.horizon ?? AHEAD_DEFAULT.horizon,
    maxCandidates: opts.maxCandidates ?? AHEAD_DEFAULT.maxCandidates,
    off: { ПИРАТЫ: off, КОМПАНИЯ: off },
  };
  // Not from state.rng: that is the hidden generator of the game (the critic).
  const seed = ((opts.seed ?? 1) * 7919) ^ (state.round << 8) ^ (state.active === "ПИРАТЫ" ? 1 : 2) ^ (state.teams.ПИРАТЫ.powder << 4) ^ (state.teams.КОМПАНИЯ.powder << 12);
  const rng = createRng(seed);
  const deadline = Date.now() + (opts.msPerMove ?? 1500);
  if (state.pending) {
    const mem = newBotMemory(seed);
    const side = pendingSide(state);
    const guess = determinizeFor(state, side, rng, data);
    const cands = prune(guess, data, answerCandidates(guess, data, mem), o.maxCandidates, rng);
    const pick = cands.length ? cands[choose(state, data, side, cands, o, rng, deadline)].action : null;
    return pick && allowed(state, data, pick) ? pick : botAnswer(state, data, mem);
  }
  const pick = turnDecision(state, data, o, rng, deadline)?.action;
  // Chosen on a guess: if the real game refuses it (should not happen), the base bot's step instead.
  if (pick && allowed(state, data, pick)) return pick;
  return baseNext(state, data, off) ?? { type: 'endTurn', side: state.active };
}

function allowed(state: GameState, data: GameData, a: Action): boolean {
  try {
    applyAction(structuredClone(state), a, data);
    return true;
  } catch {
    return false;
  }
}
