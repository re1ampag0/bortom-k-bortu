// Runs scripts/net-soak.ts (games of random people and bots in rooms of the server) from the command line.
//   npx vite-node scripts/net-soak-run.ts -- --games 200 --seed 1
//   npx vite-node scripts/net-soak-run.ts -- --only 17
import { soakGame } from './net-soak';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const arg = (name: string, def: number) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? Number(args[i + 1]) : def;
  };
  const only = arg('only', 0);
  if (only) return console.log(JSON.stringify(await soakGame(only), null, 1));
  const games = arg('games', 100);
  const base = arg('seed', 1);
  const wins: Record<string, number> = {};
  let failed = 0;
  let actions = 0;
  const t0 = Date.now();
  for (let g = 0; g < games; g++) {
    const r = await soakGame(base * 100_000 + g);
    actions += r.actions;
    wins[r.winner ?? '—'] = (wins[r.winner ?? '—'] ?? 0) + 1;
    if (r.problems.length === 0) continue;
    failed++;
    console.log(`СБОЙ ${r.seed} ${JSON.stringify(r.settings)} ${JSON.stringify(r.seating)}\n  ${r.problems.slice(0, 3).join('\n  ')}`);
  }
  console.log(`Партий: ${games}, действий: ${actions}, со сбоем: ${failed}, ${Math.round((Date.now() - t0) / 1000)} с. Победы: ${JSON.stringify(wins)}`);
  if (failed > 0) process.exitCode = 1;
}

void main();
