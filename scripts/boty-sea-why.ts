// Window «Боты и баланс»: why a sea map leaves ships with no target — by side, by round, by zone — and where each
// side's ships stand round by round (base bots, the same games as scripts/sea-map-sim.ts).
//   npx vite-node scripts/boty-sea-why.ts -- --map archipelago [--variant zK] [--games 3000] [--seed 1]
//   --map may be a path to a .json map file (a draft); --starts "ПИРАТЫ=a,i;КОМПАНИЯ=d,l" overrides the starts of a draft.
import { readFileSync } from 'node:fs';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { inReach } from '../src/engine/field';
import { mapOf } from '../src/engine/seaMap';
import { labData, labSeeds } from '../src/engine/sim/lab';
import { playGame, SIDES } from '../src/engine/sim/sim';
import type { GameState } from '../src/engine/state';
import type { Side } from '../src/engine/types';
import { registerSeaMap, seaMapFile } from '../src/engine/seaMaps';
import { seaRedesign } from './pole-mir-configs';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

const games = Number(arg('games', '3000'));
const seed = Number(arg('seed', '1'));
const variant = arg('variant', 'zK');
const mapId = arg('map', 'archipelago');
if (mapId.endsWith('.json')) {
  const file = JSON.parse(readFileSync(mapId, 'utf8'));
  const st = arg('starts', '');
  if (st) file.starts = Object.fromEntries(st.split(';').map((p) => { const [k, v] = p.split('='); return [k, v.split(',')]; }));
  registerSeaMap({ ...file, id: mapId });
}
const redesign = seaRedesign(variant, mapId);
const map = mapOf(seaMapFile(mapId));
const data = labData(loadGameData(raw), []);
const off = new Set(['trick:regroup']);
const ids = map.cells.map((c) => c.id);
const R = (r: number) => (r >= 5 ? '5+' : String(r));
const rounds = ['1', '2', '3', '4', '5+'];

const wins: Record<string, number> = { ПИРАТЫ: 0, КОМПАНИЯ: 0, НИЧЬЯ: 0 };
const shipTurns: Record<string, number> = {};
const noT: Record<string, number> = {};
const noTZone: Record<string, number[]> = { ПИРАТЫ: ids.map(() => 0), КОМПАНИЯ: ids.map(() => 0) };
const gap: Record<string, number[]> = { ПИРАТЫ: [0, 0, 0, 0, 0, 0], КОМПАНИЯ: [0, 0, 0, 0, 0, 0] };
const occ: Record<string, number[]> = {};
const late: Record<string, number> = {};
const inc = (o: Record<string, number>, k: string, n = 1) => (o[k] = (o[k] ?? 0) + n);

for (const s of labSeeds(seed, games)) {
  let key = '';
  let last: GameState | null = null;
  const endTurn = (st: GameState) => {
    const side = st.active;
    const foes = Object.values(st.ships).filter((x) => x.side !== side && !x.sunk && !x.submerged);
    for (const x of Object.values(st.ships)) {
      if (x.side !== side || x.sunk || x.submerged || x.tracks.guns === 0) continue;
      const k = `${side} ${R(st.round)}`;
      inc(shipTurns, k);
      const d = Math.min(...foes.map((e) => map.dist[x.pos]?.[e.pos] ?? 9));
      gap[side][Math.min(5, d)]++;
      if (foes.some((e) => inReach(st, x, e))) continue;
      inc(noT, k);
      noTZone[side][x.pos]++;
      if (st.round >= 4) {
        const near = foes.map((e) => [e, map.dist[x.pos]?.[e.pos] ?? 9] as const).sort((a, b) => a[1] - b[1])[0];
        const mine = Object.values(st.ships).filter((y) => y.side === side && !y.sunk).length;
        inc(late, `${x.code}@${ids[x.pos]} ${mine}×${foes.length} → ${near ? `${near[0].code}@${ids[near[0].pos]} (${near[1]})` : '—'}`);
      }
    }
  };
  const onState = (st: GameState) => {
    const prev = last;
    last = st;
    const k = `${st.round}:${st.active}`;
    if (k === key || st.winner) return;
    key = k;
    if (prev) endTurn(prev);
    for (const x of Object.values(st.ships)) {
      if (x.sunk || x.side !== st.active) continue;
      const o = (occ[`${x.side} ${R(st.round)}`] ??= ids.map(() => 0));
      o[x.pos]++;
    }
  };
  const g = playGame(data, s, 'standard', onState, { off, redesign });
  wins[g.winner]++;
}

const f = (n: number, d = 1) => n.toFixed(d).replace('.', ',');
console.log(`Карта «${map.name}» (${mapId}), ${variant}, обычные боты, ${games} партий, сид ${seed}: Пираты ${f((100 * wins.ПИРАТЫ) / games)} %`);
for (const side of SIDES as readonly Side[]) {
  const all = rounds.reduce((a, r) => a + (shipTurns[`${side} ${r}`] ?? 0), 0);
  const nt = rounds.reduce((a, r) => a + (noT[`${side} ${r}`] ?? 0), 0);
  console.log(`\n${side}: без цели ${f((100 * nt) / Math.max(1, all))} % ходов корабля; по раундам: ` +
    rounds.map((r) => `р${r} ${f((100 * (noT[`${side} ${r}`] ?? 0)) / Math.max(1, shipTurns[`${side} ${r}`] ?? 0))} % (из ${shipTurns[`${side} ${r}`] ?? 0})`).join(' · '));
  console.log(`  где стоит без цели (доля его «без цели»): ` + ids.map((id, i) => [id, noTZone[side][i]] as const).filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]).map(([id, n]) => `${id} ${f((100 * n) / Math.max(1, nt), 0)}`).join(' · '));
  const gs = gap[side].reduce((a, b) => a + b, 0);
  console.log(`  до ближайшего врага в конце хода (зон): ` + gap[side].map((n, d) => `${d === 5 ? '5+' : d}: ${f((100 * n) / Math.max(1, gs), 0)}`).join(' · '));
  for (const r of rounds) {
    const o = occ[`${side} ${r}`];
    if (!o) continue;
    const t = o.reduce((a, b) => a + b, 0);
    console.log(`  р${r} в начале хода: ` + ids.map((id, i) => [id, o[i]] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
      .map(([id, n]) => `${id} ${f((100 * n) / t, 0)}`).join(' · '));
  }
}

const lt = Object.values(late).reduce((a, b) => a + b, 0);
console.log(`\nБез цели в 4-м раунде и позже (${lt} ходов корабля): корабль@зона, своих×врагов → ближайший враг@зона (зон)`);
console.log(Object.entries(late).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `  ${k}: ${f((100 * n) / lt, 0)} %`).join('\n'));
