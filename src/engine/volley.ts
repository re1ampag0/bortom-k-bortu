// The Volley and Charges (RULES.md 10, 18.11), the extra Volley of «Сердце Дейви Джонса» (14.6).
// Order: declare (pay, Charge) → Reactions «до урона» → damage → the Charge's Fire → Reactions «после Залпа».
import { addFire, addPowder, dealDamage, pay, sinkShip } from './damage';
import {
  ABILITY,
  RuleError,
  aliveShips,
  cardByCode,
  getShip,
  hasAbility,
  planFx,
  pushSteps,
  seaKey,
  shipData,
  shipName,
  takeCard,
  teamShips,
  type Ctx,
  type ShipState,
  type Step,
  type Term,
  type VolleyState,
} from './state';
import { discard, findCard, payCardCost, requireSeat, useCardPlay } from './turn';
import { gainGlory, swordBlockCheck } from './rules2';
import { heartRefusal, joinSquad, teamDeclare, teamJoint } from './team';
import { l3AfterVolley, l3Aim, l3Declare, l3Fire, l3Hit, l3TargetRefusal } from './legend3';
import { legTargetRefusal, legVolleyHit } from './legendy';
import { LOOT_TERM, MEH_N, lootRefusal, takeLoot } from './mehaniki';
import { burningDamage, jointAllowed, payGuard, survAimed, survPrize, untargetable, survTerms, volleysAllowed } from './survival';
import type { Fx } from './types';
import { hookLock, inReach, isHook, isRange, partner, rangeOf } from './field';
import { isSea, seaEndOn, seaRake, seaReach, seaRulesOf } from './seaPlay';
import { heartCost, heartCrew, heartNoCharge, perekos, surfaceBonus, surfaceNoReact } from './perekos';

export interface VolleyOrder {
  ship: string;
  target: string;
  charge?: string;
  chargeFrom?: string;
  paid?: number;
  heart?: boolean;
  squad?: boolean;
  loot?: 'card' | 'powder';
  /**
   * An extra Volley given by a card («Зомби у пушек», «Всплытие»): no Powder, no Charge (10.2), not counted
   * against the ship's Volleys; `bonus` is added damage, such a Volley with a bonus has no Reactions.
   */
  free?: { card: string; bonus: number; noReact: boolean };
}

/** Steps of one Volley (or one part of «Залп с обоих бортов») after it is declared. */
const VOLLEY_STEPS: Step[] = [
  { k: 'window', window: 'before', subject: 'volley' },
  { k: 'volleyHit' },
  { k: 'volleyFire' },
  { k: 'window', window: 'after', subject: 'volley' },
  { k: 'volleyEnd' },
];

export function volley(ctx: Ctx, order: VolleyOrder): void {
  const { s, data } = ctx;
  const shooter = requireSeat(ctx, order.ship);
  const params = shipData(data, shooter.code);
  const name = shipName(data, shooter.code);
  if (shooter.sunk) throw new RuleError(`${name} утонул и не стреляет`);
  if (shooter.submerged) throw new RuleError(`${name} под водой и не стреляет`);
  if (shooter.adrift) throw new RuleError(`${name} дрейфует с пробоиной и не стреляет`);
  if (s.turn.dived.includes(shooter.code)) throw new RuleError(`${name} ушёл под воду вместо Залпа`);
  // «Право на переговоры» forbids every Volley, extra ones too (18.15, Q15).
  if (shooter.parley) throw new RuleError(`${name} не может давать Залпы: «Право на переговоры»`);
  if (order.free) {
    if (order.charge) throw new RuleError('На дополнительный Залп от карты Заряд не играют');
  } else if (order.heart) {
    // «Сердце Дейви Джонса»: the ally orders one more Volley, once a turn (14.6).
    const commander = teamShips(s, shooter.side).find((x) => x.code !== shooter.code && hasAbility(data, x, ABILITY.heart));
    if (!commander) throw new RuleError('Дополнительный Залп по «Сердцу Дейви Джонса» отдаёт «Индевор» на плаву');
    if (s.turn.heartUsed) throw new RuleError('«Сердце Дейви Джонса» — раз в ход');
    const teamHeart = s.redesign?.team ? heartRefusal(s, shooter.code) : null;
    if (teamHeart) throw new RuleError(teamHeart);
    if (shooter.burning) throw new RuleError('Горящий корабль не платит Командой: «Сердце Дейви Джонса» ему не отдать');
    if (order.charge && heartNoCharge(s)) throw new RuleError('На Залп по «Сердцу Дейви Джонса» Заряд не играют');
  } else if (s.turn.volleys[shooter.code] >= (s.redesign?.survival ? volleysAllowed(s, data, shooter.code) : params.volleysPerTurn)) {
    throw new RuleError(`${name} уже дал Залп в этот ход`);
  }
  if (shooter.tracks.guns <= 0) throw new RuleError('Пушки 0 — Залп невозможен');

  // The Charge: one per Volley, from the hand or a Plan of the shooter or of a captain on board (10.1, 14.1, 17.3).
  const chargeFrom = order.charge ? (order.chargeFrom ?? shooter.code) : null;
  let fx: Fx = {};
  let fromPlan = false;
  let chargeList: string[] | null = null;
  if (order.charge && chargeFrom) {
    requireSeat(ctx, chargeFrom);
    const found = findCard(ctx, chargeFrom, order.charge);
    const card = cardByCode(data, order.charge);
    if (card.type !== 'ЗАРЯД') throw new RuleError('К Залпу можно добавить только Заряд');
    fromPlan = found.fromPlan;
    chargeList = found.list;
    // The «План:» bonus works only for a card played from a Plan (9.5).
    fx = planFx(card.fx, fromPlan);
  }

  const targets = volleyTargets(ctx, shooter, order.target, fx);
  const paid = order.paid ?? 0;
  if (paid !== 0) {
    if (!fx.paid) throw new RuleError('Доплатить Порох можно только с «Оплаченным залпом»');
    if (!Number.isInteger(paid) || paid < 0 || paid > data.rules.paidChargeMax) {
      throw new RuleError(`Доплатить можно от 0 до ${data.rules.paidChargeMax} Пороха`);
    }
  }
  // Window «Механики»: «Сигнал цели», «Подносчики» (bot games only).
  const declared = s.redesign?.team ? teamDeclare(ctx, shooter, targets[0], order.free ? 0 : params.volleyCost, !!order.free || !!order.heart) : null;
  if (order.charge && s.mk?.wet === shooter.code) throw new RuleError('Заряды подмочены: в этот ход только Залп без Заряда');
  const squadCost = order.squad ? s.redesign?.team?.squadCost : undefined;
  const volleyCost = squadCost !== undefined ? squadCost : declared ? declared.cost : order.free ? 0 : order.heart ? heartCost(s, params.volleyCost) : params.volleyCost;
  const need = volleyCost + (order.charge ? cardByCode(data, order.charge).cost : 0) + paid;
  if (s.teams[shooter.side].powder < need) {
    throw new RuleError(`Не хватает Пороха: нужно ${need}, в Трюме ${s.teams[shooter.side].powder}`);
  }

  if (order.heart) {
    // The Dutchman loses the Crew at once, before the extra Volley (Q33).
    s.turn.heartUsed = true;
    ctx.events.push({ type: 'heart', ship: shooter.code });
    dealDamage(ctx, shooter.code, 'crew', heartCrew(s, data.rules.heartCrewLoss));
    if (shooter.sunk) return;
  } else if (!order.free) {
    s.turn.volleys[shooter.code]++;
  }
  pay(ctx, shooter.side, volleyCost, 'volley');
  (s.turn.fired ??= []).push(shooter.code);
  // Runs 2, 3a: «Меч Тритона» may forbid the change of places when the first Volley of the turn is declared.
  if (s.redesign?.swordBlock && !order.free) swordBlockCheck(ctx, shooter.code, targets[0]);
  let voodoo: Step[] = [];
  if (order.charge && chargeFrom && chargeList) {
    voodoo = useCardPlay(ctx, chargeFrom, shooter.code);
    payCardCost(ctx, order.charge, shooter);
    takeCard(chargeList, order.charge, 'Этой карты нет на руке');
    discard(ctx, order.charge);
  }
  if (paid > 0) pay(ctx, shooter.side, paid, 'card');

  // The first Volley after surfacing: +1 and no Reactions (14.8).
  const surfaced = shooter.surfaced ? surfaceBonus(s, data.rules.surfaceBonus) : 0;
  // Window «Механики», wave 3 (П2 / П2а / П2б): the Reactions after surfacing are their own switch.
  const surfacedNoReact = perekos(s) ? shooter.surfaced && surfaceNoReact(s) : surfaced > 0;
  const swapOnly = surfacedNoReact && !fx.no_react && !order.free?.noReact && perekos(s)?.surfaceReact === 'swap';
  shooter.surfaced = false;
  const v: VolleyState = {
    shooter: shooter.code,
    target: targets[0],
    rest: targets.slice(1),
    both: !!fx.both,
    charge: order.charge ?? null,
    chargeFrom,
    fx,
    fromPlan,
    paid,
    chargeCancelled: false,
    guns: shooter.tracks.guns,
    diagonal: false,
    seaNoDiag: false,
    joint: false,
    storm: 0,
    clear: 0,
    surfaced,
    reduceAll: [],
    ifFire: false,
    ifDamaged: false,
    adjust: [],
    track: fx.track ?? params.defaultTrack,
    noReact: !!fx.no_react || (surfacedNoReact && !swapOnly) || !!order.free?.noReact,
    ...(swapOnly ? { swapOnly } : {}),
    cancelled: false,
    crewCancelled: false,
    heart: !!order.heart,
    bonus: 0,
    mark: 0,
    lineNoDiag: false,
    extra: order.free?.bonus ? { what: cardByCode(data, order.free.card).name, n: order.free.bonus, src: { kind: 'extra', card: order.free.card } } : null,
  };
  if (declared?.signalFirst) v.signalFirst = true;
  // Window «Механики»: «Залп эскадры» — the ally's Guns join the Volley (its own Volley is spent).
  if (order.squad) {
    if (order.free || order.heart || fx.no_react) throw new RuleError('Залп эскадры — только обычный Залп с Реакциями');
    v.squad = joinSquad(ctx, shooter, targets[0]);
  }
  if (s.redesign?.team?.squadFlat && order.squad) v.squadFlat = true;
  if (order.loot) {
    const no = order.free || order.heart || fx.both ? 'Грабят обычным Залпом' : lootRefusal(ctx, shooter.code, targets[0]);
    if (no) throw new RuleError(no);
    v.loot = order.loot;
    s.turn.looted = true;
  }
  s.volley = v;
  aim(ctx, v, targets[0]);
  // «Кукла вуду» for the Charge is a payment: a shooter sunk by it does not fire (18.19, Q51, as Q33).
  const paidStep: Step[] = voodoo.length > 0 ? [...voodoo, { k: 'volleyPaid' }] : [];
  // Runs 3, item A: «Ложный флаг» / «Встречный огонь» of the defending team (bot games only).
  const trapSteps = s.redesign?.legend3 ? l3Declare(ctx, v, volleyDamage(ctx, v)) : [];
  pushSteps(s, ...paidStep, ...trapSteps, ...VOLLEY_STEPS);
}

/**
 * Targets of a Volley: an enemy afloat and not under water (10.1, 10.4); not on the diagonal in «Туман».
 * «Залп с обоих бортов» hits every such enemy, the chosen one first; in «Туман» only the one opposite (18.11, Q41).
 */
function volleyTargets(ctx: Ctx, shooter: ShipState, target: string, fx: Fx): string[] {
  const t = getShip(ctx.s, target);
  if (t.side === shooter.side) throw new RuleError('Целью Залпа может быть только вражеский корабль');
  if (t.sunk) throw new RuleError('Этот корабль уже утонул');
  if (t.submerged) throw new RuleError('Корабль под водой нельзя выбрать целью');
  if (t.burning && untargetable(ctx.s, t)) throw new RuleError('Этот корабль уже горит и тонет: по нему не стреляют');
  const fog = seaKey(ctx) === 'fog';
  if (fog && t.pos !== shooter.pos) throw new RuleError('Туман: Залпы по диагонали невозможны');
  if (fog && isRange(ctx.s) && rangeOf(ctx.s) === 0) throw new RuleError('Туман: с «Далеко» не стрелять');
  if (fog && isHook(ctx.s) && !partner(ctx.s, t)) throw new RuleError('Туман: стрелять только по сцепленному кораблю');
  if (!fx.both && !hookLock(ctx.s, shooter, t)) throw new RuleError('Сцепленный корабль стреляет только по тому, с кем сцеплен');
  // Window «Поле боя» (bot games only): a ship two columns away is out of reach.
  if (!inReach(ctx.s, shooter, t)) throw new RuleError(isSea(ctx.s) && seaEndOn(ctx.s, shooter, t) ? 'Цель по носу или за кормой: пушки стоят по бортам' : 'Корабль вне выстрела');
  // Runs 3, item A: «Линия баталии» in full (bot games only).
  const line = l3TargetRefusal(ctx.s, shooter, t);
  if (line && !fx.both) throw new RuleError(line);
  const legend = legTargetRefusal(ctx.s, shooter, t);
  if (legend) throw new RuleError(legend);
  if (!fx.both) return [target];
  const others = aliveShips(ctx.s, t.side).filter(
    (x) => x.code !== target && !x.submerged && !(fog && x.pos !== shooter.pos) && inReach(ctx.s, shooter, x) && !legTargetRefusal(ctx.s, shooter, x),
  );
  return [target, ...others.map((x) => x.code)];
}

/** Fixes everything that depends on the target when the Volley (or its next part) is declared (10.5–10.7). */
export function aim(ctx: Ctx, v: VolleyState, code: string): void {
  const { s, data } = ctx;
  const shooter = getShip(s, v.shooter);
  const target = getShip(s, code);
  const key = seaKey(ctx);
  v.target = code;
  // «Дистанция»: «Далеко» works as the old diagonal (−1, removed by the same cards).
  // Window «Поле и мир»: on the sea map «на дистанции» is the diagonal.
  v.diagonal = isRange(s) ? rangeOf(s) === 0 : isSea(s) ? seaReach(s, shooter, target) !== 0 : shooter.pos !== target.pos;
  // «Борт и нос» (the proba «pole»), fixed at the declared target, as the distance is («Прикрыть бортом»).
  if (isSea(s) && seaRulesOf(s)!.bow) v.rake = v.both ? 0 : seaRake(s, shooter, target);
  if (isSea(s) && seaRulesOf(s)!.bow?.chase !== undefined) v.chase = !v.both && seaEndOn(s, shooter, target) ? seaRulesOf(s)!.bow!.chase : undefined;
  v.seaNoDiag = key === 'maelstrom';
  v.lineNoDiag = s.turn.noDiag || !!v.squadFlat;
  v.bonus = s.turn.volleyBonus;
  v.mark = s.turn.marks[code] ?? 0;
  v.storm = key === 'storm' ? data.rules.seaStorm : 0;
  v.clear = key === 'clear' && !v.diagonal && !(isHook(s) && partner(s, target)) ? data.rules.seaClear : 0;
  v.ifFire = target.fires > 0;
  if (v.fx.burst) v.fires = target.fires;
  v.ifDamaged = s.turn.damaged.includes(code);
  v.reduceAll = [...s.turn.reduceAll];
  v.adjust = [];
  if (v.loot) v.adjust.push({ what: LOOT_TERM, n: -MEH_N.lootLess, src: { kind: 'flags' } });
  v.cancelled = false;
  v.crewCancelled = false;
  // «Правила 2.0» (bot games only): «Наводка» of the ally, «Сомкнуть строй» of the target's team.
  if (s.turn.spot === code && s.turn.spotter !== v.shooter && !s.redesign?.spot2) {
    v.lineNoDiag = true;
    v.noReact = true;
  }
  // Runs of December 2026, C «Наводка» 2: one ally Volley at the target — no diagonal penalty, +1, Reactions allowed.
  if (s.redesign?.spot2 && s.turn.spot === code && s.turn.spotter !== v.shooter && !s.turn.spotUsed && !v.both) {
    s.turn.spotUsed = true;
    v.lineNoDiag = true;
    v.adjust.push({ what: 'Наводка', n: 1, src: { kind: 'flags' } });
  }
  // Runs of December 2026, D «Стойки» of the target's team: Атака — Volleys at it +1; Манёвр — no diagonal penalty.
  const stance = s.r2?.stance?.[target.side];
  if (stance === 'attack') v.adjust.push({ what: 'Атака', n: 1, src: { kind: 'flags' } });
  if (stance === 'manoeuvre') v.lineNoDiag = true;
  // Runs 2, «Командная Легенда»: the Pirates' ship this turn +n and no Reactions; the Company's ship −n.
  const boost = s.turn.boost;
  if (boost?.ship === v.shooter) {
    v.adjust.push({ what: 'Командная Легенда', n: boost.n, src: { kind: 'flags' } });
    // Runs 3, item A tuning: «Пороховая бочка» may leave the Reactions allowed.
    if (s.r2?.l3?.barrelReact !== v.shooter) v.noReact = true;
  }
  const guard = s.r2?.shield;
  if (guard?.ship === code) v.adjust.push({ what: 'Командная Легенда', n: -guard.n, src: { kind: 'reaction', card: 'shield' } });
    const shield = s.teams[target.side].shield ?? 0;
  if (shield) v.adjust.push({ what: 'Сомкнуть строй', n: -shield, src: { kind: 'reaction', card: 'shield' } });
  // The window «Живучесть» (bot games only): «Сближение», «Раненый зверь», «Перекрёстный огонь», «Последний бой».
  if (s.redesign?.survival) {
    const st = survTerms(s, shooter, target, v.both);
    v.adjust.push(...st);
    if (st.some((t) => t.what === 'Раненый зверь' && t.n < 0)) payGuard(ctx, target);
    survAimed(s, v.shooter, v.both);
  }
  setJoint(ctx, v);
  if (v.joint) gainGlory(ctx, shooter.side);
  // Runs 3, item A: the variants of the team Legend (bot games only).
  if (s.redesign?.legend3) l3Aim(ctx, v);
  ctx.events.push({
    type: 'volley',
    ship: v.shooter,
    target: code,
    charge: v.charge,
    chargeFrom: v.chargeFrom,
    diagonal: v.diagonal,
    joint: v.joint,
    damage: volleyDamage(ctx, v),
    track: v.track,
    terms: volleyTerms(ctx, v),
  });
}

/**
 * Joint volley: +1 once a turn when the second ship fires at the ship that actually took the team's first Volley
 * (10.7, Q9). «Залп с обоих бортов» neither gets it nor sets the first target (18.11).
 */
function setJoint(ctx: Ctx, v: VolleyState): void {
  const { turn } = ctx.s;
  // D «Оборона»: no joint volley in the own turn.
  const defence = ctx.s.r2?.stance?.[getShip(ctx.s, v.shooter).side] === 'defence';
  const team = teamJoint(ctx.s, v);
  if (team !== undefined) {
    v.joint = team;
    return;
  }
  v.joint = !v.both && !defence && jointAllowed(ctx.s) && !turn.jointUsed && turn.firstTarget === v.target && turn.firstShooter !== v.shooter;
  if (v.joint) turn.jointUsed = true;
}

/** The addends of the Volley's damage, e.g. Пушки 3, диагональ −1, Ядра +1 (10.5). */
export function volleyTerms(ctx: Ctx, v: VolleyState): Term[] {
  const { data } = ctx;
  const params = shipData(data, v.shooter);
  const fx: Fx = v.chargeCancelled ? {} : v.fx;
  const name = v.charge ? cardByCode(data, v.charge).name : '';
  const charge = { kind: 'charge', card: v.charge } as const;
  const terms: Term[] = [{ what: 'Пушки', n: v.guns, src: { kind: 'guns' } }];
  if (v.squad) terms.push({ what: 'залп эскадры', n: v.squad, src: { kind: 'flags' } });
  // Both sides of «Залп с обоих бортов» ignore the diagonal (18.11); some cards and «Мальстрём» remove the penalty (10.6).
  if (v.diagonal && !v.both && !fx.no_diag && !v.seaNoDiag && !v.lineNoDiag) {
    const n = 'fixed' in params.diagDamage ? params.diagDamage.fixed - v.guns : params.diagDamage.offset;
    // Window «Поле и мир»: on the sea map the same −1 is «на дистанции» (another zone in reach).
    terms.push({ what: isSea(ctx.s) ? 'дистанция' : 'диагональ', n, src: { kind: 'diag' } });
  }
  // «Борт и нос» (the proba «pole»): the target shows its bow or stern — the balls go along its deck.
  if (v.chase !== undefined && v.guns > v.chase) terms.push({ what: 'с носа', n: v.chase - v.guns, src: { kind: 'field' } });
  if (v.rake) terms.push({ what: 'в нос', n: v.rake, src: { kind: 'field' } });
  // Window «Поле и мир»: «с хода» — a ship that moved this turn fires weaker.
  const moveFire = isSea(ctx.s) ? (seaRulesOf(ctx.s)!.moveFire ?? 0) : 0;
  if (moveFire && (ctx.s.turn.seaMoved ?? []).includes(v.shooter) && !(seaRulesOf(ctx.s)!.moveFireClose && v.diagonal)) terms.push({ what: 'с хода', n: -moveFire, src: { kind: 'field' } });
  if (isHook(ctx.s) && ctx.s.redesign!.field!.hookBonus && partner(ctx.s, getShip(ctx.s, v.shooter))?.code === v.target) {
    terms.push({ what: 'сцепка', n: ctx.s.redesign!.field!.hookBonus!, src: { kind: 'field' } });
  }
  if (isRange(ctx.s)) {
    const f = ctx.s.redesign!.field!;
    const r = rangeOf(ctx.s);
    const n = r === 2 ? (f.close ?? 1) : r === 1 ? (f.mid ?? 0) : v.diagonal && !fx.no_diag && !v.seaNoDiag && !v.lineNoDiag ? (f.farExtra ?? 0) : 0;
    if (n) terms.push({ what: ['далеко', 'пушечный выстрел', 'борт к борту'][r], n, src: { kind: 'field' } });
  }
  if (fx.dmg) terms.push({ what: name, n: fx.dmg, src: charge });
  if (fx.paid && v.paid) terms.push({ what: 'доплата Порохом', n: v.paid, src: { kind: 'paid' } });
  if (fx.if_fire && v.ifFire) terms.push({ what: name, n: fx.if_fire, src: charge });
  if (fx.burst && v.fires) terms.push({ what: name, n: fx.burst * v.fires, src: charge });
  if (fx.if_damaged && v.ifDamaged) terms.push({ what: name, n: fx.if_damaged, src: charge });
  const signal = ctx.s.turn.signal ? (ctx.s.redesign?.flag?.jointExtra ?? 0) : 0;
  const attack = ctx.s.r2?.stance?.[getShip(ctx.s, v.shooter).side] === 'attack' ? 1 : 0;
  if (v.joint) terms.push({ what: 'совместный залп', n: data.rules.jointBonus + signal + attack, src: { kind: 'joint', ally: ctx.s.turn.firstShooter! } });
  if (v.storm) terms.push({ what: 'Буря', n: -v.storm, src: { kind: 'sea', card: ctx.s.sea!.current! } });
  if (v.clear) terms.push({ what: 'Ясное небо', n: v.clear, src: { kind: 'clear' } });
  if (v.surfaced) terms.push({ what: 'всплытие', n: v.surfaced, src: { kind: 'surface' } });
  if (v.extra) terms.push(v.extra);
  if (v.bonus) terms.push({ what: 'Поднять флаги!', n: v.bonus, src: { kind: 'flags' } });
  if (v.mark) terms.push({ what: 'Чёрная метка', n: v.mark, src: { kind: 'mark' } });
  terms.push(...v.reduceAll, ...v.adjust);
  return terms;
}

/** Damage of the Volley: the sum of its terms, never below 0 (10.5). */
export function volleyDamage(ctx: Ctx, v: VolleyState): number {
  return Math.max(0, volleyTerms(ctx, v).reduce((sum, t) => sum + t.n, 0));
}

/**
 * «Всё по плану»: the Charge is cancelled — no bonus, no Track change, no Fire, the Volley hits the Hull (18.3).
 * «Залп с обоих бортов» becomes a plain Volley at the current target; its other part does not fire (Q42).
 */
export function cancelCharge(ctx: Ctx, v: VolleyState): void {
  v.chargeCancelled = true;
  v.track = shipData(ctx.data, v.shooter).defaultTrack;
  if (v.both) {
    v.both = false;
    v.rest = [];
    setJoint(ctx, v);
  }
}

export function volleyStep(ctx: Ctx, step: Step): void {
  const { s } = ctx;
  const v = s.volley;
  if (!v) return;
  switch (step.k) {
    case 'volleyPaid':
      if (getShip(s, v.shooter).sunk) {
        v.cancelled = true;
        v.rest = [];
      }
      return;
    case 'volleyHit': {
      if (v.cancelled) {
        ctx.events.push({ type: 'volleyCancelled', ship: v.shooter, target: v.target });
        return;
      }
      if (!v.both && s.turn.firstTarget === null) {
        s.turn.firstTarget = v.target;
        s.turn.firstShooter = v.shooter;
      }
      // Runs of December 2026, B3 «Пробоина»: any Volley that hits a ship adrift sinks it.
      if (getShip(s, v.target).adrift) {
        ctx.events.push({ type: 'hit', ship: v.shooter, target: v.target, damage: 0, track: v.track, terms: volleyTerms(ctx, v) });
        sinkShip(ctx, v.target);
        return;
      }
      // «Зомби-офицеры», «Морская пехота»: no Crew damage, together with what would go to the Hull (11.6).
      if (s.leg) legVolleyHit(s, v.target);
      const none = v.crewCancelled && v.track === 'crew';
      // Proba «Грабёж»: nothing to take when the Volley would deal no damage: then it hits in full.
      if (v.loot && (none || volleyDamage(ctx, v) < 1)) {
        delete v.loot;
        v.adjust = v.adjust.filter((t) => t.what !== LOOT_TERM);
      }
      const damage = none ? 0 : volleyDamage(ctx, v);
      ctx.events.push({ type: 'hit', ship: v.shooter, target: v.target, damage, track: v.track, terms: volleyTerms(ctx, v) });
      // Runs 3, item A: «Резерв флота», «Фрегат Компании», «Сомкнуть строй» (bot games only).
      if (s.redesign?.legend3 && l3Hit(ctx, v, damage)) return;
      // The window «Живучесть», «Последний бой»: a Volley at a burning ship hits its Guns only (bot games only).
      const hit = getShip(s, v.target);
      const dealt = hit.burning ? burningDamage(ctx, hit, damage) : dealDamage(ctx, v.target, v.track, damage, v.shooter);
      if (v.fx.also && !v.chargeCancelled && damage > 0 && !(v.crewCancelled && v.fx.also[0] === 'crew')) dealDamage(ctx, v.target, v.fx.also[0], v.fx.also[1], v.shooter);
      if (v.loot && !v.cancelled) takeLoot(ctx, v);
      if (s.redesign?.survival?.prize) survPrize(ctx, v.shooter, v.target, dealt, (side, n) => addPowder(ctx, side, n, 'card'));
      return;
    }
    case 'volleyFire':
      // A Fire goes on the ship actually hit, even with damage 0; not when the Volley or the Charge is cancelled (18.13).
      if (v.fx.fire && !v.cancelled && !v.chargeCancelled) addFire(ctx, v.target, v.fx.fire);
      if (v.fx.burst && !v.cancelled && !v.chargeCancelled) {
        const burnt = getShip(s, v.target);
        if (burnt.fires > 0 && !burnt.sunk) {
          ctx.events.push({ type: 'fireBurst', ship: v.target, n: burnt.fires });
          burnt.fires = 0;
        }
      }
      if (s.redesign?.legend3) l3Fire(ctx, v);
      return;
    case 'volleyEnd': {
      let next: string | undefined;
      while ((next = v.rest.shift())) {
        const t = getShip(s, next);
        if (!t.sunk && !t.submerged) break;
      }
      if (next) {
        aim(ctx, v, next);
        pushSteps(s, ...VOLLEY_STEPS);
      } else {
        // Window «Легенда 4»: «Удар из глубины» surfaces after a Pirate Volley (bot games only).
        if (s.redesign?.legend3) l3AfterVolley(ctx, v);
        s.volley = null;
      }
      return;
    }
  }
}
