// Proba «Командные Легенды» (src/engine/legendy.ts): how the bots play the six team Legends and answer them. A few plain
// rules per Legend; nothing here looks at what the side may not see (the enemy's cards, under which ship the flag lies).
import { depthDamage, legAnswerRefusal, legChoice, legendyRefusal, legN } from '../legendy';
import { getShip, type Action, type GameState, type LegendyPower, type Pending, type ShipState } from '../state';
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

/** What a card of the discard is worth in the hand now: one that cannot be paid at once is worth half. */
const raiseValue = (view: View, x: ShipState, card: string) => view.keepValue(x, card) * (view.card(card).cost <= view.powder(x.side) - 1 ? 1 : 0.5);
const bestDiscard = (view: View, x: ShipState) => Math.max(0, ...x.discard.map((c) => raiseValue(view, x, c)));

export function* legendyBot(bot: TurnBot, act: Act, when: 'before' | 'end'): Generator<Action, void, BotFeedback> {
  const leg = bot.s.leg;
  if (!leg || bot.winner || bot.off.has('team:legend')) return;
  const side = bot.side;
  const kind = leg.pick[side];
  const s = bot.s;
  const ctx = bot.ctx;
  const enemies = bot.enemies().filter((e) => !e.submerged);
  const ready = bot.alive(side).filter((x) => bot.playsLeft(x) > 0);
  const can = (power: LegendyPower, seat: string, target?: string) => !legendyRefusal(ctx, seat, target, power);
  const has = (power: LegendyPower) => leg.scale[side] >= legN(s, power);
  const play = (power: LegendyPower, seat: string, target?: string): Action => ({ type: 'legendy', seat, ...(target ? { target } : {}), power });
  const plain = (x: ShipState, e: ShipState) => Math.max(0, x.tracks.guns - (x.pos !== e.pos ? 1 : 0));
  const sure = (x: ShipState) => enemies.some((e) => plain(x, e) >= e.tracks.hull);
  const partner = (x: ShipState) => Object.values(s.ships).find((y) => y.side === x.side && y.code !== x.code);
  const al = bot.alive(side);
  const weak = minBy(al, (x) => x.tracks.hull);
  const strong = al.find((x) => x !== weak);
  const end = when === 'end';
  switch (kind) {
    case 'boarding': {
      if (end) {
        // «Крючья»: the healthy ship holds the shooter that would finish the weak one.
        if (!weak || !strong || weak.tracks.hull > 6 || strong.tracks.hull < weak.tracks.hull + 2) return;
        const foe = enemies.find((e) => e.pos === strong.pos && e.tracks.guns > 1);
        if (foe && bot.playsLeft(strong) > 0 && can('hooks', strong.code, foe.code)) yield* act(play('hooks', strong.code, foe.code));
        return;
      }
      let best: { v: number; a: Action } | null = null;
      for (const power of ['boarding', 'raid'] as const) {
        for (const x of ready) {
          for (const e of enemies) {
            if (!can(power, x.code, e.code)) continue;
            const { win, lose } = boardOdds(s, x, e, partner(x), partner(e));
            const v =
              power === 'raid'
                ? win * (Math.min(legN(s, 'raidPowder'), bot.powder(bot.enemy)) * 1.6 + 1.5) - lose * 2.5 - 1.6
                : win * (bot.dmgValue(e, 'hull', legN(s, 'boardHull'), x) + bot.dmgValue(e, 'crew', 1, x) + 1.5) - lose * 4 - 0.9 * bot.dmgValue(e, 'hull', plain(x, e), x) - 1;
            if (!best || v > best.v) best = { v, a: play(power, x.code, e.code) };
          }
        }
      }
      if (best && best.v > 0) yield* act(best.a);
      return;
    }
    case 'flag': {
      const seat = ready[0];
      if (!seat || al.length === 0) return;
      if (end) {
        // Mostly under the ship nearer to sinking, sometimes under the other: a flag the enemy can count on is no bluff.
        const flag = bot.rng.next() < 0.75 ? weak! : maxBy(al, (x) => x.tracks.hull)!;
        if (can('flag', seat.code, flag.code)) yield* act(play('flag', seat.code, flag.code));
        return;
      }
      // «Ложные огни»: the change of places lets a ship sink its target, or gives clearly more damage.
      if (can('lights', seat.code) && enemies.length === 2) {
        const turned = (x: ShipState, e: ShipState) => Math.max(0, x.tracks.guns - (x.pos === e.pos ? 1 : 0));
        const shooters = al.filter((x) => !bot.volleyed(x));
        const goal = minBy(enemies, (e) => e.tracks.hull)!;
        const now = shooters.reduce((a, x) => a + plain(x, goal), 0);
        const then = shooters.reduce((a, x) => a + turned(x, goal), 0);
        if (then > now && (then >= goal.tracks.hull || goal.tracks.hull <= 6)) {
          yield* act(play('lights', seat.code));
          return;
        }
      }
      // «Белый флаг»: a ship that would not live through the next turn, while the ally can take the fire.
      if (weak && strong && weak.tracks.hull <= 4 && strong.tracks.hull >= 6 && !sure(weak) && bot.playsLeft(weak) > 0 && can('white', weak.code)) yield* act(play('white', weak.code));
      return;
    }
    case 'boat': {
      const captain = bot.captains(side)[0];
      if (end || !captain) return;
      const foe = maxBy(enemies, (e) => e.tracks.guns * 2 + e.hand.length);
      if (!foe) return;
      const burn = maxBy(enemies.filter((e) => e.tracks.hull <= legN(s, 'fireHull') + 1), (e) => e.tracks.guns);
      if (burn && can('fireboat', captain.code, burn.code)) yield* act(play('fireboat', captain.code, burn.code));
      else if (can('boat', captain.code, foe.code) && !(burn && has('boat') && bot.rng.next() < 0.4)) yield* act(play('boat', captain.code, foe.code));
      else if (!has('boat') && bot.rng.next() < 0.6) {
        const rich = maxBy(enemies, (e) => e.hand.length);
        if (rich && rich.hand.length > 1 && can('spy', captain.code, rich.code)) yield* act(play('spy', captain.code, rich.code));
      }
      return;
    }
    case 'depth': {
      if (end) {
        const x = ready.find((y) => can('vanish', y.code));
        const ally = x && bot.allyOf(x);
        if (x && ally && x.tracks.hull <= 8 && ally.tracks.hull >= 4) yield* act(play('vanish', x.code));
        return;
      }
      // «Поднять со дна»: the dearest card of the discards, when it can be paid now; often the scale is saved for «Засада».
      const raised = maxBy(ready.filter((y) => can('raise', y.code)), (y) => bestDiscard(bot, y));
      const dutchman = ready.some((y) => !legendyRefusal(ctx, y.code, undefined, 'vanish') || !bot.volleyed(y)) && al.length === 2;
      if (raised && bestDiscard(bot, raised) >= 2.5 && (!dutchman || (!has('depth') && bot.rng.next() < 0.5))) {
        yield* act(play('raise', raised.code));
        return;
      }
      const x = ready.find((y) => can('depth', y.code));
      const ally = x && bot.allyOf(x);
      // The Endeavour is the bait: it must live through the Volleys of the turn.
      if (!x || !ally || ally.tracks.hull <= 3 || sure(x)) return;
      yield* act(play('depth', x.code));
      return;
    }
    case 'order': {
      if (end) return;
      const foe = minBy(enemies, (e) => e.tracks.hull);
      const gun = maxBy(enemies, (e) => e.tracks.guns);
      const x = foe && ready.find((y) => can('disarm', y.code, foe.code));
      if (!x || x.tracks.hull < 5 || sure(x)) return;
      if (enemies.length === 2 && can('sweep', x.code)) yield* act(play('sweep', x.code));
      else if (foe!.tracks.hull <= 7 && can('order', x.code, foe!.code)) {
        // Two healthy ships and a scale nearly full: wait for «Накрыть море» now and then.
        if (enemies.length === 2 && leg.scale[side] === legN(s, 'sweep') - 1 && bot.rng.next() < 0.5) return;
        yield* act(play('order', x.code, foe!.code));
      } else if (gun!.tracks.guns >= 2 && bot.rng.next() < 0.5) yield* act(play('disarm', x.code, gun!.code));
      return;
    }
    case 'deal': {
      if (end) return;
      const foe = maxBy(enemies, (e) => e.tracks.guns * 2 - e.tracks.hull * 0.2);
      const any = foe && ready[0];
      if (!any) return;
      // «Ультиматум» costs a Volley: by the ship whose Volley would do the least.
      const herald = minBy(ready.filter((y) => can('threat', y.code, foe!.code) && !sure(y)), (y) => Math.max(...enemies.map((e) => plain(y, e))));
      if (herald && herald.tracks.guns <= 2) {
        yield* act(play('threat', herald.code, foe!.code));
        return;
      }
      const x = maxBy(ready.filter((y) => can('deal', y.code, foe!.code) && !sure(y)), (y) => plain(y, foe!));
      if (x && bot.powder(side) >= legN(s, 'dealPowder') + 1 && bot.rng.next() < 0.6) yield* act(play('deal', x.code, foe!.code));
      else if (!has('deal') && (bot.powder(side) < 3 || bot.rng.next() < 0.3)) {
        const rich = maxBy(enemies, (e) => e.hand.length)!;
        if (can('toll', any.code, rich.code)) yield* act(play('toll', any.code, rich.code));
      }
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
  // At the Guns when the Hull blow does not sink the shooter and the Volley would hurt: its next Volleys are weaker too.
  if (n < shooter.tracks.hull && shooter.tracks.guns >= 2 && (damage >= target.tracks.hull || shooter.tracks.hull > n + 3)) return { type: 'legendyAnswer', seat, aim: 'guns' };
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
    case 'raise':
      return [maxBy(allowed.from, (c) => raiseValue(view, holder, c))!];
    case 'boatTake':
      return [...allowed.from].sort((a, b) => view.card(b).v - view.card(a).v).slice(0, allowed.count);
    case 'boat': {
      if (s.leg!.boat?.fire) return [view.dmgValue(holder, 'hull', legN(s, 'fireHull'), null) > holder.tracks.guns * 1.3 + 1 ? 'catch' : 'endure'];
      const cards = [...holder.hand].map((c) => view.keepValue(holder, c)).sort((a, b) => b - a).slice(0, legN(s, 'boatCards'));
      return [holder.tracks.guns * 1.3 + 1 <= cards.reduce((a, b) => a + b, 0) ? 'catch' : 'endure'];
    }
    default: {
      const by = getShip(s, s.leg!.deal!.by);
      if (s.leg!.deal!.power === 'toll') return [p.options.includes('pay') && (s.teams[holder.side].powder >= 5 || holder.hand.length <= 1) ? 'pay' : 'inspect'];
      if (s.leg!.deal!.power === 'threat') {
        const cards = holder.hand.reduce((sum, c) => sum + view.keepValue(holder, c), 0);
        return [p.options.includes('hand') && cards < view.dmgValue(holder, 'hull', legN(s, 'threatHull'), by) ? 'hand' : 'refuse'];
      }
      const n = Math.max(0, by.tracks.guns - legN(s, 'dealMinus') - (by.pos !== holder.pos ? legN(s, 'dealDiag') : 0));
      const refuse = view.dmgValue(holder, 'hull', n, by);
      const take = holder.tracks.guns * 1.3 + 1.5 - 0.9 * legN(s, 'dealPowder');
      return [refuse > take ? 'take' : 'refuse'];
    }
  }
}
