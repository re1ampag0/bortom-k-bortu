// Reactions (RULES.md 12): two windows — «до урона» after a Volley or a card against the team is declared,
// «после Залпа» after its damage. Limits: Sails (7.2, 7.3); Plans of the Black Pearl and the captain of a sunk ship
// play beyond them (7.5, 14.1, 17.3).
import { payCardCost, discard, findCard } from './turn';
import { flagRefusal } from './legend3';
import { legAnswerRefusal } from './legendy';
import { captainCan, gainGlory, holdRefusal, reactLimit, sideCover, sideCoverRefusal, spendFlag } from './rules2';
import { cancelCharge } from './volley';
import { pay } from './damage';
import {
  ABILITY,
  hasAbility,
  RuleError,
  cardByCode,
  getShip,
  namedShip,
  oneEffect,
  planFx,
  otherSide,
  pushSteps,
  requirePending,
  seatShip,
  seatsOf,
  shipData,
  takeCard,
  type CardResolution,
  type Ctx,
  type ReactionWindow,
  type ShipState,
  type Step,
  type VolleyState,
} from './state';
import type { CardInstance, Fx, Side } from './types';
import { HIDDEN } from './view';

type Subject = 'volley' | 'card';

/** A Reaction a seat may play now. */
export interface ReactionOption {
  card: string;
  fromPlan: boolean;
  /** The ship the Reaction is played for: the seat's own, or the ally's for a captain. */
  ship: string;
}

/** Opens a Reaction window for the defending team, or skips it when nobody has a Reaction to play. */
export function openWindow(ctx: Ctx, window: ReactionWindow, subject: Subject): void {
  const side = defendingSide(ctx, window, subject);
  if (!side) return;
  const seats = seatsOf(ctx.s, side)
    .map((x) => x.code)
    .filter(
      (seat) =>
        reactionOptions(ctx, seat, side, window, subject).length > 0 ||
        !coverRefusal(ctx, seat, window, subject) ||
        // Runs of December 2026: «Держать залп» (the window is pending only after it opens, see holdWanted).
        holdWanted(ctx, seat, side, window, subject) ||
        // Window «Механики»: «Ложный флаг» 3 — the Pirates answer «открываем / нет» at every Volley while it lies.
        flagWanted(ctx, side, window, subject, seat) ||
        // Proba «Командные Легенды»: «Ложный флаг», «Удар из глубины».
        (!!ctx.s.leg && subject === 'volley' && !legAnswerRefusal(ctx, seat, window, true)),
    );
  // With only the change of places left («после всплытия») an empty window would hide nothing.
  if (seats.length === 0 && (!ctx.s.pauseEmptyWindows || (subject === 'volley' && ctx.s.volley?.swapOnly))) return;
  ctx.s.pending = { kind: 'reactions', window, subject, side, waiting: seats };
  ctx.events.push({ type: 'windowOpened', window, side, seats });
}

/**
 * The team that may react, or null when the window does not open: no window for a cancelled Volley or one
 * «без Реакций» (12.6); no window «после Залпа» when the shooter sank (12.3, Q18). Cards have only the first window.
 */
function defendingSide(ctx: Ctx, window: ReactionWindow, subject: Subject): Side | null {
  const { s } = ctx;
  if (subject === 'card') {
    const c = s.card;
    if (!c || c.cancelled || c.lost || window !== 'before') return null;
    return otherSide(getShip(s, c.ship).side);
  }
  const v = s.volley;
  if (!v || v.cancelled || v.noReact) return null;
  if (window === 'after' && getShip(s, v.shooter).sunk) return null;
  return getShip(s, v.target).side;
}

/** Reactions the seat may play in the open window. */
export function legalReactions(ctx: Ctx, seat: string): ReactionOption[] {
  const pending = ctx.s.pending;
  if (pending?.kind !== 'reactions') return [];
  return reactionOptions(ctx, seat, pending.side, pending.window, pending.subject);
}

function reactionOptions(ctx: Ctx, seat: string, side: Side, window: ReactionWindow, subject: Subject): ReactionOption[] {
  const { s } = ctx;
  const holder = getShip(s, seat);
  if (holder.side !== side || s.active === side) return [];
  const ship = seatShip(s, seat);
  if (!ship) return [];
  // Under water — no Reactions (14.8); «Ужас Карибского моря», «Подкуп» forbid them, also from Plans (12.8, Q17).
  // Proba «Починка всей командой»: the whole crew is at the repair.
  if (s.mk?.quiet?.includes(ship.code)) return [];
  if (ship.submerged || s.turn.noReact.includes(ship.code) || s.turn.noReactTeam) return [];
  if (subject === 'volley' && s.volley?.swapOnly) return [];

  const captain = holder.sunk;
  const fromHand = captain ? captainCan(s, s.turn.captainReacted, seat) : (s.turn.reactions[ship.code] ?? 0) < reactLimit(s, ship);
  const options: ReactionOption[] = [];
  const consider = (card: string, fromPlan: boolean) => {
    // A hidden card of a player's view (viewFor): the dry runs of the interface do not know it.
    if (card === HIDDEN) return;
    const c = cardByCode(ctx.data, card);
    if (c.type !== 'РЕАКЦИЯ' || !canPay(ctx, c, ship)) return;
    const fx = reactionFx(c, fromPlan);
    if (!applies(ctx, fx, cardShip(ctx, card, fx, ship), window, subject, fromPlan)) return;
    options.push({ card, fromPlan, ship: ship.code });
  };
  if (fromHand) for (const card of holder.hand) consider(card, false);
  if (!captain) for (const card of holder.plans) consider(card, true);
  return options;
}

/**
 * The ship a Reaction acts for: a card that names a ship («Залп по «Жемчужине»…», fx.self_only) — that ship
 * (namedShip, Q43); any other — the ship it is played for («ваш корабль»).
 */
function cardShip(ctx: Ctx, card: string, fx: Fx, ship: ShipState): ShipState {
  return fx.self_only ? getShip(ctx.s, namedShip(ctx, card, ship.code)) : ship;
}

function reactionFx(c: CardInstance, fromPlan: boolean): Fx {
  return planFx(c.fx, fromPlan);
}

function canPay(ctx: Ctx, c: CardInstance, ship: ShipState): boolean {
  if (ctx.s.teams[ship.side].powder < c.cost) return false;
  if (c.soul === 0) return true;
  const keeper = Object.values(ctx.s.ships).find(
    (x) => x.side === ship.side && !x.sunk && shipData(ctx.data, x.code).souls !== undefined,
  );
  return !!keeper && keeper.souls >= c.soul;
}

/**
 * Whether a Reaction can do something now: the card may be played only if a part of it can be done (9.9).
 * `ship` is the ship the card names («Залп по «Жемчужине»»), see namedShip (Q43); for cards without a name — the
 * ship it is played for.
 * «… после Залпа» (counter) — only after the damage; the rest — only before it (12.2, 12.3).
 * Reactions on a Volley do not answer a card; «на Залп или карту» (fx.cards) do (9.6, 12.7).
 */
function applies(ctx: Ctx, fx: Fx, ship: ShipState, window: ReactionWindow, subject: Subject, fromPlan: boolean): boolean {
  if (window === 'after') {
    const v = ctx.s.volley!;
    return fx.r === 'counter' && (!fx.self_only || v.target === ship.code);
  }
  if (subject === 'card') return appliesToCard(fx, ship, ctx.s.card!);
  const v = ctx.s.volley!;
  switch (fx.r) {
    case 'reduce':
      return !fx.self_only || v.target === ship.code;
    case 'reduce_all':
      return true;
    case 'cancel':
      if (fx.self_only && v.target !== ship.code) return false;
      if (fx.vs && v.shooter !== fx.vs) return false;
      // «Чёрные паруса в ночи»: only a diagonal Volley — by position at declaration (10.6, Q8, Q40); any from a Plan.
      if (fx.diag_only && !(fromPlan && fx.plan_any) && !v.diagonal) return false;
      return true;
    case 'cancel_charge':
      return v.charge !== null && !v.chargeCancelled;
    case 'cancel_crew':
      // With `n` («Морская пехота» of the proba «Баланс») it also weakens a Volley at another Track.
      return (hitsCrew(v) || !!fx.n) && !v.crewCancelled;
    case 'redirect':
      // The window «Живучесть», «Последний бой»: a burning ship cannot take a Volley for the ally (bot games only).
      return v.target !== ship.code && !ship.burning;
    default:
      return false;
  }
}

/** The Volley damages the Crew: aimed at it, or its Charge also does (Fx.also). */
const hitsCrew = (v: VolleyState): boolean => v.track === 'crew' || (!v.chargeCancelled && v.fx.also?.[0] === 'crew');

function appliesToCard(fx: Fx, ship: ShipState, c: CardResolution): boolean {
  // «Ловкость рук»: any card against the team except a Legend (15.1, 18.4); one thief is enough.
  if (fx.r === 'steal') return !c.legend && !c.stolenBy;
  if (!fx.cards) return false;
  switch (fx.r) {
    case 'cancel':
      if (c.cancelled) return false;
      if (fx.self_only && !c.targets.includes(ship.code)) return false;
      return !fx.vs || c.ship === fx.vs;
    case 'cancel_crew':
      return !c.cancelled && c.crew && !c.crewCancelled;
    default:
      return false;
  }
}

/** Plays a Reaction in the open window. It acts at once (12.5); then the window is offered again to everybody. */
export function react(ctx: Ctx, seat: string, card: string): void {
  const { s } = ctx;
  const pending = requirePending(s, 'reactions');
  if (!pending.waiting.includes(seat)) throw new RuleError('Этот игрок сейчас не может играть Реакции');
  const option = legalReactions(ctx, seat).find((o) => o.card === card);
  if (!option) throw new RuleError(reactionRefusal(ctx, seat, card));
  const holder = getShip(s, seat);
  const ship = getShip(s, option.ship);
  const c = cardByCode(ctx.data, card);

  payCardCost(ctx, card, ship, 'reaction');
  if (option.fromPlan) {
    // From a Plan: beyond the Sails limit (14.1).
  } else if (holder.sunk) {
    s.turn.captainReacted.push(seat);
  } else {
    s.turn.reactions[ship.code] = (s.turn.reactions[ship.code] ?? 0) + 1;
  }
  takeCard(findCard(ctx, seat, card).list, card, 'Этой карты нет на руке');
  discard(ctx, card);
  ctx.events.push({ type: 'reaction', seat, ship: ship.code, card, fromPlan: option.fromPlan });

  const fx = reactionFx(c, option.fromPlan);
  const steps = pending.subject === 'volley'
    ? applyToVolley(ctx, fx, c.name, card, cardShip(ctx, card, fx, ship), pending.window)
    : applyToCard(ctx, fx, s.card!, seat, ship);
  s.pending = null;
  pushSteps(s, ...steps, { k: 'window', window: pending.window, subject: pending.subject });
}

function reactionRefusal(ctx: Ctx, seat: string, card: string): string {
  const { s } = ctx;
  try {
    findCard(ctx, seat, card);
  } catch {
    return 'Этой карты нет на руке';
  }
  const c = cardByCode(ctx.data, card);
  if (c.type !== 'РЕАКЦИЯ') return 'Это не Реакция';
  if (s.volley?.swapOnly) return 'Первый Залп после всплытия — без Реакций, но перестроиться под ним можно';
  return 'Эту Реакцию сейчас сыграть нельзя: не то окно, не та цель, лимит Парусов или не хватает Пороха';
}

function applyToVolley(ctx: Ctx, fx: Fx, name: string, card: string, ship: ShipState, window: ReactionWindow): Step[] {
  const v: VolleyState = ctx.s.volley!;
  const steps: Step[] = [];
  const src = { kind: 'reaction', card } as const;
  const counter = (spec: Fx['counter']) => {
    if (!spec) return;
    const n = spec[1] === 'guns' ? ship.tracks.guns : spec[1];
    steps.push({ k: 'damage', ship: v.shooter, track: spec[0], n, src: ship.code });
  };
  if (window === 'after') {
    // «Ответный залп», «Огненная стена», «Ответный огонь», «Ответ из пучины» — not a Volley (12.3).
    counter(fx.counter);
    counter(fx.counter2);
    if (fx.fire) steps.push({ k: 'addFire', ship: v.shooter, n: fx.fire });
    return oneEffect(steps);
  }
  switch (fx.r) {
    case 'reduce':
      v.adjust.push({ what: name, n: -(fx.n ?? 0), src });
      // «Тяжёлый борт»: the shooter takes its damage at once, before the Volley's damage (18.12, Q31).
      counter(fx.counter);
      break;
    case 'reduce_all': {
      const term = { what: name, n: -(fx.n ?? 0), src };
      ctx.s.turn.reduceAll.push(term);
      v.adjust.push(term);
      break;
    }
    case 'cancel':
      v.cancelled = true;
      break;
    case 'cancel_charge':
      cancelCharge(ctx, v);
      break;
    case 'cancel_crew':
      v.crewCancelled = true;
      if (fx.n && v.track !== 'crew') v.adjust.push({ what: name, n: -fx.n, src });
      break;
    case 'redirect':
      // «Прикрыть бортом»: the Volley hits the covering ship, −1; nothing else is recalculated (18.1, Q11, Q40).
      v.target = ship.code;
      if (v.fires !== undefined) v.fires = ship.fires;
      if (ctx.s.redesign?.sideCover) v.redirected = true;
      v.adjust.push({ what: name, n: -(fx.n ?? 0), src });
      break;
  }
  return steps;
}

function applyToCard(ctx: Ctx, fx: Fx, c: CardResolution, seat: string, ship: ShipState): Step[] {
  if (fx.r === 'cancel') c.cancelled = true;
  if (fx.r === 'steal') c.stolenBy = seat;
  if (fx.r !== 'cancel_crew') return [];
  c.crewCancelled = true;
  // «Морская пехота»: a boarding beaten off — the boarding ship loses 1 Crew (18.14).
  if (fx.boarding && cardByCode(ctx.data, c.card).tags.includes(BOARDING)) {
    const n = fx.boarding[1] === 'guns' ? ship.tracks.guns : fx.boarding[1];
    return [{ k: 'damage', ship: c.ship, track: fx.boarding[0], n, src: ship.code }];
  }
  return [];
}

/** The tag of boarding cards (18.14). */
const BOARDING = 'абордаж';

/** The window closes: every seat still deciding plays no Reaction. */
export function closeWindow(ctx: Ctx): void {
  const pending = requirePending(ctx.s, 'reactions');
  for (const seat of pending.waiting) ctx.events.push({ type: 'noReaction', seat });
  ctx.s.pending = null;
}

/**
 * Redesign «Прикрыть союзника»: why the seat cannot take the declared Volley at its ally now, or null. Once in each enemy
 * turn per team, before the damage, by a ship afloat and not under water that the Volley is not aimed at.
 */
export function coverRefusal(ctx: Ctx, seat: string, window: ReactionWindow, subject: Subject): string | null {
  const { s } = ctx;
  // Runs of December 2026, C: «Подставить борт» answers with the same action.
  if (s.redesign?.sideCover) return window === 'before' && subject === 'volley' && s.pending?.kind === 'reactions' ? sideCoverRefusal(ctx, seat) : sideCoverPreview(ctx, seat, window, subject);
  const rule = s.redesign?.cover;
  if (!rule) return 'В этом варианте нет «Прикрыть союзника»';
  if (window !== 'before' || subject !== 'volley' || !s.volley) return 'Прикрыть можно только от объявленного Залпа';
  const ship = getShip(s, seat);
  const v = s.volley;
  if (ship.side === s.active || ship.sunk || ship.submerged) return 'Прикрыть может корабль на плаву в ход противника';
  if (v.target === ship.code || getShip(s, v.target).side !== ship.side) return 'Залп и так идёт в этот корабль';
  // «Правила 2.0»: «Плечом к плечу» — a Reaction of the covering ship instead of «once a turn»; «Флаг эскадры» — the flag.
  if (s.redesign?.coverBySails) {
    if (s.turn.noReact.includes(ship.code) || s.turn.noReactTeam) return 'Реакции сейчас запрещены';
    if ((s.turn.reactions[ship.code] ?? 0) >= reactLimit(s, ship)) return 'Реакций больше, чем Парусов, не сыграть';
  } else if (s.turn.covered) return 'Прикрыть союзника — один раз за ход противника';
  if (s.redesign?.flag && !s.teams[ship.side].flag) return 'Флаг эскадры уже спущен';
  if (s.teams[ship.side].powder < coverCost(ctx, ship.side)) return 'Не хватает Пороха';
  return null;
}

export function coverCost(ctx: Ctx, side: Side): number {
  const rule = ctx.s.redesign!.cover!;
  if (ctx.s.redesign?.flag || ctx.s.redesign?.coverBySails) return 0;
  const pearl = rule.pearlFree && seatsOf(ctx.s, side).some((x) => !x.sunk && shipData(ctx.data, x.code).abilities.some((a) => a.name === ABILITY.fasterThanWind));
  return pearl ? 0 : rule.cost;
}

export function cover(ctx: Ctx, seat: string): void {
  const { s } = ctx;
  const pending = requirePending(s, 'reactions');
  if (!pending.waiting.includes(seat)) throw new RuleError('Этот игрок сейчас не может прикрыть союзника');
  if (s.redesign?.sideCover) return sideCover(ctx, seat);
  const refusal = coverRefusal(ctx, seat, pending.window, pending.subject);
  if (refusal) throw new RuleError(refusal);
  const ship = getShip(s, seat);
  const v = s.volley!;
  pay(ctx, ship.side, coverCost(ctx, ship.side), 'reaction');
  s.turn.covered = true;
  if (s.redesign?.coverBySails) s.turn.reactions[ship.code] = (s.turn.reactions[ship.code] ?? 0) + 1;
  spendFlag(ctx, ship.side, 'прикрыть союзника');
  gainGlory(ctx, ship.side);
  ctx.events.push({ type: 'covered', seat, target: v.target });
  // As «Прикрыть бортом»: the Volley hits the covering ship, less; nothing else is recalculated (18.1).
  v.target = ship.code;
  const pearl = s.redesign?.pearlCover !== undefined && hasAbility(ctx.data, ship, ABILITY.fasterThanWind);
  const reduce = pearl ? s.redesign!.pearlCover! : s.redesign!.cover!.reduce;
  v.adjust.push({ what: 'Прикрыть союзника', n: -reduce, src: { kind: 'reaction', card: 'cover' } });
  s.pending = null;
  pushSteps(s, { k: 'window', window: pending.window, subject: pending.subject });
}

/** The seat plays no (more) Reactions in this window. The window closes when every waiting seat has declined. */
export function noReaction(ctx: Ctx, seat: string): void {
  const pending = requirePending(ctx.s, 'reactions');
  if (!pending.waiting.includes(seat)) throw new RuleError('Этот игрок уже ответил');
  pending.waiting = pending.waiting.filter((x) => x !== seat);
  ctx.events.push({ type: 'noReaction', seat });
  if (pending.waiting.length === 0) ctx.s.pending = null;
}

/**
 * Runs of December 2026: whether the seat could use «Подставить борт» or «Держать залп» in a window about to open. The
 * refusals read the pending window, so the check runs with a stand-in pending decision.
 */
function withWindow<T>(ctx: Ctx, side: Side, window: ReactionWindow, subject: Subject, f: () => T): T {
  const saved = ctx.s.pending;
  ctx.s.pending = { kind: 'reactions', window, subject, side, waiting: [] };
  try {
    return f();
  } finally {
    ctx.s.pending = saved;
  }
}

function sideCoverPreview(ctx: Ctx, seat: string, window: ReactionWindow, subject: Subject): string | null {
  const side = getShip(ctx.s, seat).side;
  return withWindow(ctx, side, window, subject, () => sideCoverRefusal(ctx, seat));
}

function flagWanted(ctx: Ctx, side: Side, window: ReactionWindow, subject: Subject, seat: string): boolean {
  if (!ctx.s.r2?.l3?.trap?.flag) return false;
  return withWindow(ctx, side, window, subject, () => !flagRefusal(ctx, seat, true));
}

function holdWanted(ctx: Ctx, seat: string, side: Side, window: ReactionWindow, subject: Subject): boolean {
  if (!ctx.s.redesign?.holdFire) return false;
  return withWindow(ctx, side, window, subject, () => !holdRefusal(ctx, seat));
}
