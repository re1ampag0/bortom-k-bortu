// Window «Боты и баланс»: «both strong, N games» in one command, in parts, resumable, for any window's configs.
//   node scripts/strong-runs.mjs --config mh:<name> [--games 400] [--seed 1] [--parts 8] [--jobs 4]
//        [--pirates strong] [--company strong] [--name <folder>] [any other flag of scripts/smart-bots-2.ts]
// Parts go to report/strong-runs/<name>/p<i>.json (report/ is not in git); a finished part is skipped on the next start,
// so after a restart of the machine run the same command again. At the end it prints one line: the Pirates' share
// ±95 %, rounds, the first sinking. The same seed and parts give the same games on every computer.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = {};
const rest = [];
for (let i = 0; i < argv.length; i++) {
  const k = argv[i];
  if (!k.startsWith('--')) continue;
  const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : '1';
  if (['config', 'games', 'seed', 'parts', 'jobs', 'pirates', 'company', 'name'].includes(k.slice(2))) opt[k.slice(2)] = v;
  else rest.push(k, v);
}
if (!opt.config) {
  console.error('Нужно --config <имя>, например --config mh:mhFull или --config main');
  process.exit(1);
}
const games = Number(opt.games ?? 400);
const seed = opt.seed ?? '1';
const parts = Number(opt.parts ?? 8);
const jobs = Number(opt.jobs ?? 4);
const pirates = opt.pirates ?? 'strong';
const company = opt.company ?? 'strong';
const name = opt.name ?? `${opt.config}-${pirates}-${company}-${games}-s${seed}${rest.join('')}`.replace(/[^\w.+-]+/g, '_');
const dir = path.join('report', 'strong-runs', name);
fs.mkdirSync(dir, { recursive: true });
const file = (i) => path.join(dir, `p${i}.json`);
const todo = [...Array(parts).keys()].filter((i) => !(fs.existsSync(file(i)) && fs.statSync(file(i)).size > 0));
const t0 = Date.now();
console.log(`${name}: частей ${parts}, осталось ${todo.length}, параллельно ${jobs}`);

function runPart(i) {
  return new Promise((resolve, reject) => {
    const tmp = file(i) + '.tmp';
    const args = ['vite-node', 'scripts/smart-bots-2.ts', '--', '--mode', 'match', '--config', opt.config,
      '--pirates', pirates, '--company', company, '--games', String(games), '--seed', seed,
      '--part', `${i}/${parts}`, '--out', tmp, ...rest];
    const p = spawn('npx', args, { stdio: ['ignore', 'ignore', 'pipe'], shell: process.platform === 'win32' });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      if (code !== 0 || !fs.existsSync(tmp)) return reject(new Error(`часть ${i}: код ${code}\n${err.slice(-2000)}`));
      fs.renameSync(tmp, file(i));
      console.log(`  часть ${i} готова, ${((Date.now() - t0) / 60000).toFixed(1)} мин`);
      resolve();
    });
  });
}

const queue = [...todo];
await Promise.all([...Array(Math.min(jobs, queue.length)).keys()].map(async () => {
  while (queue.length) await runPart(queue.shift());
}));

const rs = [...Array(parts).keys()].map((i) => JSON.parse(fs.readFileSync(file(i), 'utf8')));
const S = (k) => rs.reduce((a, r) => a + (r[k] ?? 0), 0);
const g = S('games');
const p = S('pirateWins') / Math.max(1, g);
const ci = 196 * Math.sqrt((p * (1 - p)) / Math.max(1, g));
const f = (x) => x.toFixed(1).replace('.', ',');
console.log(`${name}: ${rs[0].pirates} — ${rs[0].company}, ${g} партий: Пираты ${f(100 * p)} % ±${f(ci)}, ` +
  `раундов ${f(S('rounds') / Math.max(1, g))}, первое потопление ${f(S('firstSink') / Math.max(1, S('firstSinkGames')))}` +
  ` (${((Date.now() - t0) / 60000).toFixed(1)} мин)`);
