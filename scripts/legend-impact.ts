// Window «Легенда 4» (docs/rules-2/legend-ideas.md), criterion (б): what one team Legend changes on the table.
// The game is played by the site's bots. Each time a team plays its Legend, the same position (the same hidden cards and
// dice) is played twice more: with the Legend and with the Legend switched off ('team:legend'); then the enemy turn after
// it. Compared: an enemy ship sinks in the Legend turn; an own ship sinks in the enemy turn after; Hull lost by each side in
// the two turns.
//   npm run sim:impact -- --config L8 --l3 boardV2=1 --games 600 --seed 1 [--part 0/4]
import fs from 'node:fs';
import raw from '../data/game-data.json';
import type { BotOff } from '../src/engine/ai/bot';
import { newBotMemory } from '../src/engine/ai/bot';
import { BASE_PLAN, MAX_TURNS, playTurn } from '../src/engine/ai/smart';
import { loadGameData } from '../src/engine/data';
import { createGame } from '../src/engine/engine';
import { SET_0912 } from '../src/engine/rules2';
import { labSeeds } from '../src/engine/sim/lab';
import { aliveShips, type GameState, type L3Company, type L3Pirates, type Redesign } from '../src/engine/state';
import type { Side } from '../src/engine/types';

const data = loadGameData(raw);

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

export const PAIRS: Record<string, [L3Pirates, L3Company]> = {
  L1: ['barrel', 'reserve'],
  L2: ['wager', 'ranks'],
  L3: ['hook', 'line'],
  L6: ['ambush', 'crossfire'],
  L8: ['boarding', 'flagfire'],
};

function redesignOf(name: string): Redesign {
  if (name === 'set') return SET_0912;
  // «L8», «L2+L3c» (the Pirates of L2, the Company of L3), «Pboarding+Cdeal» (any two kinds by name).
  const named = /^P(\w+)\+C(\w+)$/.exec(name);
  const [p, c] = named ? [named[1] as L3Pirates, named[2] as L3Company] : PAIRS[name.slice(0, 2)];
  const m = /\+L(\d)c$/.exec(name);
  const company = m ? PAIRS[`L${m[1]}`][1] : c;
  const spec = arg('l3', '');
  const n = spec ? Object.fromEntries(spec.split(',').map((kv) => kv.split('=')).map(([k, v]) => [k, Number(v)])) : undefined;
  return { ...SET_0912, legend3: { p, c: company, ...(n ? { n } : {}) } };
}

const cfgName = arg('config', 'L8');
const redesign = redesignOf(cfgName);
const off: BotOff = new Set(['trick:regroup']);
const noLegend: BotOff = new Set([...off, 'team:legend']);
const seed = Number(arg('seed', '1'));
const games = Number(arg('games', '200'));
const [part, parts] = arg('part', '0/1').split('/').map(Number);

const played = (s: GameState, side: Side) => s.r2?.l3?.played?.[side] ?? 0;
const hull = (s: GameState, side: Side) => Object.values(s.ships).filter((x) => x.side === side).reduce((n, x) => n + Math.max(0, x.tracks.hull), 0);
const afloat = (s: GameState, side: Side) => aliveShips(s, side).length;

interface Row {
  n: number;
  /** An enemy ship sank in the Legend turn: with / without the Legend. */
  sinkWith: number;
  sinkWithout: number;
  /** An own ship sank in the enemy turn after: with / without. */
  lossWith: number;
  lossWithout: number;
  /** Enemy Hull lost in the Legend turn; own Hull lost in the enemy turn after (sums). */
  dealtWith: number;
  dealtWithout: number;
  takenWith: number;
  takenWithout: number;
  /** Enemy Hull lost in the enemy turn after (traps answer in it). */
  backWith: number;
  backWithout: number;
  /** Times the Legend was played; Legend turns. */
  legends: number;
}
const empty = (): Row => ({ n: 0, sinkWith: 0, sinkWithout: 0, lossWith: 0, lossWithout: 0, dealtWith: 0, dealtWithout: 0, takenWith: 0, takenWithout: 0, backWith: 0, backWithout: 0, legends: 0 });
const rows: Record<string, Row> = { ПИРАТЫ: empty(), КОМПАНИЯ: empty() };
let pirates = 0;
let n = 0;
let rounds = 0;

/** Plays the Legend turn and the enemy turn after it from `pre`, with or without the Legend. */
function branch(pre: GameState, side: Side, legend: boolean, memSeed: number) {
  const mem = newBotMemory(memSeed);
  const t1 = playTurn(structuredClone(pre), data, BASE_PLAN(legend ? off : noLegend), mem);
  const enemy = side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ';
  const t2 = t1.winner ? t1 : playTurn(structuredClone(t1), data, BASE_PLAN(off), mem);
  return {
    played: played(t1, side) > played(pre, side),
    sink: afloat(t1, enemy) < afloat(pre, enemy),
    loss: afloat(t2, side) < afloat(t1, side),
    dealt: hull(pre, enemy) - hull(t1, enemy),
    taken: hull(t1, side) - hull(t2, side),
    back: hull(t1, enemy) - hull(t2, enemy),
  };
}

const started = Date.now();
for (const gs of labSeeds(seed, games).filter((_, i) => i % parts === part)) {
  let s = createGame(data, { seed: gs, redesign }).state;
  const mem = newBotMemory(gs ^ 0x2545f491);
  for (let i = 0; i < MAX_TURNS && !s.winner; i++) {
    const pre = structuredClone(s);
    const side = s.active;
    s = playTurn(s, data, BASE_PLAN(off), mem);
    if (played(s, side) > played(pre, side)) {
      rows[side].legends++;
      const k = (gs * 31 + i) >>> 0;
      const a = branch(pre, side, true, k);
      const b = branch(pre, side, false, k);
      if (!a.played) continue;
      const r = rows[side];
      r.n++;
      r.sinkWith += +a.sink;
      r.sinkWithout += +b.sink;
      r.lossWith += +a.loss;
      r.lossWithout += +b.loss;
      r.dealtWith += a.dealt;
      r.dealtWithout += b.dealt;
      r.takenWith += a.taken;
      r.takenWithout += b.taken;
      r.backWith += a.back;
      r.backWithout += b.back;
    }
  }
  n++;
  rounds += s.round;
  if (s.winner === 'ПИРАТЫ') pirates++;
}

const f = (x: number, d = 1) => x.toFixed(d).replace('.', ',');
const pct = (a: number, m: number) => f((100 * a) / Math.max(1, m));
const avg = (a: number, m: number) => f(a / Math.max(1, m));
console.log(`== ${cfgName}${arg('l3', '') ? ` [${arg('l3', '')}]` : ''}: ${n} партий, seed ${seed}, часть ${part}/${parts}: Пираты ${pct(pirates, n)} %, раундов ${f(rounds / n)}, ${f((Date.now() - started) / 1000, 0)} с`);
for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]) {
  const r = rows[side];
  console.log(
    `${side}: Легенд ${avg(r.legends, n)} за партию (замерено ${r.n}); враг тонет в ход Легенды ${pct(r.sinkWith, r.n)} % (без неё ${pct(r.sinkWithout, r.n)} %); ` +
      `свой тонет в ответный ход ${pct(r.lossWith, r.n)} % (без ${pct(r.lossWithout, r.n)} %); урон врагу в ход Легенды ${avg(r.dealtWith, r.n)} (без ${avg(r.dealtWithout, r.n)}); ` +
      `урон себе в ответный ход ${avg(r.takenWith, r.n)} (без ${avg(r.takenWithout, r.n)}); урон врагу в его ход ${avg(r.backWith, r.n)} (без ${avg(r.backWithout, r.n)})`,
  );
}
fs.mkdirSync('report/legend4', { recursive: true });
// Long sets of numbers are cut to a short hash so that the file name fits the file system.
const l3Tag = arg('l3', '').replace(/[,=]/g, '_');
const tag = l3Tag.length > 120 ? l3Tag.slice(0, 60) + '_' + [...l3Tag].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7).toString(36) : l3Tag;
fs.writeFileSync(`report/legend4/impact-${cfgName}${tag ? '-' + tag : ''}-s${seed}-p${part}of${parts}.json`, JSON.stringify({ config: cfgName, l3: arg('l3', ''), games: n, pirates, rounds, rows }, null, 1));
