// The flow «Баланс», 27.12.2026 (docs/rules-2/balans-27-12.md): rules tried to even out the sides and to make their turns
// different. Behind Redesign.balans, off by default; the site turns them on by the proba «balans» (src/engine/proby.ts).
import { addPowder, dealDamage, pay } from './damage';
import { hasAbility, ABILITY, RuleError, aliveShips, cardByCode, getShip, otherSide, pushSteps, shipData, type Ctx, type GameState, type ShipState, type Step } from './state';
import { swapPlaces } from './sea';
import type { GameData, Side } from './types';

export interface BalansRules {
  /**
   * «Сигнал»: the Company announces its Legend-Order («Армада», «Кракен»); it acts at the start of the Company's next
   * turn, if the ship that announced it is still afloat. 'first' — in round 1 only, 'always' — every time.
   */
  signal?: 'first' | 'always';
  /** The Powder of the round goes to both Holds together with the sea card (the author, before 09.12). */
  roundPowder?: boolean;
  /** No Regroup before the team's first Volley: only the manoeuvre between the Volleys (the author, 09.12). */
  lateRegroup?: boolean;
  /**
   * «Столкнуть корабли»: «Меч Тритона» instead of the ship's Volley — the two enemy ships change places and each loses
   * this much Hull. Needs two enemy ships that are not under water.
   */
  swordRam?: number;
}

/** A Legend announced by «Сигнал»: open to everybody. */
export interface LegendSignal {
  seat: string;
  card: string;
  target: string | null;
}

export const balans = (s: GameState): BalansRules | undefined => s.redesign?.balans;

/** Whether a Legend-Order of the ship is announced now instead of acting at once. */
export function signalNow(s: GameState, ship: ShipState): boolean {
  const mode = balans(s)?.signal;
  return ship.side === 'КОМПАНИЯ' && (mode === 'always' || (mode === 'first' && s.round === 1));
}

/** What an announced Legend is going to do and how to stop it: the chip and the note of the ship. */
export function signalText(data: GameData, x: LegendSignal): string {
  const at = x.target ? ` по «${shipData(data, x.target).nickDative}»` : '';
  const c = cardByCode(data, x.card);
  const lost = `«${shipData(data, x.seat).nick}»${x.target ? ` или «${shipData(data, x.target).nick}»` : ''}`;
  return `«${c.name}»${at}: ${c.big}. Сработает в начале следующего хода Компании. Если ${lost} утонет раньше, Легенда пропадёт`;
}

export function announce(ctx: Ctx, signal: LegendSignal): void {
  (ctx.s.signals ??= []).push(signal);
  ctx.events.push({ type: 'legendSignal', ...signal });
}

/**
 * The start of the team's turn: the first announced Legend of the team acts — the enemy may answer as to any Legend — and
 * the step comes again for the next one. A Legend whose ship or target has sunk is lost.
 */
export function signalStep(ctx: Ctx, side: Side): void {
  const { s } = ctx;
  const i = (s.signals ?? []).findIndex((x) => getShip(s, x.seat).side === side);
  if (i < 0) return;
  const [signal] = s.signals!.splice(i, 1);
  if (s.signals!.length === 0) delete s.signals;
  const next: Step = { k: 'signal', side };
  if (getShip(s, signal.seat).sunk || (signal.target && getShip(s, signal.target).sunk)) {
    ctx.events.push({ type: 'signalLost', seat: signal.seat, card: signal.card });
    pushSteps(s, next);
    return;
  }
  ctx.events.push({ type: 'legendPlayed', seat: signal.seat, card: signal.card, target: signal.target });
  s.card = {
    card: signal.card,
    seat: signal.seat,
    ship: signal.seat,
    targets: signal.target ? [signal.target] : aliveShips(s, otherSide(side)).filter((x) => !x.submerged && !x.burning).map((x) => x.code),
    target: signal.target,
    crew: signal.card === 'Г-Л',
    cancelled: false,
    crewCancelled: false,
    legend: true,
    fromPlan: false,
    params: {},
    stolenBy: null,
    lost: false,
  };
  pushSteps(s, { k: 'window', window: 'before', subject: 'card' }, { k: 'cardEffect' }, { k: 'cardEnd' }, next);
}

/** The Powder of the round for both teams (`roundPowder`); `first` — the team that moves first gets less in round 1. */
export function roundPowder(ctx: Ctx, first: Side, firstIncome: number): void {
  for (const side of [first, otherSide(first)]) {
    addPowder(ctx, side, ctx.s.round === 1 && side === first ? firstIncome : ctx.data.econ.income, 'hold');
  }
}

/** Why the ship cannot throw the enemy ships at each other now, or null. */
export function ramRefusal(ctx: Ctx, ship: ShipState): string | null {
  const { s } = ctx;
  if (s.redesign?.field) return 'На морской карте Меч Тритона никого не сталкивает';
  if (!balans(s)?.swordRam) return 'В этом варианте Меч только двигает корабли';
  if (ship.side !== s.active || ship.sunk || ship.submerged || !hasAbility(ctx.data, ship, ABILITY.sword)) return 'Меч Тритона — в свой ход, пока корабль на плаву';
  if (ship.parley) return 'Право на переговоры: корабль не атакует в этот ход';
  if ((s.turn.volleys[ship.code] ?? 0) > 0 || s.turn.swordUsed) return 'Меч Тритона — вместо Залпа этого корабля';
  const enemies = aliveShips(s, otherSide(ship.side));
  if (enemies.length < 2) return 'Меч Тритона сталкивает два корабля, а враг остался один';
  if (enemies.some((x) => x.submerged)) return 'Корабль под водой не столкнуть';
  if (enemies.some((x) => x.blockaded)) return 'Вражеский корабль под «Блокадой» не меняется местами';
  if (s.teams[ship.side].powder < ctx.data.rules.swordCost) return 'Не хватает Пороха';
  return null;
}

export function ram(ctx: Ctx, ship: ShipState): void {
  const { s } = ctx;
  const refusal = ramRefusal(ctx, ship);
  if (refusal) throw new RuleError(refusal);
  pay(ctx, ship.side, ctx.data.rules.swordCost, 'ability');
  s.turn.swordUsed = true;
  s.turn.volleys[ship.code] = (s.turn.volleys[ship.code] ?? 0) + 1;
  ctx.events.push({ type: 'sword', ship: ship.code });
  const enemies = aliveShips(s, otherSide(ship.side)).map((x) => x.code);
  swapPlaces(ctx, otherSide(ship.side), 'sword');
  for (const code of enemies) dealDamage(ctx, code, 'hull', balans(s)!.swordRam!, ship.code);
}
