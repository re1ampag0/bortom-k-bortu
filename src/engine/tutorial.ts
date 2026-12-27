// «Обучение первой партией» (window «Фичи онлайн 2», wave 4): the steps of the coach on the table. Pure answers, like
// turnSteps.ts: which hint to show now and which hints the player has already done. The coach in the interface
// (src/ui/tutorial/Coach.tsx) reads a few facts of the screen (is the Volley panel open, is the sea map open…), passes
// them here with the state the player sees, and draws the bubble at the anchor. No React, no DOM: the steps are
// checked by tests/tutorial.test.ts on real games.
import { tryAction, unfiredShips } from './hints';
import { fieldMoves, hasMoved, movableShips } from './movePreview';
import { seaMapOf } from './seaPlay';
import { aliveShips, seaCardByCode, shipData, type GameState } from './state';
import type { GameData, Side } from './types';
import { HIDDEN } from './view';

/** «table» — the first game against bots (`?tutorial=1`); «sea» — the short lesson of the sea map (`?tutorial=sea`). */
export type Lesson = 'table' | 'sea';

/** What the screen shows now: read by the coach from the page (the facts the state does not hold). */
export interface CoachFacts {
  /** The Volley panel is open (a ship is aiming). */
  aiming: boolean;
  /** A target of the Volley is chosen (the «Огонь!» button may be pressed). */
  targetChosen: boolean;
  /** The sheet of the sea card is open. */
  seaSheet: boolean;
  /** The sea map (the chart with the zones) is open. */
  seaChart: boolean;
  /** On the chart a move is planned, not made yet («Плыть сюда» / «Отмена»). */
  seaPlan: boolean;
  /** A Reaction window of the player is shown (the enemy acts, the player may answer). */
  alarm: boolean;
  /** The Plans of «Жемчужина» are asked at the end of the turn (the sheet «Закрома»). */
  plans: boolean;
  /** A choice is asked of the player (an enemy card or an own one: «выберите карту»; the sea card «Тортуга»). */
  choice: boolean;
  /** «Ход окончен» may be pressed now (not while a shot or a card is still shown). */
  endReady: boolean;
  /** The big sea card of the round is on the table (it closes with a tap): the other hints wait for it. */
  seaPop: boolean;
  /** Another sheet is open (a card being played, «Не забыли?», a card's details): the coach keeps silent. */
  sheet: boolean;
}

export const NO_FACTS: CoachFacts = { aiming: false, targetChosen: false, seaSheet: false, seaChart: false, seaPlan: false, alarm: false, plans: false, choice: false, endReady: true, seaPop: false, sheet: false };

/**
 * Where the bubble points: the coach finds the element of the page by it.
 * ship / volley / seaMove — of a ship (`ship` is its code); enemies — the enemy ships (on the table or on the open chart);
 * hold — the Powder of the player's team; sea — the sea card of the round; end — «Ход окончен»; fire — «Огонь!»;
 * hand — the cards in hand; alarm — the Reaction window; zones / reef / current / fort — zones of the open sea map
 * (kinds — reef, current and fort together);
 * plans — the buttons of the sheet «Закрома»; choice — the sheet of a choice of cards.
 */
export type AnchorKind =
  | 'ship'
  | 'volley'
  | 'seaMove'
  | 'enemies'
  | 'hold'
  | 'sea'
  | 'end'
  | 'fire'
  | 'hand'
  | 'alarm'
  | 'zones'
  | 'reef'
  | 'current'
  | 'fort'
  | 'kinds'
  | 'plans'
  | 'choice'
  | 'back'
  | 'go'
  /** No place: the bubble stands in the upper part of the screen, off the hand. */
  | 'none';

export interface Anchor {
  kind: AnchorKind;
  ship?: string;
  /** The zones of the chart to outline (when only some of the legal ones are meant). */
  zones?: number[];
}

export interface CoachStep {
  id: string;
  anchor: Anchor;
  /** A short title in bold: «Твой корабль». */
  title: string;
  /** One or two short lines. */
  text: string;
  /** A hint the player only reads has a button (its label); a hint of an action goes away when the action is done. */
  ack?: string;
  /** The last hint of the lesson: after it the coach is over. */
  last?: boolean;
}

/** What the coach remembers between updates (kept in the interface; plain data). */
export interface CoachMemory {
  /** Ids of the steps done (by the action or by the button). */
  done: string[];
  /** Ids of the steps the player has seen. */
  seen: string[];
  /** How many own turns of the player have ended. */
  turnsEnded: number;
  /** The player's team was on turn at the last update. */
  wasMyTurn: boolean;
}

export const newMemory = (): CoachMemory => ({ done: [], seen: [], turnsEnded: 0, wasMyTurn: false });

interface Ctx {
  s: GameState;
  data: GameData;
  side: Side;
  f: CoachFacts;
  mem: CoachMemory;
  myTurn: boolean;
  /** The player's ships on the table from left to right (alive). */
  own: string[];
  /** Ships that may still give their Volley this turn (with a target in reach). */
  unfired: string[];
  powder: number;
  volleyed: (code: string) => boolean;
  anyVolley: boolean;
  played: number;
}

interface StepDef {
  id: string;
  /** May the hint be shown now. */
  show: (c: Ctx) => boolean;
  /** Is it done (by the player's action): checked on every update, shown or not. */
  done?: (c: Ctx) => boolean;
  step: (c: Ctx) => Omit<CoachStep, 'id'>;
}

const nickOf = (c: Ctx, code: string) => `«${shipData(c.data, code).nick}»`;
const genOf = (c: Ctx, code: string) => `«${shipData(c.data, code).nickGenitive}»`;
const was = (c: Ctx, id: string) => c.mem.done.includes(id);
const seen = (c: Ctx, id: string) => c.mem.seen.includes(id);

/** The first own ship, the one the hand shows at the start (the left one). */
const first = (c: Ctx) => c.own[0];
/** The own ship that has not fired yet and may (the second Volley of the turn). */
const nextGun = (c: Ctx) => c.own.find((x) => !c.volleyed(x) && c.unfired.includes(x));

/** «Закончи ход»: when nothing is left to fire (no Powder or every Volley given). */
const endStep: StepDef = {
  id: 'end',
  show: (c) => c.myTurn && c.f.endReady && !c.f.aiming && !c.f.seaChart && !c.f.plans && (c.unfired.length === 0 || c.powder === 0),
  done: (c) => c.mem.turnsEnded > 0,
  step: () => ({ anchor: { kind: 'end' }, title: 'Закончи ход', text: 'Всё сделано — жми «Ход окончен». Потом ходят враги.' }),
};

/** «Ход окончен» of the Pirates asks for the Plans of «Жемчужина» (RULES.md 14.1). */
const plansStep: StepDef = {
  id: 'plans',
  show: (c) => c.f.plans,
  done: (c) => seen(c, 'plans') && !c.f.plans,
  step: (c) => ({
    anchor: { kind: 'plans' },
    title: 'Закрома',
    text: `Можно отложить до ${c.data.rules.plansMax} карт на следующий ход. Не нужно — «Без Планов».`,
  }),
};

const isBell = (c: Ctx) => c.s.pending?.kind === 'choice' && c.s.pending.what === 'bell';

/** A card asks the player to choose (the enemy's «Игра в кости лжеца», an own card «сбросьте карту»): the first time. */
const choiceStep: StepDef = {
  id: 'choice',
  show: (c) => c.f.choice && !isBell(c),
  // Every choice of the first two rounds: Tortuga at the start and «Колокол» after it are two different windows (the
  // novice, round 3, met the second one without a hint).
  done: (c) => c.s.round > 2 && seen(c, 'choice') && !c.f.choice,
  step: () => ({ anchor: { kind: 'choice' }, title: 'Твой выбор', text: 'Карта просит решить. Что решить — в строке на листе; потом кнопка внизу.' }),
};

/** «Колокол «Голландца»»: the enemy's card makes the player discard (the novice, round 3, did not see what was asked). */
const bellStep: StepDef = {
  id: 'bell',
  show: (c) => c.f.choice && isBell(c),
  done: (c) => seen(c, 'bell') && !c.f.choice,
  step: () => ({
    anchor: { kind: 'choice' },
    title: 'Сброс по «Колоколу»',
    text: 'Враг сыграл «Колокол»: каждый твой корабль сбрасывает карту. Нажми самую ненужную, потом «Готово».',
  }),
};

/** The enemy fires or plays a card: the first Reaction window. */
const reactionStep: StepDef = {
  id: 'reaction',
  show: (c) => c.f.alarm,
  done: (c) => seen(c, 'reaction') && !c.f.alarm,
  step: () => ({
    anchor: { kind: 'alarm' },
    // Not «на Залп»: the window opens on an enemy card too (the novice, round 3: «Шпион Мерсер»).
    title: 'Можно ответить',
    text: 'Враг ходит — можно сыграть Реакцию из руки или пропустить.',
  }),
};

/** The first turn of the enemy: what is going on and what is asked of the player (nothing, unless a window opens). */
const waitStep: StepDef = {
  id: 'wait',
  show: (c) => !c.myTurn && !c.s.winner && c.mem.turnsEnded > 0 && !c.f.alarm && !c.f.choice && !c.f.plans,
  done: (c) => (seen(c, 'wait') && c.myTurn) || c.mem.turnsEnded > 1,
  step: (c) => ({
    // Not at «Ход окончен» (the bubble covered the hand, the novice, round 2): up in the screen, and it goes away by itself.
    anchor: { kind: 'none' },
    title: 'Ход врага',
    text: `Ходят боты ${c.side === 'ПИРАТЫ' ? 'Компании' : 'Пиратов'}. Смотри; если они стреляют, можно ответить Реакцией.`,
  }),
};

/** The Volley of the first ship: the button, the target, «Огонь!». */
const volleySteps: StepDef[] = [
  {
    id: 'volley',
    // The first ship with an enemy in reach (on the sea chart it may be the second one).
    show: (c) => c.myTurn && !c.f.aiming && !c.f.seaChart && !!nextGun(c) && c.powder > 0,
    // Done by the Volley itself: a panel opened and closed without a shot leaves the hint to come back.
    done: (c) => c.anyVolley,
    step: (c) => ({ anchor: { kind: 'volley', ship: nextGun(c)! }, title: 'Залп — сюда', text: `Залп ${genOf(c, nextGun(c)!)} стоит Порох — цена на кнопке.` }),
  },
  {
    id: 'aim',
    // Shown for both Volleys of the first turn: the second ship aims the same way.
    show: (c) => c.f.aiming && !c.f.targetChosen,
    done: (c) => c.mem.turnsEnded > 0 || (c.own.length > 0 && c.own.every(c.volleyed)),
    step: () => ({ anchor: { kind: 'enemies' }, title: 'Выбери цель', text: 'Нажми вражеский корабль. Напротив — полный урон.' }),
  },
  {
    id: 'fire',
    show: (c) => c.f.aiming && c.f.targetChosen,
    done: (c) => c.mem.turnsEnded > 0 || (c.own.length > 0 && c.own.every(c.volleyed)),
    step: () => ({ anchor: { kind: 'fire' }, title: 'Огонь!', text: 'Заряд из руки можно добавить — или стреляй так.' }),
  },
  {
    id: 'volley2',
    show: (c) => c.myTurn && !c.f.aiming && !c.f.seaChart && c.anyVolley && !!nextGun(c) && c.powder > 0,
    done: (c) => c.own.length > 1 && c.own.every(c.volleyed),
    step: (c) => ({ anchor: { kind: 'volley', ship: nextGun(c)! }, title: 'Второй Залп', text: `У ${genOf(c, nextGun(c)!)} свой Залп. По той же цели — +1 урон.` }),
  },
];

/**
 * The sea card of the round. While the big card is on the table, the hint says how to close it (a tap on the card) and
 * goes away with it; when the card is only the plaque at the top (fast shows), the hint has «Понятно».
 */
const seaStep: StepDef = {
  id: 'sea',
  show: (c) => c.myTurn && !c.f.aiming && seaCard(c) !== null && c.s.round === 1,
  done: (c) => c.f.seaSheet || c.anyVolley || (seen(c, 'sea') && seen(c, 'sea-pop') && !c.f.seaPop),
  step: (c) => ({
    anchor: { kind: 'sea' },
    title: 'Карта моря раунда',
    text: `«${seaCard(c)!.name}»: ${seaCard(c)!.big}. Весь раунд.${c.f.seaPop ? ' Нажми на карту — закроется.' : ''}`,
    ...(c.f.seaPop ? {} : { ack: 'Понятно' }),
  }),
};

/** The first game against the bots (`?tutorial=1`). */
const TABLE: StepDef[] = [
  seaStep,
  {
    // Before the ship: every price on the table is in Powder (the novice, round 3, did not know what the dots were).
    id: 'hold',
    show: (c) => c.myTurn && !c.f.aiming,
    done: (c) => c.anyVolley,
    step: (c) => ({
      anchor: { kind: 'hold' },
      title: 'Порох и Трюм',
      text: `Порох — плата за Залпы и карты, один на команду. Трюм хранит до ${c.data.econ.cap}. Сейчас ${c.powder}, каждый ход прибавится.`,
      ack: 'Понятно',
    }),
  },
  {
    id: 'ship',
    show: (c) => c.myTurn && !c.f.aiming && !!first(c),
    done: (c) => c.anyVolley,
    step: (c) => ({
      anchor: { kind: 'ship', ship: first(c) },
      title: 'Твой корабль',
      text: `${nickOf(c, first(c))}. Корпус — жизнь, Пушки — сила Залпа.`,
      ack: 'Понятно',
    }),
  },
  ...volleySteps,
  endStep,
  plansStep,
  bellStep,
  choiceStep,
  reactionStep,
  waitStep,
  {
    id: 'cards',
    show: (c) => c.myTurn && c.mem.turnsEnded > 0 && !c.f.aiming && c.played === 0,
    done: (c) => c.played > 0 || c.mem.turnsEnded > 1,
    step: () => ({ anchor: { kind: 'hand' }, title: 'Карты', text: 'Нажми карту — что она даст. Цена в кружке — Порох.', ack: 'Понятно' }),
  },
  {
    id: 'free',
    show: (c) => c.myTurn && c.mem.turnsEnded > 0 && !c.f.aiming,
    step: () => ({ anchor: { kind: 'end' }, title: 'Дальше — сам', text: 'Каждый ход: Залпы, карты, «Ход окончен». Утопи оба корабля врага!', ack: 'В бой', last: true }),
  },
];

/** The short lesson of the sea map (`?tutorial=sea`): moves by zones, reef, current, fort. */
const SEA: StepDef[] = [
  seaStep,
  {
    id: 'sea-open',
    show: (c) => c.myTurn && !c.f.seaChart && !c.f.aiming && !hasMoved(c.s) && !c.anyVolley && !!first(c),
    done: (c) => c.f.seaChart || hasMoved(c.s),
    step: (c) => ({ anchor: { kind: 'seaMove', ship: first(c) }, title: 'Морская карта', text: `Корабли ходят по зонам. Нажми «Плыть по карте» у ${genOf(c, first(c))}.` }),
  },
  {
    // One hint for the three kinds of zones (the rings stand on each zone of the kind): one «Понятно», not three.
    // Before the move: the novice (round 2) went under the guns of the fort and was told so only after.
    id: 'sea-kinds',
    show: (c) => c.f.seaChart && !c.anyVolley,
    step: () => ({
      anchor: { kind: 'kinds' },
      title: 'Опасные зоны',
      text: 'Риф ранит при входе. Течение сносит по стрелке в конце хода. Форт бьёт врагов в своей зоне.',
      ack: 'Понятно',
    }),
  },
  {
    id: 'sea-zones',
    show: (c) => c.f.seaChart && !hasMoved(c.s) && !c.anyVolley,
    done: (c) => hasMoved(c.s) || c.anyVolley,
    // The zones from which a Volley reaches an enemy, when there are such (the novice, round 2, went where nobody was in reach).
    step: (c) => {
      if (c.f.seaPlan) return { anchor: { kind: 'go' }, title: 'Ещё можно передумать', text: 'Карта показывает, что выйдет. «Плыть сюда» — корабль пойдёт, «Отмена» — выбери другую зону.' };
      const zones = reachZones(c.s, c.data, c.side);
      return zones.length > 0
        ? { anchor: { kind: 'zones', zones }, title: 'Ход по зонам', text: 'Из обведённых зон враг будет в зоне Залпа. Нажми одну.' }
        : { anchor: { kind: 'zones' }, title: 'Ход по зонам', text: 'Обведённые зоны — куда можно пойти до первого Залпа. Нажми зону.' };
    },
  },
  {
    // Only when a Volley is possible (an enemy in reach and Powder): else the hint asked for a tap that could not be
    // done (the novice, round 2: the enemies were in the fog).
    id: 'sea-reach',
    show: (c) => c.f.seaChart && hasMoved(c.s) && !c.f.aiming && canFire(c),
    done: (c) => c.f.aiming || c.anyVolley || (seen(c, 'sea-reach') && !c.f.seaChart),
    step: () => ({ anchor: { kind: 'enemies' }, title: 'Кого достаёшь', text: '«урон 2» — столько снимет Залп, «нет» — далеко. Нажми обведённого врага — Залп.' }),
  },
  {
    // No Volley this turn (every enemy far away or no Powder): back to the table and end the turn.
    id: 'sea-back',
    show: (c) => c.myTurn && c.f.seaChart && hasMoved(c.s) && !c.f.aiming && !canFire(c) && !c.anyVolley,
    done: (c) => c.anyVolley || c.mem.turnsEnded > 0 || (seen(c, 'sea-back') && !c.f.seaChart),
    step: () => ({ anchor: { kind: 'back' }, title: 'Враги далеко', text: 'Отсюда Залпа нет. Закрой карту, потом «Ход окончен».' }),
  },
  ...volleySteps.map((x) => (x.id === 'volley' ? { ...x, show: (c: Ctx) => x.show(c) && hasMoved(c.s) } : x)),
  endStep,
  plansStep,
  bellStep,
  choiceStep,
  reactionStep,
  waitStep,
  {
    id: 'free',
    show: (c) => c.myTurn && c.mem.turnsEnded > 0 && !c.f.aiming && !c.f.seaChart,
    step: () => ({ anchor: { kind: 'end' }, title: 'Дальше — сам', text: 'Ход: сначала по зонам, потом Залпы. Утопи оба корабля врага!', ack: 'В бой', last: true }),
  },
];

/**
 * The zones of the chart a ship of the side may go to now and from which some own ship then has an enemy in reach
 * (on the player's view: the enemies in the fog do not count).
 */
export function reachZones(s: GameState, data: GameData, side: Side): number[] {
  const out = new Set<number>();
  const n = s.redesign?.field ? (seaMapOf(s)?.cells.length ?? 0) : 0;
  for (const ship of movableShips(s, data, side))
    for (let to = 0; to < n; to++) {
      if (to === s.ships[ship].pos || out.has(to)) continue;
      try {
        const r = tryAction(s, { type: 'bfMove', side, ship, to }, data);
        if (r.ok && r.state !== s && unfiredShips(r.state, data, side).length > 0) out.add(to);
      } catch {
        // A view cannot play every move out (the hidden cards): such a zone is not outlined.
      }
    }
  return [...out].sort((a, b) => a - b);
}

/** A Volley is possible now: an own ship with an enemy in reach, and Powder. */
const canFire = (c: Ctx) => c.unfired.length > 0 && c.powder > 0;

/** Hints of the windows that come rarely (a choice, a Reaction, the Plans): they speak the first time even after the lesson. */
const LATE = new Set(['choice', 'bell', 'reaction', 'plans']);

function seaCard(c: Ctx) {
  const code = c.s.sea?.current;
  return code && code !== HIDDEN ? seaCardByCode(c.data, code) : null;
}

const LESSONS: Record<Lesson, StepDef[]> = { table: TABLE, sea: SEA };

function ctxOf(s: GameState, data: GameData, side: Side, f: CoachFacts, mem: CoachMemory): Ctx {
  const myTurn = s.active === side && !s.winner;
  const own = aliveShips(s, side)
    .slice()
    .sort((a, b) => Number(a.pos) - Number(b.pos))
    .map((x) => x.code);
  const volleyed = (code: string) => (s.turn.volleys[code] ?? 0) > 0;
  return {
    s,
    data,
    side,
    f,
    mem,
    myTurn,
    own: fieldMoves(s) ? aliveShips(s, side).map((x) => x.code) : own,
    unfired: myTurn ? unfiredShips(s, data, side) : [],
    powder: s.teams[side].powder,
    volleyed,
    anyVolley: myTurn && own.some(volleyed),
    played: myTurn ? own.reduce((n, code) => n + (s.turn.played[code] ?? 0), 0) : 0,
  };
}

/**
 * The memory after an update: counts the ended own turns and marks the steps done by the player's actions. Call it on
 * every change of the state or of the facts; then ask `coachStep` what to show.
 */
export function coachUpdate(lesson: Lesson, s: GameState, data: GameData, side: Side, f: CoachFacts, mem: CoachMemory): CoachMemory {
  const myTurn = s.active === side && !s.winner;
  let next = mem;
  if (mem.wasMyTurn && !myTurn) next = { ...next, turnsEnded: next.turnsEnded + 1 };
  if (next.wasMyTurn !== myTurn) next = { ...next, wasMyTurn: myTurn };
  // The big sea card was on the table (the hint of the sea card goes away when it is closed).
  if (f.seaPop && !next.seen.includes('sea-pop')) next = { ...next, seen: [...next.seen, 'sea-pop'] };
  const c = ctxOf(s, data, side, f, next);
  const fresh = LESSONS[lesson].filter((x) => !was(c, x.id) && x.done?.(c)).map((x) => x.id);
  return fresh.length > 0 ? { ...next, done: [...next.done, ...fresh] } : next;
}

/** The hint to show now, or null (nothing to say, or the lesson is over). */
export function coachStep(lesson: Lesson, s: GameState, data: GameData, side: Side, f: CoachFacts, mem: CoachMemory): CoachStep | null {
  if (s.winner || f.sheet) return null;
  const over = coachOver(lesson, mem);
  const c = ctxOf(s, data, side, f, mem);
  // While a choice is asked, only its hint may speak: the rest of the table waits.
  // The big sea card covers the table: only its own hint speaks until it is closed.
  // Both at once (the sea card «Тортуга» and its choice, the novice, round 3, s0): the card first, then the choice.
  // After the lesson only the rare windows speak, once each (the novice, round 2: «Игра в кости лжеца» in round 2).
  const def = LESSONS[lesson].find(
    (x) => !was(c, x.id) && (!over || LATE.has(x.id)) && x.show(c) && (f.seaPop ? x.id === 'sea' : !f.choice || x.id === 'choice' || x.id === 'bell'),
  );
  return def ? { id: def.id, ...def.step(c) } : null;
}

/** The player pressed the button of a hint («Понятно»), or the hint was seen: the new memory. */
export function coachAck(mem: CoachMemory, id: string): CoachMemory {
  return mem.done.includes(id) ? mem : { ...mem, done: [...mem.done, id] };
}

export function coachSeen(mem: CoachMemory, id: string): CoachMemory {
  return mem.seen.includes(id) ? mem : { ...mem, seen: [...mem.seen, id] };
}

/** The lesson is over: its last hint is done. */
export function coachOver(lesson: Lesson, mem: CoachMemory): boolean {
  const last = LESSONS[lesson].find((x) => x.id === 'free');
  return !!last && mem.done.includes(last.id);
}

/** Ids of the steps of a lesson, in order (for the tests and the progress line «3 из 9»). */
export function lessonSteps(lesson: Lesson): string[] {
  return LESSONS[lesson].map((x) => x.id);
}
