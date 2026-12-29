// Runs 3, item B (docs/rules-2/runs-2026-12-3.md): strong bots that look for holes in the rules. Bot games only; the
// bots of the site (bot.ts) stay as they are and are used here as the «base» policy.
//
// Both strong bots choose a plan at the start of their team's turn and then let the base bot finish the turn:
//   a plan = a prefix of actions (the team Legend now — which ship, which version, at what; a change of places; the first
//   Volley — which ship at which enemy) + a set of base-bot switches (BotOff).
// - «Перебор» (MonteCarloChooser): each plan is played on several guesses of the hidden cards (the enemy hands, Plans and
//   every deck are dealt anew at random), then the game is played to the end by base bots; the plan with the most wins
//   on average is taken.
// - «Эволюция» (WeightedChooser): each plan is played for the own turn and the enemy's base reply on two guesses, the
//   position is scored by weighted features (WEIGHT_NAMES); scripts/smart-bots.ts evolves the weights by tournaments.
import { cloneState } from '../clone';
import { applyAction } from '../engine';
import { l3Kind, l3n } from '../legend3';
import { legendyRefusal, noTarget, powersOf } from '../legendy';
import { charges } from '../rules2';
import { createRng, type Rng } from '../rng';
import { RuleError, aliveShips, otherSide, startValue, type Action, type Ctx, type GameState } from '../state';
import { hookLock, inReach, moveRefusal, rangeRefusal } from '../field';
import type { GameData, Side } from '../types';
import { botAnswer, botTurn, newBotMemory, TurnBot, type BotFeedback, type BotMemory, type BotOff } from './bot';

export interface Plan {
  /** What the plan is, in words for the report (e.g. «Легенда: М полная → И»). */
  label: string;
  prefix: Action[];
  off: BotOff;
}

/** Chooses the plan of the side's turn; `rng` is the chooser's own. */
export type Chooser = (state: GameState, data: GameData, rng: Rng) => Plan;

export const MAX_TURNS = 80;

const clone = (s: GameState): GameState => cloneState(s);

/** Answers every pending decision with the base bots. */
function settle(state: GameState, data: GameData, mem: BotMemory): GameState {
  let s = state;
  let guard = 0;
  while (s.pending && !s.winner) {
    if (++guard > 500) throw new Error('settle: too many answers');
    s = applyAction(s, botAnswer(s, data, mem), data).state;
  }
  return s;
}

/** Plays the side's turn: the plan's prefix (refused actions are skipped), then the base bot to the end of the turn. */
export function playTurn(state: GameState, data: GameData, plan: Plan, mem: BotMemory): GameState {
  let s = settle(state, data, mem);
  const turnOf = `${s.round}:${s.active}`;
  for (const a of plan.prefix) {
    if (s.winner) return s;
    try {
      s = applyAction(s, a, data).state;
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
    }
    s = settle(s, data, mem);
  }
  if (s.winner) return s;
  const turn = botTurn(s, data, mem.rng, plan.off);
  let next = turn.next();
  while (!next.done && !s.winner) {
    let error: string | undefined;
    try {
      s = applyAction(s, next.value, data).state;
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      error = e.message;
    }
    s = settle(s, data, mem);
    next = turn.next({ state: s, error } as BotFeedback);
  }
  if (!s.winner && `${s.round}:${s.active}` === turnOf) throw new Error('playTurn: the turn did not end');
  return s;
}

export const BASE_PLAN = (off: BotOff): Plan => ({ label: 'база', prefix: [], off });

/**
 * Deals the hidden cards anew for the side that decides: the enemy hands and Plans and all decks are shuffled (each ship
 * keeps its own cards and their counts), the sea deck too, and the engine's generator is reseeded.
 */
export function determinize(state: GameState, side: Side, rng: Rng): GameState {
  const s = clone(state);
  const shuffle = <T>(a: T[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  for (const ship of Object.values(s.ships)) {
    if (ship.side === side) {
      shuffle(ship.deck);
      continue;
    }
    const pool = shuffle([...ship.hand, ...ship.plans, ...ship.deck]);
    const h = ship.hand.length;
    const p = ship.plans.length;
    ship.hand = pool.slice(0, h);
    ship.plans = pool.slice(h, h + p);
    ship.deck = pool.slice(h + p);
  }
  if (s.sea && !s.sea.peek) shuffle(s.sea.deck);
  // Window «Механики»: «Ложный флаг» — the enemy's flag is not known; a guess among its ships afloat (as «Наперёд» does).
  const trap = s.r2?.l3?.trap;
  if (trap?.flag && trap.side !== side) {
    const own = aliveShips(s, trap.side);
    if (own.length > 0) trap.flag = own[rng.int(own.length)].code;
  }
  if (s.leg?.flag && side !== 'ПИРАТЫ') {
    const own = aliveShips(s, 'ПИРАТЫ');
    if (own.length > 0) s.leg.flag = own[rng.int(own.length)].code;
  }
  s.rng = rng.int(0x7fffffff);
  return s;
}

/** Plays the game to the end with base bots for both sides; returns the winner (a draw after MAX_TURNS turns). */
export function rollout(state: GameState, data: GameData, seed: number, off: Record<Side, BotOff>): Side | 'НИЧЬЯ' {
  const mem = newBotMemory(seed);
  let s = settle(state, data, mem);
  for (let i = 0; i < MAX_TURNS && !s.winner; i++) s = playTurn(s, data, BASE_PLAN(off[s.active]), mem);
  return s.winner ?? 'НИЧЬЯ';
}

// ---------- the plans

/** Proba «Командные Легенды»: every ship and target the engine allows. */
function legendyPlans(state: GameState, data: GameData, side: Side): { label: string; action: Action }[] {
  const ctx = { s: state, data, rng: createRng(1), events: [] };
  const seats = Object.keys(state.ships);
  return seats
    .filter((x) => state.ships[x].side === side)
    .flatMap((seat) => powersOf(state.leg!.pick[side]).flatMap((power) => (noTarget(power) ? [undefined] : seats).map((target) => ({ seat, target, power }))))
    .filter((o) => !legendyRefusal(ctx, o.seat, o.target, o.power))
    .map((o) => ({ label: `Легенда ${o.power} ${o.seat}${o.target ? ` → ${o.target}` : ''}`, action: { type: 'legendy', ...o } as Action }));
}

/** The cheapest cards of the team's hands (Reactions last), as the base bot values them. */
function cheapest(bot: TurnBot, n: number): string[] {
  const all: { c: string; v: number }[] = [];
  for (const p of bot.players(bot.side)) for (const c of p.hand) all.push({ c, v: bot.keepValue(p, c) + (bot.card(c).type === 'РЕАКЦИЯ' ? 5 : 0) });
  return all.sort((a, b) => a.v - b.v).slice(0, n).map((x) => x.c);
}

const SHORT: Record<string, string> = { Ж: 'Ж', М: 'М', И: 'И', Г: 'Г' };

/** Every way the team may play its Legend at the start of this turn (weak or full, which ship, at what). */
export function legendPlans(state: GameState, data: GameData, side: Side): { label: string; action: Action }[] {
  if (state.leg) return legendyPlans(state, data, side);
  const rule = state.redesign?.legend2;
  if (!rule) return [];
  const ch = charges(state, side);
  if (ch < rule.weak) return [];
  const bot = new TurnBot(state, data, side, createRng(1));
  const seats = bot.alive(side).filter((x) => bot.playsLeft(x) > 0);
  const versions = ch >= rule.full ? [false, true] : [false];
  const enemies = bot.enemies();
  const out: { label: string; action: Action }[] = [];
  const kind = l3Kind(state, side);
  for (const full of versions) {
    const v = full ? 'полная' : 'слабая';
    for (const x of seats) {
      const L = (rest: string, extra: Partial<Extract<Action, { type: 'legend3' }>> = {}) =>
        out.push({ label: `Легенда ${v}: ${SHORT[x.code]}${rest}`, action: { type: 'legend3', seat: x.code, full, ...extra } });
      if (!kind) {
        out.push({ label: `Легенда ${v}: ${SHORT[x.code]}`, action: { type: 'legend2', seat: x.code, full } });
        continue;
      }
      switch (kind) {
        case 'barrel':
          for (let n = 1; n <= l3n(state, full ? 'barrelFull' : 'barrelWeak'); n++) L(` бочка ${n}`, { cards: cheapest(bot, n) });
          break;
        case 'reserve': {
          const max = l3n(state, full ? 'reserveFull' : 'reserveWeak');
          for (const n of [...new Set([1, Math.ceil(max / 2), max])]) L(` резерв ${n}`, { cards: cheapest(bot, n) });
          break;
        }
        case 'ransom':
        case 'wager':
          for (const e of enemies) L(` → ${SHORT[e.code]}`, { target: e.code });
          break;
        case 'fireship':
          for (const e of enemies) L(` → ${SHORT[e.code]}`, { target: e.code, cards: cheapest(bot, 1) });
          break;
        case 'hook':
          for (const e of enemies.filter((y) => y.pos === x.pos)) L(` → ${SHORT[e.code]}`, { target: e.code });
          break;
        case 'frigate':
          for (const y of bot.alive(side)) L(` фрегат у ${SHORT[y.code]}`, { target: y.code });
          break;
        case 'deal':
          for (const e of enemies) L(` → ${SHORT[e.code]}`, { target: e.code, n: l3n(state, full ? 'dealFull' : 'dealWeak') });
          break;
        case 'ambush':
          if (l3n(state, 'ambushTokens')) for (const y of bot.alive(side)) L(` флаг у ${SHORT[y.code]}`, { target: y.code });
          else L('');
          break;
        case 'boarding': {
          // Every player of the team puts 0 or all it may of its cheapest cards in the fist.
          const per = l3n(state, full ? 'boardFull' : 'boardWeak');
          for (const e of enemies.filter((y) => y.pos === x.pos && !y.submerged)) {
            for (const k of [0, per]) {
              const fist = bot.players(side).flatMap((p) => [...p.hand].sort((a, b) => bot.keepValue(p, a) - bot.keepValue(p, b)).slice(0, k));
              L(` → ${SHORT[e.code]} кулак ${k}`, { target: e.code, cards: fist });
            }
          }
          break;
        }
        default:
          L('');
      }
    }
  }
  return out;
}

/** Every plan of the turn: the Legend (or not) × the first Volley (or the base bot's), a change of places, switches. */
export function plans(state: GameState, data: GameData, baseOff: BotOff, rng: Rng, limit = 40): Plan[] {
  const side = state.active;
  const bot = new TurnBot(state, data, side, createRng(1));
  const noLegend = new Set([...baseOff, 'team:legend']);
  const legends: { label: string; action: Action | null; off: BotOff }[] = [
    { label: '', action: null, off: baseOff },
    ...(state.redesign?.legend2 && charges(state, side) >= state.redesign.legend2.weak ? [{ label: 'без Легенды', action: null, off: noLegend }] : []),
    ...legendPlans(state, data, side).map((l) => ({ label: l.label, action: l.action, off: noLegend })),
  ];
  const shooters = bot.alive(side).filter((x) => x.tracks.guns > 0 && !x.submerged && !x.parley && !x.adrift);
  const enemies = bot.enemies();
  const volleys: { label: string; action: Action | null }[] = [{ label: '', action: null }];
  if (bot.powder(side) >= 1) {
    for (const x of shooters) {
      for (const e of enemies) {
        if (bot.sea() === 'fog' && e.pos !== x.pos) continue;
        if (!inReach(state, x, e) || !hookLock(state, x, e)) continue;
        volleys.push({ label: `залп ${SHORT[x.code]}→${SHORT[e.code]}${e.pos === x.pos ? '' : ' (диаг.)'}`, action: { type: 'volley', ship: x.code, target: e.code } });
      }
    }
  }
  const out: Plan[] = [];
  for (const l of legends) {
    for (const v of volleys) {
      const prefix = [l.action, v.action].filter((a): a is Action => a !== null);
      out.push({ label: [l.label, v.label].filter(Boolean).join(', ') || 'база', prefix, off: l.off });
    }
  }
  // Window «Поле боя»: every single Manoeuvre on the field (then the base bot plays on, moving no more unless it may).
  if (state.redesign?.field?.kind === 'range') {
    const ctx = { s: state, data, events: [] } as unknown as Ctx;
    const ship = aliveShips(state, side)[0];
    for (const to of [0, 1, 2]) {
      if (ship && !rangeRefusal(ctx, side, to)) out.push({ label: `дистанция→${to}`, prefix: [{ type: 'bfMove', side, ship: ship.code, to }], off: baseOff });
    }
  } else if (state.redesign?.field) {
    for (const x of aliveShips(state, side)) {
      for (const to of [x.pos - 1, x.pos + 1, x.pos - 2, x.pos + 2]) {
        if (to < 0 || to > 2) continue;
        const a: Action = { type: 'bfMove', side, ship: x.code, to };
        if (!moveRefusal({ s: state, data, events: [] } as unknown as Ctx, side, x.code, to)) out.push({ label: `сдвиг ${SHORT[x.code]}→${to}`, prefix: [a], off: baseOff });
      }
    }
  } else if (aliveShips(state, side).length === 2) out.push({ label: 'перестроиться сразу', prefix: [{ type: 'regroup', side }], off: baseOff });
  out.push({ label: 'Меч «жадно»', prefix: [], off: new Set([...baseOff, 'eager:sword']) });
  out.push({ label: 'Перестроение «жадно»', prefix: [], off: new Set([...baseOff, 'eager:regroup']) });
  // Keep the base plan and a random sample of the rest.
  const [base, ...rest] = out;
  for (let i = rest.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [base, ...rest.slice(0, limit - 1)];
}

// ---------- «Перебор»

export interface MonteCarloOptions {
  /** Guesses of the hidden cards per plan. */
  guesses: number;
  /** Plans tried at most. */
  limit: number;
  off: Record<Side, BotOff>;
  /** Called with the chosen plan (for the report). */
  onChoice?: (side: Side, plan: Plan, score: number, base: number, round: number) => void;
}

export function monteCarloChooser(o: MonteCarloOptions): Chooser {
  return (state, data, rng) => {
    const side = state.active;
    const list = plans(state, data, o.off[side], rng, o.limit);
    if (list.length === 1) return list[0];
    const score = new Array(list.length).fill(0);
    for (let g = 0; g < o.guesses; g++) {
      const world = determinize(state, side, rng);
      const seed = rng.int(0x7fffffff);
      list.forEach((plan, i) => {
        const after = playTurn(clone(world), data, plan, newBotMemory(seed));
        const w = after.winner ?? rollout(after, data, seed + 1, o.off);
        score[i] += w === side ? 1 : w === 'НИЧЬЯ' ? 0.5 : 0;
      });
    }
    // Ties stay with the base plan (index 0).
    let best = 0;
    for (let i = 1; i < list.length; i++) if (score[i] > score[best]) best = i;
    o.onChoice?.(side, list[best], score[best] / o.guesses, score[0] / o.guesses, state.round);
    return list[best];
  };
}

// ---------- «Эволюция»

export const WEIGHT_NAMES = [
  'кораблей на плаву',
  'доля Корпуса',
  'опасность для раненых (1 / (Корпус+1))',
  'Порох',
  'заряды Легенды',
  'карт на руках',
  'Пожары',
  'Пушки',
  'Команда',
  'Паруса',
  // Stream «Боты», 29.12: only for the weights that name them (BASE_WEIGHTS has ten).
  'Легенда корабля не сыграна',
  'Души',
] as const;
export const BASE_WEIGHTS = [3, 4, -2, 0.4, 0.4, 0.3, -0.5, 0.6, 0.3, 0.2];

/** Features of the position for `side`: own minus the enemy's, in the order of WEIGHT_NAMES. */
export function features(s: GameState, data: GameData, side: Side): number[] {
  const one = (x: Side) => {
    const ships = aliveShips(s, x);
    const all = Object.values(s.ships).filter((y) => y.side === x);
    const start = all.reduce((sum, y) => sum + startValue(data, y.code, 'hull'), 0);
    return [
      ships.length,
      ships.reduce((sum, y) => sum + y.tracks.hull, 0) / start,
      ships.reduce((sum, y) => sum + 1 / (y.tracks.hull + 1), 0),
      s.teams[x].powder / 8,
      charges(s, x) / 5,
      all.reduce((sum, y) => sum + y.hand.length + y.plans.length, 0) / 5,
      ships.reduce((sum, y) => sum + y.fires, 0),
      ships.reduce((sum, y) => sum + y.tracks.guns, 0) / 3,
      ships.reduce((sum, y) => sum + y.tracks.crew, 0) / 3,
      ships.reduce((sum, y) => sum + y.tracks.sails, 0) / 3,
      ships.filter((y) => y.legend).length,
      ships.reduce((sum, y) => sum + y.souls, 0) / 5,
    ];
  };
  const a = one(side);
  const b = one(otherSide(side));
  return a.map((v, i) => v - b[i]);
}

export function evaluate(s: GameState, data: GameData, side: Side, w: number[]): number {
  if (s.winner) return s.winner === side ? 1000 : s.winner === 'НИЧЬЯ' ? 0 : -1000;
  return features(s, data, side).reduce((sum, f, i) => sum + f * (w[i] ?? 0), 0);
}

export interface WeightedOptions {
  weights: number[];
  guesses: number;
  limit: number;
  off: Record<Side, BotOff>;
  onChoice?: (side: Side, plan: Plan, round: number) => void;
}

/** Each plan: the own turn and the enemy's base reply on `guesses` guesses; the best weighted position wins. */
export function weightedChooser(o: WeightedOptions): Chooser {
  return (state, data, rng) => {
    const side = state.active;
    const list = plans(state, data, o.off[side], rng, o.limit);
    if (list.length === 1) return list[0];
    const score = new Array(list.length).fill(0);
    for (let g = 0; g < o.guesses; g++) {
      const world = determinize(state, side, rng);
      const seed = rng.int(0x7fffffff);
      list.forEach((plan, i) => {
        const mem = newBotMemory(seed);
        let after = playTurn(clone(world), data, plan, mem);
        if (!after.winner) after = playTurn(after, data, BASE_PLAN(o.off[after.active]), mem);
        score[i] += evaluate(after, data, side, o.weights);
      });
    }
    let best = 0;
    for (let i = 1; i < list.length; i++) if (score[i] > score[best] + 1e-9) best = i;
    o.onChoice?.(side, list[best], state.round);
    return list[best];
  };
}

// ---------- matches

export interface MatchResult {
  winner: Side | 'НИЧЬЯ';
  rounds: number;
  /** The window «Живучесть»: the round of the first ship sunk (0 — none), team turns, turns begun with one ship. */
  firstSink: number;
  turns: number;
  lone: number;
}

/** One game: each side's turn starts with its chooser (null — the base bot alone); answers are the base bots'. */
export function playMatch(
  data: GameData,
  start: GameState,
  choosers: Record<Side, Chooser | null>,
  off: Record<Side, BotOff>,
  seed: number,
): MatchResult {
  const rng = createRng(seed ^ 0x51ed270b);
  const mem = newBotMemory(seed ^ 0x2545f491);
  let s = settle(start, data, mem);
  let firstSink = 0;
  let turns = 0;
  let lone = 0;
  for (let i = 0; i < MAX_TURNS && !s.winner; i++) {
    turns++;
    if (Object.values(s.ships).filter((x) => x.side === s.active && !x.sunk && !x.adrift).length === 1) lone++;
    const c = choosers[s.active];
    const plan = c ? c(s, data, rng) : BASE_PLAN(off[s.active]);
    s = playTurn(s, data, plan, mem);
    if (!firstSink && Object.values(s.ships).some((x) => x.sunk)) firstSink = s.round;
  }
  return { winner: s.winner ?? 'НИЧЬЯ', rounds: s.round, firstSink, turns, lone };
}

