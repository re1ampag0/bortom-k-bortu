// Ship abilities (RULES.md 14), exactly by the boards. An ability of a sunk ship no longer works (17.1).
// «Безумный план» is in turn.ts (Plans) and reactions.ts; «Быстрее ветра» in turn.ts (regroup);
// «Греческий огонь» is the Fire of the cards; «Сердце Дейви Джонса» is in volley.ts and damage.ts (Jones is free);
// Souls for Crew damage are in damage.ts.
import { pay, restore } from './damage';
import { shipData } from './state';
import { swapPlaces } from './sea';
import {
  ABILITY,
  RuleError,
  aliveShips,
  getShip,
  hasAbility,
  otherSide,
  shipName,
  teamShips,
  type Ctx,
  type ShipState,
  type Step,
} from './state';
import { requireSeat } from './turn';
import { l3SwapRefusal } from './legend3';
import { isSea, seaSwordMove, seaSwordRefusal } from './seaPlay';
import { hookSword, isGrid, isHook, isRange, rangeMove, swordMove, swordRefusal } from './field';
import type { Track } from './types';
import { ram } from './balans';
import { diveCost, perekos, soulsCrewOnly, surfaceNoReact, treasuryCost } from './perekos';

/** The ship of the active team that has the ability and is afloat; the action is made in its own turn. */
function abilityShip(ctx: Ctx, code: string, ability: string): ShipState {
  const ship = requireSeat(ctx, code);
  if (!hasAbility(ctx.data, ship, ability)) throw new RuleError(`У этого корабля нет особенности «${ability}» или он утонул`);
  return ship;
}

/**
 * «Погружение»: instead of its Volley the Dutchman goes under water and puts out all its Fires (14.8).
 * Possible while it has not fired this turn, even if a Volley is impossible now (Q15); not two own turns in a row.
 */
export function dive(ctx: Ctx, code: string): void {
  const { s } = ctx;
  const ship = abilityShip(ctx, code, ABILITY.dive);
  const name = shipName(ctx.data, code);
  if (ship.submerged || s.turn.dived.includes(code)) throw new RuleError(`${name} уже под водой`);
  if (ship.adrift) throw new RuleError(`${name} дрейфует с пробоиной`);
  // Any Volley of this turn: its own, by «Сердце Дейви Джонса», or one a card gives («Всплытие») — 14.8.
  if ((s.turn.volleys[code] ?? 0) > 0 || s.turn.fired?.includes(code) || (s.turn.heartUsed && isHeartShip(ctx, ship))) {
    throw new RuleError(`${name} уже дал Залп в этот ход`);
  }
  if (ship.lastDive === s.round - 1) throw new RuleError(`${name} не уходит под воду два своих хода подряд`);
  if (s.leg?.caught === code) throw new RuleError(`${name} ловит шлюпку и в этот ход не ныряет`);
  // Runs 3, item A: «Флагман принимает огонь» (bot games only).
  if (s.r2?.l3?.flag?.ship === code) throw new RuleError(`${name} принял огонь на себя и не уходит под воду`);
  // Window «Легенда 4»: «Удар из глубины» — the ally does not dive in the same turn.
  if (s.r2?.l3?.depth?.round === s.round && s.r2.l3.depth.ship !== code) throw new RuleError('Союзник уже под водой');
  // Window «Механики», wave 3: П1 — the dive costs Powder; П3 — the Fires stay.
  pay(ctx, ship.side, diveCost(s), 'ability');
  ship.submerged = true;
  if (!perekos(s)?.diveKeepsFires) ship.fires = 0;
  ship.lastDive = s.round;
  s.turn.dived.push(code);
  ctx.events.push({ type: 'dived', ship: code });
}

/** The ship the ally's «Сердце Дейви Джонса» orders to fire. */
function isHeartShip(ctx: Ctx, ship: ShipState): boolean {
  return teamShips(ctx.s, ship.side).some((x) => x.code !== ship.code && hasAbility(ctx.data, x, ABILITY.heart));
}

/** Surfacing at the start of the team's turn: the first Volley this turn gets +1 and no Reactions (14.8, 5.4). */
export function abilityStep(ctx: Ctx, step: Extract<Step, { k: 'surface' }>): void {
  for (const ship of teamShips(ctx.s, step.side)) {
    if (!ship.submerged) continue;
    ship.submerged = false;
    ship.surfaced = true;
    // П2б (Redesign.perekos): the table must not promise «без Реакций».
    ctx.events.push(surfaceNoReact(ctx.s) ? { type: 'surfaced', ship: ship.code } : { type: 'surfaced', ship: ship.code, reactable: true });
  }
}

/**
 * «Меч Тритона»: once a turn for 1 Powder swap the enemy ships, or move a lone enemy to the empty place (14.4).
 * Not a card: no Reactions. Works in «Штиль»; not when an enemy ship is under «Блокада» (18.10, Q20).
 */
export function sword(ctx: Ctx, code: string, target?: string, to?: number): void {
  const { s, data } = ctx;
  const ship = abilityShip(ctx, code, ABILITY.sword);
  if (s.turn.swordUsed) throw new RuleError('Меч Тритона — раз в ход');
  if (s.redesign?.balans?.swordRam && !s.redesign.field) return ram(ctx, ship);
  // Window «Поле боя» (bot games only): the Sword moves one enemy ship a cell (or swaps two adjacent enemies).
  if (s.redesign?.field?.kind === 'open') throw new RuleError('Без мест Меч Тритона никого не двигает');
  if (isHook(s)) {
    if (target === undefined) throw new RuleError('Меч Тритона: выберите вражеский корабль');
    pay(ctx, ship.side, data.rules.swordCost, 'ability');
    s.turn.swordUsed = true;
    ctx.events.push({ type: 'sword', ship: code });
    hookSword(ctx, ship, target);
    return;
  }
  if (isRange(s)) {
    if (to === undefined) throw new RuleError('Меч Тритона: выберите клетку');
    s.turn.swordUsed = true;
    ctx.events.push({ type: 'sword', ship: code });
    rangeMove(ctx, ship.side, to, true);
    return;
  }
  // Window «Поле и мир»: on the sea map the Sword moves an enemy ship one cell.
  if (isSea(s)) {
    const refusal = seaSwordRefusal(s, ship.side, target, to);
    if (refusal) throw new RuleError(refusal);
    pay(ctx, ship.side, data.rules.swordCost, 'ability');
    s.turn.swordUsed = true;
    ctx.events.push({ type: 'sword', ship: code });
    seaSwordMove(ctx, target!, to!);
    return;
  }
  if (isGrid(s)) {
    const refusal = swordRefusal(s, ship.side, target, to);
    if (refusal) throw new RuleError(refusal);
    pay(ctx, ship.side, data.rules.swordCost, 'ability');
    s.turn.swordUsed = true;
    ctx.events.push({ type: 'sword', ship: code });
    swordMove(ctx, ship.side, target!, to!);
    return;
  }
  // Runs 3, item A: «Линия баталии» of the Company (bot games only).
  const line = l3SwapRefusal(s, ship.side);
  if (line) throw new RuleError(line);
  if (s.redesign?.swordPairs) {
    // Runs of December 2026, C «Меч режет пары»: after the team's first Volley; one Reaction less in the next enemy turn.
    if (s.turn.firstTarget === null) throw new RuleError('Меч режет пары — после первого Залпа команды');
    if (aliveShips(s, otherSide(ship.side)).some((x) => x.blockaded)) throw new RuleError('Вражеский корабль под «Блокадой» не меняется местами');
    pay(ctx, ship.side, data.rules.swordCost, 'ability');
    s.turn.swordUsed = true;
    (s.r2 ??= {}).swordTired = code;
    ctx.events.push({ type: 'sword', ship: code });
    swapPlaces(ctx, otherSide(ship.side), 'sword');
    return;
  }
  if (s.redesign?.sword2) {
    // «Правила 2.0»: the team's Volleys have no diagonal penalty this turn; nobody changes places.
    pay(ctx, ship.side, data.rules.swordCost, 'ability');
    s.turn.swordUsed = true;
    s.turn.noDiag = true;
    ctx.events.push({ type: 'sword', ship: code });
    return;
  }
  const enemies = aliveShips(s, otherSide(ship.side));
  if (enemies.some((x) => x.blockaded)) throw new RuleError('Вражеский корабль под «Блокадой» не меняется местами');
  pay(ctx, ship.side, data.rules.swordCost, 'ability');
  s.turn.swordUsed = true;
  ctx.events.push({ type: 'sword', ship: code });
  swapPlaces(ctx, otherSide(ship.side), 'sword');
}

/** «Казна Компании»: once a turn pay 2 Powder and play one more card beyond the Crew (14.5). */
export function treasury(ctx: Ctx, code: string): void {
  const { s, data } = ctx;
  const ship = abilityShip(ctx, code, ABILITY.treasury);
  if (s.redesign?.morrow) throw new RuleError('Вместо Казны — «Приказ на завтра»');
  if (s.turn.treasuryUsed) throw new RuleError('Казна Компании — раз в ход');
  // Runs of December 2026, C: extra card plays do not stack above the starting Crew + 1.
  if (s.redesign?.crewMove && s.turn.limit[code] >= shipData(data, code).crew + 1) throw new RuleError('Лишние карты не складываются');
  pay(ctx, ship.side, treasuryCost(s, data.rules.treasuryCost), 'ability');
  s.turn.treasuryUsed = true;
  s.turn.limit[code] += data.rules.treasuryPlays;
  ctx.events.push({ type: 'treasury', ship: code });
}

/** «Вечная служба»: in its own turn 1 Soul restores 1 Hull or 1 Crew of the Dutchman, not above the start (14.7). */
export function useSoul(ctx: Ctx, code: string, track: Track): void {
  const ship = abilityShip(ctx, code, ABILITY.eternalService);
  if (track !== 'hull' && track !== 'crew') throw new RuleError('Души восстанавливают только Корпус или Команду');
  if (track === 'hull' && soulsCrewOnly(ctx.s)) throw new RuleError('Души восстанавливают только Команду');
  if (ship.souls < 1) throw new RuleError('Нет Душ');
  if (restore(ctx, code, track, 1) === 0) throw new RuleError('Шкала уже на стартовом значении');
  getShip(ctx.s, code).souls--;
  ctx.events.push({ type: 'soulsUsed', ship: code, track });
}
