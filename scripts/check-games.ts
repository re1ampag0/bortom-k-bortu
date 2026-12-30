// «Игра не ломается» (docs/tasks/proverka-29-12.md): many random games of the site's own rules, without the proby and with
// each of them, and whole games of the site's bots.
//   npm run check:games -- --all                       — the whole check: 20 000 games without proby, 2000 with each
//                                                       and 60 of the bots of three levels in each set
//   npm run check:games -- --set balans --games 500 --seed 3 — one set (the names are in SETS)
//   npm run check:games -- --bots strong --set main --games 20 — the bots of a level, as the site drives them
// In every random game: the invariants after each action (scripts/fuzz.ts), an answer exists to every decision the engine
// waits for, the game ends, and its record (through JSON, as «Скачать партию») is replayed to the same end with the same
// events. In a part of the games the questions of the interface and the log are asked too: they must not throw.
import { spawn } from 'node:child_process';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { STRONG_ANSWER_MS, STRONG_TURN_MS, strongStep } from '../src/net/strongBot';
import { LocalGame } from '../src/net/local';
import { shipNotes } from '../src/engine/explain';
import { gazetteFacts } from '../src/engine/gazette';
import { abilityButtons, decider, hasUsefulMoves, legendOptions, legendyActions, playOptions, previewReaction, threat, volleyTargets } from '../src/engine/hints';
import { legendNow, teamLegendNow } from '../src/engine/legendNow';
import { LEGENDY } from '../src/engine/legendy';
import { makeRecord, matchTotals, parseRecord, replay, type MatchSetup } from '../src/engine/match';
import { movePreview } from '../src/engine/movePreview';
import { PROBY } from '../src/engine/proby';
import { replayFrames } from '../src/engine/replayer';
import { createRng } from '../src/engine/rng';
import type { GameOptions } from '../src/engine/setup';
import { seatsOf, type Action, type GameEvent, type GameState, type Variant } from '../src/engine/state';
import { teamReport } from '../src/engine/teamPlay';
import { forgotten, turnSteps } from '../src/engine/turnSteps';
import type { BotLevel } from '../src/engine/ai/levels';
import type { GameData } from '../src/engine/types';
import { viewFor } from '../src/engine/view';
import { fuzzGame, invariants, type FuzzOptions } from './fuzz';

const data: GameData = loadGameData(raw);
const MAPS = ['open-sea', 'archipelago', 'fort-strait', 'hex-windward', 'random-15', 'hexrandom-14'];

/** A set of games: the proby and, where the rules need it, the sea map (taken in turn). */
interface SetOf {
  proby: string[];
  sea?: boolean;
}
const SETS: Record<string, SetOf> = {
  main: { proby: [] },
  sea: { proby: [], sea: true },
  ...Object.fromEntries(PROBY.map((p) => [p.id, { proby: [p.id], ...(p.id === 'pole' ? { sea: true } : {}) }])),
  // Together: nobody balanced them, but the engine must not break.
  mehaniki: { proby: ['eskadra', 'zavtra', 'bezbiletnik'] },
  vse: { proby: PROBY.map((p) => p.id) },
  'vse-more': { proby: PROBY.map((p) => p.id), sea: true },
};
/** A bot that thinks longer than this over one action is a failure; whole turns longer than this are counted and named. */
const TOO_LONG_MS = 5000;
const VARIANTS: Variant[] = ['standard', 'standard', 'quick', 'first'];

function optionsOf(set: SetOf, g: number): FuzzOptions {
  return {
    // The lobby switches the sea deck and the Legends off one by one.
    ...(g % 16 === 5 ? { sea: false } : g % 16 === 13 ? { legends: false } : {}),
    ...(set.proby.length ? { proby: set.proby } : {}),
    ...(set.sea ? { seaMap: MAPS[g % MAPS.length] } : {}),
    ...(set.proby.includes('legendy') ? { legendy: { ПИРАТЫ: LEGENDY.ПИРАТЫ[g % 3], КОМПАНИЯ: LEGENDY.КОМПАНИЯ[Math.floor(g / 3) % 3] } } : {}),
  };
}

/** A fast hash of the events: the replay must bring the same ones. */
function hash(h: number, text: string): number {
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h;
}

/** What the table asks the engine about a position, on the view of the side that decides (and of the other one). */
function askInterface(s: GameState): void {
  const d = decider(s);
  if (!d) return;
  for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as const) {
    const seats = Object.values(s.ships).filter((x) => x.side === side).map((x) => x.code);
    const v = viewFor(s, seats);
    decider(v);
    threat(v, data);
    for (const x of Object.values(v.ships)) {
      shipNotes(v, data, x.code);
      legendNow(v, data, x.code);
    }
    teamLegendNow(v, side);
    if (d.side !== side) continue;
    for (const seat of seats) {
      for (const card of [...v.ships[seat].hand, ...v.ships[seat].plans]) playOptions(v, data, seat, card);
      if (v.pending?.kind === 'reactions' && v.pending.waiting.includes(seat)) for (const card of v.ships[seat].hand) previewReaction(v, data, seat, card);
    }
    if (d.kind !== 'turn') continue;
    hasUsefulMoves(v, data, side);
    turnSteps(v, data, side);
    forgotten(v, data, side);
    movePreview(v, data, side);
    if (v.leg) legendyActions(v, data, side);
    for (const x of seatsOf(v, side)) {
      abilityButtons(v, data, x.code);
      legendOptions(v, data, x.code);
      if (!x.sunk) volleyTargets(v, data, { ship: x.code });
    }
  }
}

interface Totals {
  games: number;
  actions: number;
  failures: number;
  replays: number;
  asked: number;
  maxRounds: number;
  maxActions: number;
  winners: Record<string, number>;
  counts: Record<string, number>;
}

function randomGames(name: string, games: number, base: number, shard: number, shards: number): Totals {
  const set = SETS[name];
  const seeds = createRng(base);
  const t: Totals = { games: 0, actions: 0, failures: 0, replays: 0, asked: 0, maxRounds: 0, maxActions: 0, winners: {}, counts: {} };
  for (let g = 0; g < games; g++) {
    const seed = seeds.int(2 ** 31 - 2) + 1;
    if (g % shards !== shard) continue;
    const variant = VARIANTS[g % VARIANTS.length];
    const site = optionsOf(set, g);
    const actions: Action[] = [];
    const chance = createRng(seed ^ 0x51f15e);
    let options: GameOptions | null = null;
    let last: GameState | null = null;
    let h = 0;
    let asking = '';
    const fail = (what: string) => {
      t.failures++;
      console.log(`СБОЙ ${name} seed ${seed} ${variant} ${JSON.stringify(site)}: ${what}`);
    };
    const ask = (s: GameState) => {
      if (asking || chance.next() >= 0.02) return;
      t.asked++;
      try {
        askInterface(s);
      } catch (e) {
        asking = `вопрос интерфейса после действия ${actions.length}: ${e instanceof Error ? e.stack?.split('\n').slice(0, 4).join(' | ') : String(e)}`;
      }
    };
    const r = fuzzGame(
      seed,
      variant,
      (a, s, events) => {
        actions.push(a);
        last = s;
        h = hash(h, JSON.stringify(events));
        ask(s);
      },
      undefined,
      site,
      (o, s, events) => {
        options = o;
        last = s;
        h = hash(h, JSON.stringify(events));
      },
    );
    t.games++;
    t.actions += r.actions;
    t.maxRounds = Math.max(t.maxRounds, r.rounds);
    t.maxActions = Math.max(t.maxActions, r.actions);
    for (const [k, v] of Object.entries(r.counts)) t.counts[k] = (t.counts[k] ?? 0) + v;
    if (r.failure) {
      fail(`действие ${r.at}: ${r.failure.split('\n').slice(0, 4).join(' | ')} ${JSON.stringify(r.action)}`);
      continue;
    }
    t.winners[r.winner ?? '—'] = (t.winners[r.winner ?? '—'] ?? 0) + 1;
    if (asking) fail(asking);
    try {
      const setup: MatchSetup = { game: options!, players: { ПИРАТЫ: 'human', КОМПАНИЯ: 'human' }, openHands: false };
      const record = parseRecord(JSON.parse(JSON.stringify(makeRecord(data, setup, actions))));
      let h2 = 0;
      const end = replay(data, record.setup, record.actions, ({ events }) => (h2 = hash(h2, JSON.stringify(events as GameEvent[]))));
      if (JSON.stringify(end) !== JSON.stringify(last)) fail('повтор по записи пришёл к другому положению');
      if (h2 !== h) fail('повтор по записи дал другие события');
      t.replays++;
      // «Повтор партии», итоги, газета, командная игра — over the same record.
      if (g % 10 < shards && g % 2 === 0) {
        replayFrames(data, record.setup, record.actions);
        matchTotals(data, record.setup, record.actions);
        gazetteFacts(data, record.setup, record.actions);
        teamReport(data, record.setup, record.actions);
      }
    } catch (e) {
      fail(`запись партии: ${e instanceof Error ? e.stack?.split('\n').slice(0, 4).join(' | ') : String(e)}`);
    }
  }
  return t;
}

/** Whole games of the site's bots through LocalGame, the code the site drives them with. Times: one step and one turn. */
async function botGames(name: string, level: BotLevel, games: number, base: number, shard: number, shards: number): Promise<Record<string, unknown>> {
  const set = SETS[name];
  const seeds = createRng(base);
  let [maxStep, maxTurn, turns, played, failures, actions] = [0, 0, 0, 0, 0, 0];
  let slowest = '';
  let longTurns = 0;
  const wins: Record<string, number> = {};
  const turnTimes: number[] = [];
  for (let g = 0; g < games; g++) {
    const seed = seeds.int(2 ** 31 - 2) + 1;
    if (g % shards !== shard) continue;
    const setup: MatchSetup = { game: { seed, variant: 'standard', ...optionsOf(set, g) }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: false, bots: level === 'strong' ? 'normal' : level };
    const game = new LocalGame(data, setup);
    let [turn, turnMs, spent, idle] = ['', 0, 0, 0];
    let last: { action: Action; before: GameState } | null = null;
    const closeTurn = () => {
      if (!turn) return;
      turns++;
      turnTimes.push(turnMs);
      if (turnMs > TOO_LONG_MS) longTurns++;
      if (turnMs > maxTurn) [maxTurn, slowest] = [turnMs, `seed ${seed}, раунд:сторона ${turn}`];
    };
    try {
      while (!game.state.winner) {
        const s = game.state;
        const key = `${s.round}:${s.active}`;
        if (key !== turn) {
          closeTurn();
          [turn, turnMs, spent] = [key, 0, 0];
        }
        const n = game.actions.length;
        const t0 = performance.now();
        if (level === 'strong') {
          // The table's budget (LocalGame.strongStep): 3 s a turn, 1.5 s an answer in the other team's turn.
          const answer = !!s.pending && decider(s)?.side !== s.active;
          const action = strongStep(s, data, answer ? Math.min(STRONG_ANSWER_MS, STRONG_TURN_MS - spent) : STRONG_TURN_MS - spent, (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0);
          // Bots against bots, as LocalGame counts: the answers are a part of the turn's time.
          spent += performance.now() - t0;
          if (!action) throw new Error('бот не нашёл хода');
          (game as unknown as { apply(a: Action, by: 'bot'): GameEvent[] }).apply(action, 'bot');
        } else if (!game.botStep()) throw new Error('бот не ходит, а партия не окончена');
        const ms = performance.now() - t0;
        turnMs += ms;
        maxStep = Math.max(maxStep, ms);
        if (ms > TOO_LONG_MS) throw new Error(`одно действие заняло ${Math.round(ms)} мс`);
        idle = game.actions.length === n ? idle + 1 : 0;
        if (idle > 50) throw new Error('бот 50 раз подряд ничего не сделал');
        if (idle === 0) {
          const action = game.actions[game.actions.length - 1];
          last = { action, before: s };
          const broken = invariants(s, game.state, action, game.recent[game.recent.length - 1]?.events ?? []);
          if (broken.length) throw new Error(broken.join('; '));
          actions++;
        }
        if (game.actions.length > 5000) throw new Error('партия не закончилась за 5000 действий');
      }
      closeTurn();
      played++;
      wins[game.state.winner!] = (wins[game.state.winner!] ?? 0) + 1;
    } catch (e) {
      failures++;
      console.log(`СБОЙ боты ${level} ${name} seed ${seed}, действие ${game.actions.length}: ${e instanceof Error ? e.message : String(e)} ${JSON.stringify(last?.action ?? null)}`);
    }
  }
  turnTimes.sort((a, b) => a - b);
  return { played, failures, actions, turns, maxStep: Math.round(maxStep), maxTurn: Math.round(maxTurn), longTurns, p95: Math.round(turnTimes[Math.floor(turnTimes.length * 0.95)] ?? 0), slowest, wins };
}

/** Runs this script once more for each job, at most `jobs` at a time, and prints what each found. */
async function pool(list: string[][], jobs: number): Promise<number> {
  let bad = 0;
  const left = [...list];
  const one = async () => {
    for (let args = left.shift(); args; args = left.shift()) {
      const code = await new Promise<number>((done) => {
        const p = spawn('node_modules/.bin/vite-node', ['scripts/check-games.ts', '--', ...args!], { stdio: 'inherit' });
        p.on('close', (c) => done(c ?? 1));
      });
      if (code !== 0) bad++;
    }
  };
  await Promise.all(Array.from({ length: jobs }, one));
  return bad;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const arg = (name: string, def: string) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : def;
  };
  if (args.includes('--all')) {
    const jobs = Number(arg('jobs', '4'));
    const main = Number(arg('main', '20000'));
    const each = Number(arg('games', '2000'));
    const seed = arg('seed', '29');
    const list: string[][] = [];
    const parts = 8;
    for (let k = 0; k < parts; k++) list.push(['--set', 'main', '--games', String(main), '--seed', seed, '--shard', `${k}/${parts}`]);
    Object.keys(SETS).forEach((name, i) => {
      if (name !== 'main') for (let k = 0; k < 2; k++) list.push(['--set', name, '--games', String(each), '--seed', String(Number(seed) + i + 1), '--shard', `${k}/2`]);
    });
    // The bots of the site: the proby «Капитаны» and the like change only them, the random games do not see it.
    const bots = Number(arg('bot-games', '60'));
    if (bots > 0) {
      for (const level of ['novice', 'normal', 'skilled']) {
        for (const name of Object.keys(SETS)) list.push(['--bots', level, '--set', name, '--games', String(bots), '--seed', seed]);
      }
    }
    const bad = await pool(list, jobs);
    console.log(bad ? `Прогонов со сбоями: ${bad}` : 'Сбоев нет');
    process.exitCode = bad ? 1 : 0;
    return;
  }
  const name = arg('set', 'main');
  if (!SETS[name]) throw new Error(`Нет набора ${name}: ${Object.keys(SETS).join(', ')}`);
  const [shard, shards] = arg('shard', '0/1').split('/').map(Number);
  const games = Number(arg('games', '200'));
  const seed = Number(arg('seed', '1'));
  const t0 = Date.now();
  const bots = arg('bots', '');
  if (bots) {
    const r = await botGames(name, bots as BotLevel, games, seed, shard, shards);
    console.log(JSON.stringify({ set: name, bots, seed, ...r, sec: Math.round((Date.now() - t0) / 1000) }));
    process.exitCode = r.failures ? 1 : 0;
    return;
  }
  const t = randomGames(name, games, seed, shard, shards);
  console.log(JSON.stringify({ set: name, seed, shard: `${shard}/${shards}`, ...t, sec: Math.round((Date.now() - t0) / 1000) }));
  process.exitCode = t.failures ? 1 : 0;
}

void main();
