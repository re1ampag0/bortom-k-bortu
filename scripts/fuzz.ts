// Random legal play (bug hunt, docs/review/bugs-2026-12.md): many games where every move is a random action the
// engine accepts — not a smart bot, so rare places get reached. After every action the invariants are checked.
//   npm run fuzz -- --games 10000 --seed 1
//   npm run fuzz -- --config full --games 2000 --seed 1   — the same with the rules behind the flags (battlefield-configs)
//   npm run fuzz -- --sea zK --map archipelago --games 1000 — on the sea map (pole-mir-configs)
// A failure is printed as «seed S, action N» with the action; `--only S` replays one game and prints its actions.
import raw from '../data/game-data.json';
import { TRACKS, loadGameData } from '../src/engine/data';
import { choiceFor } from '../src/engine/cards';
import { applyAction, createGame } from '../src/engine/engine';
import { legalReactions } from '../src/engine/reactions';
import { createRng, type Rng } from '../src/engine/rng';
import {
  RuleError,
  TRACK_MIN,
  aliveShips,
  cardByCode,
  seatShip,
  seatsOf,
  type Action,
  type GameEvent,
  type GameState,
  type Redesign,
  type Variant,
} from '../src/engine/state';
import { BF_CONFIGS } from './battlefield-configs';
import { MEH_CONFIGS } from './mehaniki-configs';
import { seaRedesign } from './pole-mir-configs';
import type { GameData } from '../src/engine/types';

const data: GameData = loadGameData(raw);

const pick = <T>(rng: Rng, items: readonly T[]): T | undefined => (items.length ? items[rng.int(items.length)] : undefined);

/** An answer to the pending decision; sometimes a wrong one (the engine must refuse it). */
function randomAnswer(s: GameState, rng: Rng): Action {
  const p = s.pending!;
  if (p.kind === 'choice') {
    const seat = pick(rng, p.waiting)!;
    const c = choiceFor(s, seat)!;
    const count = rng.next() < 0.95 ? c.count : rng.int(3);
    return { type: 'choose', seat, cards: rng.shuffle([...c.from]).slice(0, count) };
  }
  if (p.kind === 'jack') return { type: 'jack', play: rng.next() < 0.6 };
  if (p.kind === 'tortuga') {
    const side = pick(rng, p.waiting)!;
    const seats = seatsOf(s, side).map((x) => x.code);
    const draws: Record<string, number> = {};
    for (const seat of seats) draws[seat] = rng.int(2);
    return { type: 'tortuga', side, draws };
  }
  if (rng.next() < 0.03) return { type: 'closeWindow' };
  const seat = pick(rng, p.waiting);
  if (!seat) return { type: 'closeWindow' };
  const ctx = { s, data, rng: createRng(1), events: [] as GameEvent[] };
  const options = legalReactions(ctx, seat);
  if (options.length > 0 && rng.next() < 0.55) return { type: 'react', seat, card: pick(rng, options)!.card };
  if (rng.next() < 0.05) return { type: 'react', seat, card: pick(rng, s.ships[seat].hand) ?? 'Ж-01' };
  return { type: 'noReaction', seat };
}

function randomAction(s: GameState, rng: Rng, perTurn: number): Action {
  if (s.pending) return randomAnswer(s, rng);
  const side = s.active;
  const seats = seatsOf(s, side);
  const enemies = Object.values(s.ships).filter((x) => x.side !== side);
  const anyShip = Object.values(s.ships);
  const seat = pick(rng, seats)!;
  if (perTurn > 60 || rng.next() < 0.07) {
    const pearl = s.ships['Ж'];
    const plans = side === 'ПИРАТЫ' && rng.next() < 0.6 ? rng.shuffle([...pearl.hand]).slice(0, rng.int(3)) : undefined;
    return { type: 'endTurn', side, plans };
  }
  const own = seatShip(s, seat.code);
  const cards = [...seat.hand, ...seat.plans];
  const card = pick(rng, cards);
  // With the rules of the redesign on (--config), three more rolls give its actions; without it the sequence is as before.
  const roll = rng.int(s.redesign ? 23 : 20);
  if (roll >= 20) return redesignAction(s, rng, roll - 20);
  if (roll < 8 && card) {
    const c = cardByCode(data, card);
    if (c.type === 'ЗАРЯД') {
      return {
        type: 'volley',
        ship: own?.code ?? seat.code,
        target: pick(rng, enemies)!.code,
        charge: card,
        ...(own && own.code !== seat.code ? { chargeFrom: seat.code } : {}),
        paid: c.fx.paid ? rng.int(4) : undefined,
        heart: rng.next() < 0.1,
      };
    }
    const ally = seats.find((x) => x.code !== seat.code);
    return {
      type: 'playCard',
      seat: seat.code,
      card,
      target: rng.next() < 0.95 ? pick(rng, enemies)?.code : undefined,
      ship: rng.next() < 0.4 ? pick(rng, [seat, ...(ally ? [ally] : [])])!.code : undefined,
      repair: rng.next() < 0.3 ? { [pick(rng, TRACKS)!]: rng.int(3), hull: rng.int(2) } : undefined,
      souls: rng.next() < 0.3 ? rng.int(4) : undefined,
      regroup: rng.next() < 0.6,
    };
  }
  switch (roll) {
    case 8:
    case 9:
    case 10:
      return { type: 'volley', ship: pick(rng, anyShip)!.code, target: pick(rng, enemies)!.code, heart: rng.next() < 0.25 };
    case 11:
      return { type: 'sell', seat: seat.code, card: card ?? 'Ж-01' };
    case 12:
      return { type: 'pass', seat: seat.code, card: card ?? 'Ж-01' };
    case 13:
      return { type: 'regroup', side };
    case 14:
      return { type: 'extinguish', seat: seat.code, card: card ?? 'Ж-01' };
    case 15:
      return { type: 'playLegend', seat: seat.code, target: pick(rng, enemies)!.code };
    case 16:
      return { type: (['dive', 'sword', 'treasury'] as const)[rng.int(3)], ship: pick(rng, anyShip)!.code };
    case 17:
      return { type: 'souls', ship: seat.code, track: rng.next() < 0.5 ? 'hull' : 'crew' };
    default:
      return { type: 'volley', ship: own?.code ?? seat.code, target: pick(rng, enemies)!.code };
  }
}

/** A random action of the rules behind the flags (team Legend 3, the Manoeuvre and the hook of the field). */
function redesignAction(s: GameState, rng: Rng, roll: number): Action {
  const side = s.active;
  const seats = seatsOf(s, side);
  const seat = pick(rng, seats)!;
  const own = Object.values(s.ships).filter((x) => x.side === side);
  const anyShip = Object.values(s.ships);
  if (roll === 0) {
    const hands = seats.flatMap((x) => x.hand);
    return {
      type: 'legend3',
      seat: seat.code,
      full: rng.next() < 0.5,
      target: rng.next() < 0.9 ? pick(rng, anyShip)?.code : undefined,
      cards: rng.next() < 0.7 ? rng.shuffle([...hands]).slice(0, rng.int(4)) : undefined,
      n: rng.next() < 0.3 ? rng.int(4) : undefined,
    };
  }
  // On the sea map a cell is a zone (up to ~15 of them); on the other fields 0–2 (and one too many).
  const sea = s.redesign?.field?.kind === 'sea';
  if (roll === 1) return { type: 'bfMove', side, ship: pick(rng, own)!.code, to: rng.int(sea ? 16 : 4), pearl: rng.next() < 0.3 };
  if (sea && rng.next() < 0.5) return { type: 'seaFort', side, ship: pick(rng, own)!.code };
  return { type: 'bfHook', side, ship: pick(rng, own)!.code, target: pick(rng, anyShip)?.code };
}

/** Broken invariants of the state after an action (`before` — the state before it, `events` — what it did). */
export function invariants(before: GameState, s: GameState, action: Action, events: GameEvent[]): string[] {
  const out: string[] = [];
  const bad = (what: string) => out.push(what);
  for (const [side, team] of Object.entries(s.teams)) {
    if (team.powder < 0 || team.powder > data.econ.cap) bad(`${side}: Порох ${team.powder}`);
  }
  for (const ship of data.ships) {
    const x = s.ships[ship.code];
    for (const track of TRACKS) {
      const v = x.tracks[track];
      if (v < (track === 'hull' ? 0 : TRACK_MIN[track]) || v > ship[track]) bad(`${ship.code} ${track} ${v}`);
    }
    const jack = s.pending?.kind === 'jack' && s.pending.ship === ship.code;
    // Behind the flags a ship may stay afloat at Hull 0: «Последний бой» (burning), «Пробоина» (adrift).
    const afloatAtZero = !x.sunk && x.tracks.hull === 0 && (x.burning || x.adrift);
    if (!(x.sunk === (x.tracks.hull === 0) || (jack && !x.sunk) || afloatAtZero)) bad(`${ship.code}: sunk ${x.sunk}, hull ${x.tracks.hull}`);
    if (x.plans.length > data.rules.plansMax) bad(`${ship.code}: Планов ${x.plans.length}`);
    if (x.fires < 0 || x.fires > data.rules.maxFires) bad(`${ship.code}: Пожаров ${x.fires}`);
    if (x.souls < 0 || x.souls > (ship.souls ?? 0)) bad(`${ship.code}: Душ ${x.souls}`);
    if (x.sunk && (x.fires > 0 || x.submerged || x.plans.length > 0 || x.legend)) bad(`${ship.code}: утонул, но Пожары/под водой/Планы/Легенда`);
    if (x.submerged && x.fires > 0) bad(`${ship.code}: под водой с Пожаром`);
    const limit = s.turn.limit[ship.code];
    // И3 «Одна команда на двоих» (behind the flag): the limit is the team's; one ship at most its own + sharedCap.
    const shared = s.redesign?.team?.sharedCrew;
    const own = limit === undefined ? undefined : limit + (shared ? (s.redesign?.team?.sharedCap ?? Infinity) : 0);
    if (own !== undefined && (s.turn.played[ship.code] ?? 0) > own) bad(`${ship.code}: сыграно ${s.turn.played[ship.code]} при лимите ${own}`);
  }
  if (s.redesign?.team?.sharedCrew) {
    for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as const) {
      // All the team's ships: a ship that sank after playing (end of «Последний бой») keeps its plays and its share.
      const ships = Object.values(s.ships).filter((x) => x.side === side);
      const limit = ships.reduce((n, x) => n + (s.turn.limit[x.code] ?? 0), 0);
      const played = ships.reduce((n, x) => n + (s.turn.played[x.code] ?? 0), 0);
      if (played > limit) bad(`${side}: сыграно ${played} при общем лимите ${limit}`);
    }
  }
  if (!s.pending && !s.winner && (s.queue.length > 0 || s.volley || s.card)) bad('движок остановился, не доделав шаги');
  if (s.winner && (s.pending || s.queue.length > 0)) bad('партия окончена, но движок чего-то ждёт');
  if (!s.winner) {
    for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as const) if (aliveShips(s, side).length === 0) bad(`${side}: нет кораблей, а победителя нет`);
  }
  if (s.round > data.rules.maxRounds) bad(`раунд ${s.round}`);
  // A ship under water is not hit by the enemy's Volleys or cards (14.8, Q14).
  for (const e of events) {
    if (e.type === 'hit' && before.ships[e.target].submerged && s.ships[e.target].submerged) bad(`Залп по ${e.target} под водой`);
    // Sea cards act on it as usual (Q14): they come with «Ход окончен» (a new round) or «Меч Тритона» in «Рифы»;
    // in its own turn it may take damage from its own moves («Рифы», «Кукла вуду»).
    const seaOnly = ['endTurn', 'jack', 'tortuga', 'sword'].includes(action.type);
    const x = before.ships[e.type === 'damage' ? e.ship : 'Ж'];
    if (e.type === 'damage' && x.submerged && before.active !== x.side && !seaOnly) bad(`урон по ${e.ship} под водой от действия ${action.type}`);
  }
  // Drawing at the start of a turn: up to 5 with the Plans, unless the deck and the discard ran out (5.5).
  const started = events.findIndex((e) => e.type === 'turnStarted');
  if (started >= 0 && !s.pending && !s.winner) {
    for (const seat of seatsOf(s, s.active)) {
      const held = seat.hand.length + seat.plans.length;
      const drew = events.slice(started).some((e) => e.type === 'drew' && e.seat === seat.code);
      // «На абордаж» with boardDrawCost (behind the flags): cards put in a fist are drawn that many fewer.
      const less = before.r2?.l3?.drawLess?.[seat.code] ?? 0;
      if (held < data.rules.hand - less && seat.deck.length + seat.discard.length > 0) bad(`${seat.code}: после добора ${held} карт, а колода не пуста`);
      if (drew && held > data.rules.hand) bad(`${seat.code}: добрал до ${held}`);
    }
  }
  return out;
}

export interface FuzzResult {
  seed: number;
  actions: number;
  rounds: number;
  winner: string | null;
  failure: string | null;
  /** Index of the failing action among the applied ones and the action itself. */
  at: number | null;
  action: Action | null;
  counts: Record<string, number>;
}

/** One random game; stops at the first broken invariant or exception. */
export function fuzzGame(
  seed: number,
  variant: Variant,
  log?: (a: Action, state: GameState, events: GameEvent[]) => void,
  redesign?: Redesign,
): FuzzResult {
  const rng = createRng(seed ^ 0x2f6b1a3d);
  let s = createGame(data, { seed, variant, pauseEmptyWindows: rng.next() < 0.2, ...(redesign ? { redesign } : {}) }).state;
  const counts: Record<string, number> = {};
  const count = (k: string) => (counts[k] = (counts[k] ?? 0) + 1);
  let applied = 0;
  let perTurn = 0;
  let turnKey = '';
  for (let step = 0; step < 40000; step++) {
    if (s.winner) return { seed, actions: applied, rounds: s.round, winner: s.winner, failure: null, at: null, action: null, counts };
    const key = `${s.round}:${s.active}`;
    if (key !== turnKey) [turnKey, perTurn] = [key, 0];
    const action = randomAction(s, rng, perTurn++);
    let r: { state: GameState; events: GameEvent[] };
    try {
      r = applyAction(s, action, data);
    } catch (e) {
      if (e instanceof RuleError) {
        // The turn always ends: «Ход окончен» without Plans is refused only while the engine waits for a decision.
        if (action.type === 'endTurn' && !s.pending && !action.plans?.length) {
          return { seed, actions: applied, rounds: s.round, winner: null, failure: `«Ход окончен» отказан: ${e.message}`, at: applied, action, counts };
        }
        continue;
      }
      return { seed, actions: applied, rounds: s.round, winner: null, failure: `исключение: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`, at: applied, action, counts };
    }
    log?.(action, r.state, r.events);
    const broken = invariants(s, r.state, action, r.events);
    count(action.type);
    for (const e of r.events) {
      if (e.type === 'sunk') count('sunk');
      if (e.type === 'jackEscaped') count('jackEscaped');
      if (e.type === 'dived') count('dived');
      if (e.type === 'cardPlayed' && s.ships[e.seat].sunk) count('captainCard');
      if (e.type === 'reaction' && s.ships[e.seat].sunk) count('captainReaction');
      if (e.type === 'reaction' && e.fromPlan) count('planReaction');
      if (e.type === 'volley' && s.ships[e.target]?.submerged) count('volleyAtSubmerged');
      if (e.type === 'cardLost') count('cardLost');
      if (e.type === 'stolen') count('stolen');
    }
    s = r.state;
    applied++;
    if (broken.length > 0) return { seed, actions: applied, rounds: s.round, winner: s.winner, failure: broken.join('; '), at: applied - 1, action, counts };
  }
  return { seed, actions: applied, rounds: s.round, winner: s.winner, failure: s.winner ? null : 'партия не закончилась за 40 000 действий', at: applied, action: null, counts };
}

function main(): void {
  const args = process.argv.slice(2);
  const arg = (name: string, def: number) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? Number(args[i + 1]) : def;
  };
  const games = arg('games', 1000);
  const base = arg('seed', 1);
  const only = arg('only', 0);
  // --config <name>: the rules behind the flags from scripts/battlefield-configs.ts (full, gridB, …); none by default.
  const ci = args.indexOf('--config');
  const configName = ci >= 0 ? args[ci + 1] : undefined;
  // --sea <variant> --map <map>: the sea map of «Поле и мир» (scripts/pole-mir-configs.ts) over FULL.
  const si = args.indexOf('--sea');
  const mi = args.indexOf('--map');
  const seaName = si >= 0 ? `${args[si + 1]} / ${mi >= 0 ? args[mi + 1] : 'open-sea'}` : undefined;
  // A config name is looked up in the field's configs, then in the mechanics' ones (scripts/mehaniki-configs.ts).
  const CONFIGS: Record<string, { name: string; redesign?: Redesign }> = { ...BF_CONFIGS, ...MEH_CONFIGS };
  const redesign = si >= 0 ? seaRedesign(args[si + 1], mi >= 0 ? args[mi + 1] : 'open-sea') : configName ? CONFIGS[configName]?.redesign : undefined;
  if (configName && !redesign) throw new Error(`нет конфига ${configName}: ${Object.keys(CONFIGS).join(', ')}`);
  const variants: Variant[] = ['standard', 'standard', 'quick', 'first'];
  if (only) {
    const variant = variants[arg('variant', 0)];
    const r = fuzzGame(only, variant, (a) => console.log(JSON.stringify(a)), redesign);
    console.log(JSON.stringify({ ...r, counts: undefined }, null, 1));
    return;
  }
  const seeds = createRng(base);
  const totals: Record<string, number> = {};
  const winners: Record<string, number> = {};
  const failures: FuzzResult[] = [];
  let actions = 0;
  const t0 = Date.now();
  for (let g = 0; g < games; g++) {
    const seed = seeds.int(2 ** 31 - 2) + 1;
    const variant = variants[g % variants.length];
    const r = fuzzGame(seed, variant, undefined, redesign);
    actions += r.actions;
    for (const [k, v] of Object.entries(r.counts)) totals[k] = (totals[k] ?? 0) + v;
    if (r.failure) {
      failures.push(r);
      console.log(`СБОЙ seed ${seed} (${variant}, --variant ${g % variants.length}), действие ${r.at}: ${r.failure.split('\n').slice(0, 4).join(' | ')}\n  ${JSON.stringify(r.action)}`);
    } else winners[r.winner ?? '—'] = (winners[r.winner ?? '—'] ?? 0) + 1;
  }
  if (seaName) console.log(`Правила за флагами: морская карта ${seaName} (поверх FULL)`);
  else if (configName) console.log(`Правила за флагами: ${configName} — ${CONFIGS[configName].name}`);
  console.log(`Партий: ${games}, действий: ${actions}, сбоев: ${failures.length}, ${Math.round((Date.now() - t0) / 1000)} с`);
  console.log(`Победы: ${JSON.stringify(winners)}`);
  console.log(`Счётчики: ${JSON.stringify(totals)}`);
  if (failures.length > 0) process.exitCode = 1;
}

// Run as a script (npm run fuzz); tests import fuzzGame without running it.
if (!process.env.VITEST) main();
