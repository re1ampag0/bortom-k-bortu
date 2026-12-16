// Window «Поле и мир», reserve: random sea maps that pass the norm. Draws maps from seeds (src/engine/seaRandom.ts),
// plays each with the usual bots (variant zK) and keeps those with the Pirates 45–52 %, 4.5–6 rounds and ≤ 5 % of
// ship turns with no target. The kept maps go to report/sea-map/random/ (not in git).
//   npx vite-node scripts/sea-map-random.ts -- [--from 1] [--count 20] [--games 300] [--seeds 13,14,22] [--hex]
// --hex: the random maps on cells («hexrandom-<n>», variant hK; 5–6 times slower than zones).
import { mkdirSync, writeFileSync } from 'node:fs';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { seaMapFile } from '../src/engine/seaMaps';
import { labData, labSeeds } from '../src/engine/sim/lab';
import { playGame, SIDES } from '../src/engine/sim/sim';
import { seaRedesign } from './pole-mir-configs';

function arg(name: string, fallback: string): number {
  const i = process.argv.indexOf(`--${name}`);
  return Number(i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback);
}

const from = arg('from', '1');
const count = arg('count', '20');
const games = arg('games', '300');
const data = labData(loadGameData(raw), []);
const off = new Set(['trick:regroup']);
const hex = process.argv.includes('--hex');
const dir = hex ? 'report/pole-mir/hexrandom' : 'report/sea-map/random';
mkdirSync(dir, { recursive: true });
const f = (n: number, d = 1) => n.toFixed(d).replace('.', ',');
let kept = 0;
const listed = process.argv.includes('--seeds') ? process.argv[process.argv.indexOf('--seeds') + 1].split(',').map(Number) : null;
const seeds = listed ?? Array.from({ length: count }, (_, i) => from + i);
for (const seed of seeds) {
  const file = seaMapFile(`${hex ? 'hexrandom' : 'random'}-${seed}`);
  const redesign = seaRedesign(hex ? 'hK' : 'zK', file.id);
  let pirates = 0;
  let rounds = 0;
  let turns = 0;
  let none = 0;
  for (const s of labSeeds(1, games)) {
    const g = playGame(data, s, 'standard', () => {}, { off, redesign });
    if (g.winner === 'ПИРАТЫ') pirates++;
    rounds += g.rounds;
    for (const side of SIDES) {
      turns += g.stats[side].counts['team:bf:shipTurns'] ?? 0;
      none += g.stats[side].counts['team:bf:noTarget'] ?? 0;
    }
  }
  const p = (pirates / games) * 100;
  const r = rounds / games;
  const n = (none / Math.max(1, turns)) * 100;
  const ok = p >= 45 && p <= 52 && r >= 4.5 && r <= 6 && n <= 5;
  if (ok) {
    kept++;
    writeFileSync(`${dir}/${file.id}.json`, JSON.stringify(file, null, 2) + '\n');
  }
  const kinds = (file.zones ?? []).filter((z) => z.type !== 'sea').map((z) => `${z.id}:${z.type}`).join(' ');
  console.log(`№ ${seed}: Пираты ${f(p)} %, раундов ${f(r, 2)}, без цели ${f(n)} % ${ok ? '— ГОДИТСЯ' : ''} · ${kinds}`);
  console.log(`   ${file.cells!.join(' / ')}`);
}
console.log(`Годится ${kept} из ${seeds.length} (${games} партий на карту). Карты — ${dir}/`);
