// Window «Поле и мир»: bot games on the sea map (docs/rules-2/sea-map.md).
//   npx vite-node scripts/sea-map-sim.ts -- --variant zB --map open-sea [--games 500] [--seed 1] [--main]
//   --main — on top of the main game (no set of 09.12), for reference. --map may be a path to a .json map file (drafts).
// Measures: the Pirates' share (± 95 % Wilson), rounds, draws, the first sinking, lone turns, ships ending a turn with no
// target, how often each cell type is used, and «стою у форта» (a ship that spends ≥ 80 % of its turns at a fort).
import { readFileSync } from 'node:fs';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { inReach } from '../src/engine/field';
import { mapOf, SEA_MECHS, seaNumbers, type SeaMech } from '../src/engine/seaMap';
import { labData, labSeeds } from '../src/engine/sim/lab';
import { playGame, SIDES } from '../src/engine/sim/sim';
import type { GameState } from '../src/engine/state';
import { registerSeaMap, seaMapFile } from '../src/engine/seaMaps';
import { SEA_VARIANTS, seaRedesign } from './pole-mir-configs';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

const games = Number(arg('games', '500'));
const seed = Number(arg('seed', '1'));
const variant = arg('variant', 'zB');
const mapId = arg('map', 'open-sea');
if (mapId.endsWith('.json')) registerSeaMap({ ...JSON.parse(readFileSync(mapId, 'utf8')), id: mapId });
const redesign = seaRedesign(variant, mapId, process.argv.includes('--main') ? {} : undefined);
// --mech wind,storm — new mechanics of wave 3 (seaMap.ts, SeaMech), on top of the variant.
const mech = arg('mech', '').split(',').filter(Boolean) as SeaMech[];
for (const m of mech) if (!SEA_MECHS.includes(m)) throw new Error(`No mechanic ${m}: ${SEA_MECHS.join(', ')}`);
if (mech.length) redesign.field!.sea!.mech = mech;
// --treasure N — powder of «Сокровище на мели» (default 3).
if (process.argv.includes('--treasure')) redesign.field!.sea!.treasure = Number(arg('treasure', '3'));
// --whirl nopull,nosails,own — the variants of «Водоворот» (wave 4; own — it pulls only the ships of the team that ends its turn).
if (process.argv.includes('--whirl')) {
  const w = arg('whirl', '').split(',');
  redesign.field!.sea!.whirl = { pull: !w.includes('nopull'), sails: !w.includes('nosails'), all: !w.includes('own') };
}
const map = mapOf(seaMapFile(mapId));
const data = labData(loadGameData(raw), []);
const off = new Set(['trick:regroup']);

const wins = { ПИРАТЫ: 0, КОМПАНИЯ: 0, НИЧЬЯ: 0 } as Record<string, number>;
let rounds = 0;
let sinkSum = 0;
let sinkGames = 0;
let sinkEarly = 0;
let turns = 0;
let lone = 0;
let shipTurns = 0;
let noTarget = 0;
let fortCamp = 0;
let shipsSeen = 0;
const cellTurns = map.cells.map(() => 0);
const cellEntries = map.cells.map(() => 0);
const counts: Record<string, number> = {};
// Why a ship ended its turn with no target: by round and by reason (far / fog / only a burning enemy left).
const why: Record<string, number> = {};
const t0 = Date.now();
for (const s of labSeeds(seed, games)) {
  let key = '';
  let sinkRound = 0;
  const atFort: Record<string, number> = {};
  const own: Record<string, number> = {};
  const was: Record<string, number> = {};
  let last: GameState | null = null;
  const onState = (st: GameState) => {
    const prev = last;
    last = st;
    for (const x of Object.values(st.ships)) {
      if (!x.sunk && was[x.code] !== undefined && was[x.code] !== x.pos) cellEntries[x.pos]++;
      was[x.code] = x.pos;
    }
    if (!sinkRound && Object.values(st.ships).some((x) => x.sunk)) sinkRound = st.round;
    const k = `${st.round}:${st.active}`;
    if (k === key || st.winner) return;
    key = k;
    if (prev) noTargetWhy(prev);
    turns++;
    const ships = Object.values(st.ships).filter((x) => x.side === st.active && !x.sunk);
    if (ships.filter((x) => !x.adrift).length === 1) lone++;
    for (const x of ships) {
      cellTurns[x.pos]++;
      own[x.code] = (own[x.code] ?? 0) + 1;
      if (map.cells[x.pos].type === 'fort') atFort[x.code] = (atFort[x.code] ?? 0) + 1;
    }
  };
  const g = playGame(data, s, 'standard', onState, { off, redesign });
  wins[g.winner]++;
  rounds += g.rounds;
  if (sinkRound) {
    sinkSum += sinkRound;
    sinkGames++;
    if (sinkRound <= 2) sinkEarly++;
  }
  for (const code of Object.keys(own)) {
    shipsSeen++;
    if (own[code] >= 3 && (atFort[code] ?? 0) / own[code] >= 0.8) fortCamp++;
  }
  for (const side of SIDES) {
    const c = g.stats[side].counts;
    shipTurns += c['team:bf:shipTurns'] ?? 0;
    noTarget += c['team:bf:noTarget'] ?? 0;
    for (const [k, n] of Object.entries(c)) if (k.startsWith('act:') || k === 'sword' || k.startsWith('swap:')) counts[`${side}.${k}`] = (counts[`${side}.${k}`] ?? 0) + n;
  }
}
function noTargetWhy(st: GameState): void {
  const side = st.active;
  const foes = Object.values(st.ships).filter((x) => x.side !== side && !x.sunk && !x.submerged);
  for (const x of Object.values(st.ships)) {
    if (x.side !== side || x.sunk || x.submerged || x.tracks.guns === 0) continue;
    if (foes.some((e) => inReach(st, x, e))) continue;
    const r = st.round === 1 ? 'р1' : st.round === 2 ? 'р2' : 'р3+';
    const fog = foes.some((e) => (map.dist[x.pos]?.[e.pos] ?? 99) <= seaNumbers(redesign.field!.sea!).far);
    const reason = foes.every((e) => e.burning) ? 'горит' : fog ? 'туман' : 'далеко';
    why[`${r} ${reason}`] = (why[`${r} ${reason}`] ?? 0) + 1;
  }
}

const p = wins.ПИРАТЫ / games;
const z = 1.96;
const lo = (p + (z * z) / (2 * games) - z * Math.sqrt((p * (1 - p)) / games + (z * z) / (4 * games * games))) / (1 + (z * z) / games);
const hi = (p + (z * z) / (2 * games) + z * Math.sqrt((p * (1 - p)) / games + (z * z) / (4 * games * games))) / (1 + (z * z) / games);
const f = (n: number, d = 1) => n.toFixed(d).replace('.', ',');
const total = cellTurns.reduce((a, b) => a + b, 0);
console.log(`${SEA_VARIANTS[variant].name}${mech.length ? ` + механики ${mech.join(', ')}` : ''} · карта «${map.name}» · ${games} партий, seed ${seed}${process.argv.includes('--main') ? ' · поверх основной игры' : ''} · ${f((Date.now() - t0) / 1000, 0)} с`);
console.log(`Пираты ${f(p * 100)} % (${f(lo * 100)}–${f(hi * 100)}), Компания ${f((wins.КОМПАНИЯ / games) * 100)} %, ничьи ${f((wins.НИЧЬЯ / games) * 100)} %`);
console.log(`Раундов ${f(rounds / games, 2)}; первое потопление в раунде ${f(sinkGames ? sinkSum / sinkGames : 0, 2)} (во 2-м или раньше ${f(sinkGames ? (sinkEarly / sinkGames) * 100 : 0, 0)} %); ходов одним кораблём ${f((lone / turns) * 100)} %`);
console.log(`Корабль кончает ход без цели: ${f((noTarget / Math.max(1, shipTurns)) * 100)} % ходов; «стою в форте» (≥ 80 % ходов в клетке форта): ${f((fortCamp / Math.max(1, shipsSeen)) * 100)} % кораблей`);
console.log(`Без цели — почему (на 100 ходов кораблей): ${Object.entries(why).sort().map(([k, n]) => `${k} ${f((n / Math.max(1, shipTurns)) * 100)}`).join(' · ')}`);
console.log(`Клетки (доля ходов корабля в клетке): ${map.cells.map((c, i) => `${c.id}:${c.type}${c.loot ? '+добыча' : ''} ${f((cellTurns[i] / total) * 100)}`).join(' · ')}`);
console.log(`Заходы в клетку за партию: ${map.cells.map((c, i) => `${c.id} ${f(cellEntries[i] / games, 2)}`).join(' · ')}`);
const by = Object.entries(counts).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${f(n / games, 2)}`);
if (by.length) console.log(`За партию: ${by.join(' · ')}`);
