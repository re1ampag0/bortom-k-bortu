// The command `npm run fuzz` (random legal play, see scripts/fuzz.ts).
import { createRng } from '../src/engine/rng';
import type { Redesign, Variant } from '../src/engine/state';
import { BF_CONFIGS } from './battlefield-configs';
import { fuzzGame, type FuzzResult } from './fuzz';
import { MEH_CONFIGS } from './mehaniki-configs';
import { seaRedesign } from './pole-mir-configs';

function main(): void {
  const args = process.argv.slice(2);
  const arg = (name: string, def: number) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? Number(args[i + 1]) : def;
  };
  const games = arg('games', 1000);
  const base = arg('seed', 1);
  const only = arg('only', 0);
  // --config <name>: the rules behind the flags from scripts/battlefield-configs.ts (full, gridB, …); none by default.
  const ci = args.indexOf('--config');
  const configName = ci >= 0 ? args[ci + 1] : undefined;
  // --sea <variant> --map <map>: the sea map of «Поле и мир» (scripts/pole-mir-configs.ts) over FULL.
  const si = args.indexOf('--sea');
  const mi = args.indexOf('--map');
  const seaName = si >= 0 ? `${args[si + 1]} / ${mi >= 0 ? args[mi + 1] : 'open-sea'}` : undefined;
  // A config name is looked up in the field's configs, then in the mechanics' ones (scripts/mehaniki-configs.ts).
  const CONFIGS: Record<string, { name: string; redesign?: Redesign }> = { ...BF_CONFIGS, ...MEH_CONFIGS };
  const redesign = si >= 0 ? seaRedesign(args[si + 1], mi >= 0 ? args[mi + 1] : 'open-sea') : configName ? CONFIGS[configName]?.redesign : undefined;
  if (configName && !redesign) throw new Error(`нет конфига ${configName}: ${Object.keys(CONFIGS).join(', ')}`);
  const variants: Variant[] = ['standard', 'standard', 'quick', 'first'];
  if (only) {
    const variant = variants[arg('variant', 0)];
    const r = fuzzGame(only, variant, (a) => console.log(JSON.stringify(a)), redesign);
    console.log(JSON.stringify({ ...r, counts: undefined }, null, 1));
    return;
  }
  const seeds = createRng(base);
  const totals: Record<string, number> = {};
  const winners: Record<string, number> = {};
  const failures: FuzzResult[] = [];
  let actions = 0;
  const t0 = Date.now();
  for (let g = 0; g < games; g++) {
    const seed = seeds.int(2 ** 31 - 2) + 1;
    const variant = variants[g % variants.length];
    const r = fuzzGame(seed, variant, undefined, redesign);
    actions += r.actions;
    for (const [k, v] of Object.entries(r.counts)) totals[k] = (totals[k] ?? 0) + v;
    if (r.failure) {
      failures.push(r);
      console.log(`СБОЙ seed ${seed} (${variant}, --variant ${g % variants.length}), действие ${r.at}: ${r.failure.split('\n').slice(0, 4).join(' | ')}\n  ${JSON.stringify(r.action)}`);
    } else winners[r.winner ?? '—'] = (winners[r.winner ?? '—'] ?? 0) + 1;
  }
  if (seaName) console.log(`Правила за флагами: морская карта ${seaName} (поверх FULL)`);
  else if (configName) console.log(`Правила за флагами: ${configName} — ${CONFIGS[configName].name}`);
  console.log(`Партий: ${games}, действий: ${actions}, сбоев: ${failures.length}, ${Math.round((Date.now() - t0) / 1000)} с`);
  console.log(`Победы: ${JSON.stringify(winners)}`);
  console.log(`Счётчики: ${JSON.stringify(totals)}`);
  if (failures.length > 0) process.exitCode = 1;
}

main();
