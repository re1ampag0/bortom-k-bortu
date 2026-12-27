// «Поле» (docs/tasks/pole.md, 5): games of two strong bots («Наперёд», src/engine/ai/ahead.ts, as «Сильный» on the site)
// on a sea map, one line a run: Pirates %, rounds, the round of the first sinking, seconds a game.
//   npx vite-node scripts/pole-strong.ts -- --map open-sea --games 40 --seed 1 [--pole] [--with balans] [--budget 48] [--part 0/4]
// --part i/n plays every n-th game (parts run side by side; the line then ends with the counts to add up).
import raw from '../data/game-data.json';
import { AHEAD_DEFAULT, aheadAgent, playAgents } from '../src/engine/ai/ahead';
import { loadGameData } from '../src/engine/data';
import { createGame } from '../src/engine/engine';
import { labSeeds } from '../src/engine/sim/lab';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
};
const data = loadGameData(raw);
const map = arg('map', 'open-sea');
const pole = process.argv.includes('--pole');
/** Other proby played together with the map («balans,mech»). */
const extra = arg('with', '').split(',').filter(Boolean);
const proby = [...(pole ? ['pole'] : []), ...extra];
const games = Number(arg('games', '40'));
const budget = Number(arg('budget', String(AHEAD_DEFAULT.budget)));
const [part, parts] = arg('part', '0/1').split('/').map(Number);
const off = { ПИРАТЫ: new Set<string>(), КОМПАНИЯ: new Set<string>() };
let [n, wins, rounds, sinks, sunk] = [0, 0, 0, 0, 0];
const began = Date.now();
for (const s of labSeeds(Number(arg('seed', '1')), games).filter((_, i) => i % parts === part)) {
  const start = createGame(data, { seed: s, ...(map === 'none' ? {} : { seaMap: map }), ...(proby.length ? { proby } : {}) }).state;
  let first = 0;
  const o = { ...AHEAD_DEFAULT, budget, off };
  const r = playAgents(data, start, { ПИРАТЫ: aheadAgent(o, s ^ 0x1111), КОМПАНИЯ: aheadAgent(o, s ^ 0x2222) }, (before, after) => {
    if (!first && Object.values(after.ships).some((x) => x.sunk)) first = before.round;
  });
  n++;
  wins += r.winner === 'ПИРАТЫ' ? 1 : r.winner === 'НИЧЬЯ' ? 0.5 : 0;
  rounds += r.rounds;
  if (first) (sinks += first), sunk++;
}
const p = wins / n;
console.log(`${map}${proby.length ? ` ${proby.join('+')}` : ''} | П ${(p * 100).toFixed(1)} ±${(196 * Math.sqrt((p * (1 - p)) / n)).toFixed(1)} % | раундов ${(rounds / n).toFixed(2)} | 1-е потопление ${(sinks / (sunk || 1)).toFixed(2)} | ${((Date.now() - began) / 1000 / n).toFixed(1)} с/партия | итого ${[n, wins, rounds, sinks, sunk].join(' ')}`);
