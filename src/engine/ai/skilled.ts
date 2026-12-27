// Stream «Боты»: the level «Опытный» — the base bot that decides anew after every step of its turn (baseNext) instead of
// planning the whole turn at its start (botTurn), and whose two ships play as a pair: a card goes to the ship that makes
// more of it (teamwork.ts). As quick as «Обычный» (a few ms a step), no search. No React, no Node API, no DOM.
import { createRng } from '../rng';
import type { Action, GameState } from '../state';
import type { GameData } from '../types';
import { baseNext, determinizeFor } from './ahead';
import type { BotOff } from './bot';
import { bestPass, passAction } from './teamwork';

export interface SkilledOptions {
  /** Seed of the bot's own guesses; the same state and seed give the same action. */
  seed?: number;
  off?: BotOff;
  /** Passes cards to the ally (on by default). */
  team?: boolean;
}

/** The next action of the side on turn (no pending decision). It never reads the enemy's hidden cards: it plays on a guess. */
export function skilledNext(state: GameState, data: GameData, opts: SkilledOptions = {}): Action {
  const end: Action = { type: 'endTurn', side: state.active };
  if (state.winner) return end;
  const off = opts.off ?? new Set<string>();
  // Not from state.rng (the hidden generator of the game), as in strongMove: from what everyone sees.
  const seed = ((opts.seed ?? 1) * 7919) ^ (state.round << 8) ^ (state.active === 'ПИРАТЫ' ? 1 : 2) ^ (state.teams.ПИРАТЫ.powder << 4) ^ (state.teams.КОМПАНИЯ.powder << 12);
  const guess = determinizeFor(state, state.active, createRng(seed), data);
  const pass = opts.team === false ? null : bestPass(guess, data, state.active, { off });
  if (pass) return passAction(pass);
  return baseNext(guess, data, off) ?? end;
}
