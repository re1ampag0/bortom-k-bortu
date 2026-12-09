// Window «Умные боты» (docs/rules-2/smart-bots-2.md): games between agents of src/engine/ai/ahead.ts. Bot games only.
//   npm run sim:smart2 -- --mode match --config set --pirates ahead --company base --games 400 --seed 1 --jobs 4
//     agents: base (the site's bot), mc («Перебор»), w («Эволюция», base weights; w:<file> — weights from a file),
//             ahead («Наперёд»; --budget 48 --horizon 0), ahead:<file> («Наперёд» with the weights, scale and horizon
//             of a file, e.g. data/bots/best.json#set)
//     --jobs N — N processes in parallel (each plays every N-th game); the results are merged.
//   --config: main | set | l4 (set + «На абордаж всей командой» + «Удар из глубины») | l4f (set + «Ложный флаг» +
//             «Удар из глубины») | Pboarding+Cdepth (any pair by name; --l3 "k=v,…" numbers) ; «+lb» — «Последний бой».
// Writes JSON into report/umnye-boty/ (not in git).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import raw from '../data/game-data.json';
import { AHEAD_DEFAULT, aheadAgent, baseAgent, chooserAgent, newStats, playAgents, type Agent, type AheadStats } from '../src/engine/ai/ahead';
import type { BotOff } from '../src/engine/ai/bot';
import { BASE_WEIGHTS, monteCarloChooser, weightedChooser } from '../src/engine/ai/smart';
import { loadGameData } from '../src/engine/data';
import { createGame } from '../src/engine/engine';
import { SET_0912, charges } from '../src/engine/rules2';
import { labSeeds } from '../src/engine/sim/lab';
import { aliveShips, type L3Company, type L3Pirates, type Redesign } from '../src/engine/state';
import type { Side } from '../src/engine/types';

const data = loadGameData(raw);

export function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

/** The numbers of the Legend 4 variants (docs/rules-2/legend-ideas.md, «Числа Легенд»). */
export const L4_NUMBERS =
  'boardV2=1,boardFixed=1,boardCap=3,boardCapFull=4,boardFull=2,boardDrawCost=1,ambushTokens=1,flagWeak=0,flagFull=1,flagNoRepeat=1,hookV2=1,hookPlus=0,depthBefore=1,depthPayNow=1,depthWeak=1,depthFull=3,dealAnswer=1,dealMinus=1,wagerV2=1,wagerMin=10,wagerLoot=1,wagerCharges=1,crossFull=0';

export function config(name: string, l3spec = ''): { redesign?: Redesign; off: BotOff } {
  const [base, ...extra] = name.split('+lb');
  const lastStand = extra.length > 0 || name.endsWith('+lb');
  const withLb = (r: Redesign | undefined): Redesign | undefined => {
    if (!lastStand) return r;
    // «Последний бой» (branch claude/rules-survival): a redesign flag, present only when that branch is merged in.
    return { ...(r ?? {}), lastStand: true } as Redesign;
  };
  if (base === 'main') return { redesign: withLb(undefined), off: new Set() };
  const off = new Set(['trick:regroup']);
  if (base === 'set') return { redesign: withLb(SET_0912), off };
  const pair: Record<string, [L3Pirates, L3Company]> = { l4: ['boarding', 'depth'], l4f: ['ambush', 'depth'] };
  const named = /^P(\w+)\+C(\w+)$/.exec(base);
  const [p, c] = named ? [named[1] as L3Pirates, named[2] as L3Company] : (pair[base] ?? []);
  if (!p) throw new Error(`Нет конфигурации ${name}`);
  const spec = l3spec || (pair[base] ? L4_NUMBERS : '');
  const n = spec ? Object.fromEntries(spec.split(',').map((kv) => kv.split('=')).map(([k, v]) => [k, Number(v)])) : undefined;
  return { redesign: withLb({ ...SET_0912, legend3: { p, c, ...(n ? { n } : {}) } }), off };
}

/** A weights file: { weights, scale?, horizon? } or { <config>: {…} } (data/bots/best.json#set). */
export function weightsFile(spec: string): { weights: number[]; scale?: number; horizon?: number } {
  const [file, key] = spec.split('#');
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  return key ? j[key] : j;
}

export function makeAgent(spec: string, off: Record<Side, BotOff>, side: Side, seed: number, stats?: AheadStats): Agent {
  const budget = Number(arg('budget', String(AHEAD_DEFAULT.budget)));
  const horizon = Number(arg('horizon', String(AHEAD_DEFAULT.horizon)));
  const answers = arg('answers', '1') === '1';
  if (spec === 'base') return baseAgent(off[side], seed);
  if (spec === 'mc') return chooserAgent('mc', monteCarloChooser({ guesses: 4, limit: 24, off }), seed);
  if (spec === 'w' || spec.startsWith('w:')) {
    const weights = spec === 'w' ? BASE_WEIGHTS : weightsFile(spec.slice(2)).weights;
    return chooserAgent(spec, weightedChooser({ weights, guesses: 2, limit: 24, off }), seed);
  }
  if (spec === 'ahead' || spec.startsWith('ahead:')) {
    const w = spec === 'ahead' ? {} : weightsFile(spec.slice(6));
    return aheadAgent({ ...AHEAD_DEFAULT, budget, horizon, answers, ...w, off, stats }, seed, spec);
  }
  throw new Error(`Нет бота ${spec}`);
}

const f = (x: number, d = 1) => x.toFixed(d).replace('.', ',');
/** Half the width of the 95 % interval of a share p over n games, in points. */
export const ci = (p: number, n: number) => 196 * Math.sqrt((p * (1 - p)) / Math.max(1, n));

export interface MatchOut {
  config: string;
  pirates: string;
  company: string;
  games: number;
  pirateWins: number;
  rounds: number;
  seconds: number;
  /** The round of the first sinking (sum over the games with one), and the games where a team played a turn with one ship. */
  firstSink: number;
  firstSinkGames: number;
  lone: number;
  legendBy: Record<string, number>;
  legendRound: Record<string, number>;
  stats: Record<string, AheadStats>;
}

/** Plays the games of one part. */
export function runPart(cfgName: string, pSpec: string, cSpec: string, games: number, seed: number, part: number, parts: number): MatchOut {
  const cfg = config(cfgName, arg('l3', ''));
  const off: Record<Side, BotOff> = { ПИРАТЫ: cfg.off, КОМПАНИЯ: cfg.off };
  const stats = { ПИРАТЫ: newStats(), КОМПАНИЯ: newStats() };
  const out: MatchOut = { config: cfgName, pirates: pSpec, company: cSpec, games: 0, pirateWins: 0, rounds: 0, seconds: 0, firstSink: 0, firstSinkGames: 0, lone: 0, legendBy: {}, legendRound: {}, stats };
  const started = Date.now();
  const seeds = labSeeds(seed, games).filter((_, i) => i % parts === part);
  for (const gs of seeds) {
    const start = createGame(data, { seed: gs, redesign: cfg.redesign }).state;
    const agents = { ПИРАТЫ: makeAgent(pSpec, off, 'ПИРАТЫ', gs ^ 0x1111, stats.ПИРАТЫ), КОМПАНИЯ: makeAgent(cSpec, off, 'КОМПАНИЯ', gs ^ 0x2222, stats.КОМПАНИЯ) };
    let sinkRound = 0;
    let lone = false;
    const r = playAgents(data, start, agents, (before, after) => {
      const side = before.active;
      if (aliveShips(before, side).length === 1) lone = true;
      if (!sinkRound && Object.values(after.ships).some((x) => x.sunk)) sinkRound = before.round;
      // The team Legend: its charges go down only when it is played.
      if (charges(after, side) < charges(before, side)) {
        out.legendBy[side] = (out.legendBy[side] ?? 0) + 1;
        out.legendRound[side] = (out.legendRound[side] ?? 0) + before.round;
      }
    });
    out.games++;
    out.rounds += r.rounds;
    out.pirateWins += r.winner === 'ПИРАТЫ' ? 1 : r.winner === 'НИЧЬЯ' ? 0.5 : 0;
    if (sinkRound) {
      out.firstSink += sinkRound;
      out.firstSinkGames++;
    }
    if (lone) out.lone++;
  }
  out.seconds = (Date.now() - started) / 1000;
  return out;
}

function mergeStats(a: AheadStats, b: AheadStats): AheadStats {
  const m = (x: Record<string, number>, y: Record<string, number>) => {
    for (const [k, v] of Object.entries(y)) x[k] = (x[k] ?? 0) + v;
    return x;
  };
  a.decisions += b.decisions;
  a.rollouts += b.rollouts;
  m(a.differs, b.differs);
  for (const [k, v] of Object.entries(b.picks)) a.picks[k] = m(a.picks[k] ?? {}, v);
  a.legend.push(...b.legend);
  return a;
}

export function merge(parts: MatchOut[]): MatchOut {
  const [a, ...rest] = parts.map((x) => structuredClone(x));
  for (const b of rest) {
    a.games += b.games;
    a.pirateWins += b.pirateWins;
    a.rounds += b.rounds;
    a.seconds = Math.max(a.seconds, b.seconds);
    a.firstSink += b.firstSink;
    a.firstSinkGames += b.firstSinkGames;
    a.lone += b.lone;
    for (const side of Object.keys(b.legendBy)) {
      a.legendBy[side] = (a.legendBy[side] ?? 0) + b.legendBy[side];
      a.legendRound[side] = (a.legendRound[side] ?? 0) + b.legendRound[side];
    }
    for (const side of Object.keys(b.stats)) a.stats[side] = mergeStats(a.stats[side], b.stats[side]);
  }
  return a;
}

export function line(o: MatchOut): string {
  const p = o.pirateWins / o.games;
  return `${o.config}: Пираты ${o.pirates} — Компания ${o.company}, ${o.games} партий: Пираты ${f(p * 100)} % ±${f(ci(p, o.games))}, раундов ${f(o.rounds / o.games)}, ${f(o.seconds, 0)} с`;
}

/** Runs this script in `jobs` processes with --part i/jobs and the same other arguments; returns their outputs. */
export async function parallel(args: string[], jobs: number): Promise<MatchOut[]> {
  const runs = Array.from({ length: jobs }, (_, i) => {
    const file = `report/umnye-boty/tmp-${process.pid}-${Date.now()}-${i}.json`;
    return new Promise<MatchOut>((resolve, reject) => {
      const child = spawn('npx', ['vite-node', 'scripts/smart-bots-2.ts', '--', ...args, '--part', `${i}/${jobs}`, '--out', file], { stdio: ['ignore', 'ignore', 'inherit'] });
      child.on('exit', (code) => {
        if (code !== 0) return reject(new Error(`part ${i} exit ${code}`));
        const r = JSON.parse(fs.readFileSync(file, 'utf8'));
        fs.unlinkSync(file);
        resolve(r);
      });
    });
  });
  return Promise.all(runs);
}

async function main() {
  fs.mkdirSync('report/umnye-boty', { recursive: true });
  const mode = arg('mode', 'match');
  if (mode !== 'match') throw new Error(`Нет режима ${mode}`);
  const cfgName = arg('config', 'set');
  const pSpec = arg('pirates', 'base');
  const cSpec = arg('company', 'base');
  const games = Number(arg('games', '100'));
  const seed = Number(arg('seed', '1'));
  const jobs = Number(arg('jobs', '1'));
  const outFile = arg('out', '');
  if (jobs > 1) {
    const args = process.argv.slice(2).filter((x) => x !== '--');
    const i = args.indexOf('--jobs');
    args.splice(i, 2);
    const r = merge(await parallel(args, jobs));
    console.log(line(r));
    const name = `report/umnye-boty/match-${cfgName}-${pSpec.replace(/[/:.#]/g, '_')}-${cSpec.replace(/[/:.#]/g, '_')}-g${games}-s${seed}.json`;
    fs.writeFileSync(outFile || name, JSON.stringify(r, null, 1));
    return;
  }
  const [part, parts] = arg('part', '0/1').split('/').map(Number);
  const r = runPart(cfgName, pSpec, cSpec, games, seed, part, parts);
  if (outFile) fs.writeFileSync(outFile, JSON.stringify(r));
  else console.log(line(r));
}

void main();
