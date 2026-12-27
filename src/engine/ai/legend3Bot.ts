// Runs 3, item A (docs/rules-2/legend-ideas.md): how the bots play the seven variants of the team Legend. One or two
// heuristics per variant; the defending choices in the enemy turn (reserve, split, trap) are made by the engine
// (src/engine/legend3.ts). The Pirates play before their Volleys, the Company after them (the flagship and «Казна флота»
// before).
import { l3n, l3VolleyMod } from '../legend3';
import { charges } from '../rules2';
import { ABILITY, hasAbility, type Action, type GameState, type ShipState } from '../state';
import type { BotFeedback, TurnBot } from './bot';
import { maxBy, minBy } from './bot';

type Act = (a: Action) => Generator<Action, boolean, BotFeedback>;

export function* legend3Bot(bot: TurnBot, act: Act, when: 'before' | 'end'): Generator<Action, void, BotFeedback> {
  const s = bot.s;
  const rule = s.redesign?.legend2;
  const kinds = s.redesign?.legend3;
  // Runs 3, item B: the strong bots (smart.ts) switch the base Legend off with 'team:legend' when they plan it themselves.
  if (!rule || !kinds || bot.winner || bot.off.has('team:legend')) return;
  const side = bot.side;
  const pirates = side === 'ПИРАТЫ';
  const kind = pirates ? kinds.p : kinds.c;
  const ch = charges(s, side);
  if (ch < rule.weak) return;
  const full = ch >= rule.full;
  const players = bot.alive(side).filter((x) => bot.playsLeft(x) > 0);
  if (players.length === 0) return;
  const data = bot.data;
  const fog = bot.sea() === 'fog';
  const ready = (x: ShipState) => x.tracks.guns > 0 && !x.submerged && !x.parley && !x.adrift && !bot.volleyed(x);
  const shooters = () => bot.alive(side).filter(ready);
  const dmg = (st: GameState, x: ShipState, e: ShipState) => {
    if (fog && x.pos !== e.pos) return 0;
    const m = l3VolleyMod(st, x, e);
    if (m.forbidden) return 0;
    const diag = x.pos !== e.pos && !st.turn.noDiag && !m.noDiag ? 1 : 0;
    return Math.max(0, x.tracks.guns - diag + m.n + st.turn.volleyBonus);
  };
  /** Damage the team's remaining Volleys can deal to e this turn. */
  const volleyDmg = (e: ShipState, extra: (x: ShipState) => number = () => 0) => {
    const sh = shooters().filter((x) => !fog || x.pos === e.pos);
    return sh.reduce((sum, x) => sum + dmg(s, x, e) + extra(x), 0) + (sh.length === 2 && !s.turn.jointUsed ? data.rules.jointBonus : 0);
  };
  const es = bot.alive(bot.enemy).filter((e) => e.tracks.guns > 0 && !e.parley);
  /** What the enemy can deal to our ship x in its turn (a rough guess, as legend2 of bot.ts). */
  const threat = (x: ShipState) => {
    const d = (e: ShipState) => Math.max(0, e.tracks.guns - (e.pos !== x.pos ? 1 : 0));
    return es.reduce((sum, e) => sum + d(e), 0) + (es.length === 2 ? data.rules.jointBonus : 0) + 1;
  };
  const threatened = () => bot.alive(side).some((x) => x.tracks.hull <= threat(x));
  /** The cheapest cards of the team's hands, Reactions last when `keepReactions`. */
  const cheap = (n: number, keepReactions: boolean): string[] => {
    const all: { c: string; v: number }[] = [];
    for (const p of bot.players(side)) {
      for (const c of p.hand) {
        let v = bot.keepValue(p, c);
        if (keepReactions && bot.card(c).type === 'РЕАКЦИЯ') v += 5;
        all.push({ c, v });
      }
    }
    return all.sort((a, b) => a.v - b.v).slice(0, n).map((x) => x.c);
  };
  const seatOf = (prefer: (x: ShipState) => number) => maxBy(players, prefer)!.code;
  const targets = bot.enemies();
  const weakest = minBy(targets, (e) => e.tracks.hull);

  if (pirates && when === 'before') {
    const sh = shooters();
    if (sh.length === 0 || bot.powder(side) < 1 || !weakest) return;
    switch (kind) {
      case 'barrel': {
        const can = players.filter((x) => sh.includes(x));
        if (can.length === 0) return;
        const maxCards = l3n(s, full ? 'barrelFull' : 'barrelWeak');
        for (const e of targets) {
          const base = volleyDmg(e);
          const x = maxBy(can.filter((y) => !fog || y.pos === e.pos), (y) => dmg(s, y, e));
          if (!x) continue;
          const need = e.tracks.hull - base;
          if (need >= 1 && need <= maxCards) {
            yield* act({ type: 'legend3', seat: x.code, full, cards: cheap(need, false) });
            return;
          }
        }
        if (full) yield* act({ type: 'legend3', seat: maxBy(can, (x) => x.tracks.guns)!.code, full, cards: cheap(maxCards, true) });
        return;
      }
      case 'wager': {
        if (!full && l3n(s, 'wagerOnlyFull')) return;
        if (l3n(s, 'wagerV2') && bot.powder(side) < l3n(s, 'wagerStake') + 2) return;
        const bonus = !full && l3n(s, 'wagerWeak') ? l3n(s, 'wagerWeak') : l3n(s, 'wagerBonus');
        const named = targets.filter((e) => e.tracks.hull >= (full ? Math.max(l3n(s, 'wagerMin'), l3n(s, 'wagerFullMin')) : l3n(s, 'wagerMin')));
        for (const e of [...named].sort((a, b) => a.tracks.hull - b.tracks.hull)) {
          const n = l3n(s, 'wagerV2') ? bonus : sh.filter((x) => !fog || x.pos === e.pos).length * bonus;
          const base = volleyDmg(e);
          if (e.tracks.hull <= base + n && (e.tracks.hull > base || full)) {
            yield* act({ type: 'legend3', seat: seatOf((x) => x.tracks.guns), full, target: e.code });
            return;
          }
        }
        // At full charges: the gamble on the weakest when it is one short.
        const n = l3n(s, 'wagerV2') ? bonus : sh.length * bonus;
        const w = minBy(named, (e) => e.tracks.hull);
        // «Всё или ничего» 2: the stake makes it a gamble — the bot bets when two points or less are missing.
        if (l3n(s, 'wagerV2') && w && w.tracks.hull <= volleyDmg(w) + n + 2) {
          yield* act({ type: 'legend3', seat: seatOf((x) => x.tracks.guns), full, target: w.code });
          return;
        }
        if (full && w && w.tracks.hull <= volleyDmg(w) + n + 1) yield* act({ type: 'legend3', seat: seatOf((x) => x.tracks.guns), full, target: w.code });
        return;
      }
      case 'hook': {
        const n = l3n(s, full ? 'hookFull' : 'hookWeak');
        for (const x of players) {
          const e = targets.find((y) => y.pos === x.pos);
          if (!e) continue;
          const others = sh.filter((y) => y.code !== x.code).length;
          const bonus = (others > 0 ? n : sh.includes(x) ? n : 0) + (l3n(s, 'hookV2') ? 1 : 0);
          if (!bonus) continue;
          const base = volleyDmg(e);
          if ((e.tracks.hull > base && e.tracks.hull <= base + bonus) || (full && e === weakest)) {
            yield* act({ type: 'legend3', seat: x.code, full, target: e.code });
            return;
          }
        }
        return;
      }
      case 'fireship': {
        const e = minBy(targets.filter((y) => y.fires < data.rules.maxFires), (y) => y.tracks.hull);
        if (!e) return;
        if (full || e.tracks.hull <= 5) yield* act({ type: 'legend3', seat: seatOf((x) => -x.tracks.guns), full, target: e.code, cards: cheap(1, true) });
        return;
      }
      case 'byShip': {
        const pearl = players.find((x) => x.code === 'Ж');
        const revenge = players.find((x) => x.code === 'М');
        const diag = sh.filter((x) => x.pos !== weakest.pos).length;
        const base = volleyDmg(weakest);
        // «Лихой манёвр» fixes the diagonal shots; «Греческий огонь» sets a Fire with each Volley.
        if (pearl && diag > 0 && weakest.tracks.hull > base && weakest.tracks.hull <= base + diag + (full ? 1 : 0)) {
          yield* act({ type: 'legend3', seat: pearl.code, full });
          return;
        }
        if (revenge && (full || sh.length === 2)) {
          yield* act({ type: 'legend3', seat: revenge.code, full });
          return;
        }
        if (pearl && full) yield* act({ type: 'legend3', seat: pearl.code, full });
        return;
      }
      case 'relay': {
        if (bot.powder(side) < 2) return;
        const giver = minBy(players.filter((x) => !bot.volleyed(x)), (x) => x.tracks.guns);
        if (!giver) return;
        const taker = bot.alive(side).find((x) => x.code !== giver.code && ready(x)) ?? (ready(giver) ? giver : undefined);
        if (!taker) return;
        const gain = Math.max(...targets.map((e) => dmg(s, taker, e))) - (ready(giver) && taker !== giver ? Math.max(...targets.map((e) => dmg(s, giver, e))) : 0);
        if (full || gain >= 2) yield* act({ type: 'legend3', seat: giver.code, full });
        return;
      }
      case 'boarding': {
        if (l3n(s, 'boardV2')) {
          // «На абордаж» 2: the boarding ship gives up its own Volley only; the fists — the cheapest cards, Reactions kept.
          const per = l3n(s, full ? 'boardFull' : 'boardWeak');
          const value = (c: string) => (bot.card(c).type === 'РЕАКЦИЯ' ? l3n(s, 'boardReaction') : 1);
          for (const x of players.filter((y) => !bot.volleyed(y))) {
            const e = targets.find((y) => y.pos === x.pos && !y.submerged);
            if (!e) continue;
            const cards: string[] = [];
            for (const p of bot.players(side)) cards.push(...[...p.hand].sort((a, b) => bot.keepValue(p, a) - bot.keepValue(p, b)).slice(0, per));
            const expect = x.tracks.crew + cards.reduce((n, c) => n + value(c), 0) - (e.tracks.crew + 1.3 + 0.6);
            const gain = Math.min(l3n(s, full ? 'boardCapFull' : 'boardCap'), Math.max(l3n(s, 'boardMin'), expect)) + 1.5;
            if (expect >= 2 && (gain >= dmg(s, x, e) + 1 || gain >= e.tracks.hull)) {
              yield* act({ type: 'legend3', seat: x.code, full, target: e.code, cards });
              return;
            }
          }
          return;
        }
        if (sh.length < bot.alive(side).length) return;
        const per = l3n(s, full ? 'boardFull' : 'boardWeak');
        for (const x of players) {
          const e = targets.find((y) => y.pos === x.pos);
          if (!e) continue;
          // The cheapest cards of each player, no more than `per` each.
          const cards: string[] = [];
          for (const p of bot.players(side)) {
            cards.push(...[...p.hand].sort((a, b) => bot.keepValue(p, a) - bot.keepValue(p, b)).slice(0, per));
          }
          const companyPlayers = l3n(s, 'boardTargetOnly') ? 1 : bot.players(bot.enemy).length;
          const diff = x.tracks.crew + cards.length - (e.tracks.crew + (companyPlayers * per) / (l3n(s, 'boardCompanyMax') ? 1 : 2));
          const dmgNow = targets.reduce((m, y) => Math.max(m, volleyDmg(y)), 0);
          const gain = Math.max(l3n(s, 'boardMin'), l3n(s, 'boardMul') * diff);
          if (diff >= 1.5 && (gain >= dmgNow + 2 || gain >= e.tracks.hull)) {
            yield* act({ type: 'legend3', seat: x.code, full, target: e.code, cards });
            return;
          }
        }
        return;
      }
      case 'ransom': {
        // «Выкуп по Кодексу»: name the weakest; either it pays (Powder) or the Volleys at it are without Reactions.
        if (full || volleyDmg(weakest) + 2 >= weakest.tracks.hull) yield* act({ type: 'legend3', seat: players[0].code, full, target: weakest.code });
        return;
      }
      case 'ambush':
        return;
    }
    return;
  }

  if (pirates && when === 'end') {
    // «Ложный флаг» is armed at the end of the turn.
    if (kind === 'ambush' && (full || threatened())) {
      // «Ложный флаг» 2: the flag at the weaker ship two times of three (the Company guesses too).
      const own = bot.alive(side);
      const weak = minBy(own, (x) => x.tracks.hull)!;
      const flag = own.length === 1 || bot.rng.next() < 2 / 3 ? weak : own.find((x) => x.code !== weak.code)!;
      yield* act({ type: 'legend3', seat: players[0].code, full, target: flag.code });
    }
    return;
  }

  // ---- The Company.
  if (when === 'before') {
    if (kind === 'flagship') {
      const sh = shooters();
      if (sh.length === 0 || !weakest) return;
      const giver = minBy(players.filter((x) => !bot.volleyed(x)), (x) => x.tracks.guns);
      if (!giver) return;
      const taker = sh.find((x) => x.code !== giver.code);
      if (!taker) {
        if (full && sh.includes(giver)) yield* act({ type: 'legend3', seat: giver.code, full });
        return;
      }
      const after = taker.tracks.guns + giver.tracks.guns + (full ? 1 : 0);
      const base = volleyDmg(weakest);
      if (full || (weakest.tracks.hull > base && weakest.tracks.hull <= after)) yield* act({ type: 'legend3', seat: giver.code, full });
      return;
    }
    if (kind === 'deal') {
      // «Деловое предложение»: buy off the Pirate ship with the most Guns (or the weakest, if the refusal sinks it).
      const can = players.filter((x) => ready(x));
      const powder = bot.powder(side);
      if (can.length === 0 || powder < 2) return;
      const bribe = l3n(s, full ? 'dealFull' : 'dealWeak');
      if (powder < bribe + 1) return;
      for (const x of can) {
        const es2 = targets.filter((e) => !fog || e.pos === x.pos);
        const kill = es2.find((e) => dmg(s, x, e) >= e.tracks.hull);
        const e = kill ?? maxBy(es2, (y) => y.tracks.guns * 10 - y.tracks.hull);
        // With dealInstead the offer costs the ship its Volley: only for a kill or in full.
        if (e && l3n(s, 'dealInstead') && !kill && !full) continue;
        if (e) {
          yield* act({ type: 'legend3', seat: x.code, full, target: e.code, n: bribe });
          return;
        }
      }
      return;
    }
    if (kind === 'depth') {
      // «Удар из глубины»: the more threatened ship dives, when the other one survives the Pirates' turn.
      const own = bot.alive(side);
      if (own.length < 2 || own.some((x) => x.submerged)) return;
      const divers = players.filter((x) => !bot.volleyed(x) && (!l3n(s, 'depthDutch') || hasAbility(bot.data, x, ABILITY.dive)));
      const diver = minBy(divers, (x) => x.tracks.hull - threat(x));
      const bait = own.find((x) => x.code !== diver?.code);
      if (!diver || !bait) return;
      if ((full || threatened()) && bait.tracks.hull > threat(bait)) yield* act({ type: 'legend3', seat: diver.code, full });
      return;
    }
    if (kind === 'byShip') {
      const endeavour = players.find((x) => x.code === 'И');
      const dutch = players.find((x) => x.code === 'Г');
      const missing = bot.alive(side).reduce((sum, x) => sum + bot.missing(x, 'hull'), 0);
      if (endeavour && full && (missing < 4 || !dutch)) yield* act({ type: 'legend3', seat: endeavour.code, full });
    }
    return;
  }

  // when === 'end'
  if (es.length === 0) return;
  switch (kind) {
    case 'reserve': {
      if (!full && !threatened()) return;
      const n = l3n(s, full ? 'reserveFull' : 'reserveWeak');
      const cards = cheap(n, true);
      if (cards.length > 0) yield* act({ type: 'legend3', seat: players[0].code, full, cards });
      return;
    }
    case 'flagfire': {
      // The healthiest ship takes the fire for the threatened one.
      const x = maxBy(players, (y) => y.tracks.hull)!;
      if (full || bot.alive(side).some((y) => y.code !== x.code && y.tracks.hull <= threat(y))) yield* act({ type: 'legend3', seat: x.code, full });
      return;
    }
    case 'ranks':
    case 'line':
    case 'smoke':
    case 'crossfire':
      if (full || threatened()) yield* act({ type: 'legend3', seat: players[0].code, full });
      return;
    case 'frigate': {
      const x = minBy(bot.alive(side), (y) => y.tracks.hull - threat(y))!;
      const hull = l3n(s, full ? 'frigateFull' : 'frigateWeak');
      if (full || (x.tracks.hull <= threat(x) && x.tracks.hull + hull > threat(x))) {
        yield* act({ type: 'legend3', seat: players[0].code, full, target: x.code });
      }
      return;
    }
    case 'byShip': {
      const dutch = players.find((x) => x.code === 'Г');
      const endeavour = players.find((x) => x.code === 'И');
      const missing = bot.alive(side).reduce((sum, x) => sum + bot.missing(x, 'hull'), 0);
      if (dutch && (full || threatened()) && missing >= 2) yield* act({ type: 'legend3', seat: dutch.code, full });
      else if (endeavour && full) yield* act({ type: 'legend3', seat: endeavour.code, full });
      return;
    }
  }
}
