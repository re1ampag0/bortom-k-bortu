// «Помощник за столом» (docs/ideas/online-features.md, round 1 of the fleet; the demo at the table 21.01): a phone leads a
// cardboard game. It is the sea deck and the Powder counter of both teams and walks the team on turn through the steps
// of the turn (RULES.md 4, 5) — the steps the live games forgot: open the sea card, put the Powder into the Hold, count
// the Fires. The cards, the tracks and the Volleys stay on the table: the phone knows nothing hidden, so it needs no
// viewFor and no server, and works offline on one phone.
//
// The steps have the same shape and keys as turnSteps.ts (TurnStep), so one ribbon of steps serves the site and the
// table. Pure functions: every act returns a new Helper; the only randomness is the seeded sea deck (rng.ts).
import { seaCards } from './data';
import { createRng } from './rng';
import { showcaseTable, type LayoutId } from './showcase';
import { ABILITY, cardByCode, seaCardByCode, shipData } from './state';
import type { StepKey, StepStatus, TurnStep, Reminder } from './turnSteps';
import type { GameData, Side } from './types';

export interface HelperOptions {
  seed: number;
  /** Play with the sea deck (RULES.md 4; «Первая партия» plays without it, 20.1). */
  sea?: boolean;
  /** Play with the Legends (once a game for each ship). */
  legends?: boolean;
  /** «Первая партия»: the second team starts with `firstGameSecondStart` Powder (RULES.md 20.1). */
  firstGame?: boolean;
  /** The team that moves first; the Pirates by default (RULES.md 4). */
  first?: Side;
  /** The change of places: the Regroup of RULES.md 8.3 (default), the manoeuvre of the set 09.12, or none. */
  manoeuvre?: 'regroup' | 'manoeuvre' | 'none';
  /** A table laid out beforehand (the show of the exam, src/engine/showcase.ts): its round, Holds, sea and played Legends. */
  layout?: LayoutId;
}

type HelperSetup = Required<Omit<HelperOptions, 'layout'>> & Pick<HelperOptions, 'layout'>;

export interface Helper {
  options: HelperSetup;
  /** The state of the sea deck's generator (reshuffles go on from it). */
  rng: number;
  round: number;
  active: Side;
  powder: Record<Side, number>;
  sea: { deck: string[]; discard: string[]; current: string | null } | null;
  /** Ship codes marked sunk at the table. */
  sunk: string[];
  /** Fires on each ship, marked at the table. */
  fires: Record<string, number>;
  /** Ships whose Legend is played. */
  legendsUsed: string[];
  /** The steps of this turn marked done. */
  done: StepKey[];
  winner: Side | 'НИЧЬЯ' | null;
  /** What the phone did, newest last («Раунд 2: карта моря «Штиль»»). */
  log: string[];
  /** The helper before each act, for «Отменить» (the last 30). */
  history: Omit<Helper, 'history'>[];
}

export type HelperAct =
  /** Mark a step of the turn done (or undone, if it was). */
  | { type: 'step'; key: StepKey }
  /** The team paid (negative) or got (positive) Powder at the table: a Volley, a card, a sale. */
  | { type: 'powder'; side: Side; n: number }
  /** A Fire put on (+1) or put out (−1). */
  | { type: 'fire'; ship: string; n: 1 | -1 }
  | { type: 'sunk'; ship: string }
  | { type: 'legend'; ship: string }
  /** «Ход окончен»: the other team's turn (and a new round with a sea card) begins. */
  | { type: 'endTurn' }
  | { type: 'undo' };

const SIDES: Side[] = ['ПИРАТЫ', 'КОМПАНИЯ'];
const other = (side: Side): Side => (side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ');
const nick = (data: GameData, code: string) => `«${shipData(data, code).nick}»`;
const SIDE_NAME: Record<Side, string> = { ПИРАТЫ: 'Пираты', КОМПАНИЯ: 'Компания' };

function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}
const powderWords = (n: number) => `${n} ${plural(n, 'Порох', 'Пороха', 'Пороха')}`;

function shipsOf(data: GameData, side: Side): string[] {
  return data.ships.filter((x) => x.side === side).map((x) => x.code);
}

function afloat(h: Helper, data: GameData, side: Side): string[] {
  return shipsOf(data, side).filter((x) => !h.sunk.includes(x));
}

function seaKeyOf(h: Helper, data: GameData): string | null {
  return h.sea?.current ? seaCardByCode(data, h.sea.current).key : null;
}

const firstTurn = (h: Helper) => h.round === 1 && h.active === h.options.first;

/** Powder into the Hold: everything above the cap burns (RULES.md 6.2, addPowder of damage.ts). Returns the burned. */
function gain(h: Helper, data: GameData, side: Side, n: number): number {
  const got = Math.max(0, Math.min(n, data.econ.cap - h.powder[side]));
  h.powder[side] += got;
  return n - got;
}
const burnedNote = (burned: number) => (burned > 0 ? `, ${burned} сгорело сверх Трюма` : '');

/** The start of a turn the phone makes itself: the Hold. */
function startTurn(h: Helper, data: GameData): void {
  const income = firstTurn(h) ? data.econ.first_income : data.econ.income;
  const burned = gain(h, data, h.active, income);
  h.done = ['hold'];
  if (h.sea) h.done.push('sea');
  h.log.push(`${SIDE_NAME[h.active]}: в Трюм +${powderWords(income)} (стало ${h.powder[h.active]}${burnedNote(burned)})`);
}

/** The start of a round: the next sea card (an empty deck is shuffled again from the discard, RULES.md 4.2, 4.3). */
function startRound(h: Helper, data: GameData): void {
  h.round++;
  const sea = h.sea;
  if (sea) {
    if (sea.current) sea.discard.push(sea.current);
    if (sea.deck.length === 0) {
      const rng = createRng(h.rng);
      sea.deck = rng.shuffle(sea.discard);
      sea.discard = [];
      h.rng = rng.state;
    }
    sea.current = sea.deck.shift() ?? null;
    if (sea.current) h.log.push(`Раунд ${h.round}: карта моря «${seaCardByCode(data, sea.current).name}»`);
  } else {
    h.log.push(`Раунд ${h.round}`);
  }
}

/** A new game at the table: the sea deck shuffled, the second team's starting Powder, the first turn begun. */
export function helperStart(data: GameData, options: HelperOptions): Helper {
  const o: HelperSetup = { sea: true, legends: true, firstGame: false, first: 'ПИРАТЫ', manoeuvre: 'regroup', ...options };
  const rng = createRng(o.seed);
  const deck = o.sea ? rng.shuffle(seaCards(data).map((c) => c.code)) : null;
  const powder = { ПИРАТЫ: 0, КОМПАНИЯ: 0 } as Record<Side, number>;
  powder[other(o.first)] = o.firstGame ? data.rules.firstGameSecondStart : data.econ.second_start;
  const h: Helper = {
    options: o,
    rng: rng.state,
    round: 0,
    active: o.first,
    powder,
    sea: deck ? { deck, discard: [], current: null } : null,
    sunk: [],
    fires: {},
    legendsUsed: [],
    done: [],
    winner: null,
    log: [],
    history: [],
  };
  if (o.layout) {
    const table = showcaseTable(data, o.layout);
    h.round = table.round;
    h.powder = { ...table.powder };
    h.legendsUsed = [...table.legendsPlayed];
    if (h.sea) {
      const { open, top } = table.sea;
      h.sea = { deck: [...top, ...h.sea.deck.filter((c) => c !== open && !top.includes(c))], discard: [], current: open };
    }
  }
  startRound(h, data);
  startTurn(h, data);
  return h;
}

/** The steps of the turn of the team on turn (the same keys and shape as turnSteps). */
export function helperSteps(h: Helper, data: GameData): TurnStep[] {
  const side = h.active;
  const ships = afloat(h, data, side);
  const status = (key: StepKey, open: StepStatus = 'open'): StepStatus => (h.done.includes(key) ? 'done' : open);
  const steps: TurnStep[] = [];
  const key = seaKeyOf(h, data);

  if (h.sea) {
    const card = h.sea.current ? seaCardByCode(data, h.sea.current) : null;
    steps.push({
      key: 'sea',
      title: 'Карта моря',
      detail: card ? `«${card.name}» (${card.when.toLowerCase()}): ${card.big}` : 'колода моря пуста',
      status: status('sea'),
      auto: true,
      ships: [],
    });
  }
  const income = firstTurn(h) ? data.econ.first_income : data.econ.income;
  steps.push({ key: 'hold', title: 'Трюм', detail: `+${powderWords(income)} — теперь ${powderWords(h.powder[side])}`, status: status('hold'), auto: true, ships: [] });

  const burning = ships.filter((x) => (h.fires[x] ?? 0) > 0);
  steps.push({
    key: 'fires',
    title: 'Пожары',
    detail:
      burning.length === 0
        ? 'Пожаров нет'
        : `${burning.map((x) => `${nick(data, x)} — ${h.fires[x]}`).join('; ')}: по 1 урону по Корпусу за Пожар; тушить — сбросом карты`,
    status: burning.length === 0 ? 'skip' : status('fires'),
    auto: true,
    ships: burning,
  });
  steps.push({ key: 'draw', title: 'Добор', detail: `каждый добирает до ${data.rules.hand} карт`, status: status('draw'), auto: true, ships });

  const fleet = key === 'fleet' ? ` (+${data.rules.seaFleet} — «Флот на горизонте»)` : '';
  steps.push({ key: 'cards', title: 'Карты', detail: `каждый корабль — не больше своей Команды${fleet}`, status: status('cards'), auto: false, ships });
  steps.push({ key: 'volleys', title: 'Залпы', detail: 'каждый корабль — один Залп за ход, за Порох', status: status('volleys'), auto: false, ships });

  const m = h.options.manoeuvre;
  if (m !== 'none' && ships.length > 1) {
    const calm = key === 'calm';
    const free = key === 'wind' || ships.some((x) => shipData(data, x).abilities.some((a) => a.name === ABILITY.fasterThanWind));
    const price = free ? 'бесплатно' : `за ${powderWords(data.rules.regroupCost)}`;
    const detail = calm
      ? 'Штиль: корабли не меняются местами'
      : m === 'manoeuvre'
        ? `поменять корабли местами: до Залпов — ${price}, между Залпами — бесплатно`
        : `поменять корабли местами — ${price}`;
    steps.push({ key: 'regroup', title: m === 'manoeuvre' ? 'Манёвр' : 'Перестроение', detail, status: calm ? 'skip' : status('regroup'), auto: false, ships });
  }

  if (h.options.legends) {
    const ready = ships.filter((x) => !h.legendsUsed.includes(x));
    if (ready.length > 0) {
      steps.push({
        key: 'legend',
        title: 'Легенда',
        detail: `в запасе: ${ready.map((x) => `«${cardByCode(data, `${x}-Л`).name}»`).join(', ')} — раз за партию`,
        status: status('legend'),
        auto: false,
        ships: ready,
      });
    }
  }
  const pearl = ships.find((x) => shipData(data, x).abilities.some((a) => a.name === ABILITY.madPlan));
  if (pearl) {
    steps.push({ key: 'plans', title: 'Планы', detail: `в конце хода ${nick(data, pearl)} может отложить в Планы до ${data.rules.plansMax} карт`, status: status('plans'), auto: false, ships: [pearl] });
  }
  steps.push({ key: 'end', title: 'Ход окончен', detail: `дальше — ${SIDE_NAME[other(side)]}`, status: 'open', auto: false, ships: [] });
  return steps;
}

/**
 * «Не забыли?» before «Ход окончен» at the table: the steps not marked. Volleys and Fires — warn (the live games forgot
 * them), the rest — tips. The phone does not see the table, so it asks rather than tells.
 */
export function helperForgotten(h: Helper, data: GameData): Reminder[] {
  const out: Reminder[] = [];
  for (const step of helperSteps(h, data)) {
    if (step.status !== 'open' || step.key === 'end') continue;
    if (step.key === 'volleys') out.push({ key: 'volley', level: 'warn', text: `Залпы дали? В Трюме ${powderWords(h.powder[h.active])}`, ships: step.ships });
    else if (step.key === 'fires') out.push({ key: 'fire', level: 'warn', text: `Пожары посчитали? ${step.detail}`, ships: step.ships });
    else if (step.key === 'cards') out.push({ key: 'cards', level: 'tip', text: 'Карты сыграли?', ships: step.ships });
    else if (step.key === 'legend') out.push({ key: 'legend', level: 'tip', text: `Легенда: ${step.detail}`, ships: step.ships });
    else if (step.key === 'regroup') out.push({ key: 'regroup', level: 'tip', text: `${step.title}: ${step.detail}`, ships: step.ships });
  }
  return out;
}

function snapshot(h: Helper): Omit<Helper, 'history'> {
  const { history: _history, ...rest } = h;
  return structuredClone(rest);
}

function checkWinner(h: Helper, data: GameData): void {
  for (const side of SIDES) {
    if (afloat(h, data, side).length === 0) {
      h.winner = other(side);
      h.log.push(`Победа: ${SIDE_NAME[other(side)]}`);
      return;
    }
  }
}

/** One act at the table; returns the new helper (the old one is kept for «Отменить»). */
export function helperAct(h: Helper, data: GameData, act: HelperAct): Helper {
  if (act.type === 'undo') {
    const prev = h.history[h.history.length - 1];
    return prev ? { ...structuredClone(prev), history: h.history.slice(0, -1) } : h;
  }
  if (h.winner) return h;
  const n: Helper = { ...snapshot(h), history: [...h.history, snapshot(h)].slice(-30) };
  switch (act.type) {
    case 'step':
      n.done = n.done.includes(act.key) ? n.done.filter((x) => x !== act.key) : [...n.done, act.key];
      break;
    case 'powder': {
      let burned = 0;
      if (act.n > 0) burned = gain(n, data, act.side, act.n);
      else n.powder[act.side] = Math.max(0, n.powder[act.side] + act.n);
      n.log.push(`${SIDE_NAME[act.side]}: ${act.n > 0 ? '+' : '−'}${powderWords(Math.abs(act.n))} (стало ${n.powder[act.side]}${burnedNote(burned)})`);
      break;
    }
    case 'fire':
      // A ship never has more than maxFires Fires (RULES: «Больше 3 Пожаров на корабле не бывает»).
      n.fires[act.ship] = Math.max(0, Math.min(data.rules.maxFires, (n.fires[act.ship] ?? 0) + act.n));
      break;
    case 'sunk':
      if (!n.sunk.includes(act.ship)) {
        n.sunk.push(act.ship);
        delete n.fires[act.ship];
        n.log.push(`Корабль ${nick(data, act.ship)} потоплен`);
        checkWinner(n, data);
      }
      break;
    case 'legend':
      if (!n.legendsUsed.includes(act.ship)) {
        n.legendsUsed.push(act.ship);
        n.log.push(`Легенда «${cardByCode(data, `${act.ship}-Л`).name}» сыграна`);
      }
      break;
    case 'endTurn': {
      n.log.push(`${SIDE_NAME[n.active]}: ход окончен`);
      const second = n.active !== n.options.first;
      n.active = other(n.active);
      if (second) {
        if (n.round >= data.rules.maxRounds) {
          n.winner = 'НИЧЬЯ';
          n.log.push('Ничья: раунды кончились');
          break;
        }
        startRound(n, data);
      }
      startTurn(n, data);
      break;
    }
  }
  return n;
}
