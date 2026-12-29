// Round and turn order, drawing, card limits and free actions (RULES.md 4, 5, 7, 8).
import { roundPowder } from './balans';
import { firstIncome, sellRefusal } from './perekos';
import { hookTurn } from './field';
import { isSea, seaEndTurn, seaRoundStart } from './seaPlay';
import { holesSellRefusal } from './holes';
import { addPowder, dealDamage, pay, sinkShip } from './damage';
import { survEndTurn } from './survival';
import { l3EndTurn, l3SwapRefusal } from './legend3';
import { legStartTurn } from './legendy';
import { mehEndTurn, mehStartTurn, stowedAway } from './mehaniki';
import { sharedShipLeft } from './team';
import { captainCan, cardLimit, finalRoundOver, gainGlory, revengeShot, sideCoverOf, spendFlag, startTurn2 } from './rules2';
import { seaAtOnce, swapPlaces } from './sea';
import {
  ABILITY,
  RuleError,
  aliveShips,
  allyOf,
  cardByCode,
  firstSide,
  getShip,
  hasAbility,
  isCaptain,
  newTurn,
  otherSide,
  ownerOf,
  pushSteps,
  seaKey,
  seatShip,
  seatsOf,
  shipData,
  shipName,
  takeCard,
  teamShips,
  type Ctx,
  type ShipState,
  type SpendReason,
  type Step,
} from './state';
import type { Side } from './types';

/** A new round: open the next sea card, then the turn of the first team, the Pirates (RULES.md 4.1–4.4). */
export function startRound(ctx: Ctx): void {
  const { s, data } = ctx;
  // Runs of December 2026, B2 «Финальный раунд» (bot games only).
  if (finalRoundOver(ctx)) return;
  if (s.round >= data.rules.maxRounds) {
    s.winner = 'НИЧЬЯ';
    ctx.events.push({ type: 'gameOver', winner: 'НИЧЬЯ', reason: 'rounds' });
    return;
  }
  s.round++;
  ctx.events.push({ type: 'roundStarted', round: s.round });
  pushSteps(s, { k: 'startTurn', side: firstSide(s) });
  if (s.sea) revealSea(ctx);
  // The flow «Баланс»: the Powder of the round comes with the sea card, for both teams.
  if (s.redesign?.balans?.roundPowder) roundPowder(ctx, firstSide(s), firstIncome(s, data.econ.first_income));
  // Window «Поле и мир»: the forts fire.
  if (isSea(s)) seaRoundStart(ctx);
}

/** The previous card goes to the discard; an empty deck is made again from all 17 cards (RULES.md 4.2, 4.3). */
function revealSea(ctx: Ctx): void {
  const sea = ctx.s.sea!;
  if (sea.current) sea.discard.push(sea.current);
  let reshuffled = false;
  if (sea.deck.length === 0) {
    sea.deck = ctx.rng.shuffle(sea.discard);
    sea.discard = [];
    reshuffled = true;
  }
  sea.current = sea.deck.shift() ?? null;
  // «Тиа Дальма»: the looked-at cards come out one by one.
  if (sea.peek) {
    if (reshuffled || sea.peek.n <= 1) delete sea.peek;
    else sea.peek.n--;
  }
  if (!sea.current) return;
  ctx.events.push({ type: 'seaRevealed', card: sea.current, reshuffled });
  seaAtOnce(ctx);
}

/**
 * Start of a team's turn: Hold → Fires → surfacing of the Dutchman → «Девятый вал» → «Мальстрём» →
 * draw → card limits (RULES.md 5.2–5.5, 7.3). Everything after the Hold is queued.
 */
export function startTurn(ctx: Ctx, side: Side): void {
  const { s, data } = ctx;
  s.active = side;
  s.turn = newTurn();
  ctx.events.push({ type: 'turnStarted', side });
  // «Правила 2.0» (bot games only): the flag is raised, «Сомкнуть строй» ends.
  if (s.redesign) startTurn2(ctx, side);
  if (s.redesign?.field?.kind === 'hook') hookTurn(ctx, side);

  const firstTurn = s.round === 1 && side === firstSide(s);
  if (!s.redesign?.balans?.roundPowder) addPowder(ctx, side, firstTurn ? firstIncome(s, data.econ.first_income) : data.econ.income, 'hold');

  const ships = aliveShips(s, side);
  const key = seaKey(ctx);
  // Runs of December 2026, B3 «Пробоина»: first the ships adrift sink or are pumped out.
  const steps: Step[] = s.redesign?.breach && ships.some((x) => x.adrift) ? [{ k: 'breach', side }] : [];
  steps.push(...ships.filter((x) => x.fires > 0).map((x) => ({ k: 'fire', ship: x.code }) as Step));
  steps.push({ k: 'surface', side });
  if (s.signals) steps.push({ k: 'signal', side });
  if (key === 'wave') {
    steps.push({ k: 'seaEffect', key });
    for (const x of ships) steps.push({ k: 'damage', ship: x.code, track: 'sails', n: data.rules.seaWave, src: null });
  }
  // Proba «Командные Легенды»: the scale, «Сигнал» after the Fires, the boat after the draw.
  if (s.leg) steps.push(...legStartTurn(ctx, side));
  if (key === 'maelstrom') steps.push({ k: 'swap', side, reason: 'maelstrom' });
  steps.push({ k: 'turnReady', side });
  if (s.mk) {
    mehStartTurn(ctx, side);
    if (s.mk.morrow) steps.push({ k: 'mehReady', side });
  }
  if (s.leg?.boat && side !== getShip(s, s.leg.boat.from).side) steps.push({ k: 'legendy', at: 'boat' });
  pushSteps(s, ...steps);
}

/** Fires: 1 damage to the Hull for each Fire, right after the Hold (RULES.md 5.3). */
export function fireStep(ctx: Ctx, code: string): void {
  const ship = getShip(ctx.s, code);
  if (ship.sunk || ship.fires === 0) return;
  ctx.events.push({ type: 'fireDamage', ship: code, fires: ship.fires });
  dealDamage(ctx, code, 'hull', ship.fires);
}

/** Draw, then fix the card limits of the turn (RULES.md 5.5, 7.3); «Флот на горизонте» adds to them. */
export function turnReady(ctx: Ctx, side: Side): void {
  const { s } = ctx;
  for (const seat of seatsOf(s, side)) drawUp(ctx, seat.code);
  const fleet = seaKey(ctx) === 'fleet' ? ctx.data.rules.seaFleet : 0;
  for (const ship of aliveShips(s, side)) {
    // B3: a ship adrift plays 1 card; a card spent on pumping counts for the ally.
    s.turn.limit[ship.code] = ship.adrift ? 1 : ship.tracks.crew + fleet;
    s.turn.played[ship.code] = s.turn.pumpPlayed?.includes(ship.code) ? 1 : 0;
    s.turn.volleys[ship.code] = 0;
  }
}

/** Draw up to the hand size; Plans count as cards in hand (RULES.md 5.5). */
export function drawUp(ctx: Ctx, seat: string): void {
  const ship = getShip(ctx.s, seat);
  // Window «Легенда 4»: cards put in a boarding fist are not drawn back at once (bot games only).
  const less = ctx.s.r2?.l3?.drawLess?.[seat] ?? 0;
  if (less) delete ctx.s.r2!.l3!.drawLess![seat];
  // Proba «Командные Легенды», «На абордаж»: the same.
  const fist = ctx.s.leg?.less?.[seat] ?? 0;
  if (fist) delete ctx.s.leg!.less![seat];
  drawCards(ctx, seat, Math.max(0, ctx.data.rules.hand - ship.hand.length - ship.plans.length - less - fist));
}

/** Draws n cards; an empty deck is made from the discard, both empty — no card (RULES.md 9.3). */
export function drawCards(ctx: Ctx, seat: string, n: number): void {
  const ship = getShip(ctx.s, seat);
  const cards: string[] = [];
  let count = 0;
  while (count < n) {
    if (ship.deck.length === 0) {
      if (ship.discard.length === 0) break;
      ship.deck = ctx.rng.shuffle(ship.discard);
      ship.discard = [];
      ctx.events.push({ type: 'deckReshuffled', seat });
    }
    const card = ship.deck.shift()!;
    ship.hand.push(card);
    cards.push(card);
    count++;
  }
  if (count > 0) ctx.events.push({ type: 'drew', seat, count, cards });
}

/** «Ход окончен». The Black Pearl may put up to 2 cards from her hand into Plans first (RULES.md 5.7, 14.1). */
export function endTurn(ctx: Ctx, side: Side, plans: string[] = []): void {
  requireActive(ctx, side);
  const { s, data } = ctx;
  if (plans.length > 0) {
    const pearl = teamShips(s, side).find((x) => hasAbility(data, x, ABILITY.madPlan));
    if (!pearl) throw new RuleError('Планы кладёт только «Чёрная жемчужина» на плаву');
    if (new Set(plans).size !== plans.length) throw new RuleError('Одна карта не может лечь в План дважды');
    if (pearl.plans.length + plans.length > data.rules.plansMax) {
      throw new RuleError(`Планов не больше ${data.rules.plansMax}`);
    }
    if (!plans.every((c) => pearl.hand.includes(c))) throw new RuleError('В План кладут карты с руки «Жемчужины»');
    for (const card of plans) takeCard(pearl.hand, card, 'Этой карты нет на руке');
    pearl.plans.push(...plans);
    ctx.events.push({ type: 'planned', seat: pearl.code, count: plans.length });
  }
  for (const ship of teamShips(s, side)) {
    ship.surfaced = false;
    // «Блокада», «Право на переговоры», «Кукла вуду» last until the end of the ship's next turn (18.10, 18.15, Q44).
    ship.blockaded = false;
    ship.parley = false;
    ship.voodoo = null;
  }
  // Runs 3, item A: «Всё или ничего» is settled (bot games only).
  if (s.redesign?.legend3) l3EndTurn(ctx, side);
  // The window «Живучесть» (bot games only): burning ships sink, «Спустить флаг».
  if (s.redesign?.survival) survEndTurn(ctx, side, (code) => sinkShip(ctx, code));
  if (s.mk) mehEndTurn(ctx, side);
  ctx.events.push({ type: 'turnEnded', side });
  pushSteps(s, side === firstSide(s) ? { k: 'startTurn', side: otherSide(side) } : { k: 'startRound' });
  // Window «Поле и мир»: the currents carry the team's ships (their reef damage comes before the next turn).
  if (isSea(s)) seaEndTurn(ctx, side);
}

export function requireActive(ctx: Ctx, side: Side): void {
  if (ctx.s.active !== side) throw new RuleError('Сейчас ход другой команды');
}

/** A seat of the active team that still plays. Free actions are only in your own turn (RULES.md 8). */
export function requireSeat(ctx: Ctx, seat: string): ShipState {
  const ship = getShip(ctx.s, seat);
  requireActive(ctx, ship.side);
  if (!seatShip(ctx.s, seat)) throw new RuleError('Этот игрок больше не играет');
  return ship;
}

/** Puts a card into its owner's discard (RULES.md 9.3, 9.4). */
export function discard(ctx: Ctx, card: string): void {
  getShip(ctx.s, ownerOf(ctx.data, card)).discard.push(card);
}

/**
 * Uses one card play of `seat` for ship `forShip`: the ship's Crew limit, or the captain's one extra card
 * on the ally's board (RULES.md 7.1, 17.3). Returns the steps the play causes: under «Кукла вуду» the ship
 * loses 1 Crew for each card played for it, before the card acts (Q44). The caller queues them first.
 */
export function useCardPlay(ctx: Ctx, seat: string, forShip: string): Step[] {
  const { turn } = ctx.s;
  if (seat === forShip) {
    // Window «Механики»: «Одна команда на двоих» — the limit is the team's (bot games only).
    const shared = sharedShipLeft(ctx.s, getShip(ctx.s, forShip));
    if (shared !== null ? shared <= 0 : turn.played[forShip] >= cardLimit(ctx, forShip)) {
      throw new RuleError(`${shipName(ctx.data, forShip)} уже разыграл ${turn.limit[forShip]} карт(ы) — это лимит Команды`);
    }
    turn.played[forShip]++;
  } else if (ctx.s.redesign?.allyCards && !getShip(ctx.s, seat).sunk && allyOf(ctx.s, seat).code === forShip) {
    // Redesign «Карта союзнику»: the card counts against the Crew limit of the ship that plays it.
    if (turn.played[seat] >= turn.limit[seat]) {
      throw new RuleError(`${shipName(ctx.data, seat)} уже разыграл ${turn.limit[seat]} карт(ы) — это лимит Команды`);
    }
    // «Правила 2.0»: a card for the ally spends the «Флаг эскадры» and gives «Слава эскадры».
    const side = getShip(ctx.s, seat).side;
    spendFlag(ctx, side, 'карта союзнику');
    gainGlory(ctx, side);
    turn.played[seat]++;
  } else {
    if (!isCaptain(ctx.s, seat) || allyOf(ctx.s, seat).code !== forShip) {
      throw new RuleError('Играть карты за чужой корабль может только капитан утонувшего корабля');
    }
    if (stowedAway(ctx.s, seat)) throw new RuleError('Капитан на вражеском корабле: за союзника он не играет');
    if (!captainCan(ctx.s, turn.captainPlayed, seat)) throw new RuleError('Капитан уже разыграл свою карту в этот ход');
    turn.captainPlayed.push(seat);
  }
  const ship = getShip(ctx.s, forShip);
  return ship.voodoo ? [{ k: 'damage', ship: forShip, track: 'crew', n: 1, src: ship.voodoo }] : [];
}

/**
 * Pays the card's cost: Powder from the Hold (RULES.md 9.2), Souls always from the team's Flying Dutchman
 * while it is afloat — whichever ship the card is played for (6.3, Q39). A team without the Dutchman afloat
 * cannot pay Souls.
 */
export function payCardCost(ctx: Ctx, card: string, forShip: ShipState, reason: SpendReason = 'card'): void {
  const c = cardByCode(ctx.data, card);
  if (c.soul > 0) {
    const keeper = aliveShips(ctx.s, forShip.side).find((x) => shipData(ctx.data, x.code).souls !== undefined);
    if (!keeper) throw new RuleError('Заплатить Душами нельзя: в вашей команде нет «Летучего голландца» на плаву');
    if (c.soul > keeper.souls) throw new RuleError(`Не хватает Душ: нужно ${c.soul}, есть ${keeper.souls}`);
    pay(ctx, forShip.side, c.cost, reason);
    keeper.souls -= c.soul;
    ctx.events.push({ type: 'soulsSpent', ship: keeper.code, amount: c.soul });
    return;
  }
  pay(ctx, forShip.side, c.cost, reason);
}

/**
 * Where a seat holds a card: its hand or, for the Black Pearl afloat, its Plans (RULES.md 14.1).
 * Throws a RuleError if the card is in neither.
 */
export function findCard(ctx: Ctx, seat: string, card: string): { list: string[]; fromPlan: boolean } {
  const holder = getShip(ctx.s, seat);
  if (holder.hand.includes(card)) return { list: holder.hand, fromPlan: false };
  if (holder.plans.includes(card) && !holder.sunk) return { list: holder.plans, fromPlan: true };
  throw new RuleError('Этой карты нет на руке');
}

/** Sell a card: once a turn per seat, +1 Powder (RULES.md 8.1). */
export function sell(ctx: Ctx, seat: string, card: string): void {
  const holder = requireSeat(ctx, seat);
  if (ctx.s.turn.sold.includes(seat)) throw new RuleError('Продать карту можно один раз за ход');
  if (ctx.s.mk?.ready === card) throw new RuleError('За этот приказ уже заплачено: его играют, а не продают');
  const hole = holesSellRefusal(ctx.s, seat);
  if (hole) throw new RuleError(hole);
  const poor = sellRefusal(ctx.s, holder.side);
  if (poor) throw new RuleError(poor);
  takeCard(holder.hand, card, 'Этой карты нет на руке');
  ctx.s.turn.sold.push(seat);
  discard(ctx, card);
  ctx.events.push({ type: 'sold', seat, card });
  addPowder(ctx, holder.side, ctx.data.rules.sellGain, 'sell');
}

/** Give a card to the ally: once a turn per seat (RULES.md 8.2). */
export function passCard(ctx: Ctx, seat: string, card: string): void {
  const holder = requireSeat(ctx, seat);
  if (ctx.s.redesign?.allyCards) throw new RuleError('В этом варианте карту не передают, а играют на союзника');
  if (ctx.s.redesign?.crewMove) throw new RuleError('В этом варианте вместо «Передать карту» — «Перебросить матросов»');
  if (ctx.s.turn.passed.includes(seat)) throw new RuleError('Передать карту можно один раз за ход');
  takeCard(holder.hand, card, 'Этой карты нет на руке');
  const ally = allyOf(ctx.s, seat);
  ally.hand.push(card);
  ctx.s.turn.passed.push(seat);
  ctx.events.push({ type: 'passed', seat, to: ally.code, card });
}

/**
 * Regroup: once a turn per team, swap the ships or move a lone ship to the empty place (RULES.md 8.3, 17.4).
 * Not when a ship has Sails 0, not in «Штиль», not with a ship under «Блокада» (18.10, Q20).
 * Free for the Pirates while the Black Pearl is afloat (14.2) and for everyone in «Попутный ветер».
 */
export function regroup(ctx: Ctx, side: Side): void {
  requireActive(ctx, side);
  const { s } = ctx;
  const refusal = regroupRefusal(ctx, side);
  if (refusal) throw new RuleError(refusal);
  const ships = aliveShips(s, side);
  const price = regroupPrice(ctx, side);
  if (s.r2?.stance?.[side] === 'manoeuvre' && !s.turn.maneuverUsed) s.turn.maneuverUsed = true;
  if (price > 0) pay(ctx, side, price, 'regroup');
  s.turn.regrouped = true;
  ctx.events.push({ type: 'regrouped', side, ships: ships.map((x) => x.code) });
  swapPlaces(ctx, side, 'regroup');
  // Runs 2, 3b: «Месть» answers the enemy change of places with a shot.
  if (s.redesign?.revengeShot) revengeShot(ctx, side);
}

/**
 * Powder for the team's Regroup now: free with «Быстрее ветра», in «Попутный ветер» and in D «Манёвр», else
 * `regroupCost`. Runs 2: the manoeuvre between the team's Volleys may be priced otherwise (Redesign.maneuver).
 */
export function regroupPrice(ctx: Ctx, side: Side): number {
  const { s, data } = ctx;
  if ((s.r2?.stance?.[side] === 'manoeuvre' && !s.turn.maneuverUsed) || seaKey(ctx) === 'wind') return 0;
  const m = s.redesign?.maneuver;
  // Runs 3, item C: one change of places a turn, free at any moment («Перестроение» and the manoeuvre are one rule).
  if (m === 'anytime') return 0;
  const between = s.turn.firstTarget !== null || s.turn.heartUsed || Object.values(s.turn.volleys).some((n) => n > 0);
  if (m && between && m !== 'asNow') return m === 'free' ? 0 : data.rules.regroupCost;
  return teamShips(s, side).some((x) => hasAbility(data, x, ABILITY.fasterThanWind)) ? 0 : data.rules.regroupCost;
}

/** Why the team cannot regroup now, or null (RULES.md 8.3, 16, 18.10, 18.16). */
export function regroupRefusal(ctx: Ctx, side: Side): string | null {
  const { s } = ctx;
  if (s.redesign?.noRegroup || s.redesign?.cover) return 'В этом варианте нет Перестроения';
  // Window «Поле боя»: the Manoeuvre on the field replaces the Regroup.
  if (s.redesign?.field) return 'На поле — Манёвр по клеткам';
  // Runs of December 2026, C: «Подставить борт» replaces the Regroup in the own turn (except «Попутный ветер»);
  // D «Манёвр»: one free change of places.
  const maneuver = s.r2?.stance?.[side] === 'manoeuvre' && !s.turn.maneuverUsed;
  if (sideCoverOf(s, side) && seaKey(ctx) !== 'wind' && !maneuver) {
    return aliveShips(s, side).length > 1 ? 'Проба: ваши корабли меняются местами в ход врага, когда он объявил Залп' : 'Проба: последний корабль уходит из-под борта в ход врага, когда он объявил Залп';
  }
  if (s.turn.regrouped) return 'Перестроение — один раз за ход';
  // Runs 2, 3a: «Меч Тритона» in this turn forbade the change of places.
  if (s.turn.swapBlocked) return 'Меч Тритона: корабли не меняются местами до конца хода';
  // Runs 3, item A: «Линия баталии» of the Company (bot games only).
  const line = l3SwapRefusal(s, side);
  if (line) return line;
  // Runs of December 2026, A: no Regroup between the team's Volleys (the trick «перестроиться между Залпами»).
  if (s.redesign?.regroupBeforeVolley && (s.turn.firstTarget !== null || s.turn.heartUsed || Object.values(s.turn.volleys).some((n) => n > 0))) {
    return 'Перестроение — только до первого Залпа команды в этот ход';
  }
  if (s.redesign?.balans?.lateRegroup && !Object.values(s.turn.volleys).some((n) => n > 0)) return 'Перестроение — только между Залпами команды';
  const ships = aliveShips(s, side);
  if (ships.some((x) => x.tracks.sails === 0)) return 'Перестроение невозможно: у корабля Паруса 0';
  if (seaKey(ctx) === 'calm') return 'Штиль: корабли не меняются местами';
  if (ships.some((x) => x.blockaded)) return 'Корабль под «Блокадой» не меняется местами';
  return null;
}

/** Put out a Fire on your own ship by discarding a card, any number of times (RULES.md 8.4). */
export function extinguish(ctx: Ctx, seat: string, card: string): void {
  const holder = requireSeat(ctx, seat);
  if (holder.sunk) throw new RuleError('Тушить можно только Пожары своего корабля');
  if (ctx.s.redesign?.mend) throw new RuleError('Пожары гасит только «Починка всей командой»');
  if (holder.fires === 0) throw new RuleError('На корабле нет Пожаров');
  takeCard(holder.hand, card, 'Этой карты нет на руке');
  discard(ctx, card);
  holder.fires--;
  ctx.events.push({ type: 'fireOut', seat, card, fires: holder.fires });
}
