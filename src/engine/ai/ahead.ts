// Window «Умные боты» (docs/rules-2/smart-bots-2.md): the bot «Наперёд» — it thinks ahead at every decision of its own
// turn (each card, sale, card passed to the ally, Volley and its Charge, change of places, Sword, dive, Legend, the
// Plans of the Black Pearl at the end of the turn) and at its decisions in the enemy turn (Reactions, «Джек
// ускользает», card choices). Bot games only: the site's bot (bot.ts) stays as it is and is the rollout policy here.
//
// How one decision is made (determinized flat Monte Carlo with sequential halving):
//   1. the candidates — every action the rules allow now (refused ones are dropped), the base bot's own choice first;
//   2. «worlds» — guesses of the hidden cards: the enemy hands, Plans and decks, every deck order and the unseen sea
//      cards are dealt anew at random, consistent with what the deciding team sees (determinizeFor); the bot never
//      reads the hidden cards of the real game;
//   3. each candidate is applied in a world, the game goes on with base bots for `horizon` more turns (0 — to the end),
//      and the position is scored (a win 1, a loss 0, else the weighted features of smart.ts through a sigmoid);
//   4. all candidates are played in the same worlds (common random numbers); after each round the worse half is
//      dropped (sequential halving), so the budget goes to the close calls.
import { cloneState } from '../clone';
import { applyAction } from '../engine';
import { legalReactions } from '../reactions';
import { flagRefusal } from '../legend3';
import { fistMax, legAnswerRefusal } from '../legendy';
import { sideCoverOf } from '../rules2';
import { seaMapOf, seaRulesOf } from '../seaPlay';
import { createRng, type Rng } from '../rng';
import {
  ABILITY,
  RuleError,
  aliveShips,
  cardByCode,
  hasAbility,
  shipData,
  type Action,
  type CardParams,
  type GameState,
  type ShipState,
} from '../state';
import type { CardInstance, GameData, Side } from '../types';
import { botAnswer, botTurn, maxBy, newBotMemory, TurnBot, type BotFeedback, type BotMemory, type BotOff } from './bot';
import { captainLikes } from './captains';
import { BASE_WEIGHTS, MAX_TURNS, determinize, evaluate, legendPlans, rollout, type Chooser, type Plan } from './smart';

const clone = (s: GameState): GameState => cloneState(s);

export interface Cand {
  label: string;
  action: Action;
}

/** The side that must answer the pending decision. */
export function pendingSide(s: GameState): Side {
  const p = s.pending!;
  switch (p.kind) {
    case 'reactions':
      return p.side;
    case 'jack':
      return s.ships[p.ship].side;
    case 'tortuga':
      return p.waiting[0];
    case 'choice':
      return s.ships[p.waiting[0]].side;
  }
}

// ---------- hidden information

/**
 * A guess of everything the side does not see (as viewFor hides it): the enemy hands and Plans are dealt anew from the
 * enemy ship's cards not in sight (hand + Plans + deck; each ship keeps its own cards and the counts); every deck is
 * shuffled (the own deck order is hidden too); the sea deck is shuffled below the cards the side has peeked at; the
 * flag of «Ложный флаг» lies at a random ship of the enemy team; the engine's generator is reseeded.
 */
export function determinizeFor(state: GameState, side: Side, rng: Rng, data: GameData): GameState {
  const s = clone(state);
  const shuffle = <T>(a: T[], from = 0) => {
    for (let i = a.length - 1; i > from; i--) {
      const j = from + rng.int(i - from + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // The unseen cards are sorted before they are shuffled: the guess depends only on what the side sees, not on where
  // the hidden cards really lie (tests/ahead.test.ts checks it).
  const sorted = (a: string[]) => [...a].sort();
  // Every enemy card not in sight is dealt anew from the unseen cards of its owner ship (the ship whose deck it comes
  // from). Who holds how many cards of which owner is open (a card given to the ally or stolen is seen to move, not
  // which card it is), so the guess keeps those counts and nothing else.
  const owner = (c: string) => cardByCode(data, c).deck;
  const enemyOwned = (c: string) => s.ships[owner(c)]?.side !== undefined && s.ships[owner(c)].side !== side;
  const unseen: Record<string, string[]> = {};
  const ships = Object.values(s.ships);
  for (const ship of ships) {
    if (ship.side === side) ship.deck = shuffle(sorted(ship.deck));
    else (unseen[ship.code] ??= []).push(...ship.deck);
  }
  for (const ship of ships) {
    if (ship.side === side) continue;
    for (const c of [...ship.hand, ...ship.plans]) if (enemyOwned(c)) (unseen[owner(c)] ??= []).push(c);
  }
  for (const o of Object.keys(unseen)) unseen[o] = shuffle(sorted(unseen[o]));
  // Slots in a stable order: by holder, hand then Plans, by owner — not by where the real cards lie.
  for (const ship of ships) {
    if (ship.side === side) continue;
    const deal = (cards: string[]) => {
      const keep = cards.filter((c) => !enemyOwned(c));
      const owners = cards.filter(enemyOwned).map(owner).sort();
      return [...keep, ...owners.map((o) => unseen[o].pop()!)];
    };
    ship.hand = deal(ship.hand);
    ship.plans = deal(ship.plans);
  }
  for (const ship of ships) if (ship.side !== side) ship.deck = unseen[ship.code] ?? [];
  // «Игра в кости лжеца»: the enemy's secret pick — a random card of its guessed hand.
  const pend = s.pending;
  if (pend?.kind === 'choice') {
    for (const seat of Object.keys(pend.picks)) {
      const h = s.ships[seat];
      if (h.side !== side && h.hand.length > 0) {
        const n = pend.what === 'fist' ? Math.min(pend.picks[seat].split(',').filter(Boolean).length, h.hand.length) : 1;
        pend.picks[seat] = pend.what === 'fist' ? h.hand.slice(0, n).join(',') : h.hand[rng.int(h.hand.length)];
      }
    }
  }
  if (s.sea) {
    const peek = s.sea.peek;
    const known = peek && s.ships[peek.seat]?.side === side ? peek.n : 0;
    s.sea.deck = shuffle([...s.sea.deck.slice(0, known), ...sorted(s.sea.deck.slice(known))], known);
  }
  // A choice the enemy makes from cards only it sees (the top of its deck, the sea cards): the options are its own.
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

// ---------- the driver: a game where each side is an Agent

export type Answerer = (s: GameState) => Action;

export interface Agent {
  name: string;
  /** Plays the side's whole turn; pending decisions are answered by `answer` (each side by its own agent). */
  turn(s: GameState, data: GameData, answer: Answerer): GameState;
  /** The side's answer to the pending decision. */
  answer(s: GameState, data: GameData): Action;
}

function apply(s: GameState, a: Action, data: GameData): GameState | null {
  try {
    return applyAction(s, a, data).state;
  } catch (e) {
    if (e instanceof RuleError) return null;
    throw e;
  }
}

/** Answers every pending decision; `answer` decides who answers. */
export function settleWith(state: GameState, data: GameData, answer: Answerer): GameState {
  let s = state;
  let guard = 0;
  while (s.pending && !s.winner) {
    if (++guard > 500) throw new Error('settle: too many answers');
    const a = answer(s);
    const next = apply(s, a, data);
    // A refused answer (should not happen): the base bot answers instead.
    s = next ?? applyAction(s, botAnswer(s, data, newBotMemory(guard)), data).state;
  }
  return s;
}

/** The side's turn by a plan (a prefix of actions, then the base bot), as smart.ts playTurn, with own answerers. */
export function planTurn(state: GameState, data: GameData, plan: Plan, mem: BotMemory, answer: Answerer): GameState {
  let s = settleWith(state, data, answer);
  const turnOf = `${s.round}:${s.active}`;
  for (const a of plan.prefix) {
    if (s.winner) return s;
    s = apply(s, a, data) ?? s;
    s = settleWith(s, data, answer);
  }
  if (s.winner || `${s.round}:${s.active}` !== turnOf) return s;
  const turn = botTurn(s, data, mem.rng, plan.off);
  let next = turn.next();
  while (!next.done && !s.winner) {
    let error: string | undefined;
    const after = apply(s, next.value, data);
    if (after) s = after;
    else error = 'refused';
    s = settleWith(s, data, answer);
    next = turn.next({ state: s, error } as BotFeedback);
  }
  if (!s.winner && `${s.round}:${s.active}` === turnOf) throw new Error('planTurn: the turn did not end');
  return s;
}

/** The site's bot: its turn and its answers. */
export function baseAgent(off: BotOff, seed: number): Agent {
  const mem = newBotMemory(seed, off.tune ? off : undefined);
  return {
    name: 'base',
    turn: (s, data, answer) => planTurn(s, data, { label: 'база', prefix: [], off }, mem, answer),
    answer: (s, data) => botAnswer(s, data, mem),
  };
}

/** «Перебор» / «Эволюция» of smart.ts: the chooser plans the start of the turn, the base bot answers. */
export function chooserAgent(name: string, chooser: Chooser, seed: number, flag?: FlagChoice): Agent {
  const mem = newBotMemory(seed);
  const rng = createRng(seed ^ 0x51ed270b);
  const flagRng = createRng(seed ^ 0x3c6ef372);
  return {
    name,
    turn: (s, data, answer) => planTurn(s, data, chooser(settleWith(s, data, answer), data, rng), mem, answer),
    answer: (s, data) => (flag && flagAnswer(s, data, mem, flagRng, flag)) || botAnswer(s, data, mem),
  };
}

/** Window «Механики»: how «Перебор» decides to open «Ложный флаг» 3 — guesses of the hidden cards, games to the end. */
export interface FlagChoice {
  guesses: number;
  off: Record<Side, BotOff>;
}

/**
 * «Перебор» decides itself whether to open the flag: the base answer and «open the flag» are each played to the end of
 * the game by base bots on the same guesses; the one with more wins is taken (a tie — the base answer). Null when the
 * flag cannot be opened now.
 */
function flagAnswer(s: GameState, data: GameData, mem: BotMemory, rng: Rng, o: FlagChoice): Action | null {
  const p = s.pending;
  if (p?.kind !== 'reactions' || !s.r2?.l3?.trap?.flag) return null;
  const ctx = { s, data, rng: createRng(s.rng), events: [] };
  const seat = p.waiting.find((x) => !flagRefusal(ctx, x));
  if (!seat) return null;
  const base = botAnswer(clone(s), data, { ...mem, rng: createRng(s.rng ^ 0x7f4a7c15) });
  const other: Action = base.type === 'openFlag' ? { type: 'noReaction', seat: p.waiting[0] } : { type: 'openFlag', seat };
  const cands = [base, other];
  const side = s.ships[seat].side;
  const score = [0, 0];
  for (let g = 0; g < o.guesses; g++) {
    const world = determinize(s, side, rng);
    const seed = rng.int(0x7fffffff);
    cands.forEach((a, i) => {
      const after = apply(clone(world), a, data);
      if (!after) return;
      const w = after.winner ?? rollout(after, data, seed, o.off);
      score[i] += w === side ? 1 : w === 'НИЧЬЯ' ? 0.5 : 0;
    });
  }
  return score[1] > score[0] ? other : base;
}

export interface GameResult {
  winner: Side | 'НИЧЬЯ';
  rounds: number;
  state: GameState;
}

/** One game between two agents. */
export function playAgents(
  data: GameData,
  start: GameState,
  agents: Record<Side, Agent>,
  onTurn?: (before: GameState, after: GameState) => void,
): GameResult {
  const answer: Answerer = (s) => agents[pendingSide(s)].answer(s, data);
  let s = settleWith(start, data, answer);
  for (let i = 0; i < MAX_TURNS && !s.winner; i++) {
    const before = s;
    s = agents[s.active].turn(s, data, answer);
    onTurn?.(before, s);
  }
  return { winner: s.winner ?? 'НИЧЬЯ', rounds: s.round, state: s };
}

// ---------- rollouts

/** The base bots' answers, each side with its own numbers (BotOff.tune). */
const baseAnswer = (data: GameData, mem: BotMemory, off: Record<Side, BotOff>): Answerer => (s) => {
  mem.off = off[pendingSide(s)];
  return botAnswer(s, data, mem);
};

/**
 * Plays on with base bots: the current turn to its end (the base bot takes over in the middle of it), then `horizon`
 * more turns (0 — to the end of the game).
 */
export function rolloutFrom(state: GameState, data: GameData, seed: number, off: Record<Side, BotOff>, horizon: number): GameState {
  const mem = newBotMemory(seed);
  const answer = baseAnswer(data, mem, off);
  let s = settleWith(state, data, answer);
  const turns = horizon > 0 ? horizon + 1 : MAX_TURNS;
  for (let i = 0; i < turns && !s.winner; i++) s = planTurn(s, data, { label: 'база', prefix: [], off: off[s.active] }, mem, answer);
  return s;
}

/** The value of a position for `side`: 1 a win, 0 a loss, ½ a draw, else the weighted features through a sigmoid. */
export function value(s: GameState, data: GameData, side: Side, weights: number[], scale: number): number {
  if (s.winner) return s.winner === side ? 1 : s.winner === 'НИЧЬЯ' ? 0.5 : 0;
  return 1 / (1 + Math.exp(-evaluate(s, data, side, weights) / scale));
}

// ---------- candidates of the own turn

/** The base bot's next action in this state (a fresh base turn from here; refused actions are skipped). */
export function baseNext(state: GameState, data: GameData, off: BotOff): Action | null {
  const turn = botTurn(clone(state), data, createRng(state.rng ^ 0x3c6ef372), off);
  let next = turn.next();
  for (let i = 0; i < 60 && !next.done; i++) {
    if (apply(clone(state), next.value, data)) return next.value;
    next = turn.next({ state: clone(state), error: 'refused' } as BotFeedback);
  }
  return null;
}

/**
 * Every action of the side's turn worth trying now (some may be refused; the search drops those). `more` — also the other
 * ways to play a Repair and two Plans at once: only the strong bot, the slips of «Новичок» stay as they were.
 */
export function turnCandidates(state: GameState, data: GameData, off: BotOff, more = false): Cand[] {
  const s = state;
  const side = s.active;
  const bot = new TurnBot(clone(s), data, side, createRng(s.rng ^ 0x1b873593), off);
  const out: Cand[] = [];
  const add = (label: string, action: Action) => out.push({ label, action });
  const powder = bot.powder(side);
  const al = bot.alive(side);
  const enemies = bot.enemies();
  const name = (code: string) => bot.card(code).name;

  // Cards: Orders and Repairs of the ships afloat (hand and Plans) and of the captains of sunk ships.
  for (const p of bot.players(side)) {
    const captain = p.sunk;
    if (captain ? !bot.captainCanPlay(p) : bot.playsLeft(p) <= 0) continue;
    const as = captain ? al[0] : p;
    if (!as) continue;
    const seen = new Set<string>();
    for (const code of captain ? p.hand : [...p.hand, ...p.plans]) {
      const c = bot.card(code);
      if ((c.type !== 'ПРИКАЗ' && c.type !== 'РЕМОНТ') || c.cost > powder || seen.has(c.name)) continue;
      seen.add(c.name);
      const params = bot.cardParams(as, c);
      // Stream «Боты», 29.12: the ship a Repair goes to («Фонтан молодости», «Живые снасти») and where the cells go are
      // choices too: the base bot always mends the Guns first.
      if (more) for (const extra of repairChoices(c, params, al)) add(`карта ${p.code}: ${c.name} (${JSON.stringify(extra)})`, { type: 'playCard', seat: p.code, card: code, ...params, ...extra, regroup: false });
      add(`карта ${p.code}: ${c.name}${params.target ? ` → ${params.target}` : ''}`, { type: 'playCard', seat: p.code, card: code, ...params, regroup: false });
      // Other targets among the enemy ships.
      if (params.target && s.ships[params.target]?.side !== side) {
        for (const e of [...enemies, ...bot.captains(bot.enemy)]) {
          if (e.code !== params.target) add(`карта ${p.code}: ${c.name} → ${e.code}`, { type: 'playCard', seat: p.code, card: code, ...params, target: e.code, regroup: false });
        }
      }
    }
    // The ship's own Legend card.
    if (!captain && p.legend && !off.has(`legend:${p.code}`)) {
      const L = bot.card(`${p.code}-Л`);
      if (L.type === 'ПРИКАЗ' && L.cost <= powder) {
        const t = bot.cardParams(p, L).target;
        add(`Легенда корабля ${p.code}${t ? ` → ${t}` : ''}`, { type: 'playLegend', seat: p.code, target: t });
        if (t) for (const e of enemies) if (e.code !== t) add(`Легенда корабля ${p.code} → ${e.code}`, { type: 'playLegend', seat: p.code, target: e.code });
      }
    }
  }

  // Volleys: every shooter at every enemy, plain or with each Charge it may use.
  for (const x of al) {
    if (x.tracks.guns <= 0 || x.submerged || x.parley || x.adrift || bot.volleyed(x)) continue;
    if (powder < shipData(data, x.code).volleyCost) continue;
    const opts = bot.chargeOptions(x);
    for (const e of enemies) {
      if (bot.sea() === 'fog' && e.pos !== x.pos) continue;
      for (const o of opts) {
        const a: Action = { type: 'volley', ship: x.code, target: e.code };
        if (o.card) Object.assign(a, { charge: o.card, chargeFrom: o.holder!.code });
        add(`залп ${x.code}→${e.code}${o.card ? ` + ${name(o.card)}` : ''}`, a);
      }
    }
  }

  // Sales (one per seat a turn) and cards given to the ally (one per seat a turn).
  for (const p of bot.players(side)) {
    const seen = new Set<string>();
    for (const code of p.hand) {
      const n = name(code);
      if (seen.has(n)) continue;
      seen.add(n);
      if (!s.turn.sold.includes(p.code)) add(`продать ${p.code}: ${n}`, { type: 'sell', seat: p.code, card: code });
      if (!p.sunk && al.length === 2 && !s.turn.passed.includes(p.code)) add(`передать ${p.code}: ${n}`, { type: 'pass', seat: p.code, card: code });
    }
  }

  // Ship abilities and the team's moves.
  if (al.length === 2) add('перестроиться', { type: 'regroup', side });
  for (const x of al) {
    if (hasAbility(data, x, ABILITY.sword)) add(`Меч ${x.code}`, { type: 'sword', ship: x.code });
    if (hasAbility(data, x, ABILITY.dive) && !x.submerged) add(`нырнуть ${x.code}`, { type: 'dive', ship: x.code });
    if (hasAbility(data, x, ABILITY.treasury)) add(`Казна ${x.code}`, { type: 'treasury', ship: x.code });
    if (x.fires > 0 && x.hand.length > 0) {
      const c = [...x.hand].sort((a, b) => bot.keepValue(x, a) - bot.keepValue(x, b))[0];
      add(`тушить ${x.code}: ${name(c)}`, { type: 'extinguish', seat: x.code, card: c });
    }
  }
  for (const l of legendPlans(s, data, side)) add(l.label, l.action);
  fieldCandidates(s, data, side, al, enemies, add);

  // The end of the turn, with the Plans of the Black Pearl: as the base bot, none, or one card.
  const pearl = al.find((x) => hasAbility(data, x, ABILITY.madPlan));
  if (pearl && pearl.hand.length > 0 && pearl.plans.length < data.rules.plansMax) {
    add('конец хода', { type: 'endTurn', side, plans: basePlans(bot, pearl, data) });
    add('конец хода без Планов', { type: 'endTurn', side });
    const seen = new Set<string>();
    for (const c of pearl.hand) {
      if (seen.has(name(c))) continue;
      seen.add(name(c));
      add(`конец хода, в План: ${name(c)}`, { type: 'endTurn', side, plans: [c] });
    }
    // Two Plans at once: the best three cards for a Plan in pairs.
    if (more && pearl.plans.length + 2 <= data.rules.plansMax) {
      const best = [...pearl.hand].sort((a, b) => bot.planValue(b) - bot.planValue(a)).slice(0, 3);
      best.forEach((a, i) => best.slice(i + 1).forEach((b) => add(`конец хода, в План: ${name(a)}, ${name(b)}`, { type: 'endTurn', side, plans: [a, b] })));
    }
  } else add('конец хода', { type: 'endTurn', side });
  return out;
}

/** Other ways to play a Repair: the other ship of the team, all cells to the Hull. */
function repairChoices(c: CardInstance, params: { ship?: string }, al: ShipState[]): Partial<CardParams>[] {
  const out: Partial<CardParams>[] = [];
  for (const op of c.fx.ops ?? []) {
    if (op[0] === 'repair_track_any') for (const x of al) if (x.code !== params.ship) out.push({ ship: x.code });
    if (op[0] === 'repair_self' || op[0] === 'repair_ally') out.push({ repair: { hull: Number(op[1]) } });
  }
  return out;
}

/**
 * Window «Боты и баланс»: the moves of the field (field.ts) — every Manoeuvre and the Pearl's own step on the three
 * columns (Д), every cell of «Дистанция» (В), the hook at every enemy and cutting the ropes («Сцепка», Е2), and the
 * Sword at every enemy and cell. Refused ones are dropped by the search, as all candidates.
 */
function fieldCandidates(s: GameState, data: GameData, side: Side, al: ShipState[], enemies: ShipState[], add: (label: string, a: Action) => void): void {
  const f = s.redesign?.field;
  if (!f || f.kind === 'open') return;
  if (f.kind === 'sea') return seaCandidates(s, data, side, al, enemies, add);
  const cells = [0, 1, 2];
  if (f.kind === 'range' && al[0]) for (const to of cells) add(`дистанция → ${to}`, { type: 'bfMove', side, ship: al[0].code, to });
  for (const x of al) {
    if (f.kind === 'grid3') {
      for (const to of cells) {
        if (to === x.pos) continue;
        add(`манёвр ${x.code} → ${to}`, { type: 'bfMove', side, ship: x.code, to });
        if (f.pearl === 'extra') add(`шаг Жемчужины ${x.code} → ${to}`, { type: 'bfMove', side, ship: x.code, to, pearl: true });
      }
    }
    if (f.kind === 'hook') {
      add(`рубить концы ${x.code}`, { type: 'bfHook', side, ship: x.code });
      for (const e of enemies) add(`крюк ${x.code} → ${e.code}`, { type: 'bfHook', side, ship: x.code, target: e.code });
    }
    if (!hasAbility(data, x, ABILITY.sword)) continue;
    if (f.kind === 'grid3') for (const e of enemies) for (const to of cells) add(`Меч ${x.code}: ${e.code} → ${to}`, { type: 'sword', ship: x.code, target: e.code, to });
    if (f.kind === 'hook') for (const e of enemies) add(`Меч ${x.code}: ${e.code}`, { type: 'sword', ship: x.code, target: e.code });
    if (f.kind === 'range') for (const to of cells) add(`Меч ${x.code}: дистанция → ${to}`, { type: 'sword', ship: x.code, to });
  }
}

/**
 * Window «Боты и баланс»: the sea map of the window «Поле и мир» (seaPlay.ts, field kind 'sea'): a move of each ship
 * to every zone it can reach by water, the turn on the spot (the proba «pole»), a flag over the fort or the galleon instead of the Volley, and the Sword moving an enemy to a zone
 * next to it. Refused ones (too far, reefs, shoals, the team's limit) are dropped by the search.
 */
function seaCandidates(s: GameState, data: GameData, side: Side, al: ShipState[], enemies: ShipState[], add: (label: string, a: Action) => void): void {
  const map = seaMapOf(s);
  // «Клетки»: the Pearl goes 3 cells, one more with «Попутный ветер» or from «Пассат».
  const far = map.grid === 'hex' ? 5 : 3;
  for (const x of al) {
    map.dist[x.pos]?.forEach((d, to) => {
      if (d >= 1 && d <= far) add(`ход ${x.code} → зона ${to}`, { type: 'bfMove', side, ship: x.code, to });
    });
    if (seaRulesOf(s)?.bow) add(`разворот ${x.code}`, { type: 'seaTurn', side, ship: x.code });
    add(`форт ${x.code}`, { type: 'seaFort', side, ship: x.code });
    if (!hasAbility(data, x, ABILITY.sword)) continue;
    for (const e of enemies) {
      map.dist[e.pos]?.forEach((d, to) => {
        if (d === 1) add(`Меч ${x.code}: ${e.code} → зона ${to}`, { type: 'sword', ship: x.code, target: e.code, to });
      });
    }
  }
}

/** The Plans the base bot makes at the end of its turn (bot.ts makePlans). */
function basePlans(bot: TurnBot, p: ShipState, data: GameData): string[] | undefined {
  const hand = [...p.hand];
  const out: string[] = [];
  while (p.plans.length + out.length < data.rules.plansMax && hand.length > 0) {
    const c = maxBy(hand, (x) => bot.planValue(x))!;
    if (bot.planValue(c) < 0) break;
    hand.splice(hand.indexOf(c), 1);
    out.push(c);
  }
  return out.length > 0 ? out : undefined;
}

// ---------- candidates of the answers in the enemy turn

export function answerCandidates(state: GameState, data: GameData, mem: BotMemory): Cand[] {
  const s = state;
  const p = s.pending!;
  const out: Cand[] = [{ label: 'база', action: botAnswer(clone(s), data, { ...mem, rng: createRng(s.rng ^ 0x7f4a7c15) }) }];
  const add = (label: string, action: Action) => out.push({ label, action });
  switch (p.kind) {
    case 'reactions': {
      const ctx = { s, data, rng: createRng(s.rng), events: [] };
      for (const seat of p.waiting) {
        const seen = new Set<string>();
        for (const o of legalReactions(ctx, seat)) {
          const n = cardByCode(data, o.card).name;
          if (seen.has(n)) continue;
          seen.add(n);
          add(`Реакция ${seat}: ${n}`, { type: 'react', seat, card: o.card });
        }
        if (s.redesign?.cover || sideCoverOf(s, p.side)) add(`прикрыть ${seat}`, { type: 'cover', seat });
        if (s.redesign?.holdFire) add(`ответный залп ${seat}`, { type: 'holdShot', seat });
        if (s.r2?.l3?.trap?.flag && !flagRefusal(ctx, seat)) add(`открыть флаг ${seat}`, { type: 'openFlag', seat });
        if (s.leg && !legAnswerRefusal(ctx, seat, p.window)) {
          add(`ответить Легендой ${seat}`, { type: 'legendyAnswer', seat });
          if (s.leg.depth) add(`ответить Легендой ${seat} по Пушкам`, { type: 'legendyAnswer', seat, aim: 'guns' });
        }
      }
      add('без Реакции', { type: 'noReaction', seat: p.waiting[0] });
      break;
    }
    case 'jack':
      add('Джек ускользает', { type: 'jack', play: true });
      add('Джек остаётся', { type: 'jack', play: false });
      break;
    case 'choice': {
      const seat = p.waiting[0];
      const holder = s.ships[seat];
      const singles: string[] = p.what === 'spy' ? [...p.options] : p.what === 'bell' || p.what === 'toPlan' || p.what === 'pass' || p.what === 'dice' ? [...holder.hand] : [];
      if (p.what === 'boat' || p.what === 'deal') singles.push(...p.options);
      // «Поднять со дна»: the discard may be long — the dearest cards only.
      if (p.what === 'raise') singles.push(...[...p.options].sort((x, y) => cardByCode(data, y).v - cardByCode(data, x).v).slice(0, 4));
      if (p.what === 'fist') {
        const cheap = [...holder.hand].sort((a, b) => cardByCode(data, a).v - cardByCode(data, b).v);
        for (let n = 0; n <= fistMax(s, seat); n++) add(`в кулак ${seat}: ${n}`, { type: 'choose', seat, cards: cheap.slice(0, n) });
      }
      for (const c of new Set(singles)) add(`выбор ${seat}: ${c}`, { type: 'choose', seat, cards: [c] });
      if (p.what === 'compass' && p.options.length >= 2) {
        const o = p.options;
        for (let i = 0; i < o.length; i++) for (let j = 0; j < o.length; j++) if (i !== j) add(`компас ${o[i]}/${o[j]}`, { type: 'choose', seat, cards: [o[i], o[j]] });
      }
      break;
    }
    case 'tortuga': {
      const side = p.waiting[0];
      const pl = aliveShips(s, side).length > 0 ? [...aliveShips(s, side)] : [];
      for (let n = 0; n <= data.rules.seaTortuga; n++) {
        const draws: Record<string, number> = {};
        for (let i = 0; i < n && pl.length; i++) draws[pl[i % pl.length].code] = (draws[pl[i % pl.length].code] ?? 0) + 1;
        add(`Тортуга ${n}`, { type: 'tortuga', side, draws });
      }
      break;
    }
  }
  return out;
}

// ---------- the search

export interface AheadOptions {
  /** Rollouts per decision (shared by the candidates, sequential halving). */
  budget: number;
  /** Turns played after the current one before the position is scored; 0 — to the end of the game. */
  horizon: number;
  /** Weights of the position (smart.ts WEIGHT_NAMES) and the scale of the sigmoid. */
  weights: number[];
  scale: number;
  /** Stream «Боты», 29.12: «Характеры капитанов» — the chance of winning (0…1) one point of captainLikes is worth. */
  taste?: number;
  /** Stream «Боты», 29.12: the additional candidates of turnCandidates. */
  more?: boolean;
  /** Candidates tried at most (the base bot's choice always among them). */
  maxCandidates: number;
  /** Search the decisions in the enemy turn too (Reactions, «Джек», choices); else the base bot answers. */
  answers: boolean;
  /** The base bot switches of each side (as in smart-bots.ts). */
  off: Record<Side, BotOff>;
  /** Optional cap on the thinking time of one turn, ms (makes games depend on the machine's speed; off in tournaments). */
  msPerTurn?: number;
  /**
   * Window «Боты и баланс», the search for holes: kinds of actions the bot does not try in its own turn ('pass', 'sell',
   * 'treasury', 'legend', 'bfHook', …: kindOf of the action). Empty by default — the bot as it is.
   */
  ban?: string[];
  /** Window «Боты и баланс», the critic's checks (off by default): skip a guess where the candidate is refused instead of
   *  scoring it −1; the margin the base bot's choice must be beaten by (1e-6 — only ties). */
  skipRefused?: boolean;
  baseMargin?: number;
  /** Statistics for the report. */
  stats?: AheadStats;
}

export interface AheadStats {
  decisions: number;
  rollouts: number;
  /** How often the chosen action is not the base bot's, by kind. */
  differs: Record<string, number>;
  /** The labels of the non-base choices (kind → label → count), for the holes. */
  picks: Record<string, Record<string, number>>;
  legend: { round: number; side: Side; label: string }[];
}

export const newStats = (): AheadStats => ({ decisions: 0, rollouts: 0, differs: {}, picks: {}, legend: [] });

/** Defaults: 2 turns ahead and the weighted position beat playing to the end (stronger and faster, quick runs of 09.12). */
export const AHEAD_DEFAULT: Omit<AheadOptions, 'off'> = { budget: 48, horizon: 2, weights: BASE_WEIGHTS, scale: 4, maxCandidates: 16, answers: true };

const same = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Chooses among the candidates: the worlds are the side's guesses; each candidate is played in the same worlds, the
 * worse half dropped after each round. Index 0 (the base bot's choice) wins ties.
 */
export function choose(state: GameState, data: GameData, side: Side, cands: Cand[], o: AheadOptions, rng: Rng, deadline?: number): number {
  if (cands.length <= 1) return 0;
  const worlds: { s: GameState; seed: number }[] = [];
  const world = (i: number) => {
    while (worlds.length <= i) worlds.push({ s: determinizeFor(state, side, rng, data), seed: rng.int(0x7fffffff) });
    return worlds[i];
  };
  const sum = new Array(cands.length).fill(0);
  const liked = cands.map((c) => (o.taste ? o.taste * captainLikes(state, data, c.action) : 0));
  const n = new Array(cands.length).fill(0);
  let alive = cands.map((_, i) => i);
  const rounds = Math.max(1, Math.ceil(Math.log2(cands.length)));
  // Window «Боты и баланс»: past the deadline stop at once, the best mean among the tried (the base choice is tried first).
  const late = () => deadline !== undefined && Date.now() > deadline;
  // Stream «Боты», 29.12: a slow device cannot try them all in the time given. After the base choice the bot knows what one
  // guess costs and keeps as many candidates as it can compare properly (they stand in a random order, see prune).
  let limit = alive.length;
  const began = Date.now();
  for (let r = 0; r < rounds && alive.length > 1; r++) {
    // At least 2 worlds a candidate a round: one world decides too much by luck (the critic's review).
    const per = Math.max(2, Math.floor(o.budget / (alive.length * rounds)));
    for (const [at, i] of alive.entries()) {
      if (at >= limit) break;
      if (late()) return alive.filter((x) => n[x] > 0).sort((a, b) => sum[b] / n[b] + liked[b] - sum[a] / n[a] - liked[a])[0] ?? alive[0];
      for (let k = 0; k < per && !(k && late()); k++) {
        const w = world(n[i]);
        const after = apply(clone(w.s), cands[i].action, data);
        // Refused in this guess (its legality hangs on hidden cards): −1 by default; with `skipRefused` the guess is skipped.
        if (!after && o.skipRefused) continue;
        const v = after ? value(rolloutFrom(after, data, w.seed, o.off, o.horizon), data, side, o.weights, o.scale) : -1;
        sum[i] += v;
        n[i]++;
        if (o.stats) o.stats.rollouts++;
      }
      if (deadline !== undefined && r === 0 && at === 0) {
        const guesses = (deadline - Date.now()) / Math.max(0.2, (Date.now() - began) / per);
        limit = Math.min(limit, Math.max(4, Math.floor(guesses / 5)));
      }
    }
    alive = alive.slice(0, limit);
    const mean = (i: number) => (n[i] ? sum[i] / n[i] + liked[i] : -2) + (i === 0 ? (o.baseMargin ?? 1e-6) : 0);
    alive.sort((a, b) => mean(b) - mean(a));
    if (deadline !== undefined && Date.now() > deadline) return alive[0];
    alive = alive.slice(0, Math.ceil(alive.length / 2));
  }
  return alive[0];
}

/** Keeps the base choice and a random sample of the other candidates; drops duplicates and refused actions. */
export function prune(state: GameState, data: GameData, cands: Cand[], max: number, rng: Rng): Cand[] {
  const out: Cand[] = [];
  for (const c of cands) {
    if (out.some((x) => same(x.action, c.action))) continue;
    if (!apply(clone(state), c.action, data)) continue;
    out.push(c);
  }
  const [base, ...rest] = out;
  for (let i = rest.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return base ? [base, ...rest.slice(0, max - 1)] : rest.slice(0, max);
}

const kindOf = (a: Action) => (a.type === 'legend2' || a.type === 'legend3' || a.type === 'legendy' ? 'legend' : a.type);

/**
 * Window «Боты и баланс», the search for levers: is the action banned — by its kind (`sell`, `dive`, …) or, for a card
 * played or answered with (`playCard`, `react`), by the card's name (`card:Жатва`). Card bans also act on answers.
 */
function isBanned(o: AheadOptions, data: GameData, a: Action, answers = false): boolean {
  if (!o.ban?.length) return false;
  if (!answers && o.ban.includes(kindOf(a))) return true;
  if ((a.type === 'playCard' || a.type === 'react') && o.ban.some((b) => b.startsWith('card:'))) {
    try {
      return o.ban.includes(`card:${cardByCode(data, a.card).name}`);
    } catch {
      return false;
    }
  }
  return false;
}

function note(o: AheadOptions, state: GameState, side: Side, picked: Cand, base: Cand | undefined): void {
  const st = o.stats;
  if (!st) return;
  st.decisions++;
  const k = kindOf(picked.action);
  if (k === 'legend') st.legend.push({ round: state.round, side, label: picked.label });
  if (base && same(base.action, picked.action)) return;
  st.differs[k] = (st.differs[k] ?? 0) + 1;
  const key = picked.label.replace(/[ЖМИГ](?=→|:| |$)/g, 'X');
  (st.picks[k] ??= {})[key] = (st.picks[k][key] ?? 0) + 1;
}

/** One decision of the own turn: the chosen candidate, or null when nothing is allowed. */
export function turnDecision(s: GameState, data: GameData, o: AheadOptions, rng: Rng, deadline?: number): Cand | null {
  const side = s.active;
  // The candidates come from a guess, not the real state: the base bot reads the enemy hands for some targets.
  const guess = determinizeFor(s, side, rng, data);
  const base = baseNext(guess, data, o.off[side]);
  const all = [...(base ? [{ label: 'база', action: base }] : []), ...turnCandidates(guess, data, o.off[side], o.more)].filter((c) => !isBanned(o, data, c.action));
  // Checked on the guess, not the real state: what is allowed must not tell anything hidden.
  const cands = prune(guess, data, all, o.maxCandidates, rng);
  if (cands.length === 0) return null;
  const out = deadline !== undefined && Date.now() > deadline ? 0 : choose(s, data, side, cands, o, rng, deadline);
  note(o, s, side, cands[out], base ? cands[0] : undefined);
  return cands[out];
}

/** The bot «Наперёд». */
export function aheadAgent(o: AheadOptions, seed: number, name = 'ahead'): Agent {
  const rng = createRng(seed ^ 0x2f6b1a3d);
  const mem = newBotMemory(seed ^ 0x6a09e667);
  return {
    name,
    turn(state, data, answer) {
      let s = settleWith(state, data, answer);
      const side = s.active;
      const turnOf = `${s.round}:${side}`;
      const deadline = o.msPerTurn ? Date.now() + o.msPerTurn : undefined;
      for (let step = 0; step < 60 && !s.winner && `${s.round}:${s.active}` === turnOf; step++) {
        const pick = turnDecision(s, data, o, rng, deadline);
        const after = pick && apply(s, pick.action, data);
        // Nothing allowed, or refused in the real game (should not happen): the base bot finishes the turn below.
        if (!after) break;
        s = settleWith(after, data, answer);
      }
      // A turn that did not end within the step guard: the base bot finishes it.
      if (!s.winner && `${s.round}:${s.active}` === turnOf) s = planTurn(s, data, { label: 'база', prefix: [], off: o.off[side] }, mem, answer);
      return s;
    },
    answer(s, data) {
      if (!o.answers) return botAnswer(s, data, mem);
      const side = pendingSide(s);
      const guess = determinizeFor(s, side, rng, data);
      const cands = prune(guess, data, answerCandidates(guess, data, mem).filter((c) => !isBanned(o, data, c.action, true)), o.maxCandidates, rng);
      if (cands.length === 0) return botAnswer(s, data, mem);
      const out = choose(s, data, side, cands, o, rng);
      note(o, s, side, cands[out], cands[0]);
      return cands[out].action;
    },
  };
}
