// Window «Поле и мир» (docs/rules-2/sea-map.md), reserve: a random sea map from a seed. Pure: the same seed gives the
// same map in the browser, on the server and in the runs. «Fair» is not promised here — scripts/sea-map-random.ts plays
// each candidate with bots and keeps only the ones inside the norm (the Pirates 45–52 %).
//
// The shape: 14 × 9 small hexes in 4 × 3 blocks (zones a–l, starts a, i / d, l as on the hand-made maps). Islands are
// 2 × 2 patches of land at the corners where blocks meet. The types go in left/right pairs (b–c, e–h, f–g, j–k), so the
// two teams meet the same water; currents always run towards the middle.
import type { Rng } from './rng';
import { loadMap, neighbourDeltas, type CellType, type SeaMapFile, type SeaZoneFile } from './seaMap';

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

// ---- «Клетки» (reserve of wave 2: a random sea on cells). The grid of hex-windward (7 × 6), point symmetry: the cell
// (x, y) and (6 − x, 5 − y) are of one type, so both teams meet the same sea turned round; a current turns with it. The
// starts are those of hex-windward (Pirates (1,2), (1,4); Company (5,3), (5,1)). Four islands, forts in pairs or none,
// the other cells drawn from the hex types. «Fair» here is only the shape: scripts/sea-map-random.ts --hex keeps those
// that hold the norm with bots.

const HW = 7;
const HH = 6;
const HEX_LEGEND: Record<string, CellType> = { '.': 'sea', '#': 'island', r: 'reef', s: 'shoal', f: 'fog', F: 'fort', w: 'wind', b: 'bay', c: 'current' };
/** The starts in the top half (a Pirate one and a Company one); the other two are their turned copies. */
const HEX_STARTS: [number, number][] = [
  [1, 2],
  [5, 1],
];

export function randomHexMap(rng: Rng, seed: number): SeaMapFile {
  for (let tries = 0; tries < 200; tries++) {
    const file = drawHex(rng, seed);
    if (fairHex(file)) return file;
  }
  throw new Error('No sea map on cells in 200 tries');
}

function drawHex(rng: Rng, seed: number): SeaMapFile {
  const g = Array.from({ length: HH }, () => Array.from({ length: HW }, () => '.'));
  const turn = ([x, y]: [number, number]): [number, number] => [HW - 1 - x, HH - 1 - y];
  const set = (x: number, y: number, ch: string) => {
    g[y][x] = ch;
    const [tx, ty] = turn([x, y]);
    g[ty][tx] = ch;
  };
  const isStart = (x: number, y: number) => HEX_STARTS.some(([sx, sy]) => sx === x && sy === y);
  const top: [number, number][] = [];
  for (let y = 0; y < HH / 2; y++) for (let x = 0; x < HW; x++) if (!isStart(x, y)) top.push([x, y]);
  const free = () => top.filter(([x, y]) => g[y][x] === '.');
  const pickFree = (ok: (x: number, y: number) => boolean) => {
    const list = free().filter(([x, y]) => ok(x, y));
    return list.length ? list[rng.int(list.length)] : null;
  };
  // Islands: two in the top half, not at the edge columns (the starts' sides), so the middle has land to go round.
  for (let i = 0; i < 2; i++) {
    const at = pickFree((x) => x >= 2 && x <= 4);
    if (at) set(at[0], at[1], '#');
  }
  if (rng.next() < 0.6) {
    const at = pickFree((x) => x >= 2 && x <= 4);
    if (at) set(at[0], at[1], 'F');
  }
  // At most one pair of fog and two of bays: more of them leave ships with no target (the bot runs: up to a third of
  // the turns).
  let fogs = 0;
  let bays = 0;
  for (const [x, y] of free()) {
    const r = rng.next();
    const mid = x >= 2 && x <= 4;
    let ch = r < 0.08 ? 'r' : r < 0.16 ? 's' : r < 0.21 ? 'f' : r < 0.26 ? 'b' : r < 0.31 ? 'w' : r < 0.36 ? 'c' : '.';
    if (ch === 'f' && (!mid || fogs++ > 0)) ch = '.';
    if (ch === 'b' && bays++ > 1) ch = '.';
    set(x, y, ch);
  }
  for (const [x, y] of HEX_STARTS) set(x, y, rng.next() < 0.5 ? 'w' : '.');
  const file: SeaMapFile = {
    id: `hexrandom-${seed}`,
    name: `Случайные клетки № ${seed}`,
    version: 1,
    grid: 'hex',
    w: HW,
    h: HH,
    cells: [],
    legend: HEX_LEGEND,
    features: [],
    starts: { ПИРАТЫ: [HEX_STARTS[0], turn(HEX_STARTS[1])], КОМПАНИЯ: [turn(HEX_STARTS[0]), HEX_STARTS[1]] },
    notes: 'Случайная карта на клетках: поворот на 180° даёт обеим командам одно море; старты — как на «Наветренных островах».',
  };
  // Currents point at a water cell next to them; the turned cell points the other way (the opposite delta).
  const water = (x: number, y: number) => x >= 0 && y >= 0 && x < HW && y < HH && g[y][x] !== '#';
  for (let y = 0; y < HH / 2; y++)
    for (let x = 0; x < HW; x++) {
      if (g[y][x] !== 'c') continue;
      const dirs = neighbourDeltas(file, y)
        .map((d, i) => ({ d, i }))
        .filter(({ d }) => water(x + d[0], y + d[1]));
      if (!dirs.length) {
        set(x, y, '.');
        continue;
      }
      const dir = dirs[rng.int(dirs.length)].i;
      const [tx, ty] = turn([x, y]);
      file.features!.push({ at: [x, y], kind: 'current', dir }, { at: [tx, ty], kind: 'current', dir: (dir + 3) % 6 });
    }
  const reefs = top.filter(([x, y]) => g[y][x] === 'r' || g[y][x] === 's');
  if (reefs.length && rng.next() < 0.6) {
    const at = reefs[rng.int(reefs.length)];
    file.features!.push({ at, kind: 'loot' }, { at: turn(at), kind: 'loot' });
  }
  file.cells = g.map((r) => r.join(''));
  return file;
}

/**
 * All water in one sea; no start within 2 cells of an enemy start, and each Pirate start at most 5 cells from the nearest
 * Company start (islands that wall the middle off made it 6, and the bots spent 10–23 % of the turns with no target).
 */
function fairHex(file: SeaMapFile): boolean {
  const map = loadMap(file);
  const water = map.cells.map((c, i) => (c.type === 'island' ? -1 : i)).filter((i) => i >= 0);
  if (water.some((i) => water.some((j) => !Number.isFinite(map.dist[i][j])))) return false;
  for (const p of map.starts.ПИРАТЫ) for (const c of map.starts.КОМПАНИЯ) if (map.dist[p][c] < 3) return false;
  return map.starts.ПИРАТЫ.every((p) => Math.min(...map.starts.КОМПАНИЯ.map((c) => map.dist[p][c])) <= 5);
}
