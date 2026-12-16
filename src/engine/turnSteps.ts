// «Шаги хода» and «Не забыли?» (docs/ideas/online-features.md, ideas 4 and 5): what the team's turn is made of and
// what is done already, and what the team may have forgotten before «Ход окончен». Pure answers to the interface, like
// hints.ts: every «may it be done» comes from a dry run of applyAction, so the rules (and the flags of Redesign) live
// in one place. Works on a player's view (viewFor): only public numbers and the team's own hands are read.
import { burnReminder } from './comfort';
import { legendOptions, playOptions, tryAction, unfiredShips } from './hints';
import { ABILITY, aliveShips, cardByCode as cardOf, firstSide, hasAbility, seaCardByCode, seatShip, seatsOf, shipData, type GameState } from './state';
import type { GameData, Side } from './types';
import { HIDDEN } from './view';
import { fieldMoves, hasMoved, manoeuvreName, movableShips } from './movePreview';

export type StepKey = 'sea' | 'hold' | 'fires' | 'draw' | 'cards' | 'volleys' | 'regroup' | 'legend' | 'plans' | 'end';

/** done — made (by the site or the players); open — may still be done; skip — not possible this turn (why in detail). */
export type StepStatus = 'done' | 'open' | 'skip';

export interface TurnStep {
  key: StepKey;
  /** The step as the rules name it: «Трюм», «Залпы». */
  title: string;
  /** One line with the numbers: «+3 Пороха», «„Месть“ — дала Залп; „Жемчужина“ — ещё нет». */
  detail: string;
  status: StepStatus;
  /** The start of the turn is made by the site itself (RULES.md 5.2–5.5): the steps a table forgets. */
  auto: boolean;
  /** Ships the step is about (for highlights). */
  ships: string[];
}

const nick = (data: GameData, code: string) => `«${shipData(data, code).nick}»`;

function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
const powder = (n: number) => `${n} ${plural(n, 'Порох', 'Пороха', 'Пороха')}`;
const cards = (n: number) => `${n} ${plural(n, 'карту', 'карты', 'карт')}`;

/** Powder the team pays to regroup now (0 — free), or the refusal of the rules. */
export function regroupPrice(s: GameState, data: GameData, side: Side): { ok: true; cost: number } | { ok: false; reason: string } {
  if (s.active !== side) return { ok: false, reason: `${manoeuvreName(s)} — только в свой ход` };
  const r = tryAction(s, { type: 'regroup', side }, data);
  if (!r.ok) return r;
  return { ok: true, cost: Math.max(0, s.teams[side].powder - r.state.teams[side].powder) };
}

/** Seats of the team that play cards this turn: the ship's own player and the captain of a sunk ship (17.3). */
const playingSeats = (s: GameState, side: Side) => seatsOf(s, side).filter((x) => seatShip(s, x.code));

/**
 * The steps of the team's turn in the order of RULES.md 5: the start the site makes by itself (sea, Hold, Fires, draw)
 * and the actions in any order (cards, Volleys, Regroup, Legend, Plans), then «Ход окончен». For the team on turn;
 * for the other team — the same steps as they will come (all of them open, nothing done yet).
 */
export function turnSteps(s: GameState, data: GameData, side: Side): TurnStep[] {
  const now = s.active === side && !s.winner;
  const steps: TurnStep[] = [];
  const ships = aliveShips(s, side);
  const codes = ships.map((x) => x.code);
  const start: StepStatus = now ? 'done' : 'open';

  if (s.sea) {
    const sea = s.sea.current && s.sea.current !== HIDDEN ? seaCardByCode(data, s.sea.current) : null;
    steps.push({
      key: 'sea',
      title: 'Карта моря',
      detail: sea ? `«${sea.name}»: ${sea.big}` : 'открывается в начале раунда',
      status: sea ? 'done' : 'open',
      auto: true,
      ships: [],
    });
  }

  // Only the very first turn of the game brings less (RULES.md 5.2); the next turn of a team is never that one.
  const income = now && s.round === 1 && side === firstSide(s) ? data.econ.first_income : data.econ.income;
  steps.push({ key: 'hold', title: 'Трюм', detail: `+${powder(income)} команде`, status: start, auto: true, ships: [] });

  const burning = ships.filter((x) => x.fires > 0);
  steps.push({
    key: 'fires',
    title: 'Пожары',
    detail:
      burning.length === 0
        ? 'Пожаров нет'
        : `${burning.map((x) => `${nick(data, x.code)} — ${x.fires}`).join('; ')}: по 1 урону по Корпусу за Пожар в начале хода; тушить — сбросом карты`,
    status: burning.length === 0 ? 'skip' : start,
    auto: true,
    ships: burning.map((x) => x.code),
  });

  steps.push({ key: 'draw', title: 'Добор', detail: `каждый добирает до ${data.rules.hand} карт`, status: start, auto: true, ships: [] });

  // ——— Actions, in any order (RULES.md 5.6) ———
  const seats = playingSeats(s, side);
  if (now) {
    const parts = seats.map((x) => `${nick(data, x.code)} ${s.turn.played[x.code] ?? 0} из ${s.turn.limit[x.code] ?? 0}`);
    const left = seats.some((x) => (s.turn.played[x.code] ?? 0) < (s.turn.limit[x.code] ?? 0) && x.hand.length > 0);
    steps.push({ key: 'cards', title: 'Карты', detail: `сыграно: ${parts.join(' · ')}`, status: left ? 'open' : 'done', auto: false, ships: seats.map((x) => x.code) });
  } else {
    steps.push({ key: 'cards', title: 'Карты', detail: 'каждый корабль — не больше своей Команды', status: 'open', auto: false, ships: codes });
  }

  if (now) {
    const unfired = new Set(unfiredShips(s, data, side));
    const parts = ships.map((x) => {
      if (s.turn.dived.includes(x.code)) return `${nick(data, x.code)} — под водой`;
      if ((s.turn.volleys[x.code] ?? 0) > 0) return `${nick(data, x.code)} — Залп дан`;
      if (unfired.has(x.code)) return `${nick(data, x.code)} — Залпа ещё нет`;
      return `${nick(data, x.code)} — Залп невозможен`;
    });
    steps.push({
      key: 'volleys',
      title: 'Залпы',
      detail: parts.join('; '),
      status: unfired.size > 0 ? 'open' : 'done',
      auto: false,
      ships: [...unfired],
    });
  } else {
    steps.push({ key: 'volleys', title: 'Залпы', detail: 'каждый корабль — один Залп за ход', status: 'open', auto: false, ships: codes });
  }

  // The change of places: «Перестроение» of the main game, the manoeuvre of the set 09.12 (the same swap, free between
  // Volleys) or, on a field with cells (Д, the sea map), the move of a ship — before the Volleys when the field says so.
  const word = manoeuvreName(s);
  let move: TurnStep;
  if (fieldMoves(s)) {
    const movable = now ? movableShips(s, data, side) : [];
    const moved = now && hasMoved(s);
    const nicks = movable.map((x) => `«${shipData(data, x).nick}»`).join(', ');
    move = !now
      ? { key: 'regroup', title: word, detail: 'корабль идёт по полю', status: 'open', auto: false, ships: codes }
      : movable.length > 0
        ? { key: 'regroup', title: word, detail: `${moved ? 'ещё может сходить' : 'может сходить'}: ${nicks}`, status: 'open', auto: false, ships: movable }
        : { key: 'regroup', title: word, detail: moved ? 'корабль сходил' : 'ходить сейчас нельзя', status: moved ? 'done' : 'skip', auto: false, ships: codes };
  } else if (now && s.turn.regrouped) {
    move = { key: 'regroup', title: word, detail: 'корабли поменялись местами', status: 'done', auto: false, ships: codes };
  } else if (now) {
    const price = regroupPrice(s, data, side);
    move = {
      key: 'regroup',
      title: word,
      detail: price.ok ? `поменять корабли местами — ${price.cost === 0 ? 'бесплатно' : `за ${powder(price.cost)}`}` : price.reason,
      status: price.ok ? 'open' : 'skip',
      auto: false,
      ships: codes,
    };
  } else {
    move = { key: 'regroup', title: word, detail: `поменять корабли местами — за ${powder(data.rules.regroupCost)}`, status: 'open', auto: false, ships: codes };
  }
  // On a field where ships move only before the first Volley the move comes before the Volleys.
  const volleysAt = steps.findIndex((x) => x.key === 'volleys');
  if (fieldMoves(s) && s.redesign?.field?.beforeVolley && volleysAt >= 0) steps.splice(volleysAt, 0, move);
  else steps.push(move);

  const legends = ships.filter((x) => x.legend);
  if (legends.length > 0) {
    const ready = now ? legends.filter((x) => legendOptions(s, data, x.code).actions.length > 0) : [];
    const name = (code: string) => `«${cardOf(data, `${code}-Л`).name}»`;
    steps.push({
      key: 'legend',
      title: 'Легенда',
      detail: ready.length > 0 ? `можно сыграть: ${ready.map((x) => name(x.code)).join(', ')}` : `в запасе: ${legends.map((x) => name(x.code)).join(', ')}`,
      status: ready.length > 0 ? 'open' : now ? 'skip' : 'open',
      auto: false,
      ships: ready.map((x) => x.code),
    });
  }

  const pearl = ships.find((x) => hasAbility(data, x, ABILITY.madPlan));
  if (pearl) {
    steps.push({
      key: 'plans',
      title: 'Планы',
      detail: `в конце хода ${nick(data, pearl.code)} может отложить в Планы до ${cards(data.rules.plansMax)}`,
      status: 'open',
      auto: false,
      ships: [pearl.code],
    });
  }

  // Whether useful moves are left depends on the hands: the green «Ход окончен» of the table answers that for the team
  // itself (hasUsefulMoves); here it would tell the enemy about the hands, so the step stays plain.
  steps.push({
    key: 'end',
    title: 'Ход окончен',
    detail: 'когда оба корабля закончили',
    status: 'open',
    auto: false,
    ships: [],
  });
  return steps;
}

export type ReminderKey = 'volley' | 'cards' | 'fire' | 'legend' | 'regroup' | 'burn';

export interface Reminder {
  key: ReminderKey;
  /** warn — likely a mistake (a Volley not given); tip — a chance the team may want (a Regroup). */
  level: 'warn' | 'tip';
  text: string;
  ships: string[];
}

/**
 * «Не забыли?» before «Ход окончен»: what the team on turn may still do. Read on the team's own view: the hands of
 * the team are seen there; a hidden hand (allies' hands off) is skipped, so nothing hidden is guessed.
 */
export function forgotten(s: GameState, data: GameData, side: Side, comfort: { burn?: boolean } = {}): Reminder[] {
  if (s.active !== side || s.winner || s.pending) return [];
  const out: Reminder[] = [];
  // № 29 «Сгорит Порох» (src/engine/comfort.ts); the switch is the player's (src/net/comfort.ts), on by default.
  const burn = (comfort.burn ?? true) ? burnReminder(s, data, side) : null;

  for (const code of unfiredShips(s, data, side)) {
    out.push({ key: 'volley', level: 'warn', text: `Залп не дан: ${nick(data, code)}`, ships: [code] });
  }

  for (const seat of playingSeats(s, side)) {
    const left = (s.turn.limit[seat.code] ?? 0) - (s.turn.played[seat.code] ?? 0);
    if (left <= 0) continue;
    const playable = [...seat.hand, ...seat.plans]
      .filter((c) => c !== HIDDEN && cardOf(data, c).type !== 'РЕАКЦИЯ')
      .filter((c) => playOptions(s, data, seat.code, c).actions.length > 0);
    if (playable.length === 0) continue;
    const n = Math.min(left, playable.length);
    out.push({ key: 'cards', level: 'warn', text: `${nick(data, seat.code)}: можно сыграть ещё ${cards(n)}`, ships: [seat.code] });
  }

  for (const ship of aliveShips(s, side)) {
    if (ship.fires === 0 || ship.hand.length === 0 || ship.hand.every((c) => c === HIDDEN)) continue;
    out.push({
      key: 'fire',
      level: 'warn',
      text: `Пожар на ${nick(data, ship.code)}: в начале следующего хода −${ship.fires} Корпуса; потушить можно сбросом карты`,
      ships: [ship.code],
    });
  }

  if (burn) out.push(burn);

  for (const ship of aliveShips(s, side)) {
    if (!ship.legend || legendOptions(s, data, ship.code).actions.length === 0) continue;
    out.push({ key: 'legend', level: 'tip', text: `Легенда «${cardOf(data, `${ship.code}-Л`).name}» готова`, ships: [ship.code] });
  }

  if (fieldMoves(s)) {
    const movable = movableShips(s, data, side);
    if (movable.length > 0 && !hasMoved(s)) {
      const nicks = movable.map((x) => `«${shipData(data, x).nick}»`).join(', ');
      out.push({ key: 'regroup', level: 'tip', text: `Манёвр доступен: может сходить ${nicks}`, ships: movable });
    }
    return out;
  }
  const price = s.turn.regrouped ? null : regroupPrice(s, data, side);
  if (price?.ok && aliveShips(s, side).length > 1) {
    out.push({
      key: 'regroup',
      level: 'tip',
      text: `${manoeuvreName(s)} ${manoeuvreName(s) === 'Манёвр' ? 'доступен' : 'доступно'} ${price.cost === 0 ? 'бесплатно' : `за ${powder(price.cost)}`}: корабли поменяются местами`,
      ships: aliveShips(s, side).map((x) => x.code),
    });
  }
  return out;
}
