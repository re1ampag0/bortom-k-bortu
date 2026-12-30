// The flow «Баланс», 27.12 (docs/rules-2/balans-27-12.md): the marks of the variants of scripts/balans-configs.ts.
//   npx vite-node scripts/balans.ts -- --config main,p7 [--bots base|novice30|plus|strong|ahead] [--games 3000] [--seeds 1,2] [--jobs 4]
// base — the games of `npm run sim`; novice30 — both sides slip in 30 % of the decisions; plus — the base bot that plans
// anew after every action («Опытный»); strong — the site's «Сильный» since 29.12; ahead — «Сильный» before it, «Наперёд». One process per part; a line and a JSON per variant and seed
// (report/balans/, not in git): a finished one is not played again, so a stopped run goes on with the same command.
// --config nabor:mesta+signal — a set of the new mechanics as «?nabor=» (docs/rules-2/nabory-29-12.md); «@open-sea» after it —
// on the sea map, «legendy=flag/deal» — with these team Legends, «~treasury~sword» — without these old rules (BotOff; noRegroup —
// no Regroup at all). The base bots also count how often each mechanic is used.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import raw from '../data/game-data.json';
import { AHEAD_DEFAULT, aheadAgent, baseNext, playAgents, settleWith, turnDecision, type Agent } from '../src/engine/ai/ahead';
import { botAnswer, botTurn, newBotMemory, type BotFeedback, type BotOff } from '../src/engine/ai/bot';
import { noviceSlip } from '../src/engine/ai/novice';
import { STRONG_TUNE } from '../src/engine/ai/strongTune';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { PROBY, parseNabor, patchData, probyData } from '../src/engine/proby';
import { createRng } from '../src/engine/rng';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';
import { seaGameRedesign } from '../src/engine/seaPlay';
import { cardByCode, type Action, type GameEvent, type GameState, type LegendyKind } from '../src/engine/state';
import type { GameData, Side } from '../src/engine/types';
import { BALANS, type BalansConfig } from './balans-configs';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
};
const main = loadGameData(raw);

/** A variant, or «proba:<id>+<id>» — the proby as the site plays them. */
function configOf(key: string): BalansConfig & { proby?: string[]; legendy?: Record<Side, LegendyKind> } {
  if (key.startsWith('nabor:')) {
    const [head, map] = key.slice(6).split('@');
    const [set, ...off] = head.split('~');
    const legs = /legendy=(\w+)\/(\w+)/.exec(set);
    const { ids, unknown } = parseNabor(set.replace(/=[^+]*/, '').replace(/\+/g, ','));
    if (unknown.length) throw new Error(`Таких механик нет: ${unknown.join(', ')}`);
    const redesign = { ...(map ? seaGameRedesign(map) : {}), ...(off.includes('noRegroup') ? { noRegroup: true } : {}) };
    return { name: key, proby: ids, off, ...(Object.keys(redesign).length ? { redesign } : {}), ...(legs ? { legendy: { ПИРАТЫ: legs[1] as LegendyKind, КОМПАНИЯ: legs[2] as LegendyKind } } : {}) };
  }
  if (key.startsWith('proba:')) return { name: `Проба ${key.slice(6)}`, proby: key.slice(6).split('+') };
  const c = BALANS[key];
  if (!c) throw new Error(`Нет варианта ${key}: ${Object.keys(BALANS).join(', ')}`);
  return c;
}

/** The marks of the turn (`turn.swordUsed`, `turn.sideCovered`) of the game being played: they are gone after the end of the turn. */
const marked = new Set<string>();
const MARKS = [['swordUsed', 'ПИРАТЫ'], ['sideCovered', 'ПИРАТЫ']] as const;
function mark(s: GameState): GameState {
  for (const [flag, side] of MARKS) if (s.turn[flag]) marked.add(`${side}.${flag}:${s.round}:${s.active}`);
  return s;
}

/** The turn of a bot that may do something of its own at each step: `step` gives the action or null to end. */
function stepper(name: string, step: (s: GameState, data: GameData) => ReturnType<typeof baseNext>, answer: Agent['answer']): Agent {
  return {
    name,
    turn(state, data, answers) {
      let s = settleWith(state, data, answers);
      const turnOf = `${s.round}:${s.active}`;
      for (let i = 0; i < 200 && !s.winner && `${s.round}:${s.active}` === turnOf; i++) {
        s = mark(settleWith(applyAction(s, step(s, data) ?? { type: 'endTurn', side: s.active }, data).state, data, answers));
      }
      return s;
    },
    answer,
  };
}

function agent(bots: string, off: BotOff, seed: number): Agent {
  const mem = newBotMemory(seed);
  if (bots === 'strong' || bots === 'ahead') {
    // strong — as STRONG of scripts/smart-bots-2.ts: the site's bot without its time limit, half its rollouts for speed.
    const own = (side: Side): BotOff => (bots === 'ahead' ? off : Object.assign(new Set([...off, 'plain']), { tune: STRONG_TUNE[side] }));
    const offs = { ПИРАТЫ: own('ПИРАТЫ'), КОМПАНИЯ: own('КОМПАНИЯ') };
    const o = { ...AHEAD_DEFAULT, ...(bots === 'strong' ? { more: true, budget: 100, maxCandidates: 50 } : {}), off: offs };
    const rng = createRng(seed ^ 0x2f6b1a3d);
    return stepper(bots, (s, data) => turnDecision(s, data, o, rng)?.action ?? baseNext(s, data, offs[s.active]), aheadAgent(o, seed).answer);
  }
  if (bots === 'plus') return stepper('plus', (s, data) => baseNext(s, data, off), (s, data) => botAnswer(s, data, mem));
  const slip = Number(/^novice(\d+)$/.exec(bots)?.[1]) / 100;
  if (!slip) throw new Error(`Нет бота ${bots}`);
  const opts = { seed, off, slip };
  return {
    name: bots,
    turn(state, data, answers) {
      let s = settleWith(state, data, answers);
      const turnOf = `${s.round}:${s.active}`;
      const turn = botTurn(s, data, mem.rng, off);
      let next = turn.next();
      for (let i = 0; i < 200 && !next.done && !s.winner && `${s.round}:${s.active}` === turnOf; i++) {
        let error: string | undefined;
        try {
          s = applyAction(s, noviceSlip(s, data, next.value, opts), data).state;
        } catch {
          error = 'refused';
        }
        s = mark(settleWith(s, data, answers));
        next = turn.next({ state: s, error } as BotFeedback);
      }
      if (!s.winner && `${s.round}:${s.active}` === turnOf) s = settleWith(applyAction(s, { type: 'endTurn', side: s.active }, data).state, data, answers);
      return s;
    },
    answer: (s, data) => noviceSlip(s, data, botAnswer(s, data, mem), opts),
  };
}

/** The changed cards of the set: «Ж:Книппели» → the id of its switch. */
const CARD_OF: Record<string, string> = Object.fromEntries(
  PROBY.flatMap((p) => Object.entries(p.data?.decks ?? {}).flatMap(([ship, cards]) => Object.keys(cards).map((name) => [`${ship}:${name}`, p.id]))),
);

/** What the events of one action say about the use of the new mechanics: the ids of their switches (`!id` — it failed). */
function usesOf(before: GameState, action: Action | null, events: GameEvent[]): string[] {
  const out: string[] = [];
  const card = (code: string) => {
    const id = CARD_OF[`${code[0]}:${cardByCode(main, code).name}`];
    if (id) out.push(id);
  };
  if (action?.type === 'volley' && action.charge) card(action.charge);
  if (action?.type === 'volley' && action.squad) out.push('eskadra');
  for (const e of events) {
    if (e.type === 'sideCovered') {
      out.push(e.lone ? 'odinokiy' : 'mesta');
      if (before.volley?.swapOnly) out.push('vsplytie');
    } else if (e.type === 'legendSignal') out.push('signal');
    else if (e.type === 'signalLost') out.push('!signal');
    else if (e.type === 'cardPlayed' || e.type === 'reaction') card(e.card);
    else if (e.type === 'sword' && before.redesign?.balans?.swordRam) out.push('mech');
    else if (e.type === 'legendy' && e.what === 'played') out.push(`legendy ${e.side}`);
    else if (e.type === 'mehanika' && e.what === 'loot') out.push('grabezh');
    else if (e.type === 'mehanika' && e.what === 'morrow') out.push('prikaz-zavtra');
    else if (e.type === 'mehanika' && e.what === 'broken') out.push('!prikaz-zavtra');
    else if (e.type === 'mehanika' && e.what === 'board') out.push('bezbiletnik');
    else if (e.type === 'hit' && e.terms.some((t) => t.what === 'в нос')) out.push('bort');
    else if (e.type === 'seaEffect' && e.key === 'galleonTaken') out.push('galeon');
    else if (e.type === 'seaMoved' && e.reason === 'whirl') out.push('vodovorot');
  }
  return out;
}

type Sums = Record<string, number>;
const add = (o: Sums, k: string, n = 1) => (o[k] = (o[k] ?? 0) + n);

function play(key: string, bots: string, seeds: number[]): Sums {
  const c = configOf(key);
  const data = c.proby ? probyData(main, c.proby) : c.data ? patchData(main, c.data) : main;
  const off: BotOff = new Set(c.off ?? []);
  const o: Sums = {};
  for (const seed of seeds) {
    let sink = 0;
    let first: Side | null = null;
    const see = (s: GameState) => {
      const x = sink ? undefined : Object.values(s.ships).find((y) => y.sunk);
      if (x) [sink, first] = [s.round, x.side];
    };
    let winner: string;
    let rounds: number;
    if (bots === 'base') {
      const g = playGame(data, seed, 'standard', see, {
        off,
        redesign: c.redesign,
        proby: c.proby,
        legendy: c.legendy,
        ...(c.proby ? { onEvents: (before: GameState, action: Action | null, events: GameEvent[]) => usesOf(before, action, events).forEach((id) => (!id.startsWith('k-') || c.proby!.includes(id)) && add(o, `use.${id}`)) } : {}),
      });
      [winner, rounds] = [g.winner, g.rounds];
      for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]) {
        for (const k of ['sword', 'regroups', 'heart', 'treasury', 'dived', 'team:sideCover', 'team:sideCoverLone', 'team:revengeShot']) add(o, `${side}.${k}`, g.stats[side].counts[k] ?? 0);
        add(o, `${side}.legends`, g.stats[side].legends);
        add(o, `${side}.sold`, g.stats[side].sold);
      }
    } else {
      marked.clear();
      const start = createGame(data, { seed, redesign: c.redesign, proby: c.proby, legendy: c.legendy }).state;
      const g = playAgents(data, start, { ПИРАТЫ: agent(bots, off, seed ^ 0x1111), КОМПАНИЯ: agent(bots, off, seed ^ 0x2222) }, (_, after) => see(after));
      for (const at of marked) add(o, at.split(':')[0]);
      see(g.state);
      [winner, rounds] = [g.winner, g.rounds];
    }
    add(o, 'games');
    add(o, 'rounds', rounds);
    add(o, 'wins', winner === 'ПИРАТЫ' ? 1 : 0);
    if (sink) {
      add(o, 'sunk');
      add(o, 'sinkRound', sink);
      add(o, `sinkIn${Math.min(sink, 4)}`);
      add(o, 'pirateFirst', first === 'ПИРАТЫ' ? 1 : 0);
      add(o, 'firstWon', winner !== 'НИЧЬЯ' && winner !== first ? 1 : 0);
    }
  }
  return o;
}

const f = (x: number, d = 1) => x.toFixed(d).replace('.', ',');

export function line(o: Sums): string {
  const p = (o.wins ?? 0) / o.games;
  const pct = (k: string, of = o.sunk) => f((100 * (o[k] ?? 0)) / of, 0);
  const uses = Object.keys(o).filter((k) => k.includes('.') && o[k] / o.games >= 0.02).map((k) => `${k[0]}${k.slice(k.indexOf('.') + 1).replace('team:', ' ')} ${f(o[k] / o.games, 2)}`);
  return `Пираты ${f(100 * p)} ±${f(196 * Math.sqrt((p * (1 - p)) / o.games))} | раундов ${f(o.rounds / o.games)} | 1-е потопление: раунд ${f(o.sinkRound / o.sunk, 2)}, в 1-м ${pct('sinkIn1')} %, во 2-м ${pct('sinkIn2')} % | первым тонет пират ${pct('pirateFirst')} % | первый потопил — победил ${f((100 * o.firstWon) / o.sunk)} %${uses.length ? ` | ${uses.join(', ')}` : ''}`;
}

async function run(): Promise<void> {
  const bots = arg('bots', 'base');
  const games = Number(arg('games', '3000'));
  const jobs = Number(arg('jobs', '4'));
  const configs = arg('config', 'main').split(',');
  const seeds = arg('seeds', '1').split(',');
  // Many small parts: the processes take them one by one, so none waits for the slowest.
  // --parts 1 — a long list of variants: a process a variant, less time lost on starting them.
  const parts = Math.min(Number(arg('parts', ['strong', 'ahead'].includes(bots) ? '16' : '4')), games);
  const cut = process.argv.includes('--parts') ? `-n${parts}` : '';
  fs.mkdirSync('report/balans', { recursive: true });
  const queue: (() => Promise<void>)[] = [];
  for (const key of configs) {
    configOf(key);
    for (const seed of seeds) {
      const base = `report/balans/${key.replace(/\W+/g, '_')}-${bots}-${games}-s${seed}${cut}`;
      const done: Sums[] = [];
      for (let i = 0; i < parts; i++) {
        queue.push(async () => {
          const file = `${base}-p${i}.json`;
          if (!fs.existsSync(file) || process.argv.includes('--fresh')) {
            await new Promise<void>((resolve, reject) => {
              const p = spawn('node_modules/.bin/vite-node', ['scripts/balans.ts', '--', '--part', `${i}/${parts}`, '--config', key, '--bots', bots, '--games', String(games), '--seeds', seed, '--out', file], { stdio: ['ignore', 'ignore', 'inherit'] });
              p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${key}: код ${code}`))));
            });
          }
          done.push(JSON.parse(fs.readFileSync(file, 'utf8')) as Sums);
          if (done.length < parts) return;
          const o: Sums = {};
          for (const d of done) for (const [k, n] of Object.entries(d)) add(o, k, n);
          console.log(`${key} [${bots}, ${games}, s${seed}] ${line(o)}`);
        });
      }
    }
  }
  await Promise.all(Array.from({ length: jobs }, async () => {
    for (let task = queue.shift(); task; task = queue.shift()) await task();
  }));
}

const part = arg('part', '');
if (part) {
  const [i, n] = part.split('/').map(Number);
  const o = play(arg('config', 'main'), arg('bots', 'base'), labSeeds(Number(arg('seeds', '1')), Number(arg('games', '3000'))).filter((_, k) => k % n === i));
  const out = arg('out', '');
  fs.writeFileSync(`${out}.tmp`, JSON.stringify(o));
  fs.renameSync(`${out}.tmp`, out);
} else void run();
