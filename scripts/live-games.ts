// The flow «Баланс», 27.12: do people play as the bots do? A folder of files of «Скачать партию» → the seven lines of the
// table sheet (docs/rules-2/listok-na-stol.html) for each game and in the mean, next to the «Обычный» and «Сильный» bots.
//   npx vite-node scripts/live-games.ts -- <folder>
//   npx vite-node scripts/live-games.ts -- --bots strong --games 40 --save <folder>   — games of bots as such files
//   npx vite-node scripts/live-games.ts -- --etalon                                   — plays the bots' columns anew
// What a file does not hold (minutes, marks, who sat at the table) stays empty: it is written on the paper sheet.
import fs from 'node:fs';
import path from 'node:path';
import raw from '../data/game-data.json';
import { botAnswer, botTurn, newBotMemory } from '../src/engine/ai/bot';
import { strongMove } from '../src/engine/ai/strongMove';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { makeRecord, parseRecord, replay, type MatchRecord } from '../src/engine/match';
import { probyData } from '../src/engine/proby';
import { labSeeds } from '../src/engine/sim/lab';
import { RuleError, cardByCode, shipData, type Action, type GameState } from '../src/engine/state';
import type { GameData, Side } from '../src/engine/types';

const ETALON = 'docs/rules-2/boty-etalon.json';
const main = loadGameData(raw);
const SIDES: Side[] = ['ПИРАТЫ', 'КОМПАНИЯ'];
const COUNTS = ['продали карту', 'отдали карту союзнику', 'поменялись местами', 'оба Залпа в одну цель'] as const;

export interface Sheet {
  winner: string;
  rounds: number;
  left: number;
  sinks: { round: number; ship: string }[];
  counts: Record<Side, number[]>;
  legends: { name: string; round: number }[];
  armadaFirst: boolean;
}

export function sheetOf(r: MatchRecord): Sheet {
  const base: GameData = r.setup.preset ? loadGameData(r.setup.preset.data) : main;
  const data = probyData(base, r.setup.game.proby);
  const out: Sheet = { winner: '', rounds: 0, left: 0, sinks: [], counts: { ПИРАТЫ: [0, 0, 0, 0], КОМПАНИЯ: [0, 0, 0, 0] }, legends: [], armadaFirst: false };
  const end = replay(data, r.setup, r.actions, ({ after, events }) => {
    for (const e of events) {
      const sideOf = (code: string) => after.ships[code].side;
      if (e.type === 'sold') out.counts[sideOf(e.seat)][0]++;
      if (e.type === 'passed') out.counts[sideOf(e.seat)][1]++;
      if (e.type === 'regrouped') out.counts[e.side][2]++;
      if (e.type === 'sideCovered') out.counts[sideOf(e.seat)][2]++;
      if (e.type === 'volley' && e.joint) out.counts[sideOf(e.ship)][3]++;
      if (e.type === 'sunk') out.sinks.push({ round: after.round, ship: shipData(data, e.ship).nick });
      // «Сигнал» of the proba «Баланс»: the Legend counts in the round it was announced, and once.
      if ((e.type === 'legendPlayed' || e.type === 'legendSignal') && !out.legends.some((x) => x.name === cardByCode(data, e.card).name)) out.legends.push({ name: cardByCode(data, e.card).name, round: after.round });
      if (e.type === 'jackEscaped') out.legends.push({ name: cardByCode(data, `${e.ship}-Л`).name, round: after.round });
    }
  });
  out.winner = end.winner ?? 'не доиграна';
  out.rounds = end.round;
  out.left = Object.values(end.ships).filter((x) => !x.sunk).length;
  out.armadaFirst = out.legends.some((x) => x.name === main.legends.И.name && x.round === 1);
  return out;
}

/** The means of a set of games: the lines of the comparison. */
export function means(list: Sheet[]): Record<string, number> {
  const n = Math.max(1, list.length);
  const avg = (g: (x: Sheet) => number) => list.reduce((sum, x) => sum + g(x), 0) / n;
  const out: Record<string, number> = {
    'Пираты победили, %': 100 * avg((x) => (x.winner === 'ПИРАТЫ' ? 1 : 0)),
    'Раундов': avg((x) => x.rounds),
    'Кораблей осталось': avg((x) => x.left),
    'Первое потопление, раунд': list.filter((x) => x.sinks.length).reduce((sum, x) => sum + x.sinks[0].round, 0) / Math.max(1, list.filter((x) => x.sinks.length).length),
  };
  COUNTS.forEach((name, i) => {
    for (const side of SIDES) out[`${side === 'ПИРАТЫ' ? 'Пираты' : 'Компания'} ${name}, раз`] = avg((x) => x.counts[side][i]);
  });
  out['Легенд кораблей сыграно'] = avg((x) => x.legends.length);
  out['«Армада» в 1-м раунде, %'] = 100 * avg((x) => (x.armadaFirst ? 1 : 0));
  return out;
}

export function botRecord(seed: number, bots: 'base' | 'strong'): MatchRecord {
  const setup = { game: { seed }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true } as const;
  let state: GameState = createGame(main, setup.game).state;
  const actions: Action[] = [];
  const apply = (a: Action) => {
    state = applyAction(state, a, main).state;
    actions.push(a);
  };
  if (bots === 'strong') {
    for (let i = 0; i < 3000 && !state.winner; i++) apply(strongMove(state, main, { seed: seed + i, msPerMove: 60_000 })!);
    return makeRecord(main, setup, actions);
  }
  const mem = newBotMemory(seed ^ 0x2545f491);
  const settle = () => {
    while (state.pending && !state.winner) apply(botAnswer(state, main, mem));
  };
  settle();
  while (!state.winner) {
    const turn = botTurn(state, main, mem.rng, mem.off);
    let next = turn.next();
    while (!next.done && !state.winner) {
      let error: string | undefined;
      try {
        apply(next.value);
      } catch (e) {
        if (!(e instanceof RuleError)) throw e;
        error = e.message;
      }
      settle();
      next = turn.next({ state, error });
    }
  }
  return makeRecord(main, setup, actions);
}

const f = (x: number) => (Math.round(x * 10) / 10).toString().replace('.', ',');

function report(dir: string): void {
  const files = fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort();
  const sheets: Sheet[] = [];
  for (const file of files) {
    let s: Sheet;
    try {
      s = sheetOf(parseRecord(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))));
    } catch (e) {
      console.log(`\n### ${file}\nНе прочитана: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    sheets.push(s);
    console.log(`\n### ${file}`);
    console.log('1. Дата, кто за кого, какая по счёту партия: ______ (с листка)');
    console.log('2. Время: ______ (с листка)');
    console.log(`3. Победили: ${s.winner}; раундов ${s.rounds}; кораблей осталось ${s.left}`);
    console.log(`4. Потопления: ${s.sinks.map((x) => `раунд ${x.round} «${x.ship}»`).join('; ') || 'нет'}`);
    console.log(`5. Пираты | Компания: ${COUNTS.map((c, i) => `${c} ${s.counts.ПИРАТЫ[i]} | ${s.counts.КОМПАНИЯ[i]}`).join(' · ')}`);
    console.log(`6. Легенды: ${s.legends.map((x) => `«${x.name}» (раунд ${x.round})`).join(', ') || 'нет'}. «Армада» в 1-м раунде: ${s.armadaFirst ? 'да' : 'нет'}`);
    console.log('7. Интерес, что непонятно, скучал ли потопленный: ______ (с листка)');
  }
  if (sheets.length === 0) return;
  const mine = means(sheets);
  const bots = JSON.parse(fs.readFileSync(ETALON, 'utf8')) as Record<'base' | 'strong', { games: number; means: Record<string, number> }>;
  console.log(`\n| Среднее за партию | Эти партии (${sheets.length}) | Обычный бот (${bots.base.games}) | Сильный бот (${bots.strong.games}) |\n|---|---|---|---|`);
  for (const [k, v] of Object.entries(mine)) console.log(`| ${k} | ${f(v)} | ${f(bots.base.means[k])} | ${f(bots.strong.means[k])} |`);
  if (sheets.length < 6) console.log('\nПартий меньше шести: сравнивать рано.');
}

const at = (name: string) => process.argv.indexOf(`--${name}`);
const value = (name: string, fallback: string) => (at(name) >= 0 ? (process.argv[at(name) + 1] ?? fallback) : fallback);

if (at('etalon') >= 0) {
  const out = Object.fromEntries((['base', 'strong'] as const).map((b) => {
    const games = Number(value(b, b === 'base' ? '1000' : '40'));
    return [b, { games, means: means(labSeeds(1, games).map((seed) => sheetOf(botRecord(seed, b)))) }];
  }));
  fs.writeFileSync(ETALON, `${JSON.stringify(out, null, 1)}\n`);
} else if (at('save') >= 0) {
  const dir = value('save', '');
  fs.mkdirSync(dir, { recursive: true });
  const bots = value('bots', 'base') as 'base' | 'strong';
  for (const seed of labSeeds(1, Number(value('games', '2')))) fs.writeFileSync(path.join(dir, `${bots}-${seed}.json`), JSON.stringify(botRecord(seed, bots)));
} else {
  const dir = process.argv[process.argv.length - 1];
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    console.error('Укажите папку с файлами «Скачать партию»: npx vite-node scripts/live-games.ts -- <папка>');
    process.exit(1);
  }
  report(dir);
}
