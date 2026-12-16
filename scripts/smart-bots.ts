// Runs 3, item B: strong bots look for holes (src/engine/ai/smart.ts). Bot games only.
//   npm run sim:smart -- --mode match --config L2 --pirates mc --company base --games 200 --seed 1 [--part 0/4]
//       sides: base (the site's bot), mc («Перебор»), w (weighted bot, --weights file or the base weights)
//   npm run sim:smart -- --mode evolve --config set --pop 12 --gens 15 --games 24 --seed 1
// Writes JSON into report/smart/ (not in git).
import fs from 'node:fs';
import raw from '../data/game-data.json';
import type { BotOff } from '../src/engine/ai/bot';
import { BASE_WEIGHTS, WEIGHT_NAMES, monteCarloChooser, playMatch, weightedChooser, type Chooser } from '../src/engine/ai/smart';
import { loadGameData } from '../src/engine/data';
import { createGame } from '../src/engine/engine';
import { createRng } from '../src/engine/rng';
import { SET_0912 } from '../src/engine/rules2';
import { labSeeds } from '../src/engine/sim/lab';
import type { L3Company, L3Pirates, Redesign } from '../src/engine/state';
import type { Side } from '../src/engine/types';
import { CONFIGS as SURVIVAL } from './survival-configs';
import { BF_CONFIGS } from './battlefield-configs';

const data = loadGameData(raw);
const SIDES: Side[] = ['ПИРАТЫ', 'КОМПАНИЯ'];
const PAIRS: Record<string, [L3Pirates, L3Company]> = {
  L1: ['barrel', 'reserve'],
  L2: ['wager', 'ranks'],
  L3: ['hook', 'line'],
  L4: ['fireship', 'frigate'],
  L5: ['byShip', 'byShip'],
  L6: ['ambush', 'crossfire'],
  L7: ['relay', 'flagship'],
  L8: ['boarding', 'flagfire'],
};

function config(name: string): { redesign?: Redesign; off: BotOff } {
  if (name === 'main') return { off: new Set() };
  // The window «Живучесть»: «surv:<name>» of scripts/survival-configs.ts.
  if (name.startsWith('surv:')) {
    const c = SURVIVAL[name.slice(5)];
    if (!c) throw new Error(`Нет конфигурации ${name}`);
    return { redesign: c.redesign, off: new Set(c.off ?? []) };
  }
  // Window «Поле боя»: «bf:<name>» of scripts/battlefield-configs.ts.
  if (name.startsWith('bf:')) {
    const c = BF_CONFIGS[name.slice(3)];
    if (!c) throw new Error(`Нет конфигурации ${name}`);
    return { redesign: c.redesign, off: new Set(c.off ?? []) };
  }
  const off = new Set(['trick:regroup']);
  if (name === 'set') return { redesign: SET_0912, off };
  // Window «Легенда 4»: «Pboarding+Cdeal» — any two kinds by name.
  const named = /^P(\w+)\+C(\w+)$/.exec(name);
  const [p, c] = named ? [named[1] as L3Pirates, named[2] as L3Company] : (PAIRS[name.slice(0, 2)] ?? []);
  if (!p) throw new Error(`Нет конфигурации ${name}`);
  // «L2+L3c»: the Pirates of L2 with the Company of L3 (a hybrid).
  const m = named ? null : /\+L(\d)c$/.exec(name);
  const company = m ? PAIRS[`L${m[1]}`][1] : c;
  // --l3 "flagWeak=0,flagFull=1": numbers of the variants (as scripts/sim-rules2.ts).
  const spec = arg('l3', '');
  const n = spec ? Object.fromEntries(spec.split(',').map((kv) => kv.split('=')).map(([k, v]) => [k, Number(v)])) : undefined;
  return { redesign: { ...SET_0912, legend3: { p, c: company, ...(n ? { n } : {}) } }, off };
}

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

const f = (x: number, d = 1) => x.toFixed(d).replace('.', ',');
/** Half the width of the 95 % interval of a share p over n games, in points. */
const ci = (p: number, n: number) => 196 * Math.sqrt((p * (1 - p)) / Math.max(1, n));

fs.mkdirSync('report/smart', { recursive: true });
const mode = arg('mode', 'match');
const cfgName = arg('config', 'set');
const cfg = config(cfgName);
const offs: Record<Side, BotOff> = { ПИРАТЫ: cfg.off, КОМПАНИЯ: cfg.off };
const seed = Number(arg('seed', '1'));

function weightsOf(spec: string): number[] {
  if (spec === 'w') return BASE_WEIGHTS;
  const file = spec.slice(2);
  return JSON.parse(fs.readFileSync(file, 'utf8')).weights;
}

if (mode === 'match') {
  const games = Number(arg('games', '100'));
  const [part, parts] = arg('part', '0/1').split('/').map(Number);
  const guesses = Number(arg('guesses', '4'));
  const limit = Number(arg('limit', '24'));
  const choices: Record<string, Record<string, number>> = { ПИРАТЫ: {}, КОМПАНИЯ: {} };
  const legendRounds: Record<string, number[]> = { ПИРАТЫ: [], КОМПАНИЯ: [] };
  const note = (side: Side, label: string, round: number) => {
    const key = label.replace(/(Ж|М|И|Г)→(Ж|М|И|Г)/, 'X→Y');
    choices[side][key] = (choices[side][key] ?? 0) + 1;
    if (label.startsWith('Легенда')) legendRounds[side].push(round);
  };
  const make = (spec: string): Chooser | null => {
    if (spec === 'base') return null;
    if (spec === 'mc') return monteCarloChooser({ guesses, limit, off: offs, onChoice: (side, plan, _s, _b, round) => note(side, plan.label, round) });
    return weightedChooser({ weights: weightsOf(spec), guesses: 2, limit, off: offs, onChoice: (side, plan, round) => note(side, plan.label, round) });
  };
  const pSpec = arg('pirates', 'base');
  const cSpec = arg('company', 'base');
  const choosers = { ПИРАТЫ: make(pSpec), КОМПАНИЯ: make(cSpec) };
  let pirates = 0;
  let n = 0;
  let rounds = 0;
  let sinkSum = 0;
  let sinkN = 0;
  let turnsAll = 0;
  let loneAll = 0;
  const started = Date.now();
  const seeds = labSeeds(seed, games).filter((_, i) => i % parts === part);
  for (const gs of seeds) {
    const start = createGame(data, { seed: gs, redesign: cfg.redesign }).state;
    const r = playMatch(data, start, choosers, offs, gs);
    n++;
    rounds += r.rounds;
    if (r.firstSink) {
      sinkSum += r.firstSink;
      sinkN++;
    }
    turnsAll += r.turns;
    loneAll += r.lone;
    if (r.winner === 'ПИРАТЫ') pirates++;
    else if (r.winner === 'НИЧЬЯ') pirates += 0.5;
  }
  const p = pirates / n;
  const out = { config: cfgName, pirates: pSpec, company: cSpec, games: n, pirateWins: pirates, rounds: rounds / n, seconds: (Date.now() - started) / 1000, choices, legendRounds };
  console.log(`== ${cfgName}${arg('l3', '') ? ` [${arg('l3', '')}]` : ''}: Пираты ${pSpec} против Компании ${cSpec}, ${n} партий, seed ${seed}, часть ${part}/${parts}: Пираты ${f(p * 100)} % ±${f(ci(p, n))}, раундов ${f(rounds / n)}, первое потопление ${f(sinkSum / Math.max(1, sinkN))}, одиночных ходов ${f((loneAll / Math.max(1, turnsAll)) * 100)} %, ${f(out.seconds, 0)} с`);
  fs.writeFileSync(`report/smart/match-${cfgName.replace(':', '_')}${arg('l3', '') ? '-t' : ''}-${pSpec.replace(/[/:.]/g, '_')}-${cSpec.replace(/[/:.]/g, '_')}-s${seed}-p${part}of${parts}.json`, JSON.stringify(out, null, 1));
} else if (mode === 'evolve') {
  // Each genome (weights) plays `games` games as the Pirates and as the Company against the base bot, on the same seeds;
  // the best quarter survives, the rest are their mutations and crossings.
  const pop = Number(arg('pop', '12'));
  const gens = Number(arg('gens', '15'));
  const games = Number(arg('games', '24'));
  const limit = Number(arg('limit', '16'));
  const rng = createRng(seed * 7919);
  const mutate = (w: number[], sigma: number) => w.map((x) => x + sigma * (rng.next() + rng.next() + rng.next() - 1.5) * 2 * Math.max(0.3, Math.abs(x)));
  let genomes: number[][] = [BASE_WEIGHTS, ...Array.from({ length: pop - 1 }, () => mutate(BASE_WEIGHTS, 0.6))];
  const history: { gen: number; best: number[]; fitness: number; pirates: number; company: number }[] = [];
  const started = Date.now();
  for (let g = 0; g < gens; g++) {
    const seeds = labSeeds(seed * 1000 + g, games);
    const fit = genomes.map((w) => {
      let asP = 0;
      let asC = 0;
      for (const gs of seeds) {
        const start = createGame(data, { seed: gs, redesign: cfg.redesign }).state;
        const ch = weightedChooser({ weights: w, guesses: 1, limit, off: offs });
        const a = playMatch(data, start, { ПИРАТЫ: ch, КОМПАНИЯ: null }, offs, gs);
        const b = playMatch(data, start, { ПИРАТЫ: null, КОМПАНИЯ: ch }, offs, gs);
        asP += a.winner === 'ПИРАТЫ' ? 1 : 0;
        asC += b.winner === 'КОМПАНИЯ' ? 1 : 0;
      }
      return { w, asP: asP / games, asC: asC / games, fit: (asP + asC) / (2 * games) };
    });
    fit.sort((a, b) => b.fit - a.fit);
    const best = fit[0];
    history.push({ gen: g, best: best.w, fitness: best.fit, pirates: best.asP, company: best.asC });
    console.log(`поколение ${g}: лучший ${f(best.fit * 100)} % (Пиратами ${f(best.asP * 100)} %, Компанией ${f(best.asC * 100)} %), средний ${f((fit.reduce((s, x) => s + x.fit, 0) / fit.length) * 100)} %, ${f((Date.now() - started) / 1000, 0)} с`);
    const elite = fit.slice(0, Math.max(2, Math.floor(pop / 4))).map((x) => x.w);
    const next = [...elite];
    while (next.length < pop) {
      const a = elite[rng.int(elite.length)];
      const b = elite[rng.int(elite.length)];
      const child = a.map((x, i) => (rng.next() < 0.5 ? x : b[i]));
      next.push(mutate(child, 0.3));
    }
    genomes = next;
  }
  const best = history[history.length - 1].best;
  const out = { config: cfgName, names: WEIGHT_NAMES, weights: best, base: BASE_WEIGHTS, history };
  console.log('Веса:', WEIGHT_NAMES.map((n, i) => `${n} ${f(best[i], 2)}`).join('; '));
  fs.writeFileSync(`report/smart/evolve-${cfgName}-s${seed}.json`, JSON.stringify(out, null, 1));
}
