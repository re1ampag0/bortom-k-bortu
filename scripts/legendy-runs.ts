// Bot games of the proba «Командные Легенды» (src/engine/legendy.ts), numbers for docs/rules-2/legenda/progony.md:
//   npx vite-node scripts/legendy-runs.ts --games 3000 --seed 1 --pairs boarding:depth,flag:order [--proby legendy,mehaniki] [--n need=5]
// «цель тонет» — of the Legends played, how often the ship it hit sank before the end of that turn (in brackets: of those
// that reached a ship: a broken order, a flag not opened hit nobody).
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { playGame } from '../src/engine/sim/sim';
import { PROBY } from '../src/engine/proby';
import type { LegendyKind } from '../src/engine/state';
import { AHEAD_DEFAULT, aheadAgent, playAgents } from '../src/engine/ai/ahead';
import { createGame } from '../src/engine/engine';
import { probyData } from '../src/engine/proby';
import { labSeeds } from '../src/engine/sim/lab';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};
const games = Number(arg('games', '1000'));
const seed = Number(arg('seed', '1'));
const proby = arg('proby', 'legendy').split(',').filter(Boolean);
const n = Object.fromEntries(arg('n', '').split(',').filter(Boolean).map((x) => [x.split('=')[0], Number(x.split('=')[1])]));
const own = PROBY.find((p) => p.id === 'legendy')!;
own.redesign = { legendy: { n } };
const data = loadGameData(raw);
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : '—');

// --strong 1: both sides are the strong bot «Наперёд» (ai/ahead.ts); --from 0 --games 100 — a part of a long run.
const from = Number(arg('from', '0'));
// The same games as `npm run sim`: seed 1 and 3000 games without proby give the 46.5 %.
const seeds = labSeeds(seed, from + games);
if (arg('strong', '')) {
  const none = new Set<string>();
  const o = { ...AHEAD_DEFAULT, budget: Number(arg('budget', '48')), off: { ПИРАТЫ: none, КОМПАНИЯ: none } };
  for (const pair of arg('pairs', 'boarding:depth').split(',')) {
    const [p, c] = pair.split(':') as LegendyKind[];
    const d = probyData(data, proby);
    let pirates = 0;
    let rounds = 0;
    const played = { ПИРАТЫ: 0, КОМПАНИЯ: 0 };
    for (let i = from; i < from + games; i++) {
      const start = createGame(d, { seed: seeds[i], proby, legendy: { ПИРАТЫ: p, КОМПАНИЯ: c } }).state;
      const r = playAgents(d, start, { ПИРАТЫ: aheadAgent(o, i * 2 + 1), КОМПАНИЯ: aheadAgent(o, i * 2 + 2) });
      if (r.winner === 'ПИРАТЫ') pirates++;
      rounds += r.rounds;
      played.ПИРАТЫ += r.state.leg?.played.ПИРАТЫ ?? 0;
      played.КОМПАНИЯ += r.state.leg?.played.КОМПАНИЯ ?? 0;
    }
    console.log(JSON.stringify({ pair: proby.includes('legendy') ? pair : proby.join('+') || 'main', from, games, pirates, rounds, played }));
  }
  process.exit(0);
}

for (const pair of arg('pairs', 'boarding:depth').split(',')) {
  const [p, c] = pair.split(':') as LegendyKind[];
  let pirates = 0;
  let draws = 0;
  let rounds = 0;
  const side = { ПИРАТЫ: { played: 0, games: 0, hits: 0, sank: 0 }, КОМПАНИЯ: { played: 0, games: 0, hits: 0, sank: 0 } };
  const what: Record<string, number> = {};
  for (let i = 0; i < games; i++) {
    const seen = new Set<string>();
    let marks: { side: 'ПИРАТЫ' | 'КОМПАНИЯ'; ship: string }[] = [];
    const r = playGame(data, seeds[i], 'standard', undefined, {
      proby,
      legendy: { ПИРАТЫ: p, КОМПАНИЯ: c },
      onEvents: (_b, _a, events) => {
        for (const e of events) {
          if (e.type === 'turnStarted') marks = [];
          if (e.type === 'legendy') {
            const key = `${e.power}:${e.what}`;
            what[key] = (what[key] ?? 0) + 1;
            if (e.what === 'played') {
              side[e.side].played++;
              if (!seen.has(e.side)) side[e.side].games++;
              seen.add(e.side);
            }
            const hit = (e.what === 'played' && e.power === 'boarding') || e.what === 'struck' || e.what === 'opened' || e.what === 'refused';
            if (hit && e.target) {
              side[e.side].hits++;
              marks.push({ side: e.side, ship: e.target });
            }
          }
          if (e.type === 'sunk') {
            for (const m of marks) if (m.ship === e.ship) side[m.side].sank++;
            marks = marks.filter((m) => m.ship !== e.ship);
          }
        }
      },
    });
    if (r.winner === 'ПИРАТЫ') pirates++;
    if (r.winner === 'НИЧЬЯ') draws++;
    rounds += r.rounds;
  }
  const show = (k: 'ПИРАТЫ' | 'КОМПАНИЯ') => `${(side[k].played / games).toFixed(2)}/партию, цель тонет ${pct(side[k].sank, side[k].played)} (из дошедших ${pct(side[k].sank, side[k].hits)})`;
  console.log(`${pair} seed ${seed} ×${games}: Пираты ${pct(pirates, games)}, ничьи ${pct(draws, games)}, раундов ${(rounds / games).toFixed(2)} | П ${show('ПИРАТЫ')} | К ${show('КОМПАНИЯ')} | ${Object.entries(what).sort().map(([k, v]) => `${k} ${v}`).join(', ')}`);
}
