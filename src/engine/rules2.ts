// «Правила 2.0» (docs/rules-2/): team rules of the proposal, for bot games only (scripts/sim-rules2.ts). Each rule works
// only when GameState.redesign has it; the main game and the site have no `redesign` at all.
import { useCardPlay } from './turn';
import { ABILITY, RuleError, aliveShips, getShip, hasAbility, otherSide, pushSteps, shipData, type Ctx, type Step } from './state';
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
  if (!s.redesign?.spot) throw new RuleError('В этом варианте нет Наводки');
  const ship = getShip(s, code);
  if (ship.side !== s.active || ship.sunk || ship.submerged) throw new RuleError('Навести может корабль на плаву в свой ход');
  if (s.turn.volleys[code] >= shipData(data, code).volleysPerTurn || s.turn.dived.includes(code)) throw new RuleError('Этот корабль уже дал Залп');
  if (s.turn.spot) throw new RuleError('Наводка — раз в ход');
  const t = getShip(s, target);
  if (t.side === ship.side || t.sunk || t.submerged) throw new RuleError('Навести можно на вражеский корабль на плаву');
  if (aliveShips(s, ship.side).length < 2) throw new RuleError('Наводить некого: союзник утонул');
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
