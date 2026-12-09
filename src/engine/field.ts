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

export interface FieldRules {
  /** 'grid3' — «Поле в три колонки» (Д); 'open' — no places at all (Б): every ship stands «opposite» every enemy. */
  kind: 'grid3' | 'open';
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

export function isGrid(s: GameState): boolean {
  return s.redesign?.field?.kind === 'grid3';
}

/** Columns apart: 0 — opposite, 1 — diagonal, 2 — out of reach. */
export function gap(a: ShipState, b: ShipState): number {
  return Math.abs(a.pos - b.pos);
}

/** Whether `a` can fire at or choose `b` (always, without a field). */
export function inReach(s: GameState, a: ShipState, b: ShipState): boolean {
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
  } else if (movesLeft(s) <= 0) return 'Манёвр — один раз за ход';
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
  const ship = getShip(ctx.s, code);
  const other = shipAt(ctx.s, side, to);
  return [ship, ...(other ? [other] : [])].some((x) => x.tracks.sails <= 0) ? (f.oars ?? 0) : 0;
}

/** The Manoeuvre: the ship goes to the cell `to` (swapping with the ally standing there). */
export function move(ctx: Ctx, side: Side, code: string, to: number, pearlStep = false): void {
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
