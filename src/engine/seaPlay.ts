// Window «Поле и мир» (docs/rules-2/sea-map.md): the rules of the sea map in play — moves, reefs, shoals, currents,
// forts, loot (bot games and the demo `?seaMap` only). The map itself is src/engine/seaMap.ts.
//
// The move («Манёвр» of the field Д, per ship): before the team's first Volley each ship may go `steps` cells (the
// Pearl afloat `pearlSteps` more, «Попутный ветер» +1). A ship with Sails 0 goes one cell «на вёслах» for `oars`
// Powder. A ship that enters a reef (also on the way) takes Hull damage; a shoal lets in only a ship with enough
// Sails now. A move that ends on wreckage takes the loot (Powder to the Hold). At the end of its team's turn a ship in
// a current is carried one cell along the arrow. At the start of each round a fort fires at the ships of the other team
// in its cell and next to it; a ship next to a fort (or in it) raises its team's flag instead of its Volley.
import { addPowder, pay } from './damage';
import { seaMapFile } from './seaMaps';
import { canEnter, fireReach, galleonZone, hasMech, lineOf, mapOf, reachable, reachBetween, seaNumbers, stormZone, windOf, type SeaAxis, type SeaMap, type SeaRules } from './seaMap';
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
  type Redesign,
  type ShipState,
  type Step,
  type SeaMoveReason,
  type SwapReason,
} from './state';
import type { Side } from './types';

export function seaRulesOf(s: GameState): SeaRules | undefined {
  const f = s.redesign?.field;
  const r = f?.kind === 'sea' ? f.sea : undefined;
  // «Прилив» (a new mechanic): in even rounds any ship may enter a shoal.
  if (r && hasMech(r, 'tide') && s.round % 2 === 0) return { ...r, shoalSails: 0 };
  return r;
}

export function isSea(s: GameState): boolean {
  return !!seaRulesOf(s);
}

export function seaMapOf(s: GameState): SeaMap {
  return mapOf(seaMapFile(seaRulesOf(s)!.map));
}

/**
 * The rules of the sea map in a real game (variant zK of docs/rules-2/sea-map.md): «на дистанции» — the next zone or
 * one more, «с хода» −1 only for a ship that came «в упор» this turn, soft fog, the fort silent next to its owner.
 */
export const SEA_GAME_RULES: Omit<SeaRules, 'map'> = { fortIdleOwner: true, far: 2, moveFire: 1, moveFireClose: true, fogReach: 1 };

/**
 * The rules of the hex variant «Клетки» (window «Поле и мир 2», docs/rules-2/sea-map.md): one hex — one zone, so
 * «в упор» is the same cell, «на дистанции» — 1–2 cells; a move of up to 2 cells (chosen by bot runs, see the doc).
 */
export const HEX_GAME_RULES: Omit<SeaRules, 'map'> = { ...SEA_GAME_RULES, far: 2, steps: 2 };

/** Whether the map is a grid of hexes («Клетки»), not zones. */
export function isHexMap(id: string): boolean {
  return seaMapFile(id).grid === 'hex';
}

/** The redesign flag of a game on the sea map (the setup option «Морская карта»): the main game plus the map. */
export function seaGameRedesign(map: string): Redesign {
  return { field: { kind: 'sea', oars: 1, beforeVolley: true, sea: { ...(isHexMap(map) ? HEX_GAME_RULES : SEA_GAME_RULES), map } } };
}

/**
 * The proba «pole» (src/engine/proby.ts) on a sea-map game: «Борт и нос» on every map and the one mechanic of this map
 * (`SeaMapFile.pole`). Any other game comes back as it is.
 */
export function withPole(redesign: Redesign | undefined): Redesign | undefined {
  const sea = redesign?.pole && redesign.field?.kind === 'sea' ? redesign.field.sea : undefined;
  if (!sea) return redesign;
  const on = redesign!.pole as true | { bow?: boolean; galleon?: boolean; maelpool?: boolean };
  const mech = (seaMapFile(sea.map).pole ?? []).filter((m) => on === true || (on as Record<string, boolean | undefined>)[m]);
  const bow = on === true || on.bow ? { bow: { rake: 1, chase: 1 }, calmOars: true } : {};
  return { ...redesign, field: { ...redesign!.field!, sea: { ...bow, ...(mech.length ? { mech } : {}), ...sea } } };
}

/** A zone as the log names it: its label on the chart, else its kind («Риф», «Открытое море»). */
export function seaZoneName(s: GameState, zone: number): string {
  const c = seaMapOf(s).cells[zone];
  return c ? (c.label ?? ZONE_KIND[c.type] ?? 'Море') : 'Море';
}

const ZONE_KIND: Partial<Record<string, string>> = { sea: 'Открытое море', reef: 'Риф', shoal: 'Мель', current: 'Течение', fog: 'Туман', fort: 'Форт', wind: 'Пассат', bay: 'Бухта' };

/**
 * The start zones of a team on the map (indexes). Zone maps and hex grids («Клетки»: a hex is a zone, several ships may
 * share it, so «в упор» stays «the same cell») are played; squares are not.
 */
export function seaStartsOf(id: string, side: Side): number[] {
  const file = seaMapFile(id);
  if (file.grid === 'square') throw new Error(`The sea map «${id}» is a square grid: only zones and hexes are played`);
  return mapOf(file).starts[side];
}

/** «в упор» (0), «на дистанции» (1), out of reach (2) of a Volley of `a` at `b` on the sea map (a bay shields `b`). */
export function seaReach(s: GameState, a: ShipState, b: ShipState): 0 | 1 | 2 {
  return seaEndOn(s, a, b) && seaRulesOf(s)!.bow!.chase === undefined ? 2 : fireReach(seaMapOf(s), seaRulesOf(s)!, a.pos, b.pos);
}

/** How a ship lies on the chart now («Борт и нос»); without the rule — across it, as at the start. */
export function axisOf(s: GameState, code: string): SeaAxis {
  return s.seaCells?.axis?.[code] ?? 'v';
}

/** «Борт и нос»: `a` shows its bow or stern to `b` (another zone), so its Guns do not bear on it. */
export function seaEndOn(s: GameState, a: ShipState, b: ShipState): boolean {
  if (!seaRulesOf(s)?.bow || a.pos === b.pos) return false;
  return axisOf(s, a.code) === lineOf(seaMapOf(s), a.pos, b.pos);
}

/** How many Guns do not bear on `b` over the bow or the stern (0 without the rule). */
export function seaChase(s: GameState, a: ShipState, b: ShipState): number {
  const chase = seaRulesOf(s)?.bow?.chase;
  return chase !== undefined && seaEndOn(s, a, b) ? Math.max(0, a.tracks.guns - chase) : 0;
}

/** «Вдоль палубы»: how much stronger a Volley of `a` is at `b` that shows it its bow or stern (0 without the rule). */
export function seaRake(s: GameState, a: ShipState, b: ShipState): number {
  return seaEndOn(s, b, a) ? seaRulesOf(s)!.bow!.rake : 0;
}

/** The cells the ship may go to now (with the reefs on the way and the Powder), its own cell left out. */
export function seaMoves(ctx: Ctx, code: string): Map<number, { steps: number; reefs: number; price: number }> {
  const { s } = ctx;
  const r = seaRulesOf(s)!;
  const n = seaNumbers(r);
  const ship = getShip(s, code);
  const oars = s.redesign!.field!.oars;
  const sails = ship.tracks.sails;
  // «Пассат» (a cell of «Клетки»; it adds to the sea card «Попутный ветер»): a ship that starts its move there goes one cell farther.
  const tailwind = seaMapOf(s).cells[ship.pos]?.type === 'wind' ? 1 : 0;
  // «Строй» (a new mechanic): a ship that starts its move in one zone with an ally goes one zone farther.
  const convoy = hasMech(r, 'convoy') && aliveShips(s, ship.side).some((x) => x.code !== ship.code && !x.submerged && x.pos === ship.pos) ? 1 : 0;
  let steps = n.steps + (seaKey(ctx) === 'wind' ? 1 : 0) + (isPearl(ctx, ship) ? n.pearlSteps : 0) + tailwind + convoy;
  let price = 0;
  if (sails <= 0 || seaKey(ctx) === 'calm') {
    if (oars === undefined) return new Map();
    steps = 1;
    price = oars;
  }
  const out = new Map<number, { steps: number; reefs: number; price: number }>();
  const map = seaMapOf(s);
  // «Ветер раунда» (a new mechanic): a move downwind goes one zone farther (not on the oars).
  const wind = price === 0 ? windOf(r, s.round) : 0;
  const from = map.cells[ship.pos];
  for (const [cell, w] of reachable(map, r, ship.pos, steps + (wind ? 1 : 0), sails)) {
    if (cell === ship.pos) continue;
    if (w.steps > steps && (map.cells[cell].x - from.x) * wind <= 0) continue;
    out.set(cell, { ...w, price });
  }
  return out;
}

function isPearl(ctx: Ctx, ship: ShipState): boolean {
  return hasAbility(ctx.data, ship, ABILITY.fasterThanWind) && !ship.sunk;
}

export function seaMoveRefusal(ctx: Ctx, side: Side, code: string, to: number): string | null {
  const { s } = ctx;
  if (s.active !== side) return 'Двигаться можно только в свой ход';
  const ship = getShip(s, code);
  if (ship.side !== side || ship.sunk) return 'Двигать можно только свой корабль на плаву';
  if (ship.submerged) return 'Корабль под водой не двигается';
  if (seaKey(ctx) === 'calm' && !seaRulesOf(s)!.calmOars) return 'Штиль: корабли не двигаются';
  if (ship.blockaded) return 'Корабль под «Блокадой» не двигается';
  if ((s.turn.seaMoved ?? []).includes(code)) return 'Этот корабль уже ходил в этот ход';
  if ((s.turn.seaTurned ?? []).includes(code)) return 'Этот корабль уже развернулся: разворот — вместо хода';
  const team = seaRulesOf(s)!.teamMoves;
  if (team !== undefined && (s.turn.seaMoved ?? []).length >= team) return team === 1 ? 'За ход ходит один корабль команды' : `За ход ходят ${team} корабля команды`;
  if (s.redesign!.field!.beforeVolley && (s.turn.firstTarget !== null || Object.values(s.turn.volleys).some((n) => n > 0))) return 'Ходить можно до первого Залпа команды';
  const map = seaMapOf(s);
  if (!map.cells[to]) return 'Такой клетки нет';
  if (!canEnter(map, seaRulesOf(s)!, to, ship.tracks.sails)) return map.cells[to].type === 'shoal' ? 'На мель заходит корабль с Парусами 2 и больше' : 'Сюда не пройти';
  const w = seaMoves(ctx, code).get(to);
  if (!w) return ship.tracks.sails <= 0 && s.redesign!.field!.oars === undefined ? 'Корабль с Парусами 0 не двигается' : 'Так далеко не дойти';
  if (w.price > s.teams[side].powder) return 'Не хватает Пороха на вёсла';
  return null;
}

/** The move: the ship goes to `to`; reefs on the way hurt it, wreckage at the end gives Powder. */
export function seaMove(ctx: Ctx, side: Side, code: string, to: number): void {
  const refusal = seaMoveRefusal(ctx, side, code, to);
  if (refusal) throw new RuleError(refusal);
  const w = seaMoves(ctx, code).get(to)!;
  if (w.price > 0) pay(ctx, side, w.price, 'regroup');
  ctx.s.turn.seaMoved = [...(ctx.s.turn.seaMoved ?? []), code];
  ctx.s.turn.regrouped = true;
  const ship = getShip(ctx.s, code);
  // «Борт и нос»: the ship lies the way it sailed, from the first zone to the last.
  if (seaRulesOf(ctx.s)!.bow) setAxis(ctx.s, code, lineOf(seaMapOf(ctx.s), ship.pos, to));
  put(ctx, ship, to, w.reefs, 'move');
  takeLoot(ctx, getShip(ctx.s, code));
}

function setAxis(s: GameState, code: string, axis: SeaAxis): void {
  const st = (s.seaCells ??= { fort: {}, loot: [] });
  st.axis = { ...st.axis, [code]: axis };
}

/** «Борт и нос»: why the ship may not turn on the spot now, or null. A turn takes the place of its move; it works in a calm. */
export function seaTurnRefusal(ctx: Ctx, side: Side, code: string): string | null {
  const { s } = ctx;
  if (!seaRulesOf(s)?.bow) return 'В этой партии корабли не разворачивают';
  if (s.active !== side) return 'Разворачиваться можно только в свой ход';
  const ship = getShip(s, code);
  if (ship.side !== side || ship.sunk) return 'Развернуть можно только свой корабль на плаву';
  if (ship.submerged) return 'Корабль под водой не разворачивается';
  if (ship.blockaded) return 'Корабль под «Блокадой» не двигается';
  if ((s.turn.seaMoved ?? []).includes(code)) return 'Этот корабль уже ходил: разворот — вместо хода';
  if ((s.turn.seaTurned ?? []).includes(code)) return 'Этот корабль уже развернулся в этот ход';
  if (s.turn.firstTarget !== null || Object.values(s.turn.volleys).some((n) => n > 0)) return 'Разворачиваться можно до первого Залпа команды';
  return null;
}

export function seaTurn(ctx: Ctx, side: Side, code: string): void {
  const refusal = seaTurnRefusal(ctx, side, code);
  if (refusal) throw new RuleError(refusal);
  const axis: SeaAxis = axisOf(ctx.s, code) === 'h' ? 'v' : 'h';
  setAxis(ctx.s, code, axis);
  ctx.s.turn.seaTurned = [...(ctx.s.turn.seaTurned ?? []), code];
  ctx.events.push({ type: 'seaTurned', side, ship: code, at: getShip(ctx.s, code).pos, axis });
}

/** Puts a ship into a cell; `reefs` — the reefs it entered on the way (each hurts). */
function put(ctx: Ctx, ship: ShipState, to: number, reefs: number, reason: SeaMoveReason): void {
  // Its own event, not «swapped»/«regrouped»: the table reads those as a change of places, the log as Перестроение.
  ctx.events.push({ type: 'seaMoved', side: ship.side, ship: ship.code, from: ship.pos, to, reason });
  ship.pos = to;
  // A reef hurts a ship at most once a round (critic: «Меч Тритона» into a reef every turn).
  const st = (ctx.s.seaCells ??= { fort: {}, loot: [] });
  if (reefs > 0 && (st.reefHit ??= {})[ship.code] !== ctx.s.round) {
    st.reefHit[ship.code] = ctx.s.round;
    reefs = 1;
    const n = seaNumbers(seaRulesOf(ctx.s)!).reefDamage + (seaKey(ctx) === 'reefs' ? ctx.data.rules.seaReefs : 0);
    pushSteps(ctx.s, { k: 'damage', ship: ship.code, track: 'hull', n: n * reefs, src: null });
  }
  // «Водоворот» of the proba: whoever gets into it, in any way, loses Sails — once a round, as on a reef.
  if (isPool(ctx.s, to) && (st.poolHit ??= {})[ship.code] !== ctx.s.round) {
    st.poolHit[ship.code] = ctx.s.round;
    if (ship.tracks.sails > 0) pushSteps(ctx.s, { k: 'damage', ship: ship.code, track: 'sails', n: seaNumbers(seaRulesOf(ctx.s)!).maelpool, src: null });
  }
}

export function isPool(s: GameState, zone: number): boolean {
  return hasMech(seaRulesOf(s)!, 'maelpool') && !!seaMapOf(s).mech.maelpool?.includes(zone);
}

/** «Водоворот» of the proba: the team's ships that did not sail this turn and stand next to it are pulled in. */
function pull(ctx: Ctx, side: Side): void {
  const r = seaRulesOf(ctx.s)!;
  const map = seaMapOf(ctx.s);
  if (!hasMech(r, 'maelpool')) return;
  for (const ship of aliveShips(ctx.s, side)) {
    if (ship.submerged || (ctx.s.turn.seaMoved ?? []).includes(ship.code) || isPool(ctx.s, ship.pos)) continue;
    const pool = map.mech.maelpool?.find((p) => map.adj[p].includes(ship.pos));
    if (pool !== undefined && canEnter(map, r, pool, ship.tracks.sails)) put(ctx, ship, pool, 0, 'whirl');
  }
}

function takeLoot(ctx: Ctx, ship: ShipState): void {
  const st = ctx.s.seaCells;
  if (!st || !st.loot.includes(ship.pos)) return;
  st.loot = st.loot.filter((c) => c !== ship.pos);
  // No «seaEffect loot» event: the Powder tells it (powderGained, reason 'sea'); the planner has no cue for a bare tag and
  // showed the raw type on the table (Revizor, tests/revizor-fx-sea.test.ts).
  const r = seaRulesOf(ctx.s)!;
  // «Сокровище на мели» (a new mechanic) is a bigger token of the same kind.
  const treasure = hasMech(r, 'treasure') && !!seaMapOf(ctx.s).mech.treasure?.includes(ship.pos);
  addPowder(ctx, ship.side, treasure ? (r.treasure ?? 3) : seaNumbers(r).loot, 'sea');
}

/** «Меч Тритона» on the sea map: the enemy ship goes one cell (where it may stand); a reef hurts it. */
export function seaSwordRefusal(s: GameState, side: Side, target: string | undefined, to: number | undefined): string | null {
  if (target === undefined || to === undefined) return 'Меч Тритона: выберите вражеский корабль и клетку';
  const t = getShip(s, target);
  if (t.side === side || t.sunk || t.submerged) return 'Меч Тритона двигает только вражеский корабль на плаву';
  if (t.blockaded) return 'Корабль под «Блокадой» не двигается';
  const map = seaMapOf(s);
  if (!map.adj[t.pos]?.includes(to)) return 'Меч Тритона — на соседнюю клетку';
  if (!canEnter(map, seaRulesOf(s)!, to, t.tracks.sails)) return 'Туда этот корабль не пройдёт';
  if (!swordCellOk(s, side, to)) return 'Меч Тритона не тянет врага в упор к своим кораблям';
  return null;
}

/** Critic: the sword may not bring an enemy «в упор» to a ship of its own team (it would skip «с хода»). */
export function swordCellOk(s: GameState, side: Side, to: number): boolean {
  const r = seaRulesOf(s)!;
  if (r.swordToOwn) return true;
  const map = seaMapOf(s);
  return !aliveShips(s, side).some((x) => !x.submerged && reachBetween(map, r, x.pos, to) === 0);
}

export function seaSwordMove(ctx: Ctx, target: string, to: number): void {
  const t = getShip(ctx.s, target);
  put(ctx, t, to, seaMapOf(ctx.s).cells[to].type === 'reef' ? 1 : 0, 'sword');
}

/**
 * The cards and the sea that «change places» on the sea map: «Течение» — the currents carry every ship of the team;
 * «Джек ускользает» — the Pearl goes one cell away from the enemy; «Мальстрём» moves nobody (its Volleys at a distance
 * have no penalty, as before); a «change of places» by a card — nothing.
 */
export function seaSwap(ctx: Ctx, side: Side, reason: SwapReason): boolean {
  const { s } = ctx;
  if (seaKey(ctx) === 'calm' && reason !== 'sword') return false;
  if (reason === 'current') return drift(ctx, side);
  if (reason === 'jack') {
    const pearl = aliveShips(s, side).find((x) => isPearl(ctx, x));
    if (!pearl || pearl.blockaded) return false;
    const map = seaMapOf(s);
    const r = seaRulesOf(s)!;
    const enemies = aliveShips(s, otherSide(side)).filter((x) => !x.submerged);
    const cells = map.adj[pearl.pos].filter((c) => canEnter(map, r, c, pearl.tracks.sails) && map.cells[c].type !== 'reef');
    if (cells.length === 0) return false;
    const threat = (c: number) => enemies.reduce((n, e) => n + (2 - reachBetween(map, r, e.pos, c)), 0);
    const to = cells.reduce((a, b) => (threat(b) < threat(a) ? b : a));
    put(ctx, pearl, to, 0, 'jack');
    return true;
  }
  return false;
}

/** The currents carry the ships of the side one cell along the arrow (a reef there hurts, a shoal may stop). */
function drift(ctx: Ctx, side: Side): boolean {
  const map = seaMapOf(ctx.s);
  const r = seaRulesOf(ctx.s)!;
  let moved = false;
  for (const ship of aliveShips(ctx.s, side)) {
    const to = map.cells[ship.pos].to;
    if (ship.submerged || ship.blockaded || to === null || isPool(ctx.s, ship.pos) || !canEnter(map, r, to, ship.tracks.sails)) continue;
    put(ctx, ship, to, map.cells[to].type === 'reef' ? 1 : 0, 'current');
    // Wreckage goes to a ship that comes by its own move (rules, «Уточнения» 13): the current does not take it.
    moved = true;
  }
  return moved;
}

/** End of the team's turn on the sea map: the currents carry its ships (not in «Штиль»). */
export function seaEndTurn(ctx: Ctx, side: Side): void {
  if (seaKey(ctx) === 'calm') return;
  drift(ctx, side);
  whirl(ctx, side);
  pull(ctx, side);
}

/** «Водоворот» (a new mechanic): the team's ship in it loses 1 Sail, its ships next to it are pulled in. */
function whirl(ctx: Ctx, side: Side): void {
  const r = seaRulesOf(ctx.s)!;
  const pools = seaMapOf(ctx.s).mech.whirlpool;
  if (!hasMech(r, 'whirlpool') || !pools?.length) return;
  const map = seaMapOf(ctx.s);
  const steps: Step[] = [];
  const w = r.whirl ?? {};
  // Wave 4: it pulls the ships of both teams at the end of every turn (only one's own: Pirates 54–55 % on «Открытое море»).
  const ships = w.all !== false ? [...aliveShips(ctx.s, side), ...aliveShips(ctx.s, otherSide(side))] : aliveShips(ctx.s, side);
  for (const ship of ships) {
    if (ship.submerged) continue;
    if (pools.includes(ship.pos)) {
      if (w.sails !== false && ship.side === side && ship.tracks.sails > 0) steps.push({ k: 'damage', ship: ship.code, track: 'sails', n: 1, src: null });
      continue;
    }
    if (w.pull === false) continue;
    const pool = pools.find((p) => map.adj[p].includes(ship.pos));
    if (pool !== undefined && !ship.blockaded && canEnter(map, r, pool, ship.tracks.sails)) put(ctx, ship, pool, map.cells[pool].type === 'reef' ? 1 : 0, 'current');
  }
  if (steps.length) pushSteps(ctx.s, ...oneEffect(steps));
}

/** Start of a round: each fort fires at the ships of the other team (all ships, if nobody holds it) «в упор» of it (its zone; on a grid, next to it). */
export function seaRoundStart(ctx: Ctx): void {
  const { s } = ctx;
  const map = seaMapOf(s);
  const { fortDamage: n, near: reach } = seaNumbers(seaRulesOf(s)!);
  const steps: Step[] = [];
  map.cells.forEach((c, i) => {
    if (c.type !== 'fort') return;
    const owner = s.seaCells?.fort[i];
    const idle = seaRulesOf(s)!.fortIdleOwner;
    const near = (x: ShipState) => !x.sunk && (x.pos === i || map.adj[i].includes(x.pos));
    if (idle && (!owner || Object.values(s.ships).some((x) => x.side === owner && near(x)))) return;
    for (const x of Object.values(s.ships)) {
      if (x.sunk || x.submerged || x.side === owner) continue;
      if (map.dist[i][x.pos] <= reach) steps.push({ k: 'damage', ship: x.code, track: 'hull', n, src: null });
    }
  });
  // «Галеон» (the proba «pole»): while it is on the chart, it pays the team of its flag.
  const flag = s.seaCells?.prize;
  if (flag && galleonZone(map, seaRulesOf(s)!, s.round) !== null) addPowder(ctx, flag, seaNumbers(seaRulesOf(s)!).galleon, 'galleon');
  if (steps.length) {
    ctx.events.push({ type: 'seaEffect', key: 'fort' });
    pushSteps(s, ...oneEffect(steps));
  }
  // «Буря» (a new mechanic): the storm stands in the zone of this round and hurts the ships in it.
  const storm = stormZone(map, seaRulesOf(s)!, s.round);
  if (storm !== null) {
    const hit: Step[] = Object.values(s.ships)
      .filter((x) => !x.sunk && !x.submerged && x.pos === storm)
      .map((x) => ({ k: 'damage', ship: x.code, track: 'hull', n: 1, src: null }));
    if (hit.length) pushSteps(s, ...oneEffect(hit));
  }
}

/** The fort a ship may take now (in it or next to it, not yet its team's), or null. */
export function fortFor(s: GameState, ship: ShipState): number | null {
  if (ship.tracks.guns <= 0) return null;
  if (s.round < seaNumbers(seaRulesOf(s)!).fortFrom) return null;
  const map = seaMapOf(s);
  const owners = s.seaCells?.fort ?? {};
  const i = map.cells.findIndex((c, j) => c.type === 'fort' && owners[j] !== ship.side && (ship.pos === j || map.adj[j].includes(ship.pos)));
  return i >= 0 ? i : null;
}

/** «Галеон»: the ship is in its zone, the galleon does not carry its team's flag and will still pay (not the last zone of its way). */
export function galleonFor(s: GameState, ship: ShipState): boolean {
  const [zone, next] = [s.round, s.round + 1].map((n) => galleonZone(seaMapOf(s), seaRulesOf(s)!, n));
  return zone !== null && next !== null && zone === ship.pos && ship.tracks.guns > 0 && s.seaCells?.prize !== ship.side;
}

/** A ship raises its team's flag over a fort (or the galleon) instead of its Volley. */
export function takeFort(ctx: Ctx, side: Side, code: string): void {
  const { s } = ctx;
  if (s.active !== side) throw new RuleError('Только в свой ход');
  const ship = getShip(s, code);
  if (ship.side !== side || ship.sunk || ship.submerged) throw new RuleError('Форт берёт свой корабль на плаву');
  // The flag goes up instead of a Volley: a ship with no Guns has no Volley to give (review of «Фичи»).
  if (ship.tracks.guns <= 0) throw new RuleError('Флаг поднимают вместо Залпа, а у корабля нет Пушек');
  if ((s.turn.volleys[code] ?? 0) > 0) throw new RuleError('Форт берут вместо Залпа, а корабль уже стрелял');
  if (galleonFor(s, ship)) {
    s.turn.volleys[code] = (s.turn.volleys[code] ?? 0) + 1;
    (s.seaCells ??= { fort: {}, loot: [] }).prize = side;
    ctx.events.push({ type: 'seaEffect', key: 'galleonTaken', ship: code });
    return;
  }
  const fort = fortFor(s, ship);
  if (fort === null) throw new RuleError(s.round < seaNumbers(seaRulesOf(s)!).fortFrom ? `Флаг над фортом — начиная с раунда ${seaNumbers(seaRulesOf(s)!).fortFrom}` : hasMech(seaRulesOf(s)!, 'galleon') ? 'Галеон не в этой зоне, уже под вашим флагом или уходит с карты' : 'Рядом нет чужого форта');
  s.turn.volleys[code] = (s.turn.volleys[code] ?? 0) + 1;
  (s.seaCells ??= { fort: {}, loot: [] }).fort[fort] = side;
  ctx.events.push({ type: 'seaEffect', key: 'fortTaken', ship: code });
}

/** The start of a sea-map game: the ships on the map's starts (in the given order), loot tokens on the map. */
export function seaSetup(s: GameState): void {
  const map = seaMapOf(s);
  const treasure = hasMech(seaRulesOf(s)!, 'treasure') ? (map.mech.treasure ?? []) : [];
  s.seaCells = { fort: {}, loot: [...new Set([...map.cells.flatMap((c, i) => (c.loot ? [i] : [])), ...treasure])] };
}
