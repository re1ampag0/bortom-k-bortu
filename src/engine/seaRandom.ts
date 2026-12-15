// Window «Поле и мир» (docs/rules-2/sea-map.md), reserve: a random sea map from a seed. Pure: the same seed gives the
// same map in the browser, on the server and in the runs. «Fair» is not promised here — scripts/sea-map-random.ts plays
// each candidate with bots and keeps only the ones inside the norm (the Pirates 45–52 %).
//
// The shape: 14 × 9 small hexes in 4 × 3 blocks (zones a–l, starts a, i / d, l as on the hand-made maps). Islands are
// 2 × 2 patches of land at the corners where blocks meet. The types go in left/right pairs (b–c, e–h, f–g, j–k), so the
// two teams meet the same water; currents always run towards the middle.
import type { Rng } from './rng';
import { loadMap, type CellType, type SeaMapFile, type SeaZoneFile } from './seaMap';

const COLS = [4, 3, 3, 4];
const W = 14;
const H = 9;
const IDS = ['abcd', 'efgh', 'ijkl'];

/** Left/right pairs of zones that get one type, and where a current in each runs (towards the middle). */
const PAIRS: { zones: [string, string]; current: [string, string] | null }[] = [
  { zones: ['b', 'c'], current: ['f', 'g'] },
  { zones: ['j', 'k'], current: ['f', 'g'] },
  { zones: ['e', 'h'], current: ['f', 'g'] },
  { zones: ['f', 'g'], current: null },
];

/** The places where blocks meet: the top-left hex of a 2 × 2 patch of land. Left/right pairs and the middle. */
const ISLANDS: [number, number][][] = [
  [
    [3, 2],
    [9, 2],
  ],
  [
    [3, 5],
    [9, 5],
  ],
  [[6, 2]],
  [[6, 5]],
];

export function randomSeaMap(rng: Rng, seed: number): SeaMapFile {
  for (let tries = 0; tries < 50; tries++) {
    const file = draw(rng, seed);
    if (fair(file)) return file;
  }
  throw new Error('No sea map in 50 tries');
}

function draw(rng: Rng, seed: number): SeaMapFile {
  const grid: string[][] = [];
  for (let y = 0; y < H; y++) {
    const row: string[] = [];
    let bx = 0;
    let left = 0;
    const by = Math.min(2, Math.floor(y / 3));
    for (let x = 0; x < W; x++) {
      if (x >= left + COLS[bx]) left += COLS[bx++];
      row.push(IDS[by][bx]);
    }
    grid.push(row);
  }
  for (const group of ISLANDS) {
    if (rng.next() < 0.5) continue;
    for (const [x, y] of group) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) grid[y + dy][x + dx] = '.';
  }
  const types: Record<string, CellType> = {};
  const to: Record<string, string> = {};
  let fog = false;
  for (const pair of PAIRS) {
    const pool: CellType[] = ['sea', 'sea', 'reef', 'shoal'];
    if (pair.current) pool.push('current');
    if (!fog && pair.zones[0] === 'f') pool.push('fog');
    const t = pool[rng.int(pool.length)];
    if (t === 'fog') fog = true;
    pair.zones.forEach((z, i) => {
      types[z] = t;
      if (t === 'current' && pair.current) to[z] = pair.current[i];
    });
  }
  const zones: SeaZoneFile[] = IDS.join('')
    .split('')
    .map((id) => ({ id, type: types[id] ?? 'sea', adj: [], ...(to[id] ? { to: to[id] } : {}), label: label(id, types[id] ?? 'sea') }));
  return {
    id: `random-${seed}`,
    name: `Случайное море № ${seed}`,
    version: 1,
    grid: 'zones',
    w: W,
    h: H,
    cells: grid.map((r) => r.join('')),
    zones,
    starts: { ПИРАТЫ: ['a', 'i'], КОМПАНИЯ: ['d', 'l'] },
    notes: 'Случайная карта: типы зон парами слева и справа, течения к середине.',
  };
}

const START_NAMES: Record<string, string> = { a: 'Северо-западная бухта', i: 'Юго-западная бухта', d: 'Северо-восточная бухта', l: 'Юго-восточная бухта' };
const TYPE_NAMES: Partial<Record<CellType, string>> = { reef: 'Рифы', shoal: 'Мель', fog: 'Туманная банка', current: 'Течение' };

function label(id: string, type: CellType): string | undefined {
  return TYPE_NAMES[type] ?? START_NAMES[id];
}

/** Every zone is there and reachable, and no start is in reach of an enemy start from the first turn. */
function fair(file: SeaMapFile): boolean {
  const map = loadMap(file);
  if (map.cells.length !== 12) return false;
  if (map.dist.some((row) => row.some((d) => !Number.isFinite(d)))) return false;
  for (const p of map.starts.ПИРАТЫ) for (const c of map.starts.КОМПАНИЯ) if (map.dist[p][c] < 3) return false;
  return true;
}
