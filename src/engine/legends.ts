// Legends (RULES.md 15): they lie open next to the board and are played once for their cost.
// Orders («Корабль в бутылке», «Армада Компании», «Кракен») are cards against the enemy team: the enemy may answer
// with Reactions «на Залп или карту» before the effect (9.7, 12.2). «Это не Залп»: no Volley modifiers apply.
import { announce, signalNow } from './balans';
import { pay, sinkOrDrift } from './damage';
import {
  RuleError,
  aliveShips,
  cardByCode,
  getShip,
  otherSide,
  pushSteps,
  requirePending,
  shipData,
  startValue,
  type Ctx,
} from './state';
import { paidSteps } from './cards';
import { legendRefusal } from './survival';
import { payCardCost, requireSeat, useCardPlay } from './turn';
import { legendExtra, legendTooEarly } from './perekos';

export function playLegend(ctx: Ctx, seat: string, target?: string): void {
  const { s, data } = ctx;
  const ship = requireSeat(ctx, seat);
  if (ship.sunk || !ship.legend) throw new RuleError('Легенды этого корабля больше нет');
  const code = `${seat}-Л`;
  const card = cardByCode(data, code);
  if (card.type !== 'ПРИКАЗ') throw new RuleError(`«${card.name}» играется, когда корабль должен утонуть`);
  const early = legendRefusal(s) ?? legendTooEarly(s);
  if (early) throw new RuleError(early);
  // Window «Механики», wave 4 (Р8): the Legend costs more — in Souls if it is paid in Souls, else in Powder.
  const extra = legendExtra(s, seat);
  const keeper = card.soul > 0 ? aliveShips(s, ship.side).find((x) => shipData(data, x.code).souls !== undefined) ?? ship : null;
  if (extra > 0 && keeper && keeper.souls < card.soul + extra) throw new RuleError(`Не хватает Душ: нужно ${card.soul + extra}, есть ${keeper.souls}`);
  if (extra > 0 && !keeper && s.teams[ship.side].powder < card.cost + extra) {
    throw new RuleError(`Не хватает Пороха: нужно ${card.cost + extra}, в Трюме ${s.teams[ship.side].powder}`);
  }
  const ops = card.fx.ops ?? [];
  const needsTarget = ops.some((op) => op[0] === 'bottle' || (op[0] === 'dmg' && op[1] === 'any'));
  const targets: string[] = [];
  if (needsTarget) {
    if (!target) throw new RuleError('Выберите вражеский корабль');
    const t = getShip(s, target);
    if (t.side === ship.side || t.sunk) throw new RuleError('Целью может быть только вражеский корабль на плаву');
    // Under water the Dutchman cannot be chosen by an enemy card (14.8).
    if (t.submerged) throw new RuleError('Корабль под водой нельзя выбрать целью');
    if (t.burning) throw new RuleError('Этот корабль уже горит и тонет: его не выбирают целью');
    const bottle = ops.find((op) => op[0] === 'bottle');
    if (bottle && t.tracks.hull > Number(bottle[1])) {
      throw new RuleError(`«${card.name}»: нужен корабль с Корпусом ${bottle[1]} или меньше`);
    }
    targets.push(target);
  } else {
    targets.push(...aliveShips(s, otherSide(ship.side)).filter((x) => !x.submerged && !x.burning).map((x) => x.code));
  }

  // Redesign «Командная Легенда»: both ships play it, each spends a card play of its Crew.
  const partner = s.redesign?.teamLegend ? aliveShips(s, ship.side).find((x) => x.code !== seat) : undefined;
  if (s.redesign?.teamLegend && !partner) throw new RuleError('Командную Легенду играют два корабля на плаву');
  const voodoo = useCardPlay(ctx, seat, seat);
  if (partner) voodoo.push(...useCardPlay(ctx, partner.code, partner.code));
  payCardCost(ctx, code, ship);
  if (extra > 0 && keeper) {
    keeper.souls -= extra;
    ctx.events.push({ type: 'soulsSpent', ship: keeper.code, amount: extra });
  } else if (extra > 0) pay(ctx, ship.side, extra, 'card');
  ship.legend = false;
  // The flow «Баланс», «Сигнал»: the Company announces the Legend, it acts at the start of the Company's next turn.
  if (signalNow(s, ship)) {
    announce(ctx, { seat, card: code, target: target ?? null });
    pushSteps(s, ...voodoo);
    return;
  }
  ctx.events.push({ type: 'legendPlayed', seat, card: code, target: target ?? null });
  s.card = {
    card: code,
    seat,
    ship: seat,
    targets,
    target: target ?? null,
    crew: ops.some((op) => op[0] === 'dmg' && op[2] === 'crew'),
    cancelled: false,
    crewCancelled: false,
    legend: true,
    fromPlan: false,
    params: {},
    stolenBy: null,
    lost: false,
  };
  // The effect is played by cards.ts, as for any card.
  pushSteps(s, ...paidSteps(voodoo), { k: 'window', window: 'before', subject: 'card' }, { k: 'cardEffect' }, { k: 'cardEnd' });
}

/** «Джек ускользает»: the Pearl's Hull becomes 2 and the team swaps places for free (15.2, 16.1, Q22). */
export function jack(ctx: Ctx, play: boolean): void {
  const { s, data } = ctx;
  const { ship: code } = requirePending(s, 'jack');
  const ship = getShip(s, code);
  s.pending = null;
  if (!play) {
    sinkOrDrift(ctx, code);
    return;
  }
  pay(ctx, ship.side, cardByCode(data, `${code}-Л`).cost, 'reaction');
  ship.legend = false;
  ship.tracks.hull = Math.min(data.rules.jackHull, startValue(data, code, 'hull'));
  ctx.events.push({ type: 'jackEscaped', ship: code });
  // In the middle of an effect the escape is a part of it: the end of the game is checked after the whole effect (19.2).
  pushSteps(s, { k: 'swap', side: ship.side, reason: 'jack', ...(s.queue[0]?.same && { same: true }) });
}
