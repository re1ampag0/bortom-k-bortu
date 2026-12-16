// Bot games of the redesign proposal (docs/ideas/redesign.md): the main game, the base game and the team redesign.
//   npm run sim:redesign -- --config main|base|team|... [--games 3000] [--seed 1]
//   npm run sim:redesign -- --ablation [--games 1000]   — one rule off at a time (the cost of each rule)
// Same seeds as npm run sim (labSeeds): «main» with seed 1 and 3000 games gives the 46.5 % of the main report.
// The main game and scripts/sim.ts do not change: the new rules are GameOptions.redesign, off by default.
import fs from 'node:fs';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { labData, labSeeds } from '../src/engine/sim/lab';
import { playGame, SIDES, type GameResult, type PlayOptions } from '../src/engine/sim/sim';
import type { Redesign, Variant } from '../src/engine/state';
import type { GameData } from '../src/engine/types';

interface Config {
  name: string;
  variant?: Variant;
  sea?: boolean;
  legends?: boolean;
  /** Features of the balance lab the bots skip (sim/lab.ts FEATURES) and 'treasury'. */
  off?: string[];
  /** Changes of data.rules (numbers only). */
  rules?: Record<string, number>;
  redesign?: Redesign;
}

/** Abilities of the ships the base game puts aside: every ability but «Греческий огонь» (it is on the cards). */
const ABILITIES_OFF = ['plans', 'free_regroup', 'sword', 'treasury', 'heart', 'souls', 'dive'];
const NO_REGROUP = { regroupCost: 99 };
const BASE2_OFF = ABILITIES_OFF.filter((x) => x !== 'heart');
const COVER = { cost: 1, reduce: 1, pearlFree: true };
const TEAM: Redesign = { cover: COVER, allyCards: true, teamLegend: { ПИРАТЫ: 'М', КОМПАНИЯ: 'И' } };

export const CONFIGS: Record<string, Config> = {
  main: { name: 'Основная игра (как на сайте)' },
  first: { name: '«Первая партия» как есть: без моря и Легенд, Компании 3 Пороха', variant: 'first' },
  // The base game through the lab only (no new engine rules): the variant «Первая партия», the abilities off, no Regroup.
  base: { name: 'Базовая игра', variant: 'first', off: ABILITIES_OFF, rules: NO_REGROUP },
  // Run 2 gave the Pirates 58.5 %: the Company keeps «Сердце Дейви Джонса» (a team ability) and starts with 4 Powder, as in
  // the main game (one special rule of «Первая партия» less).
  base2: { name: 'Базовая игра v2: + Сердце Дейви Джонса, Компании 4 Пороха', variant: 'first', off: BASE2_OFF, rules: { ...NO_REGROUP, firstGameSecondStart: 4 } },
  team: { name: 'Командный редизайн', redesign: TEAM },
  team2: { name: 'Командный редизайн, Прикрыть за 0 (бесплатно всем)', redesign: { ...TEAM, cover: { ...COVER, cost: 0 } } },
  team3: { name: 'Командный редизайн, Прикрыть −2', redesign: { ...TEAM, cover: { ...COVER, reduce: 2 } } },
  // The base game v2 with «Прикрыть союзника» and «Карта союзнику» (no Legends in it, so no team Legend).
  baseTeam: { name: 'Базовая v2 + Прикрыть союзника + Карта союзнику', variant: 'first', off: BASE2_OFF, rules: { firstGameSecondStart: 4 }, redesign: { cover: COVER, allyCards: true } },
};

/** One rule off at a time, from the main game. */
const ABLATION: Config[] = [
  { name: 'всё включено' },
  { name: 'без Колоды моря', sea: false },
  { name: 'без Легенд', legends: false },
  { name: 'без Перестроения (и «Быстрее ветра»)', rules: NO_REGROUP, off: ['free_regroup'] },
  { name: 'без совместного залпа', rules: { jointBonus: 0 } },
  { name: 'без Душ «Голландца»', off: ['souls'] },
  { name: 'без «Джек ускользает»', off: ['jack'] },
  { name: 'без «Корабль в бутылке»', off: ['bottle'] },
  { name: 'без бесплатного Перестроения Пиратов', off: ['free_regroup'] },
  { name: 'без Меча Тритона', off: ['sword'] },
  { name: 'без Планов «Жемчужины»', off: ['plans'] },
  { name: 'без Погружения', off: ['dive'] },
  { name: 'без Сердца Дейви Джонса', off: ['heart'] },
  { name: 'без Казны Компании', off: ['treasury'] },
];

function dataOf(base: GameData, c: Config): GameData {
  const d = labData(base, c.off ?? []);
  return c.rules ? { ...d, rules: { ...d.rules, ...c.rules } } : d;
}

export interface Row {
  name: string;
  games: number;
  pirates: number;
  company: number;
  draws: number;
  rounds: number;
  rounds10: number;
  rounds90: number;
  /** Per game, by side: «ПИРАТЫ.covers» … */
  per: Record<string, number>;
}

const COUNTERS = ['volleys', 'joint', 'regroups', 'covers', 'allyPlays', 'allyCharges', 'passes', 'planned', 'sword', 'heart', 'dived', 'treasury', 'soulsSpent', 'firesTaken', 'firesOut', 'jackEscape'];

function run(base: GameData, c: Config, games: number, seed: number): Row {
  const data = dataOf(base, c);
  const opts: PlayOptions = { off: new Set(c.off ?? []), sea: c.sea, legends: c.legends, redesign: c.redesign };
  const wins = { ПИРАТЫ: 0, КОМПАНИЯ: 0, НИЧЬЯ: 0 };
  const rounds: number[] = [];
  const per: Record<string, number> = {};
  const add = (k: string, n: number) => (per[k] = (per[k] ?? 0) + n / games);
  for (const s of labSeeds(seed, games)) {
    const g: GameResult = playGame(data, s, c.variant ?? 'standard', undefined, opts);
    wins[g.winner]++;
    rounds.push(g.rounds);
    for (const side of SIDES) {
      const st = g.stats[side];
      for (const k of COUNTERS) add(`${side}.${k}`, st.counts[k] ?? 0);
      add(`${side}.legends`, st.legends);
      add(`${side}.reactions`, st.reactions);
      add(`${side}.sold`, st.sold);
      add(`${side}.turns`, st.turns);
      add(`${side}.cards`, st.cardsPlayed);
      for (const [k, n] of Object.entries(st.counts)) if (k.startsWith('swap:') || k.startsWith('refused:')) add(`${side}.${k}`, n);
    }
  }
  const sorted = [...rounds].sort((a, b) => a - b);
  return {
    name: c.name,
    games,
    pirates: (wins.ПИРАТЫ / games) * 100,
    company: (wins.КОМПАНИЯ / games) * 100,
    draws: (wins.НИЧЬЯ / games) * 100,
    rounds: rounds.reduce((a, b) => a + b, 0) / games,
    rounds10: sorted[Math.floor(games / 10)],
    rounds90: sorted[Math.floor((games * 9) / 10)],
    per,
  };
}

const f = (x: number, d = 1) => x.toFixed(d).replace('.', ',');

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

const data = loadGameData(raw);
const seed = Number(arg('seed', '1'));
fs.mkdirSync('report/redesign', { recursive: true });

if (process.argv.includes('--ablation')) {
  const games = Number(arg('games', '1000'));
  const rows = ABLATION.map((c) => run(data, c, games, seed));
  const base = rows[0].pirates;
  console.log(`== Цена каждого правила: ${games} партий, seed ${seed}`);
  for (const r of rows) {
    console.log(`${r.name.padEnd(40)} Пираты ${f(r.pirates).padStart(5)} %  (${(r.pirates - base >= 0 ? '+' : '') + f(r.pirates - base)})  раундов ${f(r.rounds)}`);
  }
  fs.writeFileSync('report/redesign/ablation.json', JSON.stringify(rows, null, 1));
} else {
  const key = arg('config', 'main');
  const c = CONFIGS[key];
  if (!c) {
    console.error(`Нет конфигурации ${key}: ${Object.keys(CONFIGS).join(', ')}`);
    process.exit(1);
  }
  const games = Number(arg('games', '3000'));
  const started = Date.now();
  const r = run(data, c, games, seed);
  console.log(`== ${r.name}: ${games} партий, seed ${seed} (${((Date.now() - started) / 1000).toFixed(1)} с)`);
  console.log(`Победы Пиратов ${f(r.pirates)} %, Компании ${f(r.company)} %, ничьи ${f(r.draws)} %`);
  console.log(`Раундов: среднее ${f(r.rounds)}, 10 % — ${r.rounds10}, 90 % — ${r.rounds90}`);
  console.log('За партию (Пираты / Компания):');
  const keys = [...new Set(Object.keys(r.per).map((k) => k.split('.').slice(1).join('.')))].sort();
  for (const k of keys) console.log(`  ${k.padEnd(48)} ${f(r.per[`ПИРАТЫ.${k}`] ?? 0, 2).padStart(6)} / ${f(r.per[`КОМПАНИЯ.${k}`] ?? 0, 2)}`);
  fs.writeFileSync(`report/redesign/${key}.json`, JSON.stringify(r, null, 1));
}
