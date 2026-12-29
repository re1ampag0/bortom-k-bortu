// Window «Боты и баланс» (docs/rules-2/smart-bots-2.md, «Сильный бот на сайте»): the entry point of the strong bot
// «Наперёд» for the site — one call, one action, with a time limit. For a Web Worker: no React, no Node API, no DOM.
//
//   const action = strongMove(state, data, { msPerMove: 1500 });   // the next action of the side that must act now
//
// The bot does not read hidden cards: every guess is made from what the deciding side sees (determinizeFor).
import { createRng } from '../rng';
import type { Action, GameState } from '../state';
import type { GameData, Side } from '../types';
import { applyAction } from '../engine';
import { AHEAD_DEFAULT, answerCandidates, baseNext, choose, determinizeFor, pendingSide, prune, turnDecision, type AheadOptions } from './ahead';
import { botAnswer, newBotMemory, type BotOff } from './bot';
import { captainsOn } from './captains';
import { STRONG_TASTE, STRONG_TUNE } from './strongTune';

export interface StrongMoveOptions {
  /** Thinking time of this one action, ms, with everything in it (default 1500). Past it — the best of what is tried. */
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
  const deadline = Date.now() + (opts.msPerMove ?? 1500);
  const off = strongOffs(opts.off);
  const o: AheadOptions = {
    ...AHEAD_DEFAULT,
    more: true,
    taste: captainsOn(state, opts.off ?? new Set()) ? STRONG_TASTE : 0,
    budget: opts.budget ?? AHEAD_DEFAULT.budget,
    horizon: opts.horizon ?? AHEAD_DEFAULT.horizon,
    maxCandidates: opts.maxCandidates ?? AHEAD_DEFAULT.maxCandidates,
    off,
  };
  const seed = guessSeed(state, opts.seed);
  const rng = createRng(seed);
  if (state.pending) {
    const side = pendingSide(state);
    const mem = newBotMemory(seed, off[side]);
    const guess = determinizeFor(state, side, rng, data);
    const cands = prune(guess, data, answerCandidates(guess, data, mem), o.maxCandidates, rng);
    const pick = cands.length ? cands[choose(state, data, side, cands, o, rng, deadline)].action : null;
    return pick && allowed(state, data, pick) ? pick : botAnswer(state, data, mem);
  }
  const pick = turnDecision(state, data, o, rng, deadline)?.action;
  // Chosen on a guess: if the real game refuses it (should not happen), the base bot's step instead.
  if (pick && allowed(state, data, pick)) return pick;
  return quickMove(state, data, opts);
}

/**
 * The strong bot without the search, at once: when its time is out it goes on with the quick bot it imagines the turns
 * ahead with. It decides on a guess of the hidden cards, as the search does.
 */
export function quickMove(state: GameState, data: GameData, opts: Pick<StrongMoveOptions, 'seed' | 'off'> = {}): Action {
  const off = strongOffs(opts.off);
  const seed = guessSeed(state, opts.seed);
  if (state.pending) return botAnswer(state, data, newBotMemory(seed, off[pendingSide(state)]));
  const pick = baseNext(determinizeFor(state, state.active, createRng(seed), data), data, off[state.active]);
  return pick && allowed(state, data, pick) ? pick : { type: 'endTurn', side: state.active };
}

/** Each side of the guesses plays with its own numbers (strongTune.ts). */
function strongOffs(off: BotOff = new Set()): Record<Side, BotOff> {
  const own = (side: Side): BotOff => Object.assign(new Set([...off, 'plain']), { tune: STRONG_TUNE[side] });
  return { ПИРАТЫ: own('ПИРАТЫ'), КОМПАНИЯ: own('КОМПАНИЯ') };
}

/** Not from state.rng: that is the hidden generator of the game (the critic). */
function guessSeed(state: GameState, seed = 1): number {
  return (seed * 7919) ^ (state.round << 8) ^ (state.active === 'ПИРАТЫ' ? 1 : 2) ^ (state.teams.ПИРАТЫ.powder << 4) ^ (state.teams.КОМПАНИЯ.powder << 12);
}

function allowed(state: GameState, data: GameData, a: Action): boolean {
  try {
    applyAction(state, a, data);
    return true;
  } catch {
    return false;
  }
}
