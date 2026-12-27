// Stream «Боты» (docs/tasks/boty.md, item 2): the bot next to a person as a good ally — the proba «soyuznik» of a network
// game. At the start of the team's turn, before the person moves, it says where it will fire («Бью сюда») and passes a
// card the person will make more of; it answers the person's signals («Бью сюда» — it fires there too, «Нужен Порох» — it
// sells a card); its Volley, given after the person's «Ход окончен», goes to the person's target unless it can sink
// another ship. The rest of its turn is shipBot.ts. Everything it says is said aloud (RULES.md 5.1), so it says only what may be
// heard: a target, «согласен», «давай иначе» — never a card or a Reaction. No React, no Node API, no DOM.
import { applyAction } from '../engine';
import { createRng } from '../rng';
import { RuleError, aliveShips, seatShip, type Action, type GameState } from '../state';
import type { GameData } from '../types';
import { determinizeFor } from './ahead';
import { TurnBot, maxBy, minBy } from './bot';
import { bestPass, passAction } from './teamwork';

export const ALLY_PROBA = 'soyuznik';
export const allyOn = (s: GameState): boolean => !!s.proby?.includes(ALLY_PROBA);

/** The gain of a passed card when the ally's hand is closed: they may hold something better already. */
const BLIND_GAIN = 1.8;

/** What the bot says: a phrase of src/net/signals.ts. */
export interface AllySay {
  kind: 'target' | 'yes' | 'no';
  target: string | null;
}

/** What the ally's signal asks for. */
export interface AllyAsk {
  kind: string;
  target: string | null;
}

/** The damage a plain Volley of the ship would declare on the target now, or null when it may not fire there. */
function tryVolley(s: GameState, data: GameData, ship: string, target: string): number | null {
  try {
    const e = applyAction(structuredClone(s), { type: 'volley', ship, target }, data).events.find((x) => x.type === 'volley');
    return e?.type === 'volley' ? e.damage : null;
  } catch (e) {
    if (e instanceof RuleError) return null;
    throw e;
  }
}

/** The bot's own knowledge: a guess in place of the enemy's hidden cards, made from what the team sees. */
const guessOf = (s: GameState, data: GameData, seat: string): GameState =>
  determinizeFor(s, s.ships[seat].side, createRng((s.round << 8) ^ (s.teams[s.active].powder << 4) ^ seat.charCodeAt(0)), data);

/** The enemy ship the two Volleys of the team do most to: the target the bot proposes, or null when it cannot fire. */
export function jointTarget(state: GameState, data: GameData, seat: string): string | null {
  const side = state.ships[seat].side;
  const bot = new TurnBot(state, data, side, createRng(1));
  const ally = aliveShips(state, side).find((x) => x.code !== seat);
  const worth = (target: string) => {
    const mine = tryVolley(state, data, seat, target);
    if (mine === null) return -1;
    const his = ally ? tryVolley(state, data, ally.code, target) : null;
    return bot.dmgValue(state.ships[target], 'hull', mine + (his === null ? 0 : his + data.rules.jointBonus), state.ships[seat]);
  };
  const best = maxBy(bot.enemies().map((e) => ({ code: e.code, v: worth(e.code) })), (x) => x.v);
  return best && best.v > 0 ? best.code : null;
}

/** The ship the person has fired at this turn (still afloat), or null. */
export function allyFired(state: GameState, seat: string): string | null {
  const t = state.turn;
  return t.firstShooter && t.firstShooter !== seat && t.firstTarget && !state.ships[t.firstTarget].sunk ? t.firstTarget : null;
}

/**
 * The start of the team's turn, before the person moves: the target said aloud and the card to pass (either may be
 * absent). A person who has fired already: their target is said. `seesAlly` — the allies see each other's hands (the
 * room's setting); without it the ally's cards are not read and only a clear gain moves a card.
 */
export function allyOpening(state: GameState, data: GameData, seat: string, seesAlly = true): { say: AllySay | null; pass: Action | null } {
  const ship = state.ships[seat];
  if (ship.sunk || state.active !== ship.side || state.pending || state.winner) return { say: null, pass: null };
  const guess = guessOf(state, data, seat);
  const fired = allyFired(state, seat);
  const target = aliveShips(state, ship.side).length < 2 ? null : fired ? volleyFocus(state, data, seat, fired) : jointTarget(guess, data, seat);
  if (!seesAlly) for (const x of aliveShips(guess, ship.side)) if (x.code !== seat) Object.assign(x, { hand: [], plans: [] });
  const pass = bestPass(guess, data, ship.side, { seat, ...(seesAlly ? {} : { min: BLIND_GAIN }) });
  return { say: target ? { kind: 'target', target } : null, pass: pass ? passAction(pass) : null };
}

/** The bot's answer to a signal of its ally in their turn: what it says and does at once; null — nothing to answer. */
export function allyReply(state: GameState, data: GameData, seat: string, ask: AllyAsk): { say: AllySay; act: Action | null } | null {
  const side = state.ships[seat].side;
  if (state.active !== side || state.pending || state.winner) return null;
  const yes: AllySay = { kind: 'yes', target: null };
  const no: AllySay = { kind: 'no', target: null };
  if (ask.kind === 'target' && ask.target) {
    if (seatShip(state, seat)?.code !== seat || state.ships[ask.target].sunk) return { say: no, act: null };
    return { say: volleyFocus(state, data, seat, ask.target) === ask.target ? yes : no, act: null };
  }
  if (ask.kind === 'powder') {
    const bot = new TurnBot(state, data, side, createRng(1));
    const me = state.ships[seat];
    // A Reaction and a dear card stay; anything the bot values above 2 is worth more than 1 Powder.
    const card = minBy(me.hand, (c) => bot.keepValue(me, c));
    if (!card || bot.keepValue(me, card) > 2 || state.turn.sold.includes(seat) || state.teams[side].powder >= data.econ.cap) return { say: no, act: null };
    return { say: yes, act: { type: 'sell', seat, card } };
  }
  return null;
}

/**
 * Where the bot's Volley goes when the ally fired at (or asked for) `asked`: there, unless the bot may not fire at it or
 * can sink another ship with this Volley and not that one.
 */
export function volleyFocus(state: GameState, data: GameData, seat: string, asked: string): string | null {
  const dmg = tryVolley(state, data, seat, asked);
  const sinks = (code: string, d: number | null) => d !== null && d >= state.ships[code].tracks.hull;
  const side = state.ships[seat].side;
  if (!sinks(asked, dmg)) {
    for (const e of Object.values(state.ships)) {
      if (e.side !== side && e.code !== asked && !e.sunk && sinks(e.code, tryVolley(state, data, seat, e.code))) return e.code;
    }
  }
  return dmg === null ? null : asked;
}
