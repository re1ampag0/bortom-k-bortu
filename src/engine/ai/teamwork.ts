// Stream «Боты»: the bots as allies (docs/tasks/boty.md, item 2). The base bot (bot.ts) never passes a card to its ally,
// and it stays so: the balance stands on it. Here are the estimates of a team player, made of the same numbers: which
// card is worth more in the ally's hand. Used by «Опытный» (skilled.ts) and by the bot next to a person (allyBot.ts).
import { aliveShips, type Action, type GameState, type ShipState } from '../state';
import { createRng } from '../rng';
import type { GameData, Side } from '../types';
import { TurnBot, type BotOff } from './bot';

/** The team must gain at least this much (in the bot's points; ~1 point is 1 Hull) for a card to change hands. */
export const PASS_GAIN = 0.9;

/** What a card is worth to this ship this turn: an Order or a Repair as the base bot counts it, a Charge by its own worth. */
function worth(bot: TurnBot, ship: ShipState, code: string): number {
  const c = bot.card(code);
  if (c.type === 'ЗАРЯД') {
    const fires = ship.tracks.guns > 0 && !ship.submerged && !ship.parley && !bot.volleyed(ship) && bot.enemies().length > 0;
    return fires ? Math.max(0, c.v - c.cost * bot.pv()) : 0;
  }
  if (c.type !== 'ПРИКАЗ' && c.type !== 'РЕМОНТ') return 0;
  return Math.max(0, bot.cardScore(ship, c, 'main')[0] - c.cost * bot.pv() - c.soul * 0.9);
}

/**
 * What a ship makes of its hand this turn: its best cards within its card plays (one Charge at most: one Volley). `plays` may be those of
 * a later turn (the ally has ended this one).
 */
function handWorth(bot: TurnBot, ship: ShipState, hand: readonly string[], plays: number, powder: number): number {
  const all = hand
    .filter((code) => bot.card(code).cost <= powder)
    .map((code) => ({ v: worth(bot, ship, code), charge: bot.card(code).type === 'ЗАРЯД' }))
    .sort((a, b) => b.v - a.v);
  let sum = 0;
  let left = plays;
  let charge = false;
  for (const x of all) {
    if (left <= 0) break;
    if (x.v < 0.6 || (x.charge && charge)) continue;
    charge ||= x.charge;
    left--;
    sum += x.v;
  }
  return sum;
}

export interface PassPick {
  seat: string;
  to: string;
  card: string;
  /** What the team gains, in the bot's points. */
  gain: number;
}

/**
 * The best card to pass to the ally now, or null: the two hands together must do more with it than without. The state must
 * be the side's own knowledge (the enemy hands are not read here anyway). `seat` — only from this ship (a bot beside a
 * person passes its own card); `next` — count the card plays of the next turn (the ally has already played this one).
 */
export function bestPass(state: GameState, data: GameData, side: Side, opts: { off?: BotOff; seat?: string; next?: boolean; min?: number } = {}): PassPick | null {
  if (state.redesign?.allyCards || state.redesign?.crewMove || aliveShips(state, side).length < 2) return null;
  const bot = new TurnBot(state, data, side, createRng(1), opts.off);
  const al = bot.alive(side);
  const plays = (x: ShipState) => (opts.next ? x.tracks.crew : bot.playsLeft(x));
  const powder = bot.powder(side) + (opts.next ? data.econ.income : 0) - (opts.next ? 0 : bot.reserve());
  let best: PassPick | null = null;
  for (const a of al) {
    if ((opts.seat && a.code !== opts.seat) || state.turn.passed.includes(a.code)) continue;
    const b = al.find((x) => x.code !== a.code)!;
    const own = handWorth(bot, a, [...a.hand, ...a.plans], plays(a), powder);
    const his = handWorth(bot, b, [...b.hand, ...b.plans], plays(b), powder);
    for (const card of new Set(a.hand)) {
      const c = bot.card(card);
      // A Reaction is worth most where it lies: its «только на себя» and the Plans of «Жемчужина» are the holder's.
      if (c.type === 'РЕАКЦИЯ') continue;
      const rest = [...a.hand];
      rest.splice(rest.indexOf(card), 1);
      const gain = handWorth(bot, a, [...rest, ...a.plans], plays(a), powder) - own + handWorth(bot, b, [...b.hand, ...b.plans, card], plays(b), powder) - his;
      if (gain >= (opts.min ?? PASS_GAIN) && (!best || gain > best.gain + 1e-9)) best = { seat: a.code, to: b.code, card, gain };
    }
  }
  return best;
}

export const passAction = (p: PassPick): Action => ({ type: 'pass', seat: p.seat, card: p.card });
