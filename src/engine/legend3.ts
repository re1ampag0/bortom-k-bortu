// Runs 3, the window «Прогоны правил 3», item A (docs/rules-2/legend-ideas.md): seven variants of the team Legend, for
// bot games only (scripts/sim-rules2.ts). The charges and their thresholds are those of Redesign.legend2 (the author's
// decision of 09.12); only the effect changes. Choices the defending team makes in the enemy turn (the reserve, the split,
// the trap) are made here, as rules2.ts swordBlockCheck does: bot games have nobody to ask.
import { addFire, addPowder, dealDamage, pay, restore } from './damage';
import { charges } from './rules2';
import { discard, useCardPlay } from './turn';
import { aim } from './volley';
import {
  ABILITY,
  RuleError,
  hasAbility,
  aliveShips,
  cardByCode,
  seaKey,
  getShip,
  otherSide,
  pushSteps,
  shipData,
  type Ctx,
  type GameState,
  type L3State,
  type L3Turn,
  type ShipState,
  type Step,
  type VolleyState,
} from './state';
import type { GameData, Side } from './types';
import { boardable, inReach, isRange, rangeOf } from './field';

/** Numbers of the variants, [weak, full] where two; scripts/sim-rules2.ts may override them (`--l3 key=value,…`). */
export const L3_NUMBERS: Record<string, number> = {
  barrelWeak: 1, // «Пороховая бочка»: cards the team may give, weak / full
  barrelFull: 2,
  reserveWeak: 2, // «Резерв флота»: cards under the Legend; at most reserveCap of them on one Volley
  reserveFull: 4,
  reserveCap: 2,
  barrelReaction: 2, // «Пороховая бочка»: a Reaction in the barrel counts this much
  barrelNoReact: 0, // 1: no Reactions to the barrel's Volley; 2: only in the full version; 0: Reactions allowed
  wagerBonus: 2, // «Всё или ничего»: +n to both Pirates' Volleys at the named ship
  wagerLoot: 2, // Powder if it sinks this turn; the charges start again from wagerCharges
  wagerCharges: 2,
  wagerGift: 2, // charges the Company gets if it does not sink
  wagerMin: 7, // only a ship with at least this Hull may be named
  wagerWeak: 0, // if set: the weak version gives +wagerWeak instead of +wagerBonus
  wagerOnlyFull: 0, // 1: no weak version of the wager — only at full charges
  wagerFullMin: 0, // if more than wagerMin: the full version only at a ship with at least this Hull
  ranksFull: 1, // «Сомкнуть строй» full: −n to each Volley; a lone ship: −1 / −2
  hookWeak: 0, // «Абордажный крюк»: the ally's Volley at the hooked enemy
  hookFull: 1,
  hookBack: 1, // full: the hooked enemy at the hooking ship until the Pirates' next turn
  hookCrew: 0, // full: the boarding — the hooked enemy loses this much Crew
  lineDiag: 2, // «Линия баталии» full: the Pirates' diagonal penalty is this much bigger
  lineWeakDiag: 1, // the same in the weak version
  fireWeak: 1, // «Брандер»: Fires; full also Hull damage
  fireFull: 2,
  fireHull: 1,
  frigateWeak: 3, // «Фрегат Компании»: its Hull
  frigateFull: 5,
  treasuryWeak: 3, // «Индевор»: Powder; full also +1 card play to each ship
  repairWeak: 1, // «Голландец»: Hull repaired on each ship; full also Crew
  repairCrew: 1,
  ambushWeak: 2, // «Ложный флаг» weak: −n to the first big Company Volley
  crossWeak: 1, // «Встречный огонь»: damage to the shooter's Guns — the answering ship's Guns − crossWeak (weak), + crossFull (full)
  crossFull: 1,
  crossFixed: 1, // if set: the damage to the Guns is crossFixed (weak) / crossFixed + crossFull (full) instead
  relayFull: 0, // «Свистать всех наверх» full: the extra Volley +n and no Reactions
  flagshipFull: 1, // «Флагман ведёт» full: +n more
  flagWeak: 1, // «Флагман принимает огонь»: Volleys at the flagship −n
  flagFull: 2,
  boardWeak: 2, // «На абордаж всей командой»: cards each player may put in the fist
  boardFull: 3,
  boardMul: 1, // the Hull damage is boardMul × the difference, at least boardMin
  boardMin: 2,
  boardLoss: 2, // Crew the boarding ship loses when the Pirates are not stronger
  boardCompanyMax: 0, // 1: in bot games the Company always puts the most cards it may (the designer's hole); 0: a random count
  boardTargetOnly: 0, // 1: of the Company only the player of the target ship puts cards in the fist
  // ---- Window «Легенда 4» (docs/rules-2/legend4-variants.md); 0 keeps the variants of runs 3 as they were.
  ambushTokens: 0, // «Ложный флаг» 2: the flag lies at one Pirate ship (a blank at the other); weak — the Volley misses, full — it hits the other Company ship
  ambushFirstOnly: 1, // the flag opens only at the first Company Volley at its ship (or burns)
  dealWeak: 1, // «Деловое предложение»: the most Powder of the bribe, weak / full
  dealFull: 2,
  dealPlus: 1,
  dealMinus: 0, // the refusal strike is the Legend ship's Guns − dealMinus (−1 more at the diagonal, +dealPlus in full)
  dealInstead: 0, // 1: the deal is played instead of the Legend ship's Volley (the refusal strike is its Volley's place)
  dealAnswer: 0, // 1: in bot games the Pirates answer the deal weighing a lost Volley with an average Charge // full: the refusal Volley +n
  depthWeak: 0, // «Удар из глубины»: the surfacing Volley +n, weak / full
  depthFull: 2,
  depthPayNow: 0, // 1: the 1 Powder of the strike is paid when the ship dives (the strike itself is free)
  depthBefore: 0, // 1: the ship surfaces when a Pirate Volley is declared, before its damage; a shooter it sinks does not fire
  boardV2: 0, // «На абордаж» 2: only the boarding ship gives up its Volley; a Reaction counts boardReaction; three outcomes, a card taken
  boardReaction: 2,
  boardAlly: 1, // the target's ally puts 0..boardAlly cards (both versions)
  boardCap: 6, // the Hull lost at most, weak / full
  boardCapFull: 7,
  boardDefend: 0, // 1: in bot games the Company defends sensibly — the target puts its full fist (Reactions first when it is low), the ally its full fist of the cheapest cards
  boardWinCrew: 1, // a won boarding: the target also loses this much Crew
  boardDrawCost: 0, // 1: every card put in a fist — one card fewer at its holder's next Draw
  boardFixed: 0, // 1: a won boarding costs the target exactly boardCap Hull (full boardCapFull), whatever the difference
  wagerV2: 0, // «Всё или ничего» 2: a stake of wagerStake Powder; +bonus to the first declared Volley only; a lost wager — no charge next turn
  wagerStake: 2,
  hookPlus: 1, // «Абордажный крюк» 2, full: the one ally Volley bonus (0 — full only bans all Reactions)
  hookV2: 0, // «Абордажный крюк» 2: weak — no Reactions on the first Volley at the hooked; full — none, one ally Volley +1; the hooking ship plays no Reactions until the next Pirate turn
  flagNoRepeat: 0, // «Флагман» 2: not two Company turns in a row
  ransomWeak: 2, // «Выкуп по Кодексу»: the Powder the Company pays, weak / full
  ransomFull: 3,
  // ---- Window «Механики и командная игра» (docs/rules-2/false-flag-3.md): the author's edit of «Ложный флаг» (09.12).
  ambushAsk: 0, // 1: the flag opens at ANY Company Volley at its ship in the Company turn (once a Legend), as the Pirates' answer in the Reaction window before the damage (action openFlag)
  depthReach: 0, // 1: «Удар из глубины» only at a shooter in the surfacing ship's reach (fields with distance: Д, the sea map)
  depthDutch: 0, // 1: «Удар из глубины» — only a ship that can dive («Погружение», the Flying Dutchman) plays it (the theme: only the Dutchman dives)
  ambushLoneFirst: 1, // «Ложный флаг» 3: a lone Pirate ship opens the flag only at the first Volley at it (as П2; the critic of 15.12)
  ambushOpenAt: 3, // the site's bot opens the flag when the Volley deals this much or would sink the ship
};

export function l3n(s: GameState, key: string): number {
  return s.redesign?.legend3?.n?.[key] ?? L3_NUMBERS[key];
}

const PIRATES: Side = 'ПИРАТЫ';
const COMPANY: Side = 'КОМПАНИЯ';

function l3(s: GameState): L3State {
  return ((s.r2 ??= {}).l3 ??= {});
}

function turnL3(s: GameState): L3Turn {
  return (s.turn.l3 ??= {});
}

function volleyed(s: GameState, data: GameData, ship: ShipState): boolean {
  return (s.turn.volleys[ship.code] ?? 0) >= shipData(data, ship.code).volleysPerTurn || s.turn.dived.includes(ship.code);
}

/** The kind of the team Legend of the side in this game, or undefined. */
export function l3Kind(s: GameState, side: Side): string | undefined {
  const r = s.redesign?.legend3;
  return r ? (side === PIRATES ? r.p : r.c) : undefined;
}

/** Takes the named cards from the hands of the team's ships (afloat or not) into the discard; returns how many. */
function giveCards(ctx: Ctx, side: Side, cards: string[]): number {
  const { s } = ctx;
  if (new Set(cards).size !== cards.length) throw new RuleError('Одна карта дважды');
  for (const c of cards) {
    const holder = Object.values(s.ships).find((x) => x.side === side && x.hand.includes(c));
    if (!holder) throw new RuleError('Карты нет на руках у команды');
    holder.hand.splice(holder.hand.indexOf(c), 1);
    discard(ctx, c);
  }
  return cards.length;
}

/**
 * The team Legend of the variant, played by the seat's ship in its own turn: a card play of that ship, the charges go
 * back to 0 (as legend2 of rules2.ts).
 */
export function legend3(ctx: Ctx, seat: string, full: boolean, target?: string, cards: string[] = [], n = 0): void {
  const { s, data } = ctx;
  const rule = s.redesign?.legend2;
  const kinds = s.redesign?.legend3;
  if (!rule || !kinds) throw new RuleError('В этом варианте нет командной Легенды');
  const ship = getShip(s, seat);
  const side = ship.side;
  if (side !== s.active || ship.sunk) throw new RuleError('Командную Легенду играет корабль на плаву в свой ход');
  const need = full ? rule.full : rule.weak;
  if (charges(s, side) < need) throw new RuleError(`Нужно ${need} зарядов`);
  const kind = side === PIRATES ? kinds.p : kinds.c;
  const ally = aliveShips(s, side).find((x) => x.code !== seat);
  const enemy = (code?: string) => {
    if (!code) throw new RuleError('Назовите вражеский корабль');
    const t = getShip(s, code);
    if (t.side === side || t.sunk || t.submerged) throw new RuleError('Нужен вражеский корабль на плаву');
    return t;
  };
  const max = (weak: string, strong: string) => l3n(s, full ? strong : weak);
  let given = 0;
  // Checks first: nothing changes when the engine refuses.
  switch (kind) {
    case 'barrel':
      if (volleyed(s, data, ship)) throw new RuleError('Пороховая бочка — до Залпа этого корабля');
      if (cards.length < 1 || cards.length > max('barrelWeak', 'barrelFull')) throw new RuleError('Столько карт в бочку не положить');
      break;
    case 'reserve':
      if (cards.length < 1 || cards.length > max('reserveWeak', 'reserveFull')) throw new RuleError('Столько карт в резерв не положить');
      break;
    case 'wager': {
      const t = enemy(target);
      if (!full && l3n(s, 'wagerOnlyFull')) throw new RuleError('Ставка — только полная');
      if (l3n(s, 'wagerV2') && s.teams[side].powder < l3n(s, 'wagerStake')) throw new RuleError('Ставка — Порох вперёд');
      const min = full ? Math.max(l3n(s, 'wagerMin'), l3n(s, 'wagerFullMin')) : l3n(s, 'wagerMin');
      if (t.tracks.hull < min) throw new RuleError(`Ставка — только на корабль с Корпусом ${min} или больше`);
      break;
    }
    case 'fireship':
      enemy(target);
      break;
    case 'boarding': {
      const t = enemy(target);
      if (t.pos !== ship.pos) throw new RuleError('Абордаж — корабль напротив');
      if (isRange(s) && rangeOf(s) !== 2) throw new RuleError('Абордаж — только «Борт к борту»');
      if (!boardable(s, ship, t)) throw new RuleError('Абордаж — только сцепленный корабль (с прошлого хода)');
      if (l3n(s, 'boardV2') ? volleyed(s, data, ship) : aliveShips(s, side).some((x) => volleyed(s, data, x))) throw new RuleError('Абордаж — вместо Залпа');
      const per = l3n(s, full ? 'boardFull' : 'boardWeak');
      for (const x of Object.values(s.ships).filter((y) => y.side === side)) {
        if (cards.filter((c) => x.hand.includes(c)).length > per) throw new RuleError(`Каждый игрок кладёт не больше ${per} карт`);
      }
      break;
    }
    case 'flagfire':
      if (ship.submerged) throw new RuleError('Корабль под водой');
      if (l3n(s, 'flagNoRepeat') && s.r2?.l3?.flagRound === s.round - 1) throw new RuleError('Флагман — не два хода подряд');
      break;
    case 'ransom':
      enemy(target);
      break;
    case 'deal': {
      const t = enemy(target);
      if (ship.submerged || ship.tracks.guns <= 0 || ship.parley) throw new RuleError('Корабль Легенды должен мочь стрелять');
      if (l3n(s, 'dealInstead') && volleyed(s, data, ship)) throw new RuleError('Предложение — вместо Залпа этого корабля');
      if (seaKey(ctx) === 'fog' && t.pos !== ship.pos) throw new RuleError('Туман: по диагонали не выстрелить');
      if (n < 1 || n > max('dealWeak', 'dealFull') || s.teams[side].powder < n) throw new RuleError('Такую взятку не дать');
      break;
    }
    case 'depth':
      if (l3n(s, 'depthDutch') && !hasAbility(data, ship, ABILITY.dive)) throw new RuleError('Нырять умеет только «Летучий голландец»');
      if (ship.submerged || volleyed(s, data, ship)) throw new RuleError('Уйти под воду — вместо Залпа этого корабля');
      if (!ally || ally.submerged) throw new RuleError('Нужен союзник на плаву');
      if (ship.lastDive === s.round - 1) throw new RuleError('Не два хода подряд');
      if (s.turn.dived.length > 0) throw new RuleError('Союзник уже под водой');
      if (ship.parley || ship.tracks.guns <= 0) throw new RuleError('Корабль Легенды должен мочь стрелять');
      if (l3n(s, 'depthPayNow') && s.teams[side].powder < 1) throw new RuleError('Нужен 1 Порох');
      break;
    case 'ambush':
      if (l3n(s, 'ambushTokens')) {
        const f = getShip(s, target ?? seat);
        if (f.side !== side || f.sunk) throw new RuleError('Флаг — у своего корабля на плаву');
      }
      break;
    case 'hook': {
      const t = enemy(target);
      if (t.pos !== ship.pos) throw new RuleError('Крюк — только на корабль напротив');
      break;
    }
    case 'frigate': {
      const t = getShip(s, target ?? seat);
      if (t.side !== side || t.sunk) throw new RuleError('Фрегат встаёт рядом со своим кораблём на плаву');
      break;
    }
    case 'relay':
    case 'flagship':
      if (volleyed(s, data, ship)) throw new RuleError('Корабль уже дал Залп');
      if (ally && volleyed(s, data, ally) && kind === 'flagship') throw new RuleError('Союзник уже дал Залп');
      break;
  }
  const steps = useCardPlay(ctx, seat, seat);
  s.r2!.charges![side] = 0;
  const t = turnL3(s);
  const st = l3(s);
  (st.played ??= {})[side] = (st.played[side] ?? 0) + 1;
  switch (kind) {
    case 'barrel': {
      // A Reaction in the barrel counts more: the team gives up its defence in the enemy turn.
      const bonus = cards.reduce((sum, c) => sum + (cardByCode(data, c).type === 'РЕАКЦИЯ' ? l3n(s, 'barrelReaction') : 1), 0);
      given = giveCards(ctx, side, cards);
      s.turn.boost = { ship: seat, n: bonus };
      const nr = l3n(s, 'barrelNoReact');
      if (nr === 0 || (nr === 2 && !full)) (s.r2!.l3 ??= {}).barrelReact = seat;
      break;
    }
    case 'reserve':
      given = giveCards(ctx, side, cards);
      st.reserve = given;
      break;
    case 'wager':
      t.wager = { target: target!, full };
      if (l3n(s, 'wagerV2')) {
        t.wager.stake = l3n(s, 'wagerStake');
        pay(ctx, side, t.wager.stake, 'ability');
      }
      break;
    case 'ransom':
      ransom(ctx, getShip(s, target!), full);
      break;
    case 'ranks':
      st.ranks = { full };
      break;
    case 'hook': {
      // Nobody answers the Volleys at the hooked enemy; full — the boarding (Crew) and the risk of the hit back.
      t.hook = { target: target!, ship: ally ? seat : '', n: max('hookWeak', 'hookFull') };
      if (l3n(s, 'hookV2')) {
        t.hook = { target: target!, ship: ally ? seat : '', n: full ? l3n(s, 'hookPlus') : 0, first: !full };
        st.hookRisk = seat;
        break;
      }
      if (full) {
        st.hookBack = { from: target!, to: seat };
        steps.push({ k: 'damage', ship: target!, track: 'crew', n: l3n(s, 'hookCrew'), src: seat });
      }
      break;
    }
    case 'line':
      st.line = { full };
      break;
    case 'fireship': {
      // The crew of the fireship: one card from the ally's hand (a lone ship gives its own).
      const giver = ally && ally.hand.length > 0 ? ally : ship;
      const card = cards.find((c) => giver.hand.includes(c)) ?? giver.hand[0];
      if (card) given = giveCards(ctx, side, [card]);
      addFire(ctx, target!, max('fireWeak', 'fireFull'));
      if (full) steps.push({ k: 'damage', ship: target!, track: 'hull', n: l3n(s, 'fireHull'), src: seat });
      break;
    }
    case 'frigate':
      st.frigate = { ship: target ?? seat, hull: max('frigateWeak', 'frigateFull') };
      break;
    case 'byShip':
      byShip(ctx, ship, full);
      break;
    case 'ambush':
    case 'crossfire':
      // «Ложный флаг» 2: a lone ship has the weak version only.
      st.trap = { side, full: full && (kind !== 'ambush' || !l3n(s, 'ambushTokens') || !!ally), ...(kind === 'ambush' && l3n(s, 'ambushTokens') ? { flag: target ?? seat } : {}) };
      break;
    case 'flagfire':
      st.flag = { ship: seat, n: max('flagWeak', 'flagFull') };
      st.flagRound = s.round;
      break;
    case 'boarding':
      given = boarding(ctx, ship, getShip(s, target!), full, cards);
      break;
    case 'deal':
      deal(ctx, ship, getShip(s, target!), n, full);
      break;
    case 'depth':
      // The ship goes under water instead of its Volley (as «Погружение»); it surfaces at the Company's turn as usual.
      ship.submerged = true;
      ship.fires = 0;
      ship.lastDive = s.round;
      s.turn.dived.push(seat);
      st.depth = { ship: seat, n: max('depthWeak', 'depthFull'), round: s.round };
      // The board's events (the animations follow them, window «Анимации»): the dive and the Powder laid on the board.
      ctx.events.push({ type: 'dived', ship: seat });
      if (l3n(s, 'depthPayNow')) {
        pay(ctx, side, 1, 'ability');
      }
      break;
    case 'smoke':
      st.smoke = { full };
      break;
    case 'relay':
      // The ship gives its Volley to the ally: the ally fires once more (a lone ship fires twice itself).
      s.turn.volleys[seat] = shipData(data, seat).volleysPerTurn;
      if (ally) {
        s.turn.volleys[ally.code] = (s.turn.volleys[ally.code] ?? 0) - 1;
        if (full) s.turn.boost = { ship: ally.code, n: l3n(s, 'relayFull') };
      } else {
        s.turn.volleys[seat] -= 1;
        if (full) s.turn.boost = { ship: seat, n: l3n(s, 'relayFull') };
      }
      break;
    case 'flagship':
      if (ally) {
        s.turn.volleys[seat] = shipData(data, seat).volleysPerTurn;
        t.relay = { ship: ally.code, n: ship.tracks.guns + (full ? l3n(s, 'flagshipFull') : 0), noReact: full };
      } else t.relay = { ship: seat, n: 1, noReact: full };
      break;
  }
  ctx.events.push({ type: 'legend3', side, ship: seat, kind, full, round: s.round, cards: given, target: target ?? null });
  if (steps.length > 0) pushSteps(s, ...steps);
}

/**
 * «На абордаж всей командой»: both Pirate ships give up their Volleys; every player of both teams puts 0–2 cards (full
 * 0–3) in the fist, all open at once. The Pirates' strength = the boarding ship's Crew + their cards; the Company's = the
 * target's Crew + its cards. Pirates stronger — the target loses boardMul × the difference of Hull (at least boardMin) and
 * 1 Crew; otherwise the boarding ship loses boardLoss Crew. Every card opened goes to the discard. In bot games the Company
 * picks its fists here: each of its players puts a random number of its cheapest cards (a mixed strategy).
 */
function boarding(ctx: Ctx, ship: ShipState, target: ShipState, full: boolean, cards: string[]): number {
  const { s, data } = ctx;
  if (l3n(s, 'boardV2')) return boarding2(ctx, ship, target, full, cards);
  for (const x of aliveShips(s, ship.side)) s.turn.volleys[x.code] = shipData(data, x.code).volleysPerTurn;
  const per = l3n(s, full ? 'boardFull' : 'boardWeak');
  const mine = giveCards(ctx, ship.side, cards);
  const theirs: string[] = [];
  const defenders = Object.values(s.ships).filter((y) => y.side === target.side && (l3n(s, 'boardTargetOnly') ? y.code === target.code : true));
  for (const x of defenders) {
    const k = Math.min(x.hand.length, l3n(s, 'boardCompanyMax') ? per : ctx.rng.int(per + 1));
    theirs.push(...[...x.hand].sort((a, b) => cardByCode(data, a).v - cardByCode(data, b).v).slice(0, k));
  }
  giveCards(ctx, target.side, theirs);
  const p = ship.tracks.crew + mine;
  const c = target.tracks.crew + theirs.length;
  ctx.events.push({ type: 'legend3fx', side: ship.side, what: p > c ? 'boardWon' : 'boardLost', n: p - c });
  const steps: Step[] =
    p > c
      ? [
          { k: 'damage', ship: target.code, track: 'hull', n: Math.max(l3n(s, 'boardMin'), l3n(s, 'boardMul') * (p - c)), src: ship.code },
          { k: 'damage', ship: target.code, track: 'crew', n: 1, src: ship.code },
        ]
      : [{ k: 'damage', ship: ship.code, track: 'crew', n: l3n(s, 'boardLoss'), src: target.code }];
  pushSteps(s, ...steps);
  return mine;
}

/**
 * «На абордаж всей командой» 2 (window «Легенда 4»): only the boarding ship gives up its Volley. Fists: each Pirate player
 * 0–2 cards (full 0–3), the target's player 0–2, its ally 0–boardAlly; a Reaction counts boardReaction, any other card 1.
 * Pirates stronger — the target loses the difference of Hull (at least 2, at most boardCap / boardCapFull) and 1 Crew, and
 * the boarding player takes 1 opened Company card; equal — both ships lose 1 Crew; weaker — the boarding ship loses
 * boardLoss Crew and the target's player takes 1 opened Pirate card. The other opened cards go to the discard. In bot
 * games the Company's fists are random (a mixed strategy) of its cheapest cards.
 */
function boarding2(ctx: Ctx, ship: ShipState, target: ShipState, full: boolean, cards: string[]): number {
  const { s, data } = ctx;
  s.turn.volleys[ship.code] = shipData(data, ship.code).volleysPerTurn;
  const value = (c: string) => (cardByCode(data, c).type === 'РЕАКЦИЯ' ? l3n(s, 'boardReaction') : 1);
  const cheapest = (x: ShipState, k: number) => [...x.hand].sort((a, b) => cardByCode(data, a).v - cardByCode(data, b).v).slice(0, Math.min(k, x.hand.length));
  const defend = l3n(s, 'boardDefend') > 0;
  const cap = l3n(s, full ? 'boardCapFull' : 'boardCap');
  // A sensible defence: the target puts its whole fist; when the boarding can sink it or bring it low, Reactions go first.
  const strongest = (x: ShipState, k: number) => [...x.hand].sort((a, b) => value(b) - value(a) || cardByCode(data, a).v - cardByCode(data, b).v).slice(0, Math.min(k, x.hand.length));
  const theirs: string[] = defend
    ? (target.tracks.hull <= cap + 3 ? strongest : cheapest)(target, l3n(s, 'boardWeak'))
    : cheapest(target, ctx.rng.int(l3n(s, 'boardWeak') + 1));
  const ally = Object.values(s.ships).find((y) => y.side === target.side && y.code !== target.code && !y.sunk);
  if (ally) theirs.push(...cheapest(ally, defend ? l3n(s, 'boardAlly') : ctx.rng.int(l3n(s, 'boardAlly') + 1)));
  if (l3n(s, 'boardDrawCost')) {
    const less = (s.r2!.l3!.drawLess ??= {});
    for (const c of [...cards, ...theirs]) {
      const holder = Object.values(s.ships).find((x) => x.hand.includes(c));
      if (holder) less[holder.code] = (less[holder.code] ?? 0) + 1;
    }
  }
  const p = ship.tracks.crew + cards.reduce((n, c) => n + value(c), 0);
  const c = target.tracks.crew + theirs.reduce((n, x) => n + value(x), 0);
  // The winner takes the best opened card of the loser (a Reaction first); the rest go to the discard.
  const take = (from: string[], to: ShipState) => {
    const best = [...from].sort((a, b) => value(b) - value(a) || cardByCode(data, b).v - cardByCode(data, a).v)[0];
    if (!best) return from;
    const holder = Object.values(s.ships).find((x) => x.hand.includes(best))!;
    holder.hand.splice(holder.hand.indexOf(best), 1);
    to.hand.push(best);
    return from.filter((x) => x !== best);
  };
  let mine = cards;
  let other = theirs;
  if (p > c) other = take(theirs, ship);
  else if (p < c) mine = take(cards, target);
  const given = giveCards(ctx, ship.side, mine);
  giveCards(ctx, target.side, other);
  ctx.events.push({ type: 'legend3fx', side: ship.side, what: p > c ? 'boardWon' : p === c ? 'boardDraw' : 'boardLost', n: p - c });
  const steps: Step[] =
    p > c
      ? [
          { k: 'damage', ship: target.code, track: 'hull', n: l3n(s, 'boardFixed') ? cap : Math.min(cap, Math.max(l3n(s, 'boardMin'), p - c)), src: ship.code },
          { k: 'damage', ship: target.code, track: 'crew', n: l3n(s, 'boardWinCrew'), src: ship.code },
        ]
      : p === c
        ? [
            { k: 'damage', ship: target.code, track: 'crew', n: 1, src: ship.code },
            { k: 'damage', ship: ship.code, track: 'crew', n: 1, src: target.code },
          ]
        : [{ k: 'damage', ship: ship.code, track: 'crew', n: l3n(s, 'boardLoss'), src: target.code }];
  pushSteps(s, ...steps);
  return given;
}

/** «Исполнитель задаёт эффект»: which ship plays decides the version. */
function byShip(ctx: Ctx, ship: ShipState, full: boolean): void {
  const { s, data } = ctx;
  const t = turnL3(s);
  switch (ship.code) {
    case 'Ж': // «Лихой манёвр»: no diagonal penalty this turn; full — the joint volley +1 more.
      s.turn.noDiag = true;
      if (full) t.jointPlus = 1;
      return;
    case 'М': // «Греческий огонь»: every Volley of the team sets 1 Fire; full — and +1.
      t.fireAll = true;
      if (full) s.turn.volleyBonus += 1;
      return;
    case 'И': // «Казна флота»: Powder; full — and each ship plays one card more.
      addPowder(ctx, ship.side, l3n(s, 'treasuryWeak'), 'card');
      if (full) for (const x of aliveShips(s, ship.side)) s.turn.limit[x.code] = (s.turn.limit[x.code] ?? 0) + 1;
      return;
    case 'Г': // «Призрачная команда»: each ship repairs Hull; full — and Crew, and a Soul.
      for (const x of aliveShips(s, ship.side)) {
        restore(ctx, x.code, 'hull', l3n(s, 'repairWeak'));
        if (full) restore(ctx, x.code, 'crew', l3n(s, 'repairCrew'));
      }
      if (full) ship.souls = Math.min(shipData(data, ship.code).souls ?? 0, ship.souls + 1);
      return;
  }
}

/** At the start of a team's turn: what the team put on the table in its last turn ends. */
export function l3StartTurn(s: GameState, side: Side, ctx?: Ctx): void {
  const st = s.r2?.l3;
  if (!st) return;
  if (side === COMPANY) {
    st.reserve = 0;
    st.ranks = undefined;
    st.line = undefined;
    st.flag = undefined;
    st.smoke = undefined;
    // «Удар из глубины»: not surfaced in the Pirates' turn — the ship surfaces now (the round stays: no dive twice in a row).
    if (st.depth) {
      // The Powder laid on the board for the strike goes back to the Hold when the ship did not strike.
      // The Powder goes back with its event when the turn's context is given (the animations follow the events).
      if (!st.depth.used && l3n(s, 'depthPayNow')) {
        if (ctx) addPowder(ctx, COMPANY, 1, 'card');
        else s.teams[COMPANY].powder = Math.min(8, s.teams[COMPANY].powder + 1);
      }
      st.depth.used = true;
      const d = getShip(s, st.depth.ship);
      if (d.submerged && !d.sunk) {
        d.submerged = false;
        ctx?.events.push({ type: 'surfaced', ship: d.code, strike: true });
      }
    }
    if (st.hookRisk && !s.turn.noReact.includes(st.hookRisk)) s.turn.noReact.push(st.hookRisk);
  } else {
    st.hookRisk = undefined;
    st.hookBack = undefined;
    st.barrelReact = undefined;
  }
  if (st.trap?.side === side) st.trap = undefined;
  if (st.frigate && getShip(s, st.frigate.ship).sunk) st.frigate = undefined;
}

/**
 * What the variants add to a Volley at `target` (the engine's aim and the bots' estimate): extra damage, no diagonal
 * penalty, no Reactions, or a Volley that cannot be fired at all.
 */
export function l3VolleyMod(s: GameState, shooter: ShipState, target: ShipState): { n: number; noDiag: boolean; noReact: boolean; forbidden: boolean } {
  const out = { n: 0, noDiag: false, noReact: false, forbidden: false };
  if (!s.redesign?.legend3) return out;
  const t = s.turn.l3;
  const st = s.r2?.l3;
  const diagonal = shooter.pos !== target.pos;
  if (t?.ransom && t.ransom.target === target.code && shooter.side === PIRATES) {
    if (t.ransom.paid) out.forbidden = true;
    else out.noReact = true;
  }
  if (t?.wager && t.wager.target === target.code && shooter.side === PIRATES) {
    if (!t.wager.used) out.n += !t.wager.full && l3n(s, 'wagerWeak') ? l3n(s, 'wagerWeak') : l3n(s, 'wagerBonus');
    if (t.wager.full) out.noReact = true;
  }
  if (t?.hook && t.hook.target === target.code) {
    if (!t.hook.first || !t.hook.used) out.noReact = true;
    if (t.hook.ship !== shooter.code && !t.hook.plusUsed) out.n += t.hook.n;
  }
  if (st?.hookBack && st.hookBack.from === shooter.code && st.hookBack.to === target.code) out.n += l3n(s, 'hookBack');
  if (st?.line && shooter.side === PIRATES && diagonal) out.n -= l3n(s, st.line.full ? 'lineDiag' : 'lineWeakDiag');
  const flag = st?.flag ? getShip(s, st.flag.ship) : undefined;
  if (flag && shooter.side === PIRATES && !flag.sunk && !flag.submerged) {
    if (target.code !== flag.code) out.forbidden = true;
    else out.n -= st!.flag!.n;
  }
  if (st?.ranks && target.side === COMPANY && aliveShips(s, COMPANY).length === 1) out.n -= st.ranks.full ? 2 : 1;
  else if (st?.ranks?.full && target.side === COMPANY) out.n -= l3n(s, 'ranksFull');
  if (t?.relay && t.relay.ship === shooter.code && !t.relay.used) {
    out.n += t.relay.n;
    out.noDiag = true;
    if (t.relay.noReact) out.noReact = true;
  }
  return out;
}

/** The engine's aim (volley.ts): adds the terms of the variants to the declared Volley. */
export function l3Aim(ctx: Ctx, v: VolleyState): void {
  const { s } = ctx;
  if (!s.redesign?.legend3) return;
  const shooter = getShip(s, v.shooter);
  const target = getShip(s, v.target);
  const m = l3VolleyMod(s, shooter, target);
  if (m.n) v.adjust.push({ what: 'Командная Легенда', n: m.n, src: { kind: 'flags' } });
  if (m.noDiag) v.lineNoDiag = true;
  if (m.noReact) v.noReact = true;
  const t = s.turn.l3;
  // Window «Легенда 4»: the bonuses that go to one Volley only.
  if (t?.wager && t.wager.target === target.code && shooter.side === PIRATES && t.wager.stake !== undefined) t.wager.used = true;
  if (t?.hook && t.hook.target === target.code) {
    t.hook.used = true;
    if (l3n(s, 'hookV2') && m.n && t.hook.ship !== shooter.code) t.hook.plusUsed = true;
  }
  if (t?.ransom && t.ransom.full && !t.ransom.paid && v.joint && t.ransom.target === target.code) v.adjust.push({ what: 'Выкуп по Кодексу', n: 1, src: { kind: 'flags' } });
  if (t?.relay && t.relay.ship === shooter.code && !t.relay.used) t.relay.used = true;
  if (t?.jointPlus && v.joint) v.adjust.push({ what: 'Лихой манёвр', n: t.jointPlus, src: { kind: 'flags' } });
}

/** «Линия баталии» in full: why the Pirates cannot fire at this ship now, or null. */
export function l3TargetRefusal(s: GameState, shooter: ShipState, target: ShipState): string | null {
  if (!s.redesign?.legend3) return null;
  if (!l3VolleyMod(s, shooter, target).forbidden) return null;
  if (s.turn.l3?.ransom?.paid && s.turn.l3.ransom.target === target.code) return 'Выкуп заплачен: по этому кораблю Залпов нет';
  if (s.r2?.l3?.flag) return 'Флагман принимает огонь: Залпы — только по нему';
  return 'Залп запрещён командной Легендой';
}

/** «Линия баталии»: the Pirates do not change places (Regroup, «Меч Тритона») until the Company's next turn. */
export function l3SwapRefusal(s: GameState, side: Side): string | null {
  return side === PIRATES && s.r2?.l3?.line ? 'Линия баталии: Пираты не меняются местами' : null;
}

/**
 * When an enemy Volley is declared at the armed team: «Ложный флаг» (Pirates) — weak: −n to the first big Volley; full:
 * the Volley is cancelled and the target's ally fires back. «Встречный огонь» (Company) — the other ship fires at the
 * shooter before the damage (a sunk shooter does not fire). Returns the steps to put before the Volley's own.
 */
export function l3Declare(ctx: Ctx, v: VolleyState, damage: number): Step[] {
  const { s, data } = ctx;
  smokeScreen(ctx, v);
  depthBefore(ctx, v, damage);
  if (v.cancelled) return [];
  const trap = s.r2?.l3?.trap;
  const target = getShip(s, v.target);
  if (!trap || trap.side !== target.side || trap.side === s.active) return [];
  const shooter = getShip(s, v.shooter);
  const ours = aliveShips(s, trap.side).filter((x) => !x.submerged && !x.adrift);
  const answer = ours.find((x) => x.code !== target.code) ?? (ours.includes(target) ? target : undefined);
  if (trap.side === PIRATES && trap.flag) {
    if (!l3n(s, 'ambushAsk')) return falseFlag(ctx, v, damage, trap.flag, trap.full);
    // «Ложный флаг» 3: the Volleys at the flag ship are counted — a lone ship opens it only at the first (the critic).
    if (v.target === trap.flag && !v.noReact) trap.uses = (trap.uses ?? 0) + 1;
    return [];
  }
  if (trap.side === PIRATES) {
    const other = ours.find((x) => x.code !== target.code);
    if (!trap.full) {
      // «Ложный флаг» weak: the Volley goes into the other Pirate ship. In bot games: when that ship has more Hull and
      // the Volley is 3 or more or would sink the target.
      if (!other || (damage < 3 && damage < target.tracks.hull) || other.tracks.hull <= target.tracks.hull) return [];
      if (seaKey(ctx) === 'fog' && other.pos !== shooter.pos) return [];
      s.r2!.l3!.trap = undefined;
      ctx.events.push({ type: 'legend3fx', side: trap.side, what: 'ambush', n: 1 });
      aim(ctx, v, other.code);
      return [];
    }
    s.r2!.l3!.trap = undefined;
    v.cancelled = true;
    ctx.events.push({ type: 'legend3fx', side: trap.side, what: 'ambushFull', n: 0 });
    if (!answer || answer.tracks.guns <= 0) return [];
    return [{ k: 'damage', ship: shooter.code, track: shipData(data, answer.code).defaultTrack, n: answer.tracks.guns, src: answer.code }];
  }
  // «Встречный огонь»: the answering ship hits the shooter's Guns before the damage; the Volley weakens at once.
  s.r2!.l3!.trap = undefined;
  if (!answer || answer.tracks.guns <= 0 || answer.parley) return [];
  const n = l3n(s, 'crossFixed') ? l3n(s, 'crossFixed') + (trap.full ? l3n(s, 'crossFull') : 0) : Math.max(0, answer.tracks.guns + (trap.full ? l3n(s, 'crossFull') : -l3n(s, 'crossWeak')));
  ctx.events.push({ type: 'legend3fx', side: trap.side, what: 'crossfire', n });
  dealDamage(ctx, shooter.code, 'guns', n, answer.code);
  v.guns = shooter.tracks.guns;
  if (shooter.sunk) v.cancelled = true;
  return [];
}

/**
 * «Дымовая завеса»: the Pirates declare their Volley at a place; the Company had hidden its ships there, so in bot games
 * (a mixed choice) the ship at that place is the other one half of the time: the ships swap places and the Volley hits
 * the one now there. Weak — the first Pirate Volley only; full — every one (the Company hides them anew each time).
 */
function smokeScreen(ctx: Ctx, v: VolleyState): void {
  const { s } = ctx;
  const sm = s.r2?.l3?.smoke;
  if (!sm || sm.used || s.active !== PIRATES || getShip(s, v.target).side !== COMPANY) return;
  if (!sm.full) sm.used = true;
  const [a, b] = aliveShips(s, COMPANY);
  if (!a || !b || a.submerged || b.submerged || ctx.rng.next() < 0.5) return;
  const target = getShip(s, v.target);
  const other = target.code === a.code ? b : a;
  [a.pos, b.pos] = [b.pos, a.pos];
  ctx.events.push({ type: 'legend3fx', side: COMPANY, what: 'smoke', n: 1 });
  aim(ctx, v, other.code);
}

/**
 * «Выкуп по Кодексу»: the Pirates name a Company ship; the Company pays ransomWeak/Full Powder (no Pirate Volleys at it
 * this turn) or fights (no Reactions on the Volleys at it; full — the joint volley at it +1 more). In bot games the Company
 * pays when it has the Powder and the Pirates' Volleys could sink the ship.
 */
function ransom(ctx: Ctx, target: ShipState, full: boolean): void {
  const { s, data } = ctx;
  const cost = l3n(s, full ? 'ransomFull' : 'ransomWeak');
  const sh = aliveShips(s, PIRATES).filter((x) => x.tracks.guns > 0 && !x.parley && !s.turn.volleys[x.code]);
  const threat = sh.reduce((n, x) => n + Math.max(0, x.tracks.guns - (x.pos !== target.pos ? 1 : 0)) + 1, 0) + (sh.length === 2 ? data.rules.jointBonus + (full ? 1 : 0) : 0);
  const paid = s.teams[COMPANY].powder >= cost && threat >= target.tracks.hull - 1;
  (s.turn.l3 ??= {}).ransom = { target: target.code, paid, full };
  ctx.events.push({ type: 'legend3fx', side: PIRATES, what: paid ? 'ransomPaid' : 'ransomFight', n: paid ? cost : 0 });
  if (paid) {
    pay(ctx, COMPANY, cost, 'ability');
    addPowder(ctx, PIRATES, cost, 'card');
  }
}

/**
 * «Деловое предложение»: the Company offers `bribe` Powder for the named Pirate ship. In bot games the Pirates decide: they
 * take it when the refusal Volley would sink the ship or costs them more than the Volley they lose (its Guns + 1) less the
 * bribe. Taken — the Powder is theirs and the ship gives no Volleys until the end of their next turn («Право на
 * переговоры»); refused — the Legend ship fires an extra Volley at it at once: no Powder, no Charge, no Reactions.
 */
function deal(ctx: Ctx, ship: ShipState, target: ShipState, bribe: number, full: boolean): void {
  const { s, data } = ctx;
  const refuse = Math.max(0, ship.tracks.guns - (ship.pos !== target.pos ? 1 : 0) - l3n(s, 'dealMinus'));
  // dealAnswer: the Pirates weigh the whole refusal (with the full +1) against a lost Volley with an average Charge.
  const hit = refuse + (l3n(s, 'dealAnswer') && full ? l3n(s, 'dealPlus') : 0);
  const take = l3n(s, 'dealAnswer')
    ? hit >= target.tracks.hull || target.tracks.guns + 2 - bribe < hit
    : refuse >= target.tracks.hull || target.tracks.guns + data.rules.jointBonus - bribe < refuse;
  ctx.events.push({ type: 'legend3fx', side: ship.side, what: take ? 'dealTaken' : 'dealRefused', n: bribe });
  if (l3n(s, 'dealInstead')) s.turn.volleys[ship.code] = shipData(data, ship.code).volleysPerTurn;
  if (take) {
    pay(ctx, ship.side, bribe, 'ability');
    addPowder(ctx, target.side, bribe, 'card');
    target.parley = true;
    return;
  }
  // The refusal Volley: the Legend ship's Guns (−1 at the diagonal, +dealPlus in full), nothing else, no Reactions.
  ctx.events.push({ type: 'legend3fx', side: ship.side, what: 'dealShot', n: refuse + (full ? l3n(s, 'dealPlus') : 0) });
  dealDamage(ctx, target.code, 'hull', refuse + (full ? l3n(s, 'dealPlus') : 0), ship.code);
}

/**
 * After a Pirate Volley has dealt its damage: «Удар из глубины» — the Company ship under water may surface and fire at
 * the shooter (Guns +n, no diagonal penalty, no Reactions, 1 Powder). In bot games: when that sinks the shooter or when
 * no other Pirate Volley can come this turn.
 */
export function l3AfterVolley(ctx: Ctx, v: VolleyState): void {
  const { s, data } = ctx;
  const d = s.r2?.l3?.depth;
  if (!d || d.used || s.active !== PIRATES || l3n(s, 'depthBefore')) return;
  const ship = getShip(s, d.ship);
  const shooter = getShip(s, v.shooter);
  const cost = l3n(s, 'depthPayNow') ? 0 : 1;
  if (!ship.submerged || ship.sunk || shooter.sunk || ship.tracks.guns <= 0 || s.teams[COMPANY].powder < cost) return;
  if (seaKey(ctx) === 'fog' && ship.pos !== shooter.pos) return;
  // Window «Механики» (cells): the ship surfaces at a shooter in its reach only (on the old field everyone is in reach).
  if (l3n(s, 'depthReach') && !inReach(s, ship, shooter)) return;
  const dmg = ship.tracks.guns + d.n;
  const more = aliveShips(s, PIRATES).some((x) => x.code !== shooter.code && x.tracks.guns > 0 && !x.parley && (s.turn.volleys[x.code] ?? 0) < shipData(data, x.code).volleysPerTurn);
  if (dmg < shooter.tracks.hull && more) return;
  d.used = true;
  ship.submerged = false;
  ctx.events.push({ type: 'surfaced', ship: ship.code, strike: true });
  pay(ctx, COMPANY, cost, 'ability');
  ctx.events.push({ type: 'legend3fx', side: COMPANY, what: 'depth', n: dmg });
  dealDamage(ctx, shooter.code, 'hull', dmg, ship.code);
}

/**
 * «Удар из глубины», surfacing before the damage: a Pirate Volley is declared; the Company ship under water surfaces and
 * fires at the shooter first (Guns +n, 1 Powder). A shooter it sinks does not fire. In bot games: when the strike sinks
 * the shooter, when the Volley would sink its target, or when no other Pirate Volley can come this turn.
 */
function depthBefore(ctx: Ctx, v: VolleyState, damage: number): void {
  const { s, data } = ctx;
  const d = s.r2?.l3?.depth;
  if (!d || d.used || s.active !== PIRATES || !l3n(s, 'depthBefore')) return;
  const ship = getShip(s, d.ship);
  const shooter = getShip(s, v.shooter);
  const target = getShip(s, v.target);
  const cost = l3n(s, 'depthPayNow') ? 0 : 1;
  if (!ship.submerged || ship.sunk || shooter.sunk || ship.tracks.guns <= 0 || s.teams[COMPANY].powder < cost) return;
  if (seaKey(ctx) === 'fog' && ship.pos !== shooter.pos) return;
  // Window «Механики» (cells): the ship surfaces at a shooter in its reach only (on the old field everyone is in reach).
  if (l3n(s, 'depthReach') && !inReach(s, ship, shooter)) return;
  const dmg = ship.tracks.guns + d.n;
  const more = aliveShips(s, PIRATES).some((x) => x.code !== shooter.code && x.tracks.guns > 0 && !x.parley && (s.turn.volleys[x.code] ?? 0) < shipData(data, x.code).volleysPerTurn);
  if (dmg < shooter.tracks.hull && damage < target.tracks.hull && more) return;
  d.used = true;
  ship.submerged = false;
  ctx.events.push({ type: 'surfaced', ship: ship.code, strike: true });
  pay(ctx, COMPANY, cost, 'ability');
  ctx.events.push({ type: 'legend3fx', side: COMPANY, what: 'depth', n: dmg });
  dealDamage(ctx, shooter.code, 'hull', dmg, ship.code);
  if (shooter.sunk) v.cancelled = true;
}

/**
 * «Ложный флаг» 2: a Company Volley is declared at a Pirate ship. At the ship with the blank nothing happens. At the ship
 * with the flag the Pirates open it (in bot games: when the Volley deals 3 or more or would sink it; with ambushFirstOnly a
 * flag not opened at the first Volley burns): weak — the Volley misses (Powder and Charge spent), full — it goes into the
 * other Company ship, as a diagonal Volley, without Reactions.
 */
function falseFlag(ctx: Ctx, v: VolleyState, damage: number, flag: string, full: boolean): Step[] {
  const { s } = ctx;
  const trap = s.r2!.l3!.trap!;
  if (v.target !== flag || v.noReact) return [];
  const target = getShip(s, flag);
  const open = damage >= l3n(s, 'ambushOpenAt') || damage >= target.tracks.hull;
  if (!open) {
    if (l3n(s, 'ambushFirstOnly')) s.r2!.l3!.trap = undefined;
    return [];
  }
  s.r2!.l3!.trap = undefined;
  const other = aliveShips(s, COMPANY).find((x) => x.code !== v.shooter && !x.submerged);
  if (!full || !other) {
    v.cancelled = true;
    ctx.events.push({ type: 'legend3fx', side: trap.side, what: 'ambush', n: 0 });
    return [];
  }
  // «Свои по своим»: the Volley goes into the other Company ship without its Charge: the shooter's Guns − 1.
  v.cancelled = true;
  const n = Math.max(0, getShip(s, v.shooter).tracks.guns - 1);
  ctx.events.push({ type: 'legend3fx', side: trap.side, what: 'ambushFull', n });
  return n > 0 ? [{ k: 'damage', ship: other.code, track: 'hull', n, src: v.shooter }] : [];
}

/**
 * «Ложный флаг» 3 (the author's edit of 09.12, ambushAsk): why the seat cannot open the flag now, or null. The Pirates
 * answer «открываем / нет» at EVERY Company Volley at their ships while the flag lies (so a pause tells nothing); the flag
 * itself opens only at a Volley at its ship. `any` — the Volley may be at either Pirate ship (whether the window opens).
 * Not at a Volley without Reactions (as П2: «Из пучины», the first Volley after surfacing…).
 */
export function flagRefusal(ctx: Ctx, seat: string, any = false): string | null {
  const { s } = ctx;
  if (!s.redesign?.legend3 || !l3n(s, 'ambushAsk')) return 'В этом варианте флага нет';
  const trap = s.r2?.l3?.trap;
  const v = s.volley;
  const p = s.pending;
  if (!trap?.flag || trap.side !== PIRATES) return 'Флаг не взведён';
  if (p?.kind !== 'reactions' || p.window !== 'before' || p.subject !== 'volley' || !v) return 'Флаг открывают после объявления Залпа, до урона';
  if (s.active !== COMPANY || v.noReact || v.swapOnly || v.cancelled) return 'Флаг открывают только на Залп Компании, на который можно ответить';
  const ship = getShip(s, seat);
  const target = getShip(s, v.target);
  if (ship.side !== PIRATES || ship.sunk || target.side !== PIRATES) return 'Залп не по Пиратам';
  if (!any && v.target !== trap.flag) return 'Под этим кораблём — пустышка';
  if (getShip(s, trap.flag).sunk) return 'Корабль с флагом утонул';
  if (!any && l3n(s, 'ambushLoneFirst') && aliveShips(s, PIRATES).length === 1 && (trap.uses ?? 0) > 1) return 'Один корабль: флаг — только на первый Залп по нему';
  return null;
}

/** «Ложный флаг» 3: the Pirates open the flag — weak: the Volley misses; full: «свои по своим» (the shooter's Guns − 1). */
export function openFlag(ctx: Ctx, seat: string): void {
  const { s } = ctx;
  const p = s.pending;
  if (p?.kind !== 'reactions' || !p.waiting.includes(seat)) throw new RuleError('Этот игрок сейчас не решает');
  const refusal = flagRefusal(ctx, seat);
  if (refusal) throw new RuleError(refusal);
  const trap = s.r2!.l3!.trap!;
  const v = s.volley!;
  s.r2!.l3!.trap = undefined;
  v.cancelled = true;
  v.rest = [];
  s.pending = null;
  const other = aliveShips(s, COMPANY).find((x) => x.code !== v.shooter && !x.submerged);
  if (!trap.full || !other) {
    ctx.events.push({ type: 'legend3fx', side: PIRATES, what: 'ambush', n: 0 });
    return;
  }
  const n = Math.max(0, getShip(s, v.shooter).tracks.guns - 1);
  ctx.events.push({ type: 'legend3fx', side: PIRATES, what: 'ambushFull', n });
  if (n > 0) pushSteps(s, { k: 'damage', ship: other.code, track: 'hull', n, src: v.shooter });
}

/** The site's bot opens the flag when the Volley deals ambushOpenAt or more or would sink the ship. */
export function flagWorth(ctx: Ctx, damage: number): boolean {
  const v = ctx.s.volley;
  if (!v) return false;
  return damage >= l3n(ctx.s, 'ambushOpenAt') || damage >= getShip(ctx.s, v.target).tracks.hull;
}

/**
 * A Volley hits a ship of the Company under «Резерв флота», «Фрегат Компании» or «Сомкнуть строй»: the damage is
 * lowered, taken by the frigate or split. Returns true when the damage has been dealt here.
 */
export function l3Hit(ctx: Ctx, v: VolleyState, damage: number): boolean {
  const { s } = ctx;
  const st = s.r2?.l3;
  if (!st || damage <= 0) return false;
  const target = getShip(s, v.target);
  if (target.side !== COMPANY) return false;
  if (st.reserve && !v.noReact) {
    // In bot games: the reserve is spent greedily — it burns at the Company's turn anyway. Not on a Volley without
    // Reactions; at most reserveCap cards on one Volley.
    const use = Math.min(st.reserve, damage, l3n(s, 'reserveCap'));
    st.reserve -= use;
    damage -= use;
    ctx.events.push({ type: 'legend3fx', side: COMPANY, what: 'reserve', n: use });
  }
  if (st.frigate && st.frigate.ship === target.code && st.frigate.hull > 0) {
    const take = Math.min(st.frigate.hull, damage);
    st.frigate.hull -= take;
    damage -= take;
    ctx.events.push({ type: 'legend3fx', side: COMPANY, what: 'frigate', n: take });
    if (st.frigate.hull <= 0) st.frigate = undefined;
  }
  const ally = aliveShips(s, COMPANY).find((x) => x.code !== target.code && !x.adrift && !x.submerged);
  if (st.ranks && ally && v.track === 'hull' && damage > 0) {
    // The ally takes at most half of the Volley (rounded down). In bot games: each point goes to the ship with more Hull
    // left (the target first on a tie).
    let a = 0;
    let b = 0;
    for (let i = 0; i < damage; i++) {
      if (b < Math.floor(damage / 2) && ally.tracks.hull - b > target.tracks.hull - a) b++;
      else a++;
    }
    if (b > 0) ctx.events.push({ type: 'legend3fx', side: COMPANY, what: 'ranks', n: b });
    dealDamage(ctx, ally.code, 'hull', b, v.shooter);
    dealDamage(ctx, target.code, 'hull', a, v.shooter);
    return true;
  }
  if (damage <= 0) return true;
  dealDamage(ctx, target.code, v.track, damage, v.shooter);
  return true;
}

/** «Греческий огонь»: every Volley of the team this turn sets 1 Fire on the ship hit. */
export function l3Fire(ctx: Ctx, v: VolleyState): void {
  if (ctx.s.turn.l3?.fireAll && !v.cancelled) addFire(ctx, v.target, 1);
}

/** «Всё или ничего» at the end of the Pirates' turn: the named ship sank — the loot; it did not — the Company's charges. */
export function l3EndTurn(ctx: Ctx, side: Side): void {
  const { s } = ctx;
  const w = s.turn.l3?.wager;
  if (!w || !s.redesign?.legend2) return;
  const ch = (s.r2!.charges ??= {});
  const stake = w.stake ?? 0;
  if (getShip(s, w.target).sunk) {
    addPowder(ctx, side, l3n(s, 'wagerLoot') + stake, 'card');
    ch[side] = Math.max(ch[side] ?? 0, l3n(s, 'wagerCharges'));
    ctx.events.push({ type: 'legend3fx', side, what: 'wagerWon', n: l3n(s, 'wagerLoot') });
  } else {
    const other = otherSide(side);
    ch[other] = Math.min(s.redesign.legend2.full, (ch[other] ?? 0) + l3n(s, 'wagerGift'));
    if (stake) {
      addPowder(ctx, other, stake, 'card');
      (s.r2!.l3 ??= {}).skipCharge = side;
    }
    ctx.events.push({ type: 'legend3fx', side, what: 'wagerLost', n: l3n(s, 'wagerGift') });
  }
}
