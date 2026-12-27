// Proba «Командные Легенды» (?proby=legendy, docs/rules-2/legenda/pasporta.md): each team takes ONE Legend of three before
// the game; the Legends of the ships stay as they are. The scale: +1 at the start of the team's turn and +1 for every 3 Hull
// one of its ships has lost. A Legend has three powers with prices of their own, each does another thing (the author,
// 27.12): the price is taken off the scale, the rest stays; it is a card play of the ship that plays it. Off unless Redesign.legendy is set: the main game has no GameState.leg and no hook here does anything.
import { addPowder, dealDamage, losePowder, pay } from './damage';
import {
  ABILITY,
  RuleError,
  aliveShips,
  allyOf,
  cardByCode,
  getShip,
  hasAbility,
  isCaptain,
  otherSide,
  pushSteps,
  seaKey,
  seatShip,
  shipData,
  shipName,
  takeCard,
  type Ctx,
  type GameState,
  type LegState,
  type LegendyKind,
  type LegendyPower,
  type LegendyWhat,
  type Pending,
  type ReactionWindow,
  type ShipState,
  type Step,
} from './state';
import { swapPlaces } from './sea';
import { discard, requireSeat, useCardPlay } from './turn';
import type { Side } from './types';

type Choice = Extract<Pending, { kind: 'choice' }>;

/** The Legends of each side; the first one is taken when nobody has chosen. */
export const LEGENDY: Record<Side, readonly LegendyKind[]> = {
  ПИРАТЫ: ['boarding', 'flag', 'boat'],
  КОМПАНИЯ: ['depth', 'order', 'deal'],
};

/** Names and texts for the interface, the journal and the A5 sheet. */
export const LEGENDY_TEXT: Record<LegendyKind, { name: string; big: string; text: string; who: string }> = {
  boarding: {
    name: 'На абордаж всей командой',
    big: 'Кулаки вместо Залпа',
    who: 'Любой корабль Пиратов, вместо Залпа, по кораблю напротив',
    text: 'Все втайне кладут карты в кулак: нападающий до 2, его союзник до 1, враги до 2 каждый. Сила = Команда корабля + карты. Сильнее Пираты: цель теряет 4 Корпуса и 1 Команду, вы забираете из кулаков врага самую дорогую карту. Слабее: ваш корабль теряет 2 Команды, враг берёт карту из ваших кулаков. Поровну: оба теряют по 1 Команде. Сколько карт положил, на столько меньше возьмёшь в следующий добор.',
  },
  flag: {
    name: 'Ложный флаг',
    big: 'Один Залп врага пропадёт',
    who: 'Любой корабль Пиратов, свой Залп остаётся',
    text: 'Втайне положите флаг под один из своих кораблей. Когда враг объявит Залп по нему, можете открыть флаг: Залп пропал, Порох и Заряд врага потрачены. Не поможет, если по этому кораблю в этот ход уже попали или если Залп «без Реакций». Не открыли до своего хода — флаг снят.',
  },
  boat: {
    name: 'Шлюпка мстителей',
    big: 'Ход потопленного капитана',
    who: 'Капитан потопленного корабля Пиратов, сверх своей карты',
    text: 'Шлюпка плывёт к вражескому кораблю. В начале своего хода Компания выбирает: ловить её (этот корабль в этот ход не стреляет и не ныряет) или терпеть (вы смотрите руку его игрока и забираете 2 карты).',
  },
  depth: {
    name: 'Удар из глубины',
    big: 'Удар раньше чужого Залпа: по Корпусу или по Пушкам',
    who: '«Голландец», вместо Залпа, нужен 1 Порох',
    text: '«Голландец» уходит под воду. Когда Пираты объявят Залп, на который можно ответить, он может всплыть и ударить стрелявшего первым. Выбираете сами: Пушки + 2 по Корпусу (утонул — его Залпа нет) или минус 2 Пушки (этот и следующие Залпы слабее). Не всплыл — Порох вернётся.',
  },
  order: {
    name: 'Сигнал с «Индевора»',
    big: '5 Корпуса через ход',
    who: '«Индевор», Залп остаётся',
    text: 'Отметьте место, где стоит корабль Пиратов. В начале вашего следующего хода корабль на этом месте теряет 5 Корпуса, Реакций нет. Одинокий корабль, который ушёл с места, теряет 2. Если за это время «Индевор» потеряет 6 Корпуса или утонет, приказ сорван.',
  },
  deal: {
    name: 'Деловое предложение',
    big: '2 Пороха или удар',
    who: 'Любой корабль Компании, Залп остаётся, нужны 2 Пороха',
    text: 'Предложите кораблю Пиратов 2 Пороха. Взяли — Порох их, но в свой следующий ход этот корабль не стреляет. Отказались — ваш корабль сразу бьёт его на свои Пушки (по диагонали на 1 меньше), Реакций нет.',
  },
};

export interface LegendyForce {
  id: LegendyPower;
  name: string;
  /** What it is for, in a few words. */
  big: string;
  who: string;
  text: string;
}
const main = (id: LegendyKind, name: string): LegendyForce => ({ id, name, big: LEGENDY_TEXT[id].big, who: LEGENDY_TEXT[id].who, text: LEGENDY_TEXT[id].text });

/** The three powers of each Legend, the cheapest first: each does another thing, not the same thing stronger. */
export const LEGENDY_POWERS: Record<LegendyKind, readonly LegendyForce[]> = {
  boarding: [
    { id: 'hooks', name: 'Крючья', big: 'Враг стреляет только по вам', who: 'Любой корабль Пиратов, Залп остаётся', text: 'Зацепите корабль напротив. В ход Компании он может стрелять только по кораблю, который его держит. Второй ваш корабль он не тронет. Ваш корабль утонул — крючья сняты.' },
    { id: 'raid', name: 'Набег', big: 'Забрать Порох и карту', who: 'Любой корабль Пиратов, Залп остаётся, по кораблю напротив', text: 'Кулаки, как в «Решающей схватке», но вместо урона добыча: победили — берёте 2 Пороха Компании и самую дорогую карту из кулаков врага. Проиграли — ваш корабль теряет 1 Команду, враг берёт карту из ваших кулаков. Поровну — ничего.' },
    main('boarding', 'Решающая схватка'),
  ],
  flag: [
    { id: 'lights', name: 'Ложные огни', big: 'Корабли врага меняются местами', who: 'Любой корабль Пиратов, Залп остаётся', text: 'Оба корабля Компании сразу меняются местами. Теперь напротив вас другой корабль.' },
    { id: 'white', name: 'Белый флаг', big: 'По кораблю не стреляют', who: 'Любой корабль Пиратов, Залп остаётся', text: 'До вашего следующего хода по этому кораблю нельзя дать Залп. Все ядра достанутся союзнику. Последний корабль команды белый флаг не поднимает.' },
    main('flag', 'Ложный флаг'),
  ],
  boat: [
    { id: 'spy', name: 'Лазутчик', big: 'Посмотреть руку и взять карту', who: 'Капитан потопленного корабля Пиратов, сверх своей карты', text: 'Посмотрите руку одного врага и заберите из неё 1 карту.' },
    main('boat', 'Погоня'),
    { id: 'fireboat', name: 'Брандер', big: 'Горящая шлюпка', who: 'Капитан потопленного корабля Пиратов, сверх своей карты', text: 'К вражескому кораблю плывёт шлюпка с порохом. В начале своего хода Компания выбирает: ловить её (этот корабль в этот ход не стреляет и не ныряет) или терпеть (он теряет 5 Корпуса).' },
  ],
  depth: [
    { id: 'vanish', name: 'Выстрелить и уйти', big: 'Спрятаться после Залпа', who: '«Голландец», сразу после своего Залпа', text: '«Голландец» уходит под воду, хотя уже стрелял. По нему не стреляют до вашего хода, зато весь огонь достанется «Индевору».' },
    { id: 'raise', name: 'Поднять со дна', big: 'Карта из сброса снова в руке', who: 'Любой корабль Компании, Залп остаётся', text: 'Просмотрите сброс этого корабля и возьмите из него в руку любую карту. Её можно сыграть уже в этот ход, за обычную цену.' },
    main('depth', 'Засада'),
  ],
  order: [
    { id: 'disarm', name: 'Сбить пушки', big: '2 Пушки через ход', who: '«Индевор», Залп остаётся', text: 'Отметьте место, где стоит корабль Пиратов. В начале вашего следующего хода корабль на этом месте теряет 2 Пушки. Место пустое — ничего. Если за это время «Индевор» потеряет 6 Корпуса или утонет, приказ сорван.' },
    main('order', 'Удар по месту'),
    { id: 'sweep', name: 'Накрыть море', big: '4 Корпуса обоим через ход', who: '«Индевор», Залп остаётся', text: 'В начале вашего следующего хода каждый корабль Пиратов теряет 4 Корпуса, где бы он ни стоял. Уйти нельзя, можно только сорвать приказ: снять с «Индевора» 6 Корпуса или утопить его.' },
  ],
  deal: [
    { id: 'toll', name: 'Досмотр', big: '2 Пороха или карта', who: 'Любой корабль Компании, Залп остаётся', text: 'Назовите корабль Пиратов. Пираты выбирают: отдать вам 2 Пороха или показать руку этого корабля, и вы берёте из неё 1 карту.' },
    main('deal', 'Взятка'),
    { id: 'threat', name: 'Ультиматум', big: 'Вся рука или 4 Корпуса', who: 'Любой корабль Компании, вместо Залпа', text: 'Назовите корабль Пиратов. Его капитан сразу решает: сбросить все карты с руки или потерять 4 Корпуса. Реакций нет.' },
  ],
};
/** The third power of «Удар из глубины» is chosen when the Dutchman surfaces: at the Hull or at the Guns. */
export const forceOf = (kind: LegendyKind, power: LegendyPower): LegendyForce => LEGENDY_POWERS[kind].find((x) => x.id === power)!;

/** The numbers of the proba, found by bot games (docs/rules-2/legenda/progony.md); a run may override them. */
export const LEGENDY_N = {
  /** Divisions of the scale each power costs (the main one has the name of the Legend). */
  boarding: 4,
  flag: 4,
  boat: 3,
  depth: 5,
  order: 4,
  deal: 4,
  hooks: 2,
  raid: 3,
  lights: 2,
  white: 2,
  spy: 2,
  fireboat: 5,
  vanish: 2,
  raise: 4,
  disarm: 3,
  sweep: 5,
  toll: 2,
  threat: 6,
  /** «Набег»: the Powder the winner takes, the Crew the loser loses. */
  raidPowder: 2,
  raidLoss: 1,
  /** «Лазутчик»: cards; «Брандер»: the Hull of the ship that endures. */
  spyCards: 1,
  fireHull: 5,
  /** «Засада» at the Guns; «Сбить пушки»; «Накрыть море»: the Hull of every ship. */
  depthGuns: 2,
  disarmGuns: 2,
  sweepHull: 4,
  /** «Досмотр»: the Powder or the cards; «Ультиматум»: the Hull if the hand is kept. */
  tollPowder: 2,
  tollCards: 1,
  threatHull: 4,
  /** Hull a ship loses for one division. */
  hull: 3,
  /** «Абордаж»: cards in the fists of the boarding player, its ally, each defender; what it costs. */
  fistOwn: 2,
  fistAlly: 1,
  fistEnemy: 2,
  boardHull: 4,
  boardCrew: 1,
  boardLoss: 2,
  /** «Ложный флаг»: the Hull the other Company ship loses; the scale left when it was not opened. */
  flagHit: 0,
  flagBack: 0,
  /** 1: only the first Volley at the ship with the flag may be answered. */
  flagFirst: 1,
  boatCards: 2,
  /** 1: the boat is sent besides the captain's card. */
  boatFree: 1,
  depthPlus: 2,
  depthCost: 1,
  orderHull: 5,
  orderAway: 2,
  orderBreak: 6,
  dealPowder: 2,
  dealMinus: 0,
  /** 1: the Legend is played besides the Volley of the ship, not instead of it. */
  orderFree: 1,
  dealFree: 1,
  dealDiag: 1,
};
export type LegendyNumbers = typeof LEGENDY_N;

export const legN = (s: GameState, key: keyof LegendyNumbers): number => s.redesign?.legendy?.n?.[key] ?? LEGENDY_N[key];

/** The kind the side plays with: its pick, or the first of the list. */
export const legKindOf = (side: Side, pick: unknown): LegendyKind =>
  LEGENDY[side].includes(pick as LegendyKind) ? (pick as LegendyKind) : LEGENDY[side][0];

/** The powers played instead of the ship's Volley. */
const INSTEAD: readonly LegendyPower[] = ['boarding', 'depth', 'threat'];

/** The powers played without a target. */
export const noTarget = (power: LegendyPower): boolean => ['depth', 'vanish', 'raise', 'sweep', 'lights', 'white'].includes(power);

/** The powers of a Legend, the cheapest first. */
export const powersOf = (kind: LegendyKind): readonly LegendyPower[] => LEGENDY_POWERS[kind].map((x) => x.id);
const scaleLength = (s: GameState, kind: LegendyKind): number => Math.max(...powersOf(kind).map((x) => legN(s, x)));

export function newLeg(s: GameState, pick: Partial<Record<Side, LegendyKind>> = {}): LegState {
  const p = legKindOf('ПИРАТЫ', pick.ПИРАТЫ);
  const c = legKindOf('КОМПАНИЯ', pick.КОМПАНИЯ);
  return {
    pick: { ПИРАТЫ: p, КОМПАНИЯ: c },
    need: { ПИРАТЫ: scaleLength(s, p), КОМПАНИЯ: scaleLength(s, c) },
    scale: { ПИРАТЫ: 0, КОМПАНИЯ: 0 },
    lost: {},
    played: { ПИРАТЫ: 0, КОМПАНИЯ: 0 },
  };
}

const note = (ctx: Ctx, side: Side, ship: string, what: LegendyWhat, target: string | null = null, n = 0, cards?: Record<string, string[]>, power?: LegendyPower) => {
  const kind = ctx.s.leg!.pick[side];
  ctx.events.push({ type: 'legendy', side, kind, power: power ?? kind, ship, what, target, n, ...(cards ? { cards } : {}) });
};

const fill = (leg: LegState, side: Side, n: number) => {
  leg.scale[side] = Math.min(leg.need[side], leg.scale[side] + n);
};

/** Hull lost by a ship: every 3 give the team a division; «Сигнал» counts what the Endeavour loses. */
export function legHullLost(s: GameState, ship: ShipState, n: number): void {
  const leg = s.leg;
  if (!leg || n <= 0) return;
  const per = legN(s, 'hull');
  const total = (leg.lost[ship.code] ?? 0) + n;
  fill(leg, ship.side, Math.floor(total / per));
  leg.lost[ship.code] = total % per;
  if (leg.order?.by === ship.code) leg.order.lost += n;
}

const volleyed = (s: GameState, ctx: Ctx, ship: ShipState) =>
  (s.turn.volleys[ship.code] ?? 0) >= shipData(ctx.data, ship.code).volleysPerTurn || s.turn.dived.includes(ship.code) || !!s.turn.fired?.includes(ship.code);

/** Why the seat cannot play the team Legend now (with this target), or null. */
export function legendyRefusal(ctx: Ctx, seat: string, target?: string, power?: LegendyPower): string | null {
  const { s, data } = ctx;
  const leg = s.leg;
  if (!leg) return 'Командной Легенды в этой партии нет';
  const own = getShip(s, seat);
  const side = own.side;
  const kind = leg.pick[side];
  if (s.active !== side) return 'Сейчас ход другой команды';
  const act = power ?? kind;
  if (!powersOf(kind).includes(act)) return 'У вашей Легенды такой силы нет';
  if (leg.scale[side] < legN(s, act)) return `Шкала ${leg.scale[side]}, нужно ${legN(s, act)}`;
  const enemy = otherSide(side);
  const foe = target ? getShip(s, target) : null;
  const needFoe = () => {
    if (!foe) return 'Выберите вражеский корабль';
    if (foe.side !== enemy || foe.sunk || foe.burning) return 'Нужен вражеский корабль на плаву';
    return foe.submerged ? 'Этот корабль под водой' : null;
  };
  if (kind === 'boat') {
    if (!isCaptain(s, seat)) return 'Шлюпку посылает капитан утонувшего корабля';
    if (!legN(s, 'boatFree') && s.turn.captainPlayed.includes(seat)) return 'Капитан уже сыграл свою карту в этот ход';
    return needFoe();
  }
  if (own.sunk || own.burning) return 'Легенду играет корабль на плаву';
  if (kind === 'flag') {
    if (act === 'lights') {
      const foes = aliveShips(s, enemy);
      if (foes.length < 2) return 'Меняться местами некому: у Компании один корабль';
      return seaKey(ctx) === 'calm' ? 'Штиль: никто не меняется местами' : foes.some((x) => x.blockaded) ? 'Блокада: Компания не меняется местами' : null;
    }
    if (act === 'white') {
      return aliveShips(s, side).length < 2 ? 'Последний корабль команды белый флаг не поднимает' : null;
    }
    if (!foe) return 'Выберите свой корабль, под который ляжет флаг';
    return foe.side !== side || foe.sunk || foe.burning ? 'Флаг кладут под свой корабль на плаву' : null;
  }
  // The other four are played instead of the ship's Volley.
  if (act === 'raise') {
    if (own.submerged) return 'Корабль под водой';
    return own.discard.length === 0 ? 'Сброс этого корабля пуст' : null;
  }
  if (kind === 'depth' && !hasAbility(data, own, ABILITY.dive)) return 'Нырять умеет только «Летучий голландец»';
  if (kind === 'order' && !hasAbility(data, own, ABILITY.heart)) return 'Сигнал подаёт «Индевор»';
  const free = !INSTEAD.includes(act);
  if (!free && volleyed(s, ctx, own)) return 'Этот корабль уже дал Залп: Легенда играется вместо него';
  if (own.submerged) return 'Корабль под водой';
  if (own.parley) return 'Этот корабль в этот ход не стреляет';
  if (act === 'vanish') {
    if (!volleyed(s, ctx, own)) return 'Сначала Залп: «Голландец» уходит под воду после него';
    if (own.lastDive === s.round - 1) return `${shipName(data, seat)} не уходит под воду два своих хода подряд`;
    return aliveShips(s, side).some((x) => x.code !== seat && !x.submerged) ? null : 'Под водой не прячется последний корабль команды';
  }
  if (act === 'sweep') return null;
  if (kind === 'depth') {
    if (own.tracks.guns <= 0) return 'Пушки 0 — ударить нечем';
    if (own.lastDive === s.round - 1) return `${shipName(data, seat)} не уходит под воду два своих хода подряд`;
    if (!aliveShips(s, side).some((x) => x.code !== seat && !x.submerged)) return 'Под водой не прячется последний корабль команды';
    if (s.teams[side].powder < legN(s, 'depthCost')) return 'Нужен 1 Порох';
    return null;
  }
  const no = needFoe();
  if (no) return no;
  if (kind === 'boarding' && foe!.pos !== own.pos) return 'Только корабль напротив';
  if (act === 'toll' || act === 'threat') return null;
  if (kind === 'deal') {
    if (own.tracks.guns <= 0) return 'Пушки 0 — грозить нечем';
    if (s.teams[side].powder < legN(s, 'dealPowder')) return `Нужно ${legN(s, 'dealPowder')} Пороха на столе`;
    if (seaKey(ctx) === 'fog' && foe!.pos !== own.pos) return 'Туман: по диагонали не выстрелить';
  }
  return null;
}

/** Plays the team Legend by the seat's ship; `target` — the enemy ship, for «Ложный флаг» the own one. */
export function legendy(ctx: Ctx, seat: string, target?: string, power?: LegendyPower): void {
  const { s } = ctx;
  const own = requireSeat(ctx, seat);
  const refusal = legendyRefusal(ctx, seat, target, power);
  if (refusal) throw new RuleError(refusal);
  const leg = s.leg!;
  const side = own.side;
  const kind = leg.pick[side];
  const act = power ?? kind;
  const steps = kind === 'boat' ? (legN(s, 'boatFree') ? [] : useCardPlay(ctx, seat, allyOf(s, seat).code)) : useCardPlay(ctx, seat, seat);
  leg.scale[side] -= legN(s, act);
  leg.played[side]++;
  if (INSTEAD.includes(act)) {
    // Instead of the Volley.
    s.turn.volleys[seat] = shipData(ctx.data, seat).volleysPerTurn;
    (s.turn.fired ??= []).push(seat);
  }
  note(ctx, side, seat, 'played', target ?? null, 0, undefined, act);
  switch (act) {
    case 'raid':
    case 'boarding': {
      const seats = [seat, allyOf(s, seat).code, target!, allyOf(s, target!).code];
      s.pending = { kind: 'choice', what: 'fist', seat, waiting: seats.filter((x) => getShip(s, x).hand.length > 0), options: [], picks: {} };
      leg.board = { from: seat, to: target!, ...(act === 'raid' ? { raid: true } : {}) };
      if (s.pending.waiting.length === 0) {
        s.pending = null;
        openFists(ctx, {});
      }
      break;
    }
    case 'hooks':
      leg.hooks = { from: seat, to: target! };
      break;
    case 'flag':
      leg.flag = target!;
      break;
    case 'lights':
      swapPlaces(ctx, otherSide(side), 'lights');
      break;
    case 'white':
      leg.white = seat;
      break;
    case 'fireboat':
    case 'boat':
      leg.boat = { from: seat, to: target!, ...(act === 'fireboat' ? { fire: true } : {}) };
      break;
    case 'spy':
      takeFrom(ctx, seat, target!, legN(s, 'spyCards'));
      break;
    case 'raise':
      s.pending = { kind: 'choice', what: 'raise', seat, waiting: [seat], options: [...own.discard], picks: {} };
      break;
    case 'vanish':
      own.submerged = true;
      own.fires = 0;
      own.lastDive = s.round;
      s.turn.dived.push(seat);
      ctx.events.push({ type: 'dived', ship: seat });
      break;
    case 'depth':
      own.submerged = true;
      own.fires = 0;
      own.lastDive = s.round;
      s.turn.dived.push(seat);
      pay(ctx, side, legN(s, 'depthCost'), 'card');
      leg.depth = seat;
      ctx.events.push({ type: 'dived', ship: seat });
      break;
    case 'order':
      leg.order = { by: seat, pos: getShip(s, target!).pos, lost: 0 };
      break;
    case 'disarm':
      leg.order = { by: seat, pos: getShip(s, target!).pos, lost: 0, power: act };
      break;
    case 'sweep':
      leg.order = { by: seat, pos: 0, lost: 0, power: act };
      break;
    case 'toll':
    case 'threat': {
      leg.deal = { by: seat, to: target!, power: act };
      const options = act === 'threat' ? (getShip(s, target!).hand.length > 0 ? ['hand', 'refuse'] : ['refuse']) : s.teams[otherSide(side)].powder >= legN(s, 'tollPowder') ? ['pay', 'inspect'] : ['inspect'];
      s.pending = { kind: 'choice', what: 'deal', seat, waiting: [target!], options, picks: {} };
      break;
    }
    case 'deal':
      leg.deal = { by: seat, to: target! };
      s.pending = { kind: 'choice', what: 'deal', seat, waiting: [target!], options: ['take', 'refuse'], picks: {} };
      break;
  }
  if (steps.length > 0) pushSteps(s, ...steps);
}

/** The seat sees the hand of the enemy player and takes `n` cards of it. */
function takeFrom(ctx: Ctx, seat: string, from: string, n: number): void {
  const { s } = ctx;
  const { hand } = getShip(s, from);
  if (hand.length === 0) return;
  ctx.events.push({ type: 'shown', seat: from, to: seat });
  s.pending = { kind: 'choice', what: 'boatTake', seat, waiting: [seat], options: [...hand], picks: {} };
  s.leg!.robbed = from;
  s.leg!.take = n;
}

/** Why the ship may not choose this target because of the team Legends («Крючья», «Белый флаг»), or null. */
export function legTargetRefusal(s: GameState, shooter: ShipState, target: ShipState): string | null {
  const leg = s.leg;
  if (!leg) return null;
  if (leg.white === target.code) return 'Под белым флагом: по этому кораблю не стреляют';
  const h = leg.hooks;
  return h?.to === shooter.code && h.from !== target.code && !getShip(s, h.from).sunk ? 'Крючья: этот корабль стреляет только по тому, кто его держит' : null;
}

/** The most cards the seat may put in its fist. */
export function fistMax(s: GameState, seat: string): number {
  const b = s.leg?.board;
  if (!b) return 0;
  const n = seat === b.from ? legN(s, 'fistOwn') : getShip(s, seat).side === getShip(s, b.from).side ? legN(s, 'fistAlly') : legN(s, 'fistEnemy');
  return Math.min(n, getShip(s, seat).hand.length);
}

/** What the seat chooses from in a decision of the Legends: `min`–`count` of `from`. */
export function legChoice(s: GameState, p: Choice, seat: string): { from: string[]; count: number; min: number } | null {
  switch (p.what) {
    case 'fist':
      return { from: getShip(s, seat).hand, count: fistMax(s, seat), min: 0 };
    case 'boatTake': {
      const n = Math.min(s.leg?.take ?? legN(s, 'boatCards'), p.options.length);
      return { from: p.options, count: n, min: n };
    }
    case 'boat':
    case 'raise':
    case 'deal':
      return { from: p.options, count: 1, min: 1 };
    default:
      return null;
  }
}

/** An answer to a decision of the Legends; the cards are already checked (cards.ts choose). */
export function legChoose(ctx: Ctx, p: Choice, seat: string, cards: string[]): void {
  const { s } = ctx;
  const leg = s.leg!;
  if (p.what === 'fist') {
    p.picks[seat] = cards.join(',');
    p.waiting = p.waiting.filter((x) => x !== seat);
    if (p.waiting.length > 0) return;
    s.pending = null;
    return openFists(ctx, Object.fromEntries(Object.entries(p.picks).map(([x, c]) => [x, c ? c.split(',') : []])));
  }
  s.pending = null;
  if (p.what === 'boat') {
    const { from, to, fire } = leg.boat!;
    delete leg.boat;
    const side = getShip(s, from).side;
    if (cards[0] === 'catch') {
      getShip(s, to).parley = true;
      leg.caught = to;
      note(ctx, side, from, 'caught', to, 0, undefined, fire ? 'fireboat' : 'boat');
      return;
    }
    if (fire) {
      const n = legN(s, 'fireHull');
      note(ctx, side, from, 'endured', to, n, undefined, 'fireboat');
      pushSteps(s, { k: 'damage', ship: to, track: 'hull', n, src: from });
      return;
    }
    const hand = getShip(s, to).hand;
    note(ctx, side, from, 'endured', to, Math.min(hand.length, legN(s, 'boatCards')));
    takeFrom(ctx, from, to, legN(s, 'boatCards'));
  } else if (p.what === 'boatTake') {
    const from = getShip(s, leg.robbed!);
    delete leg.robbed;
    delete leg.take;
    for (const card of cards) {
      takeCard(from.hand, card, 'Этой карты нет на руке');
      getShip(s, seat).hand.push(card);
      ctx.events.push({ type: 'stolen', seat, from: from.code, card, chosen: true });
    }
  } else if (p.what === 'raise') {
    const own = getShip(s, seat);
    takeCard(own.discard, cards[0], 'Этой карты нет в сбросе');
    own.hand.push(cards[0]);
    note(ctx, own.side, seat, 'raised', null, 1, { [seat]: cards }, 'raise');
  } else if (p.what === 'deal') {
    const { by, to, power } = leg.deal!;
    delete leg.deal;
    const own = getShip(s, by);
    const foe = getShip(s, to);
    if (cards[0] === 'pay') {
      const n = legN(s, 'tollPowder');
      note(ctx, own.side, by, 'paid', to, n, undefined, power);
      losePowder(ctx, foe.side, n);
      addPowder(ctx, own.side, n, 'card');
      return;
    }
    if (cards[0] === 'inspect') {
      note(ctx, own.side, by, 'inspected', to, Math.min(foe.hand.length, legN(s, 'tollCards')), undefined, power);
      return takeFrom(ctx, by, to, legN(s, 'tollCards'));
    }
    if (power === 'threat') {
      const hand = cards[0] === 'hand' ? foe.hand.splice(0) : null;
      const n = hand ? hand.length : legN(s, 'threatHull');
      note(ctx, own.side, by, hand ? 'thrown' : 'refused', to, n, undefined, power);
      if (hand) for (const card of hand) discard(ctx, card);
      else pushSteps(s, { k: 'damage', ship: to, track: 'hull', n, src: by });
      return;
    }
    if (cards[0] === 'take') {
      const n = legN(s, 'dealPowder');
      note(ctx, own.side, by, 'taken', to, n);
      losePowder(ctx, own.side, n);
      addPowder(ctx, foe.side, n, 'card');
      foe.parley = true;
      return;
    }
    const n = Math.max(0, own.tracks.guns - legN(s, 'dealMinus') - (own.pos !== foe.pos ? legN(s, 'dealDiag') : 0));
    note(ctx, own.side, by, 'refused', to, n);
    pushSteps(s, { k: 'damage', ship: to, track: 'hull', n, src: by });
  }
}

/** «На абордаж»: the fists are opened, the stronger crew wins. */
function openFists(ctx: Ctx, picks: Record<string, string[]>): void {
  const { s, data } = ctx;
  const leg = s.leg!;
  const { from, to, raid } = leg.board!;
  delete leg.board;
  const ship = getShip(s, from);
  const target = getShip(s, to);
  const of = (side: Side) => Object.keys(picks).filter((x) => getShip(s, x).side === side).flatMap((x) => picks[x]);
  const mine = of(ship.side);
  const theirs = of(target.side);
  const p = ship.tracks.crew + mine.length;
  const c = target.tracks.crew + theirs.length;
  const less = (leg.less ??= {});
  for (const [seat, cards] of Object.entries(picks)) {
    if (cards.length > 0) less[seat] = (less[seat] ?? 0) + cards.length;
    for (const card of cards) takeCard(getShip(s, seat).hand, card, 'Этой карты нет на руке');
  }
  // The dearest opened card of the loser goes to the winner's hand; equal in price — the first one.
  const best = (cards: string[]) => cards.reduce<string | null>((b, x) => (b === null || cardByCode(data, x).cost > cardByCode(data, b).cost ? x : b), null);
  const prize = p > c ? best(theirs) : p < c ? best(mine) : null;
  if (prize) (p > c ? ship : target).hand.push(prize);
  for (const card of [...mine, ...theirs]) if (card !== prize) discard(ctx, card);
  note(ctx, ship.side, from, p > c ? 'won' : p < c ? 'lost' : 'draw', to, p - c, picks, raid ? 'raid' : 'boarding');
  const crew = (code: string, n: number, src: string): Step => ({ k: 'damage', ship: code, track: 'crew', n, src });
  if (raid) {
    // «Набег»: Powder instead of damage; the loser pays with Crew, a draw costs nothing.
    if (p > c) {
      const n = Math.min(legN(s, 'raidPowder'), s.teams[target.side].powder);
      losePowder(ctx, target.side, n);
      if (n > 0) addPowder(ctx, ship.side, n, 'card');
    } else if (p < c) pushSteps(s, crew(from, legN(s, 'raidLoss'), to));
    return;
  }
  if (p > c) pushSteps(s, { k: 'damage', ship: to, track: 'hull', n: legN(s, 'boardHull'), src: from }, { ...crew(to, legN(s, 'boardCrew'), from), same: true });
  else if (p < c) pushSteps(s, crew(from, legN(s, 'boardLoss'), to));
  else pushSteps(s, crew(to, 1, from), { ...crew(from, 1, to), same: true });
}

/** Start of a team's turn: +1 on the scale; what lay on the table since its last turn ends. */
export function legStartTurn(ctx: Ctx, side: Side): Step[] {
  const { s } = ctx;
  const leg = s.leg!;
  fill(leg, side, 1);
  delete leg.caught;
  if (side === 'ПИРАТЫ') {
    delete leg.hooks;
    delete leg.white;
    if (leg.flag) {
      // Taken off face down: the event names the first ship of the row, not the one the flag lay under.
      const first = aliveShips(s, side)[0];
      if (first) note(ctx, side, first.code, 'unused', null, legN(s, 'flagBack'));
      delete leg.flag;
      delete leg.flagDead;
      fill(leg, side, legN(s, 'flagBack'));
    }
    return [];
  }
  if (leg.depth) {
    // Not surfaced in the Pirates' turn: it surfaces now without the bonus of «Погружение», the Powder comes back.
    const ship = getShip(s, leg.depth);
    delete leg.depth;
    if (!ship.sunk) {
      ship.submerged = false;
      ctx.events.push({ type: 'surfaced', ship: ship.code });
      note(ctx, side, ship.code, 'unused', null, legN(s, 'depthCost'));
      addPowder(ctx, side, legN(s, 'depthCost'), 'card');
    }
  }
  return leg.order ? [{ k: 'legendy', at: 'order' }] : [];
}

/** The parts of the Company's turn: the named place is hit after the Fires, the boat waits until the cards are drawn. */
export function legStep(ctx: Ctx, step: Extract<Step, { k: 'legendy' }>): void {
  const { s } = ctx;
  const leg = s.leg!;
  if (step.at === 'boat') {
    const b = leg.boat;
    if (!b) return;
    const to = getShip(s, b.to);
    if (to.sunk || !seatShip(s, b.from)) {
      delete leg.boat;
      return;
    }
    s.pending = { kind: 'choice', what: 'boat', seat: b.from, waiting: [b.to], options: ['catch', 'endure'], picks: {} };
    return;
  }
  const o = leg.order;
  if (!o) return;
  delete leg.order;
  const by = getShip(s, o.by);
  if (by.sunk || o.lost >= legN(s, 'orderBreak')) {
    note(ctx, by.side, o.by, 'broken', null, o.lost, undefined, o.power);
    return;
  }
  if (o.power === 'sweep') {
    const n = legN(s, 'sweepHull');
    for (const x of aliveShips(s, otherSide(by.side))) {
      note(ctx, by.side, o.by, 'struck', x.code, n, undefined, 'sweep');
      dealDamage(ctx, x.code, 'hull', n, o.by);
    }
    return;
  }
  const foes = aliveShips(s, otherSide(by.side));
  const there = foes.find((x) => x.pos === o.pos);
  const hit = there ?? foes[0];
  if (!hit) return;
  const guns = o.power === 'disarm';
  if (guns && !there) return note(ctx, by.side, o.by, 'unused', hit.code, 0, undefined, 'disarm');
  const n = legN(s, guns ? 'disarmGuns' : there ? 'orderHull' : 'orderAway');
  note(ctx, by.side, o.by, 'struck', hit.code, n, undefined, o.power);
  dealDamage(ctx, hit.code, guns ? 'guns' : 'hull', n, o.by);
}

// ---------- the answers in the enemy turn: «Ложный флаг», «Удар из глубины»

/**
 * Why the seat cannot answer the declared Volley with its team's Legend, or null. `any`: «Ложный флаг» asks at every
 * Company Volley, so an open window does not tell where the flag lies.
 */
export function legAnswerRefusal(ctx: Ctx, seat: string, window: ReactionWindow, any = false): string | null {
  const { s } = ctx;
  const leg = s.leg;
  const v = s.volley;
  if (!leg) return 'Командной Легенды в этой партии нет';
  const own = getShip(s, seat);
  if (window !== 'before' || !v || v.cancelled || v.noReact || v.swapOnly) return 'Ответить можно только на объявленный Залп, до урона';
  if (s.active === own.side) return 'Ответить можно только в чужой ход';
  if (own.side === 'ПИРАТЫ') {
    if (!leg.flag || own.sunk) return 'Флаг не лежит';
    if (!any && v.target !== leg.flag) return 'Под этим кораблём — пустышка';
    if (!any && leg.flagDead) return 'По этому кораблю уже попали: флаг не поможет';
    if (!any && aliveShips(s, own.side).length === 1 && (s.turn.fired?.length ?? 0) > 1) return 'Один корабль: флаг — только на первый Залп за ход';
    return null;
  }
  if (leg.depth !== seat || own.sunk) return 'Под водой никто не ждёт';
  if (getShip(s, v.shooter).sunk) return 'Стрелявший утонул';
  return seaKey(ctx) === 'fog' && getShip(s, v.shooter).pos !== own.pos ? 'Туман: по диагонали не ударить' : null;
}

/** A Company Volley has hit: the flag that was not opened at the first Volley at its ship is of no use any more. */
export function legVolleyHit(s: GameState, target: string): void {
  if (s.leg?.flag === target && legN(s, 'flagFirst')) s.leg.flagDead = true;
}

/** The damage of «Удар из глубины» now. */
export const depthDamage = (s: GameState): number => (s.leg?.depth ? getShip(s, s.leg.depth).tracks.guns + legN(s, 'depthPlus') : 0);

export function legAnswer(ctx: Ctx, seat: string, aim?: 'guns'): void {
  const { s } = ctx;
  const p = s.pending;
  if (p?.kind !== 'reactions' || p.subject !== 'volley' || !p.waiting.includes(seat)) throw new RuleError('Этот игрок сейчас не решает');
  const refusal = legAnswerRefusal(ctx, seat, p.window);
  if (refusal) throw new RuleError(refusal);
  const leg = s.leg!;
  const v = s.volley!;
  const side = getShip(s, seat).side;
  s.pending = null;
  if (side === 'ПИРАТЫ') {
    const flag = leg.flag!;
    delete leg.flag;
    v.cancelled = true;
    v.rest = [];
    const other = aliveShips(s, otherSide(side)).find((x) => x.code !== v.shooter && !x.submerged);
    const n = other ? legN(s, 'flagHit') : 0;
    note(ctx, side, flag, 'opened', other?.code ?? null, n);
    if (other && n > 0) pushSteps(s, { k: 'damage', ship: other.code, track: 'hull', n, src: v.shooter });
    return;
  }
  const n = aim ? legN(s, 'depthGuns') : depthDamage(s);
  const ship = getShip(s, seat);
  delete leg.depth;
  ship.submerged = false;
  ctx.events.push({ type: 'surfaced', ship: seat });
  note(ctx, side, seat, 'struck', v.shooter, n);
  // The Guns of the Volley were counted when it was declared.
  if (aim) v.guns = Math.max(0, v.guns - n);
  // The shooter first; then the Reactions to its Volley, if it is still afloat.
  pushSteps(s, { k: 'damage', ship: v.shooter, track: aim ?? 'hull', n, src: seat }, { k: 'volleyPaid' }, { k: 'window', window: 'before', subject: 'volley' });
}
