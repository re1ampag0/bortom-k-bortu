// Proba «Командные Легенды» (src/engine/legendy.ts): how the bots play the six team Legends and answer them. A few plain
// rules per Legend; nothing here looks at what the side may not see (the enemy's cards, under which ship the flag lies).
import { depthDamage, legAnswerRefusal, legChoice, legendyRefusal, legN } from '../legendy';
import { getShip, type Action, type GameState, type Pending, type ShipState } from '../state';
import type { Rng } from '../rng';
import type { BotFeedback, TurnBot, View } from './bot';
import { maxBy, minBy } from './bot';

type Act = (a: Action) => Generator<Action, boolean, BotFeedback>;

/** How often a defender puts 0, 1, 2 cards in the fist: mixed, so that the boarding is never a sure thing. */
const FIST = [0.2, 0.3, 0.5];

function fistCount(max: number, r: number): number {
  const w = FIST.slice(0, max + 1);
  let x = r * w.reduce((a, b) => a + b, 0);
  for (let k = 0; k < w.length; k++) if ((x -= w[k]) < 0) return k;
  return max;
}

/** The chances that the boarding crew is stronger, equal, weaker when it puts all the cards it may. */
function boardOdds(s: GameState, ship: ShipState, foe: ShipState, ally: ShipState | undefined, foeAlly: ShipState | undefined): { win: number; lose: number } {
  const mine = ship.tracks.crew + Math.min(legN(s, 'fistOwn'), ship.hand.length) + (ally ? Math.min(legN(s, 'fistAlly'), ally.hand.length) : 0);
  const dist = (x: ShipState | undefined) => {
    const max = x ? Math.min(legN(s, 'fistEnemy'), x.hand.length) : 0;
    const w = FIST.slice(0, max + 1);
    const sum = w.reduce((a, b) => a + b, 0);
    return w.map((y) => y / sum);
  };
  let win = 0;
  let lose = 0;
  dist(foe).forEach((p1, a) =>
    dist(foeAlly).forEach((p2, b) => {
      const theirs = foe.tracks.crew + a + b;
      if (mine > theirs) win += p1 * p2;
      if (mine < theirs) lose += p1 * p2;
    }),
  );
  return { win, lose };
}

export function* legendyBot(bot: TurnBot, act: Act, when: 'before' | 'end'): Generator<Action, void, BotFeedback> {
  const leg = bot.s.leg;
  if (!leg || bot.winner || bot.off.has('team:legend')) return;
  const side = bot.side;
  if (leg.scale[side] < leg.need[side]) return;
  const kind = leg.pick[side];
  if ((kind === 'flag') !== (when === 'end')) return;
  const s = bot.s;
  const ctx = bot.ctx;
  const enemies = bot.enemies().filter((e) => !e.submerged);
  const ready = bot.alive(side).filter((x) => bot.playsLeft(x) > 0);
  const can = (seat: string, target?: string) => !legendyRefusal(ctx, seat, target);
  const plain = (x: ShipState, e: ShipState) => Math.max(0, x.tracks.guns - (x.pos !== e.pos ? 1 : 0));
  const sure = (x: ShipState) => enemies.some((e) => plain(x, e) >= e.tracks.hull);
  const partner = (x: ShipState) => Object.values(s.ships).find((y) => y.side === x.side && y.code !== x.code);
  switch (kind) {
    case 'boarding': {
      let best: { v: number; seat: string; target: string } | null = null;
      for (const x of ready) {
        for (const e of enemies) {
          if (!can(x.code, e.code)) continue;
          const { win, lose } = boardOdds(s, x, e, partner(x), partner(e));
          const prize = bot.dmgValue(e, 'hull', legN(s, 'boardHull'), x) + bot.dmgValue(e, 'crew', 1, x) + 1.5;
          const v = win * prize - lose * 4 - 0.9 * bot.dmgValue(e, 'hull', plain(x, e), x) - 1;
          if (!best || v > best.v) best = { v, seat: x.code, target: e.code };
        }
      }
      if (best && best.v > 0) yield* act({ type: 'legendy', seat: best.seat, target: best.target });
      return;
    }
    case 'flag': {
      const al = bot.alive(side);
      const seat = ready[0];
      if (!seat || al.length === 0) return;
      // Mostly under the ship nearer to sinking, sometimes under the other: a flag the enemy can count on is no bluff.
      const weak = minBy(al, (x) => x.tracks.hull)!;
      const flag = bot.rng.next() < 0.75 ? weak : maxBy(al, (x) => x.tracks.hull)!;
      if (can(seat.code, flag.code)) yield* act({ type: 'legendy', seat: seat.code, target: flag.code });
      return;
    }
    case 'boat': {
      const captain = bot.captains(side)[0];
      const foe = maxBy(enemies, (e) => e.tracks.guns * 2 + e.hand.length);
      if (captain && foe && can(captain.code, foe.code)) yield* act({ type: 'legendy', seat: captain.code, target: foe.code });
      return;
    }
    case 'depth': {
      const x = ready.find((y) => can(y.code));
      const ally = x && bot.allyOf(x);
      // The Endeavour is the bait: it must live through the Volleys of the turn.
      if (!x || !ally || ally.tracks.hull <= 3 || sure(x)) return;
      yield* act({ type: 'legendy', seat: x.code });
      return;
    }
    case 'order': {
      const foe = minBy(enemies, (e) => e.tracks.hull);
      const x = foe && ready.find((y) => can(y.code, foe.code));
      if (x && x.tracks.hull >= 5 && !sure(x)) yield* act({ type: 'legendy', seat: x.code, target: foe!.code });
      return;
    }
    case 'deal': {
      if (bot.powder(side) < legN(s, 'dealPowder') + 1) return;
      const foe = maxBy(enemies, (e) => e.tracks.guns * 2 - e.tracks.hull * 0.2);
      const x = foe && maxBy(ready.filter((y) => can(y.code, foe.code) && !sure(y)), (y) => plain(y, foe));
      if (x) yield* act({ type: 'legendy', seat: x.code, target: foe!.code });
      return;
    }
  }
}

/** Whether the team answers the declared Volley with its Legend: the flag at a big Volley, the blow from the depth. */
export function legAnswerOf(view: View, waiting: string[], damage: number): Action | null {
  const { s } = view;
  const p = s.pending;
  const v = s.volley;
  if (!s.leg || !v || p?.kind !== 'reactions' || p.subject !== 'volley') return null;
  const seat = waiting.find((x) => !legAnswerRefusal(view.ctx, x, p.window));
  if (!seat) return null;
  const target = getShip(s, v.target);
  if (target.side === 'ПИРАТЫ') return damage >= 3 || damage >= target.tracks.hull ? { type: 'legendyAnswer', seat } : null;
  // Better wait for the other shooter only when the blow sinks it and not this one.
  const n = depthDamage(s);
  const shooter = getShip(s, v.shooter);
  const other = view.alive(shooter.side).find((x) => x.code !== shooter.code && x.tracks.guns > 0 && !x.parley && (s.turn.volleys[x.code] ?? 0) === 0);
  if (n < shooter.tracks.hull && other && n >= other.tracks.hull) return null;
  return { type: 'legendyAnswer', seat };
}

/** The answers to the decisions of the Legends (choice: the fists, «ловить / терпеть», the two cards, the deal). */
export function legChoiceAnswer(view: View, seat: string, p: Extract<Pending, { kind: 'choice' }>, rng: Rng): string[] {
  const { s } = view;
  const holder = getShip(s, seat);
  const allowed = legChoice(s, p, seat)!;
  switch (p.what) {
    case 'fist': {
      const own = getShip(s, s.leg!.board!.from).side === holder.side;
      const n = own ? allowed.count : fistCount(allowed.count, rng.next());
      return [...allowed.from].sort((a, b) => view.keepValue(holder, a) - view.keepValue(holder, b)).slice(0, n);
    }
    case 'boatTake':
      return [...allowed.from].sort((a, b) => view.card(b).v - view.card(a).v).slice(0, allowed.count);
    case 'boat': {
      const cards = [...holder.hand].map((c) => view.keepValue(holder, c)).sort((a, b) => b - a).slice(0, legN(s, 'boatCards'));
      return [holder.tracks.guns * 1.3 + 1 <= cards.reduce((a, b) => a + b, 0) ? 'catch' : 'endure'];
    }
    default: {
      const by = getShip(s, s.leg!.deal!.by);
      const n = Math.max(0, by.tracks.guns - legN(s, 'dealMinus') - (by.pos !== holder.pos ? legN(s, 'dealDiag') : 0));
      const refuse = view.dmgValue(holder, 'hull', n, by);
      const take = holder.tracks.guns * 1.3 + 1.5 - 0.9 * legN(s, 'dealPowder');
      return [refuse > take ? 'take' : 'refuse'];
    }
  }
}
