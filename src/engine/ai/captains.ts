// Stream «Боты» (docs/tasks/boty.md, item 5): «Характеры капитанов» — each ship plays in its own manner: Jack dodges and
// tricks, Blackbeard burns and boards, Beckett saves Powder and strikes with the dear cards, Jones gathers Souls for
// the Kraken. Only the bot's tastes change (small additions to its estimates), not the rules, and the strength of the
// side stays within 3 points (docs/progress/boty-27-12.md). Off by default: on with the proba «kapitany» of the game
// or with the switch 'captains' of the simulations.
import { cardByCode, type Action, type GameState } from '../state';
import type { CardInstance, Fx, GameData } from '../types';

export const CAPTAINS_PROBA = 'kapitany';

/** In the guesses of the strong bot everyone plays plainly ('plain'): its captain's manner is captainLikes below. */
export const captainsOn = (s: GameState, off: ReadonlySet<string>): boolean =>
  !off.has('plain') && (off.has('captains') || !!s.proby?.includes(CAPTAINS_PROBA));

/** How much more (or less) the captain likes an operation of an Order or a Repair, in the bot's points. */
const TASTE: Record<string, Record<string, number>> = {
  // Jack: steals, looks, talks his way out.
  Ж: { steal_random: 1, rob: 1, parley: 1.2, compass: 0.5, sea_look: 0.5, to_plan: 0.5, dmg: -0.4 },
  // Blackbeard: fire, boarding, dread.
  М: { fire: 2.4, dmg: 0.4, voodoo: 0.8, extra_volley_free: 0.4, repair_self: -0.4 },
  // Beckett: money, orders, bribes; the dear cards — below.
  И: { powder: 0.6, draw: 0.2, ally_extra_plays: 0.8, no_react_team: 0.6, no_repair: 0.5 },
  // Jones: Crew and Souls.
  Г: { soul: 1.2, dice: 0.5, discard_enemy_each: 0.4 },
};

/** The captain's own addition to the worth of an Order or a Repair played for the ship `code`. */
export function captainTaste(code: string, card: CardInstance, powder: number): number {
  const taste = TASTE[code] ?? {};
  let v = 0;
  for (const op of card.fx.ops ?? []) {
    v += taste[op[0]] ?? 0;
    if (code === 'Г' && op[0] === 'dmg' && op[2] === 'crew') v += 0.3;
  }
  // Beckett does not waste his Powder on small things and pays for the big ones.
  if (code === 'И' && card.cost === 1 && powder < 5) v -= 0.8;
  if (code === 'И' && card.cost >= 2) v += 1.6;
  return v;
}

/** The same for the Charge of a Volley. */
export function captainCharge(code: string, fx: Fx, cost: number): number {
  if (code === 'М') return fx.fire ? 2.4 : fx.if_fire ? 0.5 : 0;
  if (code === 'Г') return fx.track === 'crew' ? 0.5 : 0;
  if (code === 'И') return cost >= 2 || fx.paid ? 1.6 : 0;
  if (code === 'Ж') return fx.track === 'sails' ? 0.5 : 0;
  return 0;
}

/**
 * Blackbeard in a rage: with his ship holed (two thirds of the Hull or less) he spends on a Charge of fire even what is
 * kept for a Reaction. Always doing so made the Pirates of «Опытный» 4 points stronger.
 */
export const captainBurns = (code: string, fx: Fx, hull: number, full: number): boolean => code === 'М' && !!fx.fire && hull * 3 <= full * 2;

/** Jack answers sooner than the others: the threshold of a Reaction is lower for his ship. */
export const captainNerve = (code: string): number => (code === 'Ж' ? 0.4 : code === 'М' ? 0.1 : 0);

/** What the captain keeps in hand rather than sells: Jack — Reactions, Blackbeard — fire, Beckett — the dear cards, Jones — the Crew. */
export function captainKeep(code: string, card: CardInstance): number {
  if (code === 'Ж' && card.type === 'РЕАКЦИЯ') return 0.6;
  if (code === 'М' && (card.fx.fire || card.fx.ops?.some((o) => o[0] === 'fire'))) return 0.6;
  if (code === 'И' && card.cost >= 2) return 0.6;
  if (code === 'Г' && (card.fx.track === 'crew' || card.fx.ops?.some((o) => o[2] === 'crew'))) return 0.6;
  return 0;
}

/**
 * Stream «Боты», 29.12: how much the captain likes an action, in the same points. The strong bot adds a small part of it to
 * the chance of winning the action promises (ahead.ts), so between two moves of almost equal worth the manner decides.
 */
export function captainLikes(s: GameState, data: GameData, a: Action): number {
  const powder = s.teams[s.active].powder;
  switch (a.type) {
    case 'playCard':
      return captainTaste(a.seat, cardByCode(data, a.card), powder);
    case 'volley': {
      const c = a.charge ? cardByCode(data, a.charge) : null;
      return c ? captainCharge(a.ship, c.fx, c.cost) : 0;
    }
    case 'playLegend':
      return a.seat === 'Г' || a.seat === 'М' ? 1 : 0;
    case 'react':
      return 2 * captainNerve(a.seat);
    case 'regroup':
      return a.side === 'ПИРАТЫ' && !s.ships.Ж?.sunk ? 1 : 0;
    case 'sell':
      return -captainKeep(a.seat, cardByCode(data, a.card));
    default:
      return 0;
  }
}
