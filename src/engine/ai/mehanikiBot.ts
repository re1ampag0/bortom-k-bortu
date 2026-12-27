// Proby of «Новые механики» (src/engine/mehaniki.ts): plain rules of the bots, so the games of the simulations use them.
import { MEH_N, lootRefusal, mehRefusal, mendTracks } from '../mehaniki';
import type { Action, ShipState } from '../state';
import { maxBy, minBy, type BotFeedback, type TurnBot } from './bot';

type Do = (a: Action) => Generator<Action, boolean, BotFeedback>;
type Meh = Omit<Extract<Action, { type: 'mehanika' }>, 'type'>;

const can = (bot: TurnBot, a: Meh) => !mehRefusal(bot.ctx, a);

/** Before the Volleys: yesterday's order, the enemy captain on board, the own captain on the enemy ship. */
export function* mehBefore(bot: TurnBot, act: Do): Generator<Action, void, BotFeedback> {
  yield* playReady(bot, act, 0.4, 'setup');
  const mk = bot.s.mk!;
  if (mk.stow) {
    const ship = bot.ship(mk.stow.on);
    if (ship.side === bot.side && bot.playsLeft(ship) >= 2) yield* act({ type: 'mehanika', what: 'catch', seat: ship.code });
  }
  if (bot.s.redesign?.stowaway) yield* captain(bot, act);
}

/** After the Volleys: the order not played yet, the captain caught with a spare card play, the order for tomorrow. */
export function* mehEnd(bot: TurnBot, act: Do): Generator<Action, void, BotFeedback> {
  yield* playReady(bot, act, -1, 'main');
  const stow = bot.s.mk!.stow;
  if (stow) {
    const ship = bot.ship(stow.on);
    if (ship.side === bot.side && bot.playsLeft(ship) >= 1) yield* act({ type: 'mehanika', what: 'catch', seat: ship.code });
  }
  if (!bot.s.redesign?.morrow || bot.side !== 'КОМПАНИЯ') return;
  let best: { v: number; seat: string; card: string } | null = null;
  const spare = bot.powder(bot.side) - bot.reactReserve();
  const threat = bot.alive(bot.enemy).reduce((n, e) => n + e.tracks.guns, 0);
  for (const x of bot.alive(bot.side)) {
    for (const card of x.hand) {
      const c = bot.card(card);
      if (c.type !== 'ПРИКАЗ' || c.cost > spare || !can(bot, { what: 'morrow', seat: x.code, card })) continue;
      // The ship the enemy will rather hit loses the order more often.
      const safe = x.tracks.hull > threat + 1 ? 0.8 : 0.55;
      const v = bot.cardScore(x, c, 'main')[0] * safe - c.cost * bot.pv();
      if (v > 0.6 && (!best || v > best.v)) best = { v, seat: x.code, card };
    }
  }
  if (best) yield* act({ type: 'mehanika', what: 'morrow', seat: best.seat, card: best.card });
}

function* playReady(bot: TurnBot, act: Do, least: number, phase: 'setup' | 'main'): Generator<Action, void, BotFeedback> {
  const card = bot.s.mk!.ready;
  const x = card ? bot.alive(bot.side).find((y) => y.hand.includes(card)) : undefined;
  if (!card || !x) return;
  const c = bot.card(card);
  if (bot.cardScore(x, c, phase)[0] > least) yield* act({ type: 'playCard', seat: x.code, card, ...bot.cardParams(x, c) });
}

/** «Безбилетник»: he goes when his own hand has nothing for the ally; on board he swaps cards or wets the Charges. */
function* captain(bot: TurnBot, act: Do): Generator<Action, void, BotFeedback> {
  for (const cap of bot.captains(bot.side)) {
    const stow = bot.s.mk!.stow;
    const worst = minBy(cap.hand, (c) => bot.keepValue(cap, c));
    function* deed(code: string): Generator<Action, void, BotFeedback> {
      const on = bot.ship(code);
      if (!worst) return;
      // He sees the hand only by the swap; the guess is the size of the hand.
      const swap = on.hand.length >= 3 || on.tracks.guns < 2;
      const a: Meh = { what: swap ? 'swap' : 'wet', seat: cap.code, card: worst };
      if (can(bot, a)) yield* act({ type: 'mehanika', ...a });
    }
    if (stow?.captain === cap.code) {
      yield* deed(stow.on);
      return;
    }
    const ally = bot.alive(bot.side)[0];
    if (!ally || !worst) return;
    const best = Math.max(0, ...cap.hand.map((c) => bot.card(c)).filter((c) => c.type === 'ПРИКАЗ' || c.type === 'РЕМОНТ').map((c) => bot.cardScore(ally, c, 'main')[0] - c.cost * bot.pv()));
    const reactions = cap.hand.filter((c) => bot.card(c).type === 'РЕАКЦИЯ').length;
    if (best >= 1.5 || reactions >= 2) return;
    const on = maxBy(bot.enemies().filter((e) => can(bot, { what: 'board', seat: cap.code, target: e.code })), (e) => e.tracks.guns + e.hand.length / 3 - e.tracks.crew / 2);
    if (on && (yield* act({ type: 'mehanika', what: 'board', seat: cap.code, target: on.code }))) yield* deed(on.code);
  }
}

/** «Починка всей командой»: the Guns are gone, or the ship is badly hurt and its Volley sinks nobody. */
export function wantMend(bot: TurnBot, code: string): Action | null {
  const x = bot.ship(code);
  const tracks = mendTracks(bot.ctx, code);
  if (tracks.length === 0 || !can(bot, { what: 'mend', seat: code, tracks })) return null;
  const kills = bot.enemies().some((e) => e.tracks.hull <= x.tracks.guns + 1);
  const gone = x.tracks.guns === 0;
  const fire = x.fires >= 2 || (x.fires > 0 && x.tracks.hull <= x.fires + 1);
  const hurt = x.tracks.hull <= 4 && x.tracks.guns <= 2;
  return gone || (!kills && (fire || hurt)) ? { type: 'mehanika', what: 'mend', seat: code, tracks } : null;
}

/** «Грабёж»: worth it when the Volley does not sink the ship and leaves damage, and the loot is worth 2 Hull. */
export function lootKind(bot: TurnBot, s: ShipState, t: ShipState, charge: string | null): 'card' | 'powder' | undefined {
  if (lootRefusal(bot.ctx, s.code, t.code)) return undefined;
  const fx = charge ? bot.card(charge).fx : {};
  if (fx.both || fx.track) return undefined;
  const damage = s.tracks.guns + (fx.dmg ?? 0);
  if (damage <= MEH_N.lootLess || damage >= t.tracks.hull - 1) return undefined;
  const powder = Math.min(MEH_N.lootPowder, bot.powder(bot.enemy));
  if (powder === MEH_N.lootPowder && bot.powder(bot.side) <= 4) return 'powder';
  return t.hand.length > 0 && t.hand.length <= 3 ? 'card' : undefined;
}
