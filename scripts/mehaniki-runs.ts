// Bot games of the proby «Новые механики» (src/engine/mehaniki.ts), numbers for docs/rules-2/legenda/progony.md:
//   npx vite-node scripts/mehaniki-runs.ts --games 3000 --seed 1 --proby eskadra
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};
const games = Number(arg('games', '1000'));
const seed = Number(arg('seed', '1'));
const proby = arg('proby', '').split(',').filter(Boolean);
const data = loadGameData(raw);
const seeds = labSeeds(seed, games); // the same games as `npm run sim`
let pirates = 0;
let rounds = 0;
let volleys = 0;
const n: Record<string, number> = {};
const add = (k: string) => (n[k] = (n[k] ?? 0) + 1);
for (let i = 0; i < games; i++) {
  const r = playGame(data, seeds[i], 'standard', undefined, {
    proby,
    // «Починка всей командой» stayed a prototype: --mend 1, without a line in the block «Пробы».
    ...(arg('mend', '') ? { redesign: { mend: true } } : {}),
    onEvents: (_before, _action, events) => {
      for (const e of events) {
        if (e.type === 'volley') volleys++;
        if (e.type === 'mehanika') add(e.what === 'loot' ? (e.n > 0 ? 'loot:powder' : 'loot:card') : e.what === 'catch' || e.what === 'mend' ? `${e.what}:${e.side}` : e.what);
        if (e.type === 'teamFx') add(`${e.what}:${e.side}`);
      }
    },
  });
  if (r.winner === 'ПИРАТЫ') pirates++;
  rounds += r.rounds;
}
const per = Object.entries(n).sort().map(([k, v]) => `${k} ${(v / games).toFixed(2)}`).join(', ');
console.log(`${proby.join('+') || (arg('mend', '') ? 'pochinka' : 'main')} | seed ${seed} | Пираты ${((100 * pirates) / games).toFixed(1)} % | раундов ${(rounds / games).toFixed(2)} | Залпов ${(volleys / games).toFixed(1)} | ${per}`);
