// «Правила 2.0» (docs/rules-2/): team rules of the proposal, for bot games only (scripts/sim-rules2.ts). Each rule works
// only when GameState.redesign has it; the main game and the site have no `redesign` at all.
import { l3StartTurn } from './legend3';
import { legHullLost } from './legendy';
import { mehHullLost } from './mehaniki';
import { discard, regroupPrice, regroupRefusal, useCardPlay } from './turn';
import { pay, sinkShip } from './damage';
import { swapPlaces } from './sea';
import { ABILITY, RuleError, aliveShips, cardByCode, getShip, hasAbility, otherSide, pushSteps, requirePending, seaKey, shipData, teamShips, type Ctx, type GameState, type Redesign, type ShipState, type Step } from './state';
import type { Side } from './types';

/** «Флаг эскадры»: is the team's flag raised now. */
export function flagUp(ctx: Ctx, side: Side): boolean {
  return !!ctx.s.redesign?.flag && !!ctx.s.teams[side].flag;
}

/** «Флаг эскадры»: spend the flag on a team move, or refuse. */
export function spendFlag(ctx: Ctx, side: Side, what: string): void {
  if (!ctx.s.redesign?.flag) return;
  if (!ctx.s.teams[side].flag) throw new RuleError(`Флаг эскадры уже спущен: ${what} — до начала вашего хода`);
  ctx.s.teams[side].flag = false;
}

/** «Слава эскадры»: +1 to the team's track (not above max). */
export function gainGlory(ctx: Ctx, side: Side): void {
  const rule = ctx.s.redesign?.glory;
  if (!rule) return;
  const team = ctx.s.teams[side];
  const before = team.glory ?? 0;
  team.glory = Math.min(rule.max, before + 1);
  if (team.glory !== before) ctx.events.push({ type: 'glory', side, glory: team.glory });
}

/** At the start of the team's turn: the flag is raised, «Сомкнуть строй» ends. */
export function startTurn2(ctx: Ctx, side: Side): void {
  const team = ctx.s.teams[side];
  const flag = ctx.s.redesign?.flag;
  if (flag) team.flag = true;
  // «Быстрее ветра» 2.0 (pearlTwice): while the Pearl is afloat its team raises the flag in the enemy turn too.
  const other = otherSide(side);
  if (flag?.pearlTwice && aliveShips(ctx.s, other).some((x) => hasAbility(ctx.data, x, ABILITY.fasterThanWind))) ctx.s.teams[other].flag = true;
  if (team.shield) team.shield = 0;
  // Runs of December 2026: the kept shots burn, «Месть» gets its Reaction back.
  const r2 = ctx.s.r2;
  if (r2?.holding) r2.holding = r2.holding.filter((x) => getShip(ctx.s, x).side !== side);
  if (r2?.swordTired && getShip(ctx.s, r2.swordTired).side === side) r2.swordTired = null;
  // Runs 2, «Командная Легенда»: +1 charge; the Company's shield lasts until its next turn.
  // Window «Легенда 4»: a lost «Всё или ничего» 2 costs the next charge.
  if (r2?.l3?.skipCharge === side) r2.l3.skipCharge = undefined;
  else if (ctx.s.redesign?.legend2) addCharge(ctx.s, side);
  if (r2?.shield?.side === side) r2.shield = null;
  if (ctx.s.redesign?.legend3) l3StartTurn(ctx.s, side, ctx);
}

/** «Флаг эскадры», own turn: the signal — the joint volley of this turn deals `jointExtra` more. */
export function signal(ctx: Ctx, side: Side): void {
  const { s } = ctx;
  if (!s.redesign?.flag) throw new RuleError('В этом варианте нет Флага эскадры');
  if (s.active !== side) throw new RuleError('Сигнал — только в свой ход');
  spendFlag(ctx, side, 'сигнал');
  s.turn.signal = true;
  ctx.events.push({ type: 'signal', side });
}

/**
 * «Наводка»: instead of its Volley the ship marks an enemy; the ally's Volleys at it this turn have no diagonal penalty
 * and no Reactions. A ship with Guns 0 may mark too.
 */
export function spot(ctx: Ctx, code: string, target: string): void {
  const { s, data } = ctx;
  if (!s.redesign?.spot && !s.redesign?.spot2) throw new RuleError('В этом варианте нет Наводки');
  const ship = getShip(s, code);
  if (ship.side !== s.active || ship.sunk || ship.submerged) throw new RuleError('Навести может корабль на плаву в свой ход');
  if (s.turn.volleys[code] >= shipData(data, code).volleysPerTurn || s.turn.dived.includes(code)) throw new RuleError('Этот корабль уже дал Залп');
  if (s.turn.spot) throw new RuleError('Наводка — раз в ход');
  const t = getShip(s, target);
  if (t.side === ship.side || t.sunk || t.submerged) throw new RuleError('Навести можно на вражеский корабль на плаву');
  if (aliveShips(s, ship.side).length < 2) throw new RuleError('Наводить некого: союзник утонул');
  // Runs of December 2026, C «Наводка» 2: only a ship that could fire, opposite the target.
  if (s.redesign.spot2 && (ship.tracks.guns <= 0 || ship.parley || ship.adrift || ship.pos !== t.pos)) {
    throw new RuleError('Наводит корабль, который мог бы стрелять, напротив цели');
  }
  s.turn.volleys[code] = shipData(data, code).volleysPerTurn;
  s.turn.spot = target;
  s.turn.spotter = code;
  ctx.events.push({ type: 'spotted', ship: code, target });
}

/** «Слава эскадры»: the team Legend. Each ship afloat spends a card play; at max Glory the strong version. */
export function teamUlt(ctx: Ctx, side: Side): void {
  const { s } = ctx;
  const rule = s.redesign?.glory;
  const ult = rule?.ult[side];
  if (!rule || !ult) throw new RuleError('В этом варианте нет командной Легенды');
  if (s.active !== side) throw new RuleError('Командная Легенда — в свой ход');
  const team = s.teams[side];
  if ((team.glory ?? 0) < rule.need) throw new RuleError(`Нужно ${rule.need} Славы`);
  const strong = (team.glory ?? 0) >= rule.max;
  const steps: Step[] = [];
  for (const x of aliveShips(s, side)) steps.push(...useCardPlay(ctx, x.code, x.code));
  team.glory = 0;
  if (ult === 'blackFlag') {
    s.turn.volleyBonus += strong ? (rule.blackFlagStrong ?? 1) : 1;
    if (strong || rule.blackFlagNoReact) s.turn.noReactTeam = true;
  } else {
    team.shield = strong ? 2 : 1;
  }
  ctx.events.push({ type: 'teamUlt', side, ult, strong });
  if (steps.length > 0) pushSteps(s, ...steps);
}

// ---------- Runs of December 2026 (docs/rules-2/runs-2026-12.md): bot games only.

/** B4 «Двойной экипаж»: how many cards (and Reactions) the captain of a sunk ship plays for the ally in a turn. */
export function captainMax(s: GameState): number {
  return s.redesign?.doubleCrew ? 2 : 1;
}

/** Whether the captain may play one more card (or Reaction) of the list this turn. */
export function captainCan(s: GameState, list: string[], seat: string): boolean {
  return s.mk?.stow?.captain !== seat && list.filter((x) => x === seat).length < captainMax(s);
}

/** B1: how much more Hull the ship may lose in this turn (Infinity without the cap or in its own turn). */
export function hullRoom(s: GameState, ship: ShipState): number {
  const cap = s.redesign?.hullCap;
  if (!cap || ship.side === s.active) return Infinity;
  return Math.max(0, cap - (s.turn.hullLost?.[ship.code] ?? 0));
}

/** B1: counts the Hull the ship lost in this turn. Runs 2, «Командная Легенда»: +1 charge for every 3 Hull lost. */
export function noteHullLost(s: GameState, ship: ShipState, n: number): void {
  if (n <= 0) return;
  if (s.leg) legHullLost(s, ship, n);
  if (s.mk) mehHullLost(s, ship, n);
  if (s.redesign?.hullCap) {
    const lost = (s.turn.hullLost ??= {});
    lost[ship.code] = (lost[ship.code] ?? 0) + n;
  }
  if (s.redesign?.legend2) {
    const r2 = (s.r2 ??= {});
    const acc = (r2.hullAcc ??= {});
    acc[ship.code] = (acc[ship.code] ?? 0) + n;
    while (acc[ship.code] >= 3) {
      acc[ship.code] -= 3;
      addCharge(s, ship.side);
    }
  }
}

// ---------- Runs 2 of December 2026 (docs/rules-2/runs-2026-12-2.md): bot games only.

/**
 * Runs 3 (docs/rules-2/runs-2026-12-3.md): «набор 09.12» — the author's answers of 09.12 together. «Командная Легенда»
 * version 2 (the Pirates: weak — no Reactions, full — +1 and no Reactions; the Company: −1 / −2; 3 and 5 charges), the
 * manoeuvre between the Volleys free for both teams once a turn, «Месть» answers an enemy change of places with a shot.
 * Bot games only; the ship Legends stay as they are.
 */
export const SET_0912: Redesign = {
  legend2: { weak: 3, full: 5, boost: [0, 1], shield: [1, 2] },
  maneuver: 'free',
  revengeShot: true,
};


/** «Командная Легенда»: +1 charge, not above the full version. */
function addCharge(s: GameState, side: Side): void {
  const rule = s.redesign?.legend2;
  if (!rule) return;
  const ch = ((s.r2 ??= {}).charges ??= {});
  ch[side] = Math.min(rule.full, (ch[side] ?? 0) + 1);
}

export function charges(s: GameState, side: Side): number {
  return s.r2?.charges?.[side] ?? 0;
}

/**
 * «Командная Легенда»: the seat's ship plays it in its own turn (a card play of that ship): the weak version at `weak`
 * charges, the full one at `full`; the charges go back to 0. The Pirates — this turn the ship's Volleys +boost and no
 * Reactions to them; the Company — until its next turn every Volley at the ship deals `shield` less.
 */
export function legend2(ctx: Ctx, seat: string, full: boolean): void {
  const { s } = ctx;
  const rule = s.redesign?.legend2;
  if (!rule) throw new RuleError('В этом варианте нет командной Легенды');
  const ship = getShip(s, seat);
  if (ship.side !== s.active || ship.sunk) throw new RuleError('Командную Легенду играет корабль на плаву в свой ход');
  const need = full ? rule.full : rule.weak;
  if (charges(s, ship.side) < need) throw new RuleError(`Нужно ${need} зарядов`);
  const steps = useCardPlay(ctx, seat, seat);
  s.r2!.charges![ship.side] = 0;
  const i = full ? 1 : 0;
  if (ship.side === 'ПИРАТЫ') s.turn.boost = { ship: seat, n: rule.boost[i] };
  else s.r2!.shield = { side: ship.side, ship: seat, n: rule.shield[i] };
  ctx.events.push({ type: 'legend2', side: ship.side, ship: seat, full, round: s.round });
  if (steps.length > 0) pushSteps(s, ...steps);
}

/** The ship of the side with «Меч Тритона» that may act in the enemy turn, or undefined. */
function revenge(ctx: Ctx, side: Side): ShipState | undefined {
  return aliveShips(ctx.s, side).find((x) => hasAbility(ctx.data, x, ABILITY.sword) && !x.submerged && !x.adrift);
}

/**
 * 3a «Меч Тритона» in the enemy turn, when the enemy declares the first Volley of its turn. In bot games the choice is
 * made here: block when the enemy could swap between its Volleys (the ally of the shooter has not fired and stands on the
 * diagonal to the target, the swap is allowed and paid) and the two Volleys with the swap might sink the target.
 */
export function swordBlockCheck(ctx: Ctx, shooter: string, target: string): void {
  const { s, data } = ctx;
  if (!s.redesign?.swordBlock || s.turn.swapBlocked) return;
  const enemy = s.active;
  const m = revenge(ctx, otherSide(enemy));
  if (!m || s.teams[m.side].powder < data.rules.swordCost) return;
  if (s.turn.firstTarget !== null || s.turn.regrouped) return;
  const shooters = aliveShips(s, enemy);
  if (shooters.length !== 2) return;
  const next = shooters.find((x) => x.code !== shooter)!;
  const t = getShip(s, target);
  if (next.pos === t.pos || next.tracks.guns <= 0 || next.submerged || next.parley || next.adrift) return;
  if ((s.turn.volleys[next.code] ?? 0) >= shipData(data, next.code).volleysPerTurn || s.turn.dived.includes(next.code)) return;
  if (regroupRefusal(ctx, enemy)) return;
  if (s.teams[enemy].powder < regroupPrice(ctx, enemy) + shipData(data, next.code).volleyCost) return;
  const first = getShip(s, shooter).tracks.guns - (getShip(s, shooter).pos !== t.pos ? 1 : 0);
  if (t.tracks.hull > first + next.tracks.guns + data.rules.jointBonus) return;
  pay(ctx, m.side, data.rules.swordCost, 'ability');
  s.turn.swapBlocked = true;
  ctx.events.push({ type: 'swordBlock', ship: m.code });
}

/**
 * 3b after an enemy Regroup in its turn «Месть» fires one shot at once: its Guns, no diagonal penalty, at the enemy on
 * the diagonal (a lone enemy wherever it is), 1 Powder, no Reactions. In bot games it always fires when it can.
 */
export function revengeShot(ctx: Ctx, side: Side): void {
  const { s, data } = ctx;
  if (!s.redesign?.revengeShot || side !== s.active) return;
  const m = revenge(ctx, otherSide(side));
  if (!m || m.tracks.guns <= 0 || m.parley) return;
  const cost = shipData(data, m.code).volleyCost;
  if (s.teams[m.side].powder < cost) return;
  const es = aliveShips(s, side).filter((x) => !x.submerged);
  const fog = seaKey(ctx) === 'fog';
  const t = es.find((x) => x.pos !== m.pos && !fog) ?? (es.length === 1 && es[0].pos === m.pos ? es[0] : undefined);
  if (!t) return;
  pay(ctx, m.side, cost, 'volley');
  const n = m.tracks.guns;
  ctx.events.push({ type: 'revengeShot', ship: m.code, target: t.code, damage: n });
  pushSteps(s, { k: 'damage', ship: t.code, track: shipData(data, m.code).defaultTrack, n, src: m.code });
}

/** B2: the first ship sunk fixes the round; the game ends with the next round. */
export function noteSunk(s: GameState): void {
  if (!s.redesign?.finalRound) return;
  const r2 = (s.r2 ??= {});
  if (r2.sinkRound === undefined) r2.sinkRound = s.round;
}

/**
 * B2 «Финальный раунд»: when the round after the first sinking is over, fewer ships lost wins; equal — the larger sum of
 * Hull in per cent of the start; equal again — a draw. Returns whether the game ended.
 */
export function finalRoundOver(ctx: Ctx): boolean {
  const { s, data } = ctx;
  const r = s.r2?.sinkRound;
  if (!s.redesign?.finalRound || r === undefined || s.round < r + 1) return false;
  const sides: Side[] = ['ПИРАТЫ', 'КОМПАНИЯ'];
  const lost = sides.map((side) => teamShips(s, side).filter((x) => x.sunk).length);
  const hull = sides.map((side) => {
    const ships = teamShips(s, side);
    const now = ships.reduce((sum, x) => sum + (x.sunk ? 0 : x.tracks.hull), 0);
    const start = ships.reduce((sum, x) => sum + shipData(data, x.code).hull, 0);
    return now / start;
  });
  let winner: Side | 'НИЧЬЯ' = 'НИЧЬЯ';
  if (lost[0] !== lost[1]) winner = lost[0] < lost[1] ? sides[0] : sides[1];
  else if (Math.abs(hull[0] - hull[1]) > 1e-9) winner = hull[0] > hull[1] ? sides[0] : sides[1];
  s.winner = winner;
  ctx.events.push({ type: 'gameOver', winner, reason: 'rounds' });
  return true;
}

/** C «Меч режет пары»: a ship's Reaction limit — its Sails, one less for «Месть» after the Sword; D «Оборона» +1. */
export function reactLimit(s: GameState, ship: ShipState): number {
  let n = ship.tracks.sails;
  if (s.r2?.swordTired === ship.code) n--;
  if (s.r2?.stance?.[ship.side] === 'defence' && s.active !== ship.side) n++;
  return n;
}

/** C «Перебросить матросов»: card plays of the ship this turn, never above its starting Crew + 1. */
export function cardLimit(ctx: Ctx, code: string): number {
  const limit = ctx.s.turn.limit[code] ?? 0;
  return ctx.s.redesign?.crewMove ? Math.min(limit, shipData(ctx.data, code).crew + 1) : limit;
}

/** Nothing has been done in the turn yet: the draw step (C «Перебросить матросов», D «Стойки»). */
function drawStep(s: GameState): boolean {
  const t = s.turn;
  return (
    t.firstTarget === null && !t.heartUsed && t.dived.length === 0 && t.sold.length === 0 && t.captainPlayed.length === 0 &&
    Object.values(t.played).every((n) => n === 0) && Object.values(t.volleys).every((n) => n === 0)
  );
}

/** C «Перебросить матросов»: in the draw step 1 Crew from one own ship to the other, once a turn. */
export function crewMove(ctx: Ctx, from: string, to: string): void {
  const { s, data } = ctx;
  if (!s.redesign?.crewMove) throw new RuleError('В этом варианте матросов не перебрасывают');
  const a = getShip(s, from);
  const b = getShip(s, to);
  if (a.side !== s.active || b.side !== a.side || a.code === b.code) throw new RuleError('Матроса переводят между своими кораблями в свой ход');
  if (a.sunk || b.sunk) throw new RuleError('Оба корабля должны быть на плаву');
  if (s.turn.crewMoved) throw new RuleError('Перебросить матросов — раз в ход');
  if (!drawStep(s)) throw new RuleError('Перебросить матросов — только в шаге «Добор»');
  if (a.tracks.crew - 1 < 1) throw new RuleError('У отдающего корабля Команда не ниже 1');
  if (b.tracks.crew + 1 > shipData(data, b.code).crew + 1) throw new RuleError('Получатель не выше стартовой Команды + 1');
  a.tracks.crew--;
  b.tracks.crew++;
  s.turn.limit[a.code] = Math.max(0, (s.turn.limit[a.code] ?? 0) - 1);
  s.turn.limit[b.code] = (s.turn.limit[b.code] ?? 0) + 1;
  s.turn.crewMoved = true;
  ctx.events.push({ type: 'crewMoved', from, to });
}

/** C «Держать залп»: instead of its Volley a ship with Sails 2+ keeps 1 Powder for a shot in the enemy turn. */
export function hold(ctx: Ctx, code: string): void {
  const { s, data } = ctx;
  if (!s.redesign?.holdFire) throw new RuleError('В этом варианте нельзя держать залп');
  const ship = getShip(s, code);
  if (ship.side !== s.active || ship.sunk || ship.submerged || ship.adrift || ship.parley) throw new RuleError('Держать залп может корабль, который мог бы стрелять');
  if ((s.turn.volleys[code] ?? 0) >= shipData(data, code).volleysPerTurn || s.turn.dived.includes(code)) throw new RuleError('Этот корабль уже дал Залп');
  if (ship.tracks.guns <= 0) throw new RuleError('Пушки 0');
  if (ship.tracks.sails < 2) throw new RuleError('Держать залп — только с Парусами 2 и больше');
  if (s.teams[ship.side].powder < 1) throw new RuleError('Не хватает Пороха');
  s.teams[ship.side].powder--;
  ctx.events.push({ type: 'powderSpent', side: ship.side, amount: 1, reason: 'volley' });
  s.turn.volleys[code] = shipData(data, code).volleysPerTurn;
  const r2 = (s.r2 ??= {});
  r2.holding = [...(r2.holding ?? []).filter((x) => x !== code), code];
  ctx.events.push({ type: 'held', ship: code });
}

/** C «Держать залп»: why the seat cannot fire back now, or null. */
export function holdRefusal(ctx: Ctx, seat: string): string | null {
  const { s } = ctx;
  if (!s.redesign?.holdFire) return 'В этом варианте нельзя держать залп';
  const p = s.pending;
  const v = s.volley;
  if (p?.kind !== 'reactions' || p.window !== 'before' || p.subject !== 'volley' || !v) return 'Ответить можно сразу после объявления Залпа';
  const ship = getShip(s, seat);
  if (!s.r2?.holding?.includes(seat)) return 'Этот корабль не держит залп';
  if (ship.sunk || ship.submerged || ship.adrift || ship.tracks.guns <= 0) return 'Корабль не может стрелять';
  if (getShip(s, v.target).side !== ship.side) return 'Залп не по вашей команде';
  const shooter = getShip(s, v.shooter);
  if (shooter.sunk) return 'Стрелявший уже утонул';
  if (s.turn.noReact.includes(ship.code) || s.turn.noReactTeam) return 'Реакции сейчас запрещены';
  if ((s.turn.reactions[ship.code] ?? 0) >= reactLimit(s, ship)) return 'Реакций больше, чем Парусов, не сыграть';
  if (seaKey(ctx) === 'fog' && shooter.pos !== ship.pos) return 'Туман: по диагонали не стрелять';
  return null;
}

/** C «Держать залп»: the damage of the shot back — full Guns, the diagonal by places, no Charge. */
export function holdDamage(ctx: Ctx, seat: string): number {
  const ship = getShip(ctx.s, seat);
  const shooter = getShip(ctx.s, ctx.s.volley!.shooter);
  const params = shipData(ctx.data, seat);
  let n = ship.tracks.guns;
  if (ship.pos !== shooter.pos) n += 'fixed' in params.diagDamage ? params.diagDamage.fixed - ship.tracks.guns : params.diagDamage.offset;
  return Math.max(0, n);
}

export function holdShot(ctx: Ctx, seat: string): void {
  const { s, data } = ctx;
  const pending = requirePending(s, 'reactions');
  if (!pending.waiting.includes(seat)) throw new RuleError('Этот игрок сейчас не может ответить');
  const refusal = holdRefusal(ctx, seat);
  if (refusal) throw new RuleError(refusal);
  const ship = getShip(s, seat);
  const shooter = s.volley!.shooter;
  const n = holdDamage(ctx, seat);
  s.turn.reactions[ship.code] = (s.turn.reactions[ship.code] ?? 0) + 1;
  s.r2!.holding = s.r2!.holding!.filter((x) => x !== seat);
  ctx.events.push({ type: 'holdFired', ship: seat, target: shooter, damage: n });
  s.pending = null;
  pushSteps(s, { k: 'damage', ship: shooter, track: shipData(data, seat).defaultTrack, n, src: seat }, { k: 'window', window: 'before', subject: 'volley' });
}

/** «Подставить борт» of the side, or undefined when the side has none. */
export function sideCoverOf(s: GameState, side: Side): Redesign['sideCover'] {
  const rule = s.redesign?.sideCover;
  if (!rule || (rule.side && rule.side !== side)) return undefined;
  if (rule.pair || rule.alone) return (aliveShips(s, side).length > 1 ? rule.pair : rule.alone) ? rule : undefined;
  return rule;
}

/**
 * C «Подставить борт»: why the seat cannot take the declared Volley by changing places, or null. Two ships: the ship that
 * is not the target swaps with it; a lone ship: the target moves to the empty place.
 */
export function sideCoverRefusal(ctx: Ctx, seat: string): string | null {
  const { s } = ctx;
  const rule = sideCoverOf(s, getShip(s, seat).side);
  const p = s.pending;
  const v = s.volley;
  if (!rule) return 'В этом варианте нельзя подставить борт';
  if (s.redesign?.field) return 'На морской карте корабли не меняются местами под Залпом';
  if (p?.kind !== 'reactions' || p.window !== 'before' || p.subject !== 'volley' || !v) return 'Подставить борт можно только под объявленный Залп';
  const ship = getShip(s, seat);
  if (ship.side === s.active || ship.sunk || ship.submerged || ship.adrift) return 'Подставить борт может корабль на плаву в ход противника';
  if (getShip(s, v.target).side !== ship.side) return 'Залп не по вашей команде';
  if (v.redirected) return 'Залп уже принял союзник';
  if (s.turn.sideCovered) return 'Подставить борт — раз за ход противника';
  const ships = aliveShips(s, ship.side);
  const lone = ships.length === 1;
  if (!lone && v.target === ship.code) return 'Подставляется союзник цели';
  if (ships.some((x) => x.submerged || x.adrift)) return 'Корабль под водой или дрейфует';
  if (seaKey(ctx) === 'calm') return 'Штиль: корабли не меняются местами';
  if (seaKey(ctx) === 'reefs' && ships.some((x) => x.tracks.hull <= ctx.data.rules.seaReefs)) return 'Рифы: корабль утонет';
  if (ships.some((x) => x.blockaded)) return 'Корабль под «Блокадой» не меняется местами';
  if (ships.some((x) => x.tracks.sails === 0)) return 'Паруса 0';
  if (s.turn.noReact.includes(ship.code) || s.turn.noReactTeam) return 'Реакции сейчас запрещены';
  if (!rule.free && (s.turn.reactions[ship.code] ?? 0) >= reactLimit(s, ship)) return 'Реакций больше, чем Парусов, не сыграть';
  if (s.teams[ship.side].powder < sideCoverCost(ctx, ship.side, lone)) return 'Не хватает Пороха';
  return null;
}

export function sideCoverCost(ctx: Ctx, side: Side, lone: boolean): number {
  const { s, data } = ctx;
  const rule = s.redesign!.sideCover!;
  if (lone) return rule.lone;
  if (s.r2?.stance?.[side] === 'defence') return 0;
  const pearl = rule.pearlFree && aliveShips(s, side).some((x) => hasAbility(data, x, ABILITY.fasterThanWind));
  return pearl ? 0 : rule.cost;
}

export function sideCover(ctx: Ctx, seat: string): void {
  const { s } = ctx;
  const pending = requirePending(s, 'reactions');
  if (!pending.waiting.includes(seat)) throw new RuleError('Этот игрок сейчас не может подставить борт');
  const refusal = sideCoverRefusal(ctx, seat);
  if (refusal) throw new RuleError(refusal);
  const ship = getShip(s, seat);
  const v = s.volley!;
  const lone = aliveShips(s, ship.side).length === 1;
  const cost = sideCoverCost(ctx, ship.side, lone);
  if (cost > 0) {
    s.teams[ship.side].powder -= cost;
    ctx.events.push({ type: 'powderSpent', side: ship.side, amount: cost, reason: 'reaction' });
  }
  s.turn.sideCovered = true;
  if (!s.redesign!.sideCover!.free) s.turn.reactions[ship.code] = (s.turn.reactions[ship.code] ?? 0) + 1;
  ctx.events.push({ type: 'sideCovered', seat, target: v.target, lone });
  s.pending = null;
  // The diagonal and the bonuses stay as declared (18.1); the ship now in the target's place takes the Volley.
  pushSteps(s, { k: 'window', window: 'before', subject: 'volley' });
  swapPlaces(ctx, ship.side, 'regroup');
  if (lone) v.adjust.push({ what: 'уход из-под борта', n: -(s.redesign!.sideCover!.loneCut ?? 1), src: { kind: 'reaction', card: 'side' } });
  else {
    v.target = ship.code;
    if (v.fires !== undefined) v.fires = ship.fires;
  }
}

/** D «Стойки»: the team chooses its stance after the draw; it lasts until the team's next turn. */
export function setStance(ctx: Ctx, side: Side, stance: 'attack' | 'defence' | 'manoeuvre'): void {
  const { s } = ctx;
  if (!s.redesign?.stances) throw new RuleError('В этом варианте нет стоек');
  if (s.active !== side) throw new RuleError('Стойку выбирают в свой ход');
  if (!drawStep(s)) throw new RuleError('Стойку выбирают в шаге «Добор»');
  const r2 = (s.r2 ??= {});
  r2.stance = { ...r2.stance, [side]: stance };
  ctx.events.push({ type: 'stanceSet', side, stance });
}

/**
 * B3 «Пробоина», at the start of the team's turn: each ship adrift sinks unless the ally afloat pumps the water out —
 * once a game per ship, with a Repair card from its hand (a card play of this turn) or 2 Powder; the ship gets Hull 2.
 * In bot games the choice is made here: always pump when possible, a Repair card first (it saves Powder).
 */
export function breachStep(ctx: Ctx, side: Side): void {
  const { s, data } = ctx;
  const r2 = (s.r2 ??= {});
  for (const ship of aliveShips(s, side).filter((x) => x.adrift)) {
    const ally = aliveShips(s, side).find((x) => x.code !== ship.code && !x.adrift);
    if (!ally || (r2.pumped ?? []).includes(ship.code)) {
      sinkShip(ctx, ship.code);
      continue;
    }
    const repair = ally.hand.filter((c) => cardByCode(data, c).type === 'РЕМОНТ').sort((a, b) => cardByCode(data, a).v - cardByCode(data, b).v)[0];
    let by: 'card' | 'powder';
    if (repair) {
      ally.hand.splice(ally.hand.indexOf(repair), 1);
      discard(ctx, repair);
      (s.turn.pumpPlayed ??= []).push(ally.code);
      by = 'card';
    } else if (s.teams[side].powder >= 2) {
      s.teams[side].powder -= 2;
      ctx.events.push({ type: 'powderSpent', side, amount: 2, reason: 'card' });
      by = 'powder';
    } else {
      sinkShip(ctx, ship.code);
      continue;
    }
    ship.adrift = false;
    ship.tracks.hull = Math.min(2, shipData(data, ship.code).hull);
    r2.pumped = [...(r2.pumped ?? []), ship.code];
    ctx.events.push({ type: 'pumped', ship: ship.code, by });
  }
}
