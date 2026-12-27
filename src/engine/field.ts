// Window «Поле боя» (docs/rules-2/battlefield.md): variants of the battlefield. Bot games only, behind
// `Redesign.field`; with no field every function here keeps the main game as it is.
//
// «Поле в три колонки» (concept Д, kind 'grid3'): each team has a row of three cells (columns 0, 1, 2); `ShipState.pos`
// is the column. The same column is «напротив» (full damage), the next one «по диагонали» (−1, as before), two apart is
// out of reach: no Volley and no card «по кораблю». Once a turn, at any moment, the team moves one ship to the next
// empty cell or swaps two own ships standing side by side (the «Манёвр»); a ship with Sails 0 moves «на вёслах» for
// 1 Powder. «Быстрее ветра»: `pearl: 'extra'` — the Pearl afloat makes one more step of its own; `'long'` — the Pearl
// may go two cells in the team's move. «Меч Тритона»: 1 Powder, moves one enemy ship a cell or swaps two adjacent
// enemies. «Рифы» lie on the middle column: a ship that moves into it takes the reef damage.
import { pay } from './damage';
import {
  ABILITY,
  RuleError,
  aliveShips,
  getShip,
  hasAbility,
  oneEffect,
  otherSide,
  pushSteps,
  seaKey,
  type Ctx,
  type GameState,
  type Pos,
  type ShipState,
  type SwapReason,
} from './state';
import type { Side } from './types';
import type { SeaRules } from './seaMap';
import { isSea, seaMove, seaMoveRefusal, seaMoves, seaReach, seaSwap } from './seaPlay';

export interface FieldRules {
  /**
   * 'grid3' — «Поле в три колонки» (Д); 'open' — no places at all (Б): every ship stands «opposite» every enemy;
   * 'range' — «Дистанция» (В): one marker for the whole battle on a strip «Далеко» (0) — «Пушечный выстрел» (1) —
   * «Борт к борту» (2), every ship stands opposite every enemy; 'hook' — «Сцепка» (Е2): no places, a team throws one
   * hook a turn, the grappled ships fire only at each other, boarding only between them.
   */
  kind: 'grid3' | 'open' | 'range' | 'hook' | 'sea';
  /** Window «Поле и мир»: the sea map (src/engine/seaMap.ts, seaPlay.ts) — the rules and the map. */
  sea?: SeaRules;
  /** «Сцепка»: cutting the ropes costs the ship its Volley ('volley', by default) or 1 Powder ('powder'). */
  cut?: 'volley' | 'powder';
  /** «Сцепка»: boarding only a ship grappled since an earlier turn (the enemy has a turn to cut the ropes). */
  boardLater?: boolean;
  /** «Сцепка»: Powder for throwing the hook (0 by default). */
  hookCost?: number;
  /** «Сцепка»: the grappled ships hit each other for this much more (0 by default). */
  hookBonus?: number;
  /** «Дистанция»: the bonus of every Volley at «Борт к борту» (1 by default; 0 — the cell only allows boarding). */
  close?: number;
  /** «Дистанция»: the addend at «Пушечный выстрел» (0 by default) and the extra one at «Далеко» (on top of the −1). */
  mid?: number;
  /** «Дистанция»: the starting cell (0 «Далеко» by default). */
  start?: number;
  farExtra?: number;
  /** «Дистанция»: the enemy fires once (1 Powder) at a team that came to «Борт к борту» by its own shift. */
  counter?: boolean;
  /** «Дистанция»: the Pearl shifts two cells, but only towards «Далеко» (the escape). */
  pearlBack?: boolean;
  /** «Быстрее ветра» on the field: one more step of the Pearl, or two cells in the team's move, or nothing. */
  pearl?: 'extra' | 'long' | 'none';
  /** Powder for a move of a ship with Sails 0 («на вёслах»); undefined — such a ship does not move. */
  oars?: number;
  /** Moves of the team a turn (1 by default). */
  moves?: number;
  /** The Manoeuvre only before the team's first Volley (critic of concept Д: no «hit and run»). */
  beforeVolley?: boolean;
  /** «Меч Тритона» may also swap two adjacent enemies (by default it only moves one enemy to the next empty cell). */
  swordSwap?: boolean;
}

export const COLS = 3;

export function fieldOf(s: GameState): FieldRules | undefined {
  return s.redesign?.field;
}

export function isRange(s: GameState): boolean {
  return s.redesign?.field?.kind === 'range';
}

/** The distance of the battle (0 «Далеко», 1 «Пушечный выстрел», 2 «Борт к борту»); 1 without the «Дистанция». */
export function rangeOf(s: GameState): number {
  return isRange(s) ? (s.bfRange ?? s.redesign?.field?.start ?? 0) : 1;
}

export function isGrid(s: GameState): boolean {
  return s.redesign?.field?.kind === 'grid3';
}

/** Columns apart: 0 — opposite, 1 — diagonal, 2 — out of reach. */
export function gap(a: ShipState, b: ShipState): number {
  return Math.abs(a.pos - b.pos);
}

/** Whether `a` can fire at or choose `b` (always, without a field). */
export function inReach(s: GameState, a: ShipState, b: ShipState): boolean {
  if (isSea(s)) return seaReach(s, a, b) < 2;
  return !isGrid(s) || gap(a, b) <= 1;
}

/** The ship of the side in the cell, if any (afloat; a burning ship and one under water hold their cell). */
export function shipAt(s: GameState, side: Side, col: number): ShipState | undefined {
  return aliveShips(s, side).find((x) => x.pos === col);
}

/** A starting row of the field: two of the three cells, picked by `pick` (0..2 — the empty cell). */
export function startCols(empty: number): [Pos, Pos] {
  const cols = ([0, 1, 2] as Pos[]).filter((c) => c !== empty);
  return [cols[0], cols[1]];
}

/** A ship of the side may still move this turn: by the team's move, or by the Pearl's own step. */
export function movesLeft(s: GameState): number {
  const f = fieldOf(s);
  if (!f) return 0;
  return Math.max(0, (f.moves ?? 1) - (s.turn.bfMoves ?? 0));
}

function isPearl(ctx: Ctx, ship: ShipState): boolean {
  return hasAbility(ctx.data, ship, ABILITY.fasterThanWind) && !ship.sunk;
}

/** Why `ship` cannot go to `to` now (a move of the team, or the Pearl's step when `pearlStep`), or null. */
export function moveRefusal(ctx: Ctx, side: Side, code: string, to: number, pearlStep = false): string | null {
  const { s } = ctx;
  const f = fieldOf(s);
  if (!f) return 'В этом варианте нет поля';
  if (isSea(s)) return seaMoveRefusal(ctx, side, code, to);
  if (s.active !== side) return 'Двигаться можно только в свой ход';
  const ship = getShip(s, code);
  if (ship.side !== side || ship.sunk) return 'Двигать можно только свой корабль на плаву';
  if (to < 0 || to >= COLS || to === ship.pos) return 'Такой клетки нет';
  if (seaKey(ctx) === 'calm') return 'Штиль: корабли не двигаются';
  if (ship.blockaded) return 'Корабль под «Блокадой» не двигается';
  const pearl = pearlStep || f.pearl === 'long' ? isPearl(ctx, ship) : false;
  if (pearlStep) {
    if (f.pearl !== 'extra' || !pearl) return 'Свой шаг есть только у «Жемчужины»';
    if (s.turn.bfPearl) return '«Жемчужина» уже сделала свой шаг';
  } else if (movesLeft(s) + (seaKey(ctx) === 'wind' ? 1 : 0) <= 0) return 'Манёвр — один раз за ход («Попутный ветер» — два)';
  if (f.beforeVolley && (s.turn.firstTarget !== null || Object.values(s.turn.volleys).some((n) => n > 0))) return 'Манёвр — до первого Залпа команды';
  const far = Math.abs(to - ship.pos);
  const other = shipAt(s, side, to);
  if (other) {
    if (far !== 1) return 'Поменяться можно только с соседним кораблём';
    if (other.blockaded) return 'Корабль под «Блокадой» не двигается';
  } else if (far > (pearl && f.pearl === 'long' && !pearlStep ? 2 : 1)) return 'Сдвиг — на соседнюю клетку';
  const movers = other ? [ship, other] : [ship];
  if (movers.some((x) => x.tracks.sails <= 0) && f.oars === undefined) return 'Корабль с Парусами 0 не двигается';
  return null;
}

/** Powder for the move: oars when a ship that moves has Sails 0. */
export function movePrice(ctx: Ctx, side: Side, code: string, to: number): number {
  const f = fieldOf(ctx.s)!;
  if (isSea(ctx.s)) return seaMoves(ctx, code).get(to)?.price ?? 0;
  const ship = getShip(ctx.s, code);
  const other = shipAt(ctx.s, side, to);
  return [ship, ...(other ? [other] : [])].some((x) => x.tracks.sails <= 0) ? (f.oars ?? 0) : 0;
}

/** The Manoeuvre: the ship goes to the cell `to` (swapping with the ally standing there). */
export function move(ctx: Ctx, side: Side, code: string, to: number, pearlStep = false): void {
  if (isSea(ctx.s)) return seaMove(ctx, side, code, to);
  const refusal = moveRefusal(ctx, side, code, to, pearlStep);
  if (refusal) throw new RuleError(refusal);
  const price = movePrice(ctx, side, code, to);
  if (price > 0) pay(ctx, side, price, 'regroup');
  if (pearlStep) ctx.s.turn.bfPearl = true;
  else ctx.s.turn.bfMoves = (ctx.s.turn.bfMoves ?? 0) + 1;
  ctx.s.turn.regrouped = true;
  const ship = getShip(ctx.s, code);
  const other = shipAt(ctx.s, side, to);
  const moved = other ? [ship, other] : [ship];
  ctx.events.push({ type: 'regrouped', side, ships: moved.map((x) => x.code) });
  place(ctx, side, moved, other ? [to as Pos, ship.pos] : [to as Pos], 'regroup');
}

/** Puts the ships into their new cells; «Рифы» on the middle column hurt the ships that came into it. */
function place(ctx: Ctx, side: Side, ships: ShipState[], cols: Pos[], reason: SwapReason): void {
  const hurt: ShipState[] = [];
  ships.forEach((x, i) => {
    if (x.pos !== cols[i] && cols[i] === 1) hurt.push(x);
    x.pos = cols[i];
  });
  ctx.events.push({ type: 'swapped', side, reason, ships: ships.map((x) => x.code) });
  if (seaKey(ctx) === 'reefs' && hurt.length > 0) {
    pushSteps(ctx.s, ...oneEffect(hurt.map((x) => ({ k: 'damage', ship: x.code, track: 'hull', n: ctx.data.rules.seaReefs, src: null }))));
  }
}

/**
 * The cards and the sea that «change places» on the field («Течение», «Мальстрём», «Джек ускользает», the Sword
 * without a choice): two ships swap their cells, a lone ship goes one cell to the middle. Calm and «Блокада» as before.
 */
export function fieldSwap(ctx: Ctx, side: Side, reason: SwapReason): boolean {
  const { s } = ctx;
  if (s.redesign?.field?.kind === 'open') return false;
  if (isSea(s)) return seaSwap(ctx, side, reason);
  if (isHook(s)) return hookSwap(ctx, side, reason);
  if (isRange(s)) return rangeSwap(ctx, side, reason);
  const ships = aliveShips(s, side);
  if (ships.length === 0) return false;
  if (seaKey(ctx) === 'calm' && reason !== 'sword') return false;
  if (ships.some((x) => x.blockaded)) return false;
  if (ships.length === 2) {
    place(ctx, side, ships, [ships[1].pos, ships[0].pos], reason);
    return true;
  }
  if (ships[0].pos === 1) return false;
  place(ctx, side, ships, [1], reason);
  return true;
}

/** «Меч Тритона» on the field: 1 Powder (paid by the caller), the enemy ship `target` goes to the cell `to`. */
export function swordRefusal(s: GameState, side: Side, target: string | undefined, to: number | undefined): string | null {
  if (target === undefined || to === undefined) return 'Меч Тритона: выберите вражеский корабль и клетку';
  const t = getShip(s, target);
  if (t.side === side || t.sunk) return 'Меч Тритона двигает только вражеский корабль';
  if (to < 0 || to >= COLS || Math.abs(to - t.pos) !== 1) return 'Меч Тритона — на соседнюю клетку';
  const other = shipAt(s, t.side, to);
  if (other && !s.redesign?.field?.swordSwap) return 'Меч Тритона двигает корабль только на пустую клетку';
  if (t.blockaded || other?.blockaded) return 'Корабль под «Блокадой» не двигается';
  return null;
}

export function swordMove(ctx: Ctx, side: Side, target: string, to: number): void {
  const t = getShip(ctx.s, target);
  const enemy = otherSide(side);
  const other = shipAt(ctx.s, enemy, to);
  place(ctx, enemy, other ? [t, other] : [t], other ? [to as Pos, t.pos] : [to as Pos], 'sword');
}

// ---------------------------------------------------------------- «Дистанция» (concept В)

function blockaded(s: GameState): boolean {
  return Object.values(s.ships).some((x) => !x.sunk && x.blockaded);
}

/**
 * Why the team cannot shift the marker to `to` now, or null. `sword` — by «Меч Тритона» (1 Powder, also in «Штиль» and
 * «Мальстрём», no counter-fire). Both the shift and the Sword: once a turn together, before the team's first Volley.
 */
export function rangeRefusal(ctx: Ctx, side: Side, to: number, sword = false): string | null {
  const { s, data } = ctx;
  const f = fieldOf(s);
  if (!f || f.kind !== 'range') return 'В этом варианте нет дистанции';
  if (s.active !== side) return 'Двигать маркер можно только в свой ход';
  const from = rangeOf(s);
  if (to < 0 || to > 2 || to === from) return 'Такой клетки нет';
  if ((s.turn.bfMoves ?? 0) >= (f.moves ?? 1)) return 'Сдвиг — один раз за ход';
  if (f.beforeVolley && (s.turn.firstTarget !== null || Object.values(s.turn.volleys).some((n) => n > 0))) return 'Сдвиг — до первого Залпа команды';
  if (blockaded(s)) return 'Под «Блокадой» маркер не двигается';
  const own = aliveShips(s, side).filter((x) => !x.submerged);
  const pearl = own.some((x) => isPearl(ctx, x));
  const far = Math.abs(to - from);
  if (sword) {
    if (far !== 1) return 'Меч Тритона — на одну клетку';
    if (s.teams[side].powder < data.rules.swordCost) return 'Не хватает Пороха';
    return null;
  }
  const key = seaKey(ctx);
  if (key === 'calm') return 'Штиль: маркер не двигается';
  if (key === 'maelstrom') return 'Мальстрём: маркер двигает только Меч Тритона';
  if (far > 1 && !(far === 2 && pearl && f.pearlBack && to < from)) return 'Сдвиг — на одну клетку';
  if (!own.some((x) => x.tracks.sails > 0)) return 'Без Парусов маркер не сдвинуть';
  return null;
}

/** Shifts the marker; at «Борт к борту» by the team's own shift the enemy may fire once (the counter-fire). */
export function rangeMove(ctx: Ctx, side: Side, to: number, sword = false): void {
  const refusal = rangeRefusal(ctx, side, to, sword);
  if (refusal) throw new RuleError(refusal);
  const { s } = ctx;
  if (sword) pay(ctx, side, ctx.data.rules.swordCost, 'ability');
  s.turn.bfMoves = (s.turn.bfMoves ?? 0) + 1;
  s.turn.regrouped = true;
  const from = rangeOf(s);
  s.bfRange = to as 0 | 1 | 2;
  const ships = aliveShips(s, side);
  ctx.events.push({ type: 'swapped', side, reason: sword ? 'sword' : 'regroup', ships: ships.map((x) => x.code) });
  if (seaKey(ctx) === 'reefs' && ships.length > 0) {
    const hurt = [...ships].sort((a, b) => b.tracks.hull - a.tracks.hull)[0];
    pushSteps(s, ...oneEffect([{ k: 'damage', ship: hurt.code, track: 'hull', n: ctx.data.rules.seaReefs, src: null }]));
  }
  if (!sword && to === 2 && from < 2 && fieldOf(s)!.counter) counterFire(ctx, otherSide(side), side);
}

/** The counter-fire: the ship with the most Guns of `by` (1 Powder) hits the weakest ship of `at` for its Guns. */
function counterFire(ctx: Ctx, by: Side, at: Side): void {
  const { s } = ctx;
  if (s.teams[by].powder < 1) return;
  const shooter = aliveShips(s, by)
    .filter((x) => !x.submerged && !x.parley && x.tracks.guns > 0)
    .sort((a, b) => b.tracks.guns - a.tracks.guns)[0];
  const target = aliveShips(s, at)
    .filter((x) => !x.submerged)
    .sort((a, b) => a.tracks.hull - b.tracks.hull)[0];
  if (!shooter || !target) return;
  pay(ctx, by, 1, 'ability');
  (s.r2 ??= {}).bfCounter = (s.r2.bfCounter ?? 0) + 1;
  pushSteps(s, ...oneEffect([{ k: 'damage', ship: target.code, track: 'hull', n: shooter.tracks.guns, src: null }]));
}

/** «Течение» (−1, once for both teams), «Джек ускользает» (−1), «Мальстрём» (all to «Борт к борту»). */
function rangeSwap(ctx: Ctx, side: Side, reason: SwapReason): boolean {
  const { s } = ctx;
  if (reason === 'current' && side !== 'ПИРАТЫ') return false;
  if (reason === 'maelstrom') {
    s.bfRange = 2;
    return true;
  }
  if (seaKey(ctx) === 'calm' || blockaded(s)) return false;
  if (rangeOf(s) === 0) return false;
  s.bfRange = (rangeOf(s) - 1) as 0 | 1 | 2;
  ctx.events.push({ type: 'swapped', side, reason, ships: aliveShips(s, side).map((x) => x.code) });
  return true;
}

// ---------------------------------------------------------------- «Сцепка» (concept Е2)

export function isHook(s: GameState): boolean {
  return s.redesign?.field?.kind === 'hook';
}

function holds(x: ShipState | undefined): boolean {
  return !!x && !x.sunk && !x.submerged && !x.burning;
}

/** The enemy ship `ship` is grappled with now, if the hook still holds. */
export function partner(s: GameState, ship: ShipState): ShipState | undefined {
  if (!ship.hook || !holds(ship)) return undefined;
  const p = s.ships[ship.hook];
  return holds(p) && p.hook === ship.code ? p : undefined;
}

function unhook(ctx: Ctx, a: ShipState, reason: string): void {
  const b = a.hook ? ctx.s.ships[a.hook] : undefined;
  if (b && b.hook === a.code) delete b.hook;
  delete a.hook;
  if (b) ctx.events.push({ type: 'swapped', side: a.side, reason: 'regroup', ships: [a.code, b.code] });
  void reason;
}

/** At the start of every turn: broken hooks fall off, «Мальстрём» tears every hook; the team's own ships may be hooked again. */
export function hookTurn(ctx: Ctx, side: Side): void {
  const { s } = ctx;
  for (const x of Object.values(s.ships)) {
    if (x.side === side) x.hookBan = false;
    if (x.hook && (!partner(s, x) || seaKey(ctx) === 'maelstrom')) unhook(ctx, x, 'break');
  }
}

/** A boarding of `a` may go at `b`: grappled, and (with `boardLater`) not this very turn. */
export function boardable(s: GameState, a: ShipState, b: ShipState): boolean {
  if (!isHook(s)) return true;
  if (partner(s, a)?.code !== b.code) return false;
  return !(fieldOf(s)!.boardLater && s.turn.bfHooked?.includes(b.code));
}

/** A Volley of `a` may go at `b`: a grappled ship fires only at its partner (except «Залп с обоих бортов»). */
export function hookLock(s: GameState, a: ShipState, b: ShipState): boolean {
  if (!isHook(s)) return true;
  const p = partner(s, a);
  return !p || p.code === b.code;
}

/** Why `ship` cannot throw a hook at `target` now (or cut its ropes, `target` undefined), or null. */
export function hookRefusal(ctx: Ctx, side: Side, code: string, target?: string): string | null {
  const { s } = ctx;
  if (!isHook(s)) return 'В этом варианте нет крюков';
  if (s.active !== side) return 'Только в свой ход';
  const ship = getShip(s, code);
  if (ship.side !== side || !holds(ship)) return 'Свой корабль на плаву';
  if (seaKey(ctx) === 'calm') return 'Штиль: ни крюков, ни рубки концов';
  if (target === undefined) {
    if (!partner(s, ship)) return 'Корабль не сцеплен';
    if (ship.blockaded) return 'Корабль под «Блокадой»';
    if ((fieldOf(s)!.cut ?? 'volley') === 'powder') return s.teams[side].powder < 1 ? 'Не хватает Пороха' : null;
    if (isPearl(ctx, ship)) return null;
    if ((s.turn.volleys[code] ?? 0) > 0) return 'Рубить концы — вместо Залпа этого корабля';
    return null;
  }
  if (s.turn.bfMoves) return 'Крюк — один за ход';
  if (ship.tracks.sails <= 0) return 'Без Парусов крюк не бросить';
  if (s.teams[side].powder < (fieldOf(s)!.hookCost ?? 0)) return 'Не хватает Пороха';
  if (partner(s, ship)) return 'Корабль уже сцеплен';
  const t = getShip(s, target);
  if (t.side === side || !holds(t)) return 'Крюк — на вражеский корабль на плаву';
  if (partner(s, t)) return 'Этот корабль уже сцеплен';
  if (t.hookBan) return 'Этот корабль только что обрубил концы';
  return null;
}

/** Throws the team's hook (`target`), or cuts the ropes of `ship` (no `target`). */
export function hookAct(ctx: Ctx, side: Side, code: string, target?: string): void {
  const refusal = hookRefusal(ctx, side, code, target);
  if (refusal) throw new RuleError(refusal);
  const { s } = ctx;
  const ship = getShip(s, code);
  if (target === undefined) {
    if ((fieldOf(s)!.cut ?? 'volley') === 'powder') pay(ctx, side, 1, 'ability');
    else if (!isPearl(ctx, ship)) s.turn.volleys[code] = 99;
    (s.r2 ??= {}).bfCut = (s.r2.bfCut ?? 0) + 1;
    unhook(ctx, ship, 'cut');
    ship.hookBan = true;
  } else {
    s.turn.bfMoves = 1;
    pay(ctx, side, fieldOf(s)!.hookCost ?? 0, 'ability');
    hookPair(ctx, ship, getShip(s, target));
  }
  if (seaKey(ctx) === 'reefs') pushSteps(s, ...oneEffect([{ k: 'damage', ship: code, track: 'hull', n: ctx.data.rules.seaReefs, src: null }]));
}

function hookPair(ctx: Ctx, a: ShipState, b: ShipState): void {
  a.hook = b.code;
  b.hook = a.code;
  (ctx.s.turn.bfHooked ??= []).push(a.code, b.code);
  ctx.s.turn.regrouped = true;
  ctx.events.push({ type: 'regrouped', side: a.side, ships: [a.code, b.code] });
}

/** «Меч Тритона» in «Сцепка» (1 Powder, paid by the caller): tears the hook of `target`, or hooks it to `by`. */
export function hookSword(ctx: Ctx, by: ShipState, target: string): void {
  const t = getShip(ctx.s, target);
  if (t.side === by.side || !holds(t)) throw new RuleError('Меч Тритона — по вражескому кораблю');
  if (partner(ctx.s, t)) {
    unhook(ctx, t, 'sword');
    return;
  }
  if (partner(ctx.s, by)) throw new RuleError('«Месть» уже сцеплена');
  hookPair(ctx, by, t);
}

/** «Течение» and «Джек ускользает» tear the hooks (of everybody / of the Pearl). */
function hookSwap(ctx: Ctx, side: Side, reason: SwapReason): boolean {
  const { s } = ctx;
  if (reason === 'current') {
    for (const x of aliveShips(s, side)) if (x.hook) unhook(ctx, x, 'current');
    return true;
  }
  if (reason === 'jack') {
    for (const x of aliveShips(s, side)) if (x.hook && isPearl(ctx, x)) unhook(ctx, x, 'jack');
    return true;
  }
  return false;
}
