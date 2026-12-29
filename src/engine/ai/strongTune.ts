// Stream «Боты», 29.12 (docs/progress/boty-29-12.md): how the strong bot imagines the turns ahead. Its guesses are played
// on by quick bots; with the base bot's numbers they hardly sold a card and ended the turn with Powder unspent, so the
// strong bot did not see what a good turn of either side is worth.
import type { Side } from '../types';
import type { BotTune } from './bot';

/** «Характеры капитанов» of the strong bot: AheadOptions.taste. */
export const STRONG_TASTE = 0.03;

export const STRONG_TUNE: Readonly<Record<Side, Partial<BotTune>>> = {
  ПИРАТЫ: { sellFirst: 1.8, again: 1, reserve: 0 },
  КОМПАНИЯ: { sellFirst: 1.8, again: 1, reserve: 0 },
};
