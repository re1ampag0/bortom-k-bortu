// The window «Живучесть» (docs/rules-2/survival.md): ships sink too early. Bot games only.
//   npm run sim:survival -- --diag [--config main] [--games 3000] [--seed 1]   — why ships sink early (rounds 1–3)
//   npm run sim:survival -- --config <name> [--games 3000] [--seed 1]          — one variant (see CONFIGS)
// Same seeds as npm run sim (labSeeds): «main» with seed 1 and 3000 games gives the 46.5 % of the main report.
import fs from 'node:fs';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { labData, labSeeds } from '../src/engine/sim/lab';
import { playGame, SIDES } from '../src/engine/sim/sim';
import { cardByCode, type Action, type GameEvent, type GameState } from '../src/engine/state';
import type { GameData, Side } from '../src/engine/types';

import { CONFIGS, type Config } from './survival-configs';

function dataOf(base: GameData, c: Config): GameData {
  const d = labData(base, (c.off ?? []).filter((x) => x === 'souls' || x === 'free_regroup'));
  return { ...d, rules: c.rules ? { ...d.rules, ...c.rules } : d.rules, econ: c.econ ? { ...d.econ, ...c.econ } : d.econ };
}

const f = (x: number, d = 1) => x.toFixed(d).replace('.', ',');
const pct = (a: number, b: number, d = 0) => `${f((a / Math.max(1, b)) * 100, d)} %`;

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

/** Damage sources as sim.ts names them, plus the Legend's name. */
const EVENT_SOURCE: Partial<Record<GameEvent['type'], string>> = {
  turnStarted: 'other',
  volley: 'volley',
  hit: 'volley',
  cardPlayed: 'card',
  legendPlayed: 'legend',
  reaction: 'reaction',
  fireDamage: 'fire',
  seaRevealed: 'sea',
  seaEffect: 'sea',
  heart: 'volley',
  revengeShot: 'volley',
};
const ACTION_SOURCE: Partial<Record<Action['type'], string>> = { volley: 'volley', playCard: 'card', playLegend: 'legend', react: 'reaction' };

/** One game watched turn by turn. */
interface Watch {
  key: string;
  round: number;
  active: Side;
  /** Hull lost in this turn by each ship (all sources). */
  lost: Record<string, number>;
  /** Volleys that hit each enemy ship in this turn (`hit` events). */
  volleysAt: Record<string, number>;
  hullAtStart: Record<string, number>;
  /** Hull lost in this turn by each ship, by source. */
  bySource: Record<string, Record<string, number>>;
}

export interface Metrics {
  games: number;
  wins: Record<string, number>;
  rounds: number[];
  firstSink: number[];
  turns: Record<Side, number>;
  lone: Record<Side, number>;
  /** Free counters: «key» → sum over games. */
  c: Record<string, number>;
}

/** Plays the games and fills the metrics; `diag` collects the early rounds in detail. */
export function run(base: GameData, conf: Config, games: number, seed: number, diag = false): Metrics {
  const data = dataOf(base, conf);
  const m: Metrics = { games, wins: {}, rounds: [], firstSink: [], turns: { ПИРАТЫ: 0, КОМПАНИЯ: 0 }, lone: { ПИРАТЫ: 0, КОМПАНИЯ: 0 }, c: {} };
  const add = (k: string, n = 1) => (m.c[k] = (m.c[k] ?? 0) + n);
  for (const gs of labSeeds(seed, games)) {
    let turnKey = '';
    let sinkRound = 0;
    let w: Watch | null = null;
    let firstDone = false;
    let knockRound = 0;
    const shipSide = (s: GameState, code: string) => s.ships[code].side;
    const closeTurn = (s: GameState) => {
      if (!w || !diag) return;
      const r = Math.min(w.round, 4);
      const side = w.active;
      const enemies = Object.values(s.ships).filter((x) => x.side !== side);
      const lostEnemy = enemies.map((x) => w!.lost[x.code] ?? 0);
      const max = Math.max(0, ...lostEnemy);
      add(`r${r}.${side}.turns`);
      add(`r${r}.${side}.lost`, lostEnemy.reduce((a, b) => a + b, 0));
      add(`r${r}.${side}.max`, max);
      if (max >= 5) add(`r${r}.${side}.max5`);
      if (max >= 7) add(`r${r}.${side}.max7`);
      if (max >= 9) add(`r${r}.${side}.max9`);
      for (const x of enemies) for (const [src, n] of Object.entries(w.bySource[x.code] ?? {})) add(`r${r}.${side}.src:${src}`, n);
      const two = enemies.some((x) => (w!.volleysAt[x.code] ?? 0) >= 2);
      const alive = Object.values(s.ships).filter((x) => x.side === side && !x.sunk).length;
      if (alive === 2 || w.hullAtStart[`ally:${side}`] === 2) {
        add(`r${r}.${side}.twoShips`);
        if (two) add(`r${r}.${side}.focus`);
      }
    };
    const onEvents = (before: GameState, action: Action | null, events: GameEvent[], after: GameState) => {
      let source = action ? (ACTION_SOURCE[action.type] ?? 'other') : 'other';
      let legend = '';
      for (const e of events) {
        if (e.type === 'roundStarted' && diag && e.round <= 3) {
          for (const x of Object.values(after.ships)) {
            add(`hull.r${e.round}:${x.code}`, x.sunk ? 0 : x.tracks.hull);
            if (!x.sunk && x.tracks.hull <= 4) add(`low.r${e.round}:${x.code}`);
          }
          add(`hull.r${e.round}:games`);
        }
        if (e.type === 'burning' || e.type === 'towed') add(`${shipSide(before, e.ship)}.surv:${e.type}`);
        if (e.type === 'struck' || e.type === 'prize') add(`${e.side}.surv:${e.type}`);
        if (e.type === 'burning' || e.type === 'sunk' || e.type === 'towed') {
          if (!knockRound) knockRound = after.round;
        }
        if (e.type === 'turnStarted') {
          closeTurn(before);
          if (diag && after.round === 1) add(`powder.first:${e.side}`, after.teams[e.side].powder);
          const hullAtStart: Record<string, number> = {};
          for (const x of Object.values(after.ships)) hullAtStart[x.code] = x.sunk ? 0 : x.tracks.hull;
          hullAtStart[`ally:${e.side}`] = Object.values(after.ships).filter((x) => x.side === e.side && !x.sunk).length;
          w = { key: `${after.round}:${e.side}`, round: after.round, active: e.side, lost: {}, volleysAt: {}, hullAtStart, bySource: {} };
        }
        source = EVENT_SOURCE[e.type] ?? source;
        if (e.type === 'legendPlayed') legend = cardByCode(data, e.card).name;
        if (!w) continue;
        if (e.type === 'hit') {
          w.volleysAt[e.target] = (w.volleysAt[e.target] ?? 0) + 1;
          if (diag && e.track === 'hull' && shipSide(before, e.target) !== w.active) {
            const r = Math.min(w.round, 4);
            for (const t of e.terms) {
              const k = t.src?.kind ?? 'other';
              add(`r${r}.${w.active}.term:${k}`, t.n);
            }
            add(`r${r}.${w.active}.term:final`, e.damage);
            add(`r${r}.${w.active}.hits`);
          }
        }
        if (e.type === 'damage') {
          const n = (e.track === 'hull' ? e.amount : 0) + e.toHull;
          if (n > 0) {
            w.lost[e.ship] = (w.lost[e.ship] ?? 0) + n;
            const src = source === 'legend' && legend ? `legend:${legend}` : source;
            const b = (w.bySource[e.ship] ??= {});
            b[src] = (b[src] ?? 0) + n;
          }
        }
        if (e.type === 'sunk' && !firstDone) {
          firstDone = true;
          const r = after.round;
          add(`first.ship:${e.ship}`);
          add(`first.round:${Math.min(r, 5)}`);
          add(`first.inTurnOf:${w.active === shipSide(before, e.ship) ? 'own' : 'enemy'}`);
          add(`first.hullAtStart`, w.hullAtStart[e.ship] ?? 0);
          add(`first.lostInTurn`, w.lost[e.ship] ?? 0);
          if ((w.volleysAt[e.ship] ?? 0) >= 2) add('first.focused');
          if ((w.hullAtStart[e.ship] ?? 0) <= 4) add('first.wasLow');
          const src = source === 'legend' && legend ? `legend:${legend}` : source;
          add(`first.killer:${src}`);
          // Was the ship hit in the turn before (the enemy's previous turn)? Track how many turns of damage sank it.
        }
      }
    };
    const onState = (st: GameState) => {
      if (!sinkRound && Object.values(st.ships).some((x) => x.sunk)) sinkRound = st.round;
      const key = `${st.round}:${st.active}`;
      if (key !== turnKey && !st.winner) {
        turnKey = key;
        m.turns[st.active]++;
        if (Object.values(st.ships).filter((x) => x.side === st.active && !x.sunk && !x.adrift).length === 1) m.lone[st.active]++;
      }
    };
    const g = playGame(data, gs, 'standard', onState, { off: new Set(conf.off ?? []), redesign: conf.redesign, onEvents });
    m.wins[g.winner] = (m.wins[g.winner] ?? 0) + 1;
    m.rounds.push(g.rounds);
    if (sinkRound) m.firstSink.push(sinkRound);
    if (knockRound) add('knock', knockRound);
  }
  return m;
}

export function summary(m: Metrics) {
  const n = m.games;
  const turns = m.turns.ПИРАТЫ + m.turns.КОМПАНИЯ;
  const sorted = [...m.rounds].sort((a, b) => a - b);
  return {
    pirates: ((m.wins.ПИРАТЫ ?? 0) / n) * 100,
    draws: ((m.wins.НИЧЬЯ ?? 0) / n) * 100,
    rounds: m.rounds.reduce((a, b) => a + b, 0) / n,
    rounds10: sorted[Math.floor(n / 10)],
    rounds90: sorted[Math.floor((n * 9) / 10)],
    firstSink: m.firstSink.reduce((a, b) => a + b, 0) / Math.max(1, m.firstSink.length),
    firstEarly: (m.firstSink.filter((r) => r <= 2).length / Math.max(1, m.firstSink.length)) * 100,
    noSink: ((n - m.firstSink.length) / n) * 100,
    knock: (m.c.knock ?? 0) / n,
    lone: ((m.lone.ПИРАТЫ + m.lone.КОМПАНИЯ) / Math.max(1, turns)) * 100,
    loneP: (m.lone.ПИРАТЫ / Math.max(1, m.turns.ПИРАТЫ)) * 100,
    loneC: (m.lone.КОМПАНИЯ / Math.max(1, m.turns.КОМПАНИЯ)) * 100,
  };
}

function printDiag(m: Metrics): void {
  const c = (k: string) => m.c[k] ?? 0;
  const SHIP: Record<string, string> = { Ж: '«Жемчужина»', М: '«Месть»', И: '«Индевор»', Г: '«Голландец»' };
  console.log('\n== Урон по Корпусу врага за ход (раунды 1–3), на ход команды');
  console.log('раунд | сторона | ходов | урона всего | макс. по одной цели | ≥5 / ≥7 / ≥9 по одной цели | оба Залпа в одну цель (из ходов с двумя кораблями)');
  for (const r of [1, 2, 3]) {
    for (const side of SIDES) {
      const p = `r${r}.${side}`;
      const t = c(`${p}.turns`);
      console.log(`${r} | ${side} | ${t} | ${f(c(`${p}.lost`) / t)} | ${f(c(`${p}.max`) / t)} | ${pct(c(`${p}.max5`), t)} / ${pct(c(`${p}.max7`), t)} / ${pct(c(`${p}.max9`), t)} | ${pct(c(`${p}.focus`), c(`${p}.twoShips`))}`);
    }
  }
  console.log('\n== Откуда урон по Корпусу в раундах 1–2 (на ход команды)');
  for (const side of SIDES) {
    const t = c(`r1.${side}.turns`) + c(`r2.${side}.turns`);
    const srcs: Record<string, number> = {};
    for (const r of [1, 2]) for (const [k, n] of Object.entries(m.c)) if (k.startsWith(`r${r}.${side}.src:`)) srcs[k.split('src:')[1]] = (srcs[k.split('src:')[1]] ?? 0) + n;
    const total = Object.values(srcs).reduce((a, b) => a + b, 0);
    console.log(`${side}: ${Object.entries(srcs).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${f(n / t, 2)} (${pct(n, total)})`).join('; ')}`);
    const terms: Record<string, number> = {};
    for (const r of [1, 2]) for (const [k, n] of Object.entries(m.c)) if (k.startsWith(`r${r}.${side}.term:`)) terms[k.split('term:')[1]] = (terms[k.split('term:')[1]] ?? 0) + n;
    const hits = c(`r1.${side}.hits`) + c(`r2.${side}.hits`);
    console.log(`  Залп по Корпусу в среднем (${hits} попаданий): ${Object.entries(terms).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${f(n / hits, 2)}`).join('; ')}`);
  }
  console.log('\n== Корпус в начале раунда (среднее; у утонувших 0) и доля кораблей с Корпусом ≤4');
  for (const r of [2, 3]) {
    const g = c(`hull.r${r}:games`);
    console.log(`раунд ${r}: ${['Ж', 'М', 'И', 'Г'].map((x) => `${SHIP[x]} ${f(c(`hull.r${r}:${x}`) / g)} (≤4: ${pct(c(`low.r${r}:${x}`), g)})`).join(', ')}`);
  }
  console.log(`Порох в первый ход: Пираты ${f(c('powder.first:ПИРАТЫ') / m.games)}, Компания ${f(c('powder.first:КОМПАНИЯ') / m.games)}`);
  console.log('\n== Первое потопление');
  const sunk = m.firstSink.length;
  console.log(`корабль: ${['Ж', 'М', 'И', 'Г'].map((x) => `${SHIP[x]} ${pct(c(`first.ship:${x}`), sunk)}`).join(', ')}`);
  console.log(`раунд: ${[1, 2, 3, 4, 5].map((r) => `${r}${r === 5 ? '+' : ''} — ${pct(c(`first.round:${r}`), sunk)}`).join(', ')}`);
  console.log(`утонул в ход противника: ${pct(c('first.inTurnOf:enemy'), sunk)}; Корпус в начале того хода ${f(c('first.hullAtStart') / sunk)}; потерял за этот ход ${f(c('first.lostInTurn') / sunk)}`);
  console.log(`в этот ход по нему били 2+ Залпа: ${pct(c('first.focused'), sunk)}; в начале хода Корпус был ≤4: ${pct(c('first.wasLow'), sunk)}`);
  console.log(`чем добит: ${Object.entries(m.c).filter(([k]) => k.startsWith('first.killer:')).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k.split(':').slice(1).join(':')} ${pct(n, sunk)}`).join(', ')}`);
}

export function printRow(name: string, m: Metrics, seed: number): void {
  const s = summary(m);
  console.log(`== ${name}: ${m.games} партий, seed ${seed}`);
  console.log(`Пираты ${f(s.pirates)} % (ничьи ${f(s.draws)} %); раундов ${f(s.rounds)} (10 % — ${s.rounds10}, 90 % — ${s.rounds90})`);
  console.log(`Первое потопление: раунд ${f(s.firstSink)}, во 2-м или раньше ${f(s.firstEarly, 0)} %, без потоплений ${f(s.noSink)} %; первый корабль «выбит» (Корпус 0 или буксир) в раунде ${f(s.knock)}`);
  console.log(`Ходов с одним кораблём ${f(s.lone)} % (Пираты ${f(s.loneP)} %, Компания ${f(s.loneC)} %)`);
  const keys = [...new Set(Object.keys(m.c).filter((k) => k.includes('.surv:')).map((k) => k.split('.').slice(1).join('.')))].sort();
  for (const k of keys) console.log(`  ${k.padEnd(40)} ${f((m.c[`ПИРАТЫ.${k}`] ?? 0) / m.games, 2)} / ${f((m.c[`КОМПАНИЯ.${k}`] ?? 0) / m.games, 2)} за партию (П / К)`);
}

const isMain = !process.env.SURVIVAL_LIB;
if (isMain) {
  const data = loadGameData(raw);
  const seed = Number(arg('seed', '1'));
  const games = Number(arg('games', '3000'));
  const key = arg('config', 'main');
  const conf = CONFIGS[key];
  if (!conf) {
    console.error(`Нет конфигурации ${key}: ${Object.keys(CONFIGS).join(', ')}`);
    process.exit(1);
  }
  const started = Date.now();
  const diag = process.argv.includes('--diag');
  const m = run(data, conf, games, seed, diag);
  printRow(conf.name, m, seed);
  if (diag) printDiag(m);
  console.log(`(${f((Date.now() - started) / 1000, 0)} с)`);
  fs.mkdirSync('report/survival', { recursive: true });
  fs.writeFileSync(`report/survival/${key}${diag ? '-diag' : ''}-s${seed}.json`, JSON.stringify({ summary: summary(m), c: m.c }, null, 1));
}
