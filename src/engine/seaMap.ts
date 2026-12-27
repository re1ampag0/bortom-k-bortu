// Window «Поле и мир» (docs/rules-2/sea-map.md): the sea map — a battlefield of cells or zones with terrain. Bot games
// and the demo `?seaMap` only, behind `Redesign.field = { kind: 'sea', sea: SeaRules }`; the main game is untouched.
//
// A map file (data/maps/<id>.json, format in docs/coord CONTRACTS, section 2) becomes a graph of cells (`loadMap`). A
// ship's `pos` is the index of its cell. Several ships may share a cell. Distances are steps on water (around
// islands), so an island closes both the way and the fire without a line-of-fire rule:
//   • distance ≤ `near` (0 on a zone map: the same zone) — «в упор»: full damage, boarding, cards «напротив»;
//   • distance ≤ `far` (`near` + 1) — «на дистанции»: the old diagonal (−1);
//   • farther — out of reach. In a fog cell only «в упор» counts, both ways.
// Because «в упор» on a zone map is «the same cell», every place of the engine that tells «opposite» by `pos === pos`
// keeps working unchanged.
import type { Side } from './types';

export type CellType = 'sea' | 'island' | 'reef' | 'shoal' | 'current' | 'fog' | 'fort' | 'wreck' | 'cove' | 'deep' | 'wind' | 'bay';

/**
 * 'wind' and 'bay' — the cells of the hex variant «Клетки» (window «Поле и мир 2»): «Пассат» — a ship that
 * starts its move here goes one cell farther; «Бухта» — a Volley «в упор» at a ship in a bay counts as «на дистанции» (−1).
 */
export const CELL_TYPES: CellType[] = ['sea', 'island', 'reef', 'shoal', 'current', 'fog', 'fort', 'wreck', 'cove', 'deep', 'wind', 'bay'];

/**
 * New mechanics of the sea map (wave 3, behind flags: `SeaRules.mech`, off by default). Each is one line of rules and a
 * mark on the chart (docs/rules-2/sea-map.md, «Новые механики»). Where a map puts them — `SeaMapFile.mech` (zone ids).
 *   wind — «Ветер раунда»: in odd rounds it blows east, in even rounds west; a move downwind goes one zone farther;
 *   shelter — «Бухта-укрытие»: a Volley «в упор» at a ship in a shelter counts as «на дистанции» (−1);
 *   whirlpool — «Водоворот»: at the end of every turn a ship next to it is pulled in, a ship in it at the end of its team's turn loses 1 Sail;
 *   treasure — «Сокровище на мели»: a token on a shoal, 3 Powder to the first ship that comes by its own move;
 *   storm — «Буря»: goes along the numbered zones, one a round; at the start of a round it deals 1 Hull to a ship in it;
 *   lighthouse — «Маяк»: a ship in its zone or next to it fires into and out of fog as on open sea;
 *   tide — «Прилив»: in even rounds any ship may enter a shoal;
 *   convoy — «Строй»: a ship that starts its move in one zone with an ally goes one zone farther.
 * The proba «pole» (27.12, docs/rules-2/pole-zamysel.md):
 *   galleon — «Галеон»: sails its way, a zone a round; a ship in its zone raises the flag over it instead of its Volley;
 *     at the start of a round it pays Powder to the team of its flag;
 *   maelpool — «Водоворот» of the proba: a ship that did not sail in its turn and stands next to it is pulled in; whoever
 *     gets into it, in any way, loses Sails (once a round).
 */
export type SeaMech = 'wind' | 'shelter' | 'whirlpool' | 'treasure' | 'storm' | 'lighthouse' | 'tide' | 'convoy' | 'galleon' | 'maelpool';
export const SEA_MECHS: SeaMech[] = ['wind', 'shelter', 'whirlpool', 'treasure', 'storm', 'lighthouse', 'tide', 'convoy', 'galleon', 'maelpool'];
/** The mechanics a map places on its zones (the rest work on any map). `storm` — the storm's way, in order. */
export type SeaMechPlaces = Partial<Record<'shelter' | 'whirlpool' | 'treasure' | 'storm' | 'lighthouse' | 'galleon' | 'maelpool', number[]>>;

/** One zone of a zone map: its type, the zones next to it, the centre for the screen and print. */
export interface SeaZoneFile {
  id: string;
  type: CellType;
  adj: string[];
  xy?: [number, number];
  /** A current: the zone it carries a ship to at the end of the ship's team turn. */
  to?: string;
  /** The zone starts with a token of wreckage (loot). */
  loot?: boolean;
  /** A name on the chart («Бухта Тортуги»). */
  label?: string;
  /** The outline of the zone for the screen and print: an SVG path in the coordinates of `size`. */
  path?: string;
}

export interface SeaMapFile {
  id: string;
  name: string;
  version: number;
  grid: 'zones' | 'hex' | 'square';
  /** The drawing area of a zone map (SVG viewBox 0 0 w h); the number of columns and rows of a grid. */
  w: number;
  h: number;
  /** Grids only: a row a string, a character a cell; ' ' — no cell. */
  cells?: string[];
  legend?: Record<string, CellType>;
  /** Grids only: currents (dir 0..5 on hex, 0..3 on squares, clockwise from «right») and loot. */
  features?: { at: [number, number]; kind: 'current' | 'loot'; dir?: number }[];
  /** Squares: corners are neighbours too. */
  diagonal?: boolean;
  zones?: SeaZoneFile[];
  /** Island shapes for the drawing of a zone map (SVG paths, not cells). */
  islands?: { path: string; label?: string }[];
  starts: Record<Side, (string | [number, number])[]>;
  /** The mechanics this map plays with the proba «pole» (src/engine/proby.ts): at most one, its character. */
  pole?: SeaMech[];
  /** Where the new mechanics stand (zone ids); they work only with their flag in `SeaRules.mech`. */
  mech?: Partial<Record<keyof SeaMechPlaces, string[]>>;
  notes?: string;
}

export interface SeaCell {
  id: string;
  type: CellType;
  x: number;
  y: number;
  /** Current: the cell a ship is carried to, or null. */
  to: number | null;
  loot: boolean;
  label?: string;
  path?: string;
}

export interface SeaMap {
  id: string;
  name: string;
  grid: SeaMapFile['grid'];
  w: number;
  h: number;
  cells: SeaCell[];
  /** Neighbours by water (islands have none). */
  adj: number[][];
  /** Steps on water between two cells; Infinity when there is no way. */
  dist: number[][];
  starts: Record<Side, number[]>;
  islands: { path: string; label?: string }[];
  notes?: string;
  /** A zone map drawn on a fine hex grid: the hexes of each zone and the land hexes (for the screen and print). */
  hexes?: number[][][];
  land?: number[][];
  /** Where the new mechanics stand (zone indexes). */
  mech: SeaMechPlaces;
}

/** The numbers of the sea map (bot games; the concept's rules, not the map's). */
export interface SeaRules {
  /** The id of the map (seaMaps.ts): the state keeps the id, not the file. */
  map: string;
  /**
   * Distance of «в упор» (0). Only zone maps are played: the engine reads «напротив» as the same cell (pos === pos)
   * in the cards and the boarding, so a grid with «в упор» = the next cell is refused in setup.
   */
  near?: number;
  /** Distance of «на дистанции» (`near` + 1 by default). */
  far?: number;
  /** Cells a ship moves in the team's move (1); the Pearl afloat one more («Быстрее ветра»). */
  steps?: number;
  pearlSteps?: number;
  /** Sails a ship needs now to enter a shoal (2). */
  shoalSails?: number;
  /** Hull damage on entering a reef (1; «Рифы» of the sea deck: +1). */
  reefDamage?: number;
  /** Hull damage of a fort at the start of a round to each ship of the other team in its cell and next to it (2). */
  fortDamage?: number;
  /** Powder of a loot token (2). */
  loot?: number;
  /** Hull a ship repairs in a cove when it gives no Volley in its turn (2). */
  cove?: number;
  /** «С хода»: the Volleys of a ship that moved this turn are this much weaker (0 — no such rule). */
  moveFire?: number;
  /** «С хода» only for a Volley «в упор» (the critic's first wording: who came close this turn fires weaker). */
  moveFireClose?: boolean;
  /** How many ships of the team may move in a turn (every ship by default; 1 — one ship, as the Manoeuvre of Д). */
  teamMoves?: number;
  /** A fort fires only while no ship of its owner is next to it (critic: no camping at the fort); an unowned fort is silent. */
  fortIdleOwner?: boolean;
  /** Fog: how many zones beyond «в упор» a Volley still reaches into / out of fog («на дистанции»); default 0. */
  fogReach?: number;
  /** Critic: «Меч Тритона» may pull an enemy into reach «в упор» of the sword's own team (default: no). */
  swordToOwn?: boolean;
  /** The first round a flag may go up over a fort (default 1; the critic's «from round 2» cost the Pirates 2–4 points). */
  fortFrom?: number;
  /** New mechanics switched on (wave 3; none by default). */
  mech?: SeaMech[];
  /** Powder of a treasure on a shoal (3). */
  treasure?: number;
  /**
   * «Водоворот», wave 4 (a search for a fair one, bot runs only): `pull` — ships next to it are pulled in (default true);
   * `sails` — a ship in it loses 1 Sail (default true); `all` — at the end of every turn it pulls the ships of both teams (default true since wave 4).
   */
  whirl?: { pull?: boolean; sails?: boolean; all?: boolean };
  /**
   * «Борт и нос» (the proba «pole»): a ship lies along the chart (west–east) or across it (north–south), as it last sailed
   * or turned (a turn takes the place of its move). At a distance it fires only over its sides; a Volley at a ship that
   * shows its bow or stern is `rake` stronger. «В упор» nothing of this counts. `chase` — over the bow and the stern it
   * still fires so many Guns at most.
   */
  bow?: { rake: number; chase?: number };
  /** «Штиль» (the proba «pole»): the ships still go one zone «на вёслах» for Powder; without it nobody moves. */
  calmOars?: boolean;
  /** Powder the galleon pays at the start of a round to the team of its flag (2). */
  galleon?: number;
  /** Sails lost by a ship that gets into the whirlpool of the proba (1). */
  maelpool?: number;
}

/** How a ship lies on the chart: along it ('h', west–east) or across it ('v', north–south). */
export type SeaAxis = 'h' | 'v';

/** The line between two zones, by their centres: rather along the chart or rather across it. */
export function lineOf(map: SeaMap, a: number, b: number): SeaAxis {
  const x = (i: number) => map.cells[i].x + (map.grid === 'hex' && map.cells[i].y % 2 === 1 ? 0.5 : 0);
  return Math.abs(x(a) - x(b)) >= Math.abs(map.cells[a].y - map.cells[b].y) * ROW ? 'h' : 'v';
}
/** The height of a row of hexes in widths of a hex. */
const ROW = Math.sqrt(3) / 2;

/** The zone of the galleon in a round, or null: not yet out, or gone from the chart. */
export function galleonZone(map: SeaMap, r: SeaRules, round: number): number | null {
  return hasMech(r, 'galleon') ? (map.mech.galleon?.[round - 1] ?? null) : null;
}

/** Whether a new mechanic is on. */
export function hasMech(r: SeaRules, m: SeaMech): boolean {
  return !!r.mech?.includes(m);
}

/** The zone of the storm in a round (its way repeats), or null with no storm. */
export function stormZone(map: SeaMap, r: SeaRules, round: number): number | null {
  const way = map.mech.storm;
  if (!hasMech(r, 'storm') || !way?.length) return null;
  return way[(Math.max(1, round) - 1) % way.length];
}

/** «Ветер раунда»: +1 — east (odd rounds), −1 — west (even rounds); 0 with the wind off. */
export function windOf(r: SeaRules, round: number): -1 | 0 | 1 {
  if (!hasMech(r, 'wind')) return 0;
  return round % 2 === 1 ? 1 : -1;
}

const HEX_ODD = [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]];
const HEX_EVEN = [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];
const SQ = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const SQ_DIAG = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

export function neighbourDeltas(file: SeaMapFile, y: number): number[][] {
  if (file.grid === 'hex') return y % 2 === 1 ? HEX_ODD : HEX_EVEN;
  return file.diagonal ? [...SQ, ...SQ_DIAG] : SQ;
}

/**
 * Reads a map file into the graph the engine, the bots and the screen work with. A pure function.
 * `partial`: a map still being drawn (the editor) — the starts are not checked yet.
 */
export function loadMap(file: SeaMapFile, opts: { partial?: boolean } = {}): SeaMap {
  const cells: SeaCell[] = [];
  let adj: number[][];
  let starts: Record<Side, number[]>;
  if (file.grid === 'zones' && file.cells) {
    return loadDrawnZones(file, opts.partial);
  }
  if (file.grid === 'zones') {
    const zones = file.zones ?? [];
    const index = new Map(zones.map((z, i) => [z.id, i]));
    const at = (id: string): number => {
      const i = index.get(id);
      if (i === undefined) throw new Error(`Map ${file.id}: no zone «${id}»`);
      return i;
    };
    zones.forEach((z) => {
      if (!CELL_TYPES.includes(z.type)) throw new Error(`Map ${file.id}: unknown cell type «${z.type}»`);
      cells.push({ id: z.id, type: z.type, x: z.xy?.[0] ?? 0, y: z.xy?.[1] ?? 0, to: null, loot: !!z.loot, label: z.label, path: z.path });
    });
    zones.forEach((z, i) => (cells[i].to = z.to ? at(z.to) : null));
    adj = zones.map(() => []);
    zones.forEach((z, i) => {
      for (const id of z.adj) {
        const j = at(id);
        if (cells[i].type === 'island' || cells[j].type === 'island' || j === i) continue;
        if (!adj[i].includes(j)) adj[i].push(j);
        if (!adj[j].includes(i)) adj[j].push(i);
      }
    });
    starts = Object.fromEntries(Object.entries(file.starts).map(([side, list]) => [side, list.map((z) => at(z as string))])) as Record<Side, number[]>;
  } else {
    const rows = file.cells ?? [];
    const id = (x: number, y: number) => y * file.w + x;
    for (let y = 0; y < file.h; y++) {
      for (let x = 0; x < file.w; x++) {
        const ch = rows[y]?.[x] ?? ' ';
        const type: CellType = ch === ' ' ? 'island' : (file.legend?.[ch] ?? 'sea');
        if (!CELL_TYPES.includes(type)) throw new Error(`Map ${file.id}: unknown cell type «${type}»`);
        cells.push({ id: `${x},${y}`, type, x, y, to: null, loot: false });
      }
    }
    adj = cells.map(() => []);
    for (const c of cells) {
      if (c.type === 'island') continue;
      for (const [dx, dy] of neighbourDeltas(file, c.y)) {
        const x = c.x + dx;
        const y = c.y + dy;
        if (x < 0 || y < 0 || x >= file.w || y >= file.h) continue;
        const j = id(x, y);
        if (cells[j].type !== 'island') adj[id(c.x, c.y)].push(j);
      }
    }
    const inGrid = (p: unknown): p is [number, number] =>
      Array.isArray(p) && Number.isInteger(p[0]) && Number.isInteger(p[1]) && p[0] >= 0 && p[1] >= 0 && p[0] < file.w && p[1] < file.h;
    for (const f of file.features ?? []) {
      if (!inGrid(f.at)) throw new Error(`Map ${file.id}: a ${f.kind} at ${JSON.stringify(f.at)} is off the ${file.w}×${file.h} grid`);
      const c = cells[id(f.at[0], f.at[1])];
      if (f.kind === 'loot') c.loot = true;
      else {
        const [dx, dy] = neighbourDeltas(file, c.y)[f.dir ?? 0];
        const x = c.x + dx;
        const y = c.y + dy;
        if (x >= 0 && y >= 0 && x < file.w && y < file.h && cells[id(x, y)].type !== 'island') c.to = id(x, y);
      }
    }
    starts = Object.fromEntries(
      Object.entries(file.starts).map(([side, list]) => [
        side,
        list.map((p) => {
          if (!inGrid(p)) throw new Error(`Map ${file.id}: a start of ${side} at ${JSON.stringify(p)} is off the ${file.w}×${file.h} grid`);
          return id(p[0], p[1]);
        }),
      ]),
    ) as Record<Side, number[]>;
  }
  const dist = cells.map((_, from) => {
    const d = cells.map(() => Infinity);
    if (cells[from].type === 'island') return d;
    d[from] = 0;
    const queue = [from];
    while (queue.length) {
      const a = queue.shift()!;
      for (const b of adj[a]) {
        if (d[b] === Infinity) {
          d[b] = d[a] + 1;
          queue.push(b);
        }
      }
    }
    return d;
  });
  if (!opts.partial) checkStarts(file, cells, starts);
  const out: SeaMap = { id: file.id, name: file.name, grid: file.grid, w: file.w, h: file.h, cells, adj, dist, starts, islands: file.islands ?? [], notes: file.notes, mech: mechPlaces(file, zoneIndex(file, cells)) };
  if (file.grid === 'hex') {
    // «Клетки»: one cell — one zone; the screen draws each water cell as its own hex and the islands as land.
    out.hexes = cells.map((c) => (c.type === 'island' ? [] : [[c.x, c.y]]));
    out.land = cells.filter((c) => c.type === 'island').map((c) => [c.x, c.y]);
  }
  return out;
}

/**
 * A zone map drawn on a fine hex grid (rows with a shift on odd rows, like the hex maps): each character of `cells` is
 * the id of a zone (`zones[].id`, one character), '.' — land (an island), ' ' — off the map. Two zones are next to each
 * other when their hexes share an edge; the centre of a zone is the mean of its hexes. The screen draws the zones from
 * the same hexes (`hexes`).
 */
function loadDrawnZones(file: SeaMapFile, partial = false): SeaMap {
  const rows = file.cells ?? [];
  const zones = file.zones ?? [];
  const index = new Map(zones.map((z, i) => [z.id, i]));
  const at = (id: string): number => {
    const i = index.get(id);
    if (i === undefined) throw new Error(`Map ${file.id}: no zone «${id}»`);
    return i;
  };
  const hexes: number[][][] = zones.map(() => []);
  const land: number[][] = [];
  const adj: number[][] = zones.map(() => []);
  for (let y = 0; y < file.h; y++) {
    for (let x = 0; x < file.w; x++) {
      const ch = rows[y]?.[x] ?? ' ';
      if (ch === ' ') continue;
      if (ch === '.') {
        land.push([x, y]);
        continue;
      }
      const i = at(ch);
      hexes[i].push([x, y]);
      for (const [dx, dy] of y % 2 === 1 ? HEX_ODD : HEX_EVEN) {
        const nx = x + dx;
        const ny = y + dy;
        const other = rows[ny]?.[nx];
        if (!other || other === ' ' || other === '.' || other === ch) continue;
        const j = at(other);
        if (zones[i].type === 'island' || zones[j].type === 'island') continue;
        if (!adj[i].includes(j)) adj[i].push(j);
      }
    }
  }
  const cells: SeaCell[] = zones.map((z, i) => {
    if (!CELL_TYPES.includes(z.type)) throw new Error(`Map ${file.id}: unknown cell type «${z.type}»`);
    if (hexes[i].length === 0) throw new Error(`Map ${file.id}: zone «${z.id}» has no hexes`);
    const cx = hexes[i].reduce((n, [x, y]) => n + x + (y % 2 === 1 ? 0.5 : 0), 0) / hexes[i].length;
    const cy = hexes[i].reduce((n, [, y]) => n + y, 0) / hexes[i].length;
    return { id: z.id, type: z.type, x: z.xy?.[0] ?? cx, y: z.xy?.[1] ?? cy, to: z.to ? at(z.to) : null, loot: !!z.loot, label: z.label };
  });
  const starts = Object.fromEntries(Object.entries(file.starts).map(([side, list]) => [side, list.map((z) => at(z as string))])) as Record<Side, number[]>;
  if (!partial) checkStarts(file, cells, starts);
  return { id: file.id, name: file.name, grid: file.grid, w: file.w, h: file.h, cells, adj, dist: distances(cells, adj), starts, islands: file.islands ?? [], notes: file.notes, hexes, land, mech: mechPlaces(file, zoneIndex(file, cells)) };
}

function zoneIndex(file: SeaMapFile, cells: SeaCell[]): (id: string) => number {
  return (id) => {
    const i = cells.findIndex((c) => c.id === id && c.type !== 'island');
    if (i < 0) throw new Error(`Map ${file.id}: a mechanic stands on «${id}», no such water zone`);
    return i;
  };
}

/** The zone ids of `file.mech` as indexes (an unknown id stops the map with a plain message). */
function mechPlaces(file: SeaMapFile, at: (id: string) => number): SeaMechPlaces {
  const out: SeaMechPlaces = {};
  for (const [k, ids] of Object.entries(file.mech ?? {})) out[k as keyof SeaMechPlaces] = (ids ?? []).map((id) => at(id));
  return out;
}

/**
 * Each team places its two ships on its own starts (setup), so a map needs exactly two starts per team, on water.
 * A wrong map stops here with a plain message, not later with a ship at «pos: undefined» (Ревизор, 15.12).
 */
function checkStarts(file: SeaMapFile, cells: SeaCell[], starts: Record<Side, number[]>): void {
  for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]) {
    const list = starts[side];
    if (!Array.isArray(list) || list.length !== 2) throw new Error(`Map ${file.id}: ${side} needs 2 starts, the file gives ${list?.length ?? 0}`);
    for (const z of list) {
      if (cells[z]?.type === 'island') throw new Error(`Map ${file.id}: a start of ${side} is on an island («${cells[z].id}»)`);
    }
  }
}

function distances(cells: SeaCell[], adj: number[][]): number[][] {
  return cells.map((_, from) => {
    const d = cells.map(() => Infinity);
    if (cells[from].type === 'island') return d;
    d[from] = 0;
    const queue = [from];
    while (queue.length) {
      const a = queue.shift()!;
      for (const b of adj[a]) {
        if (d[b] === Infinity) {
          d[b] = d[a] + 1;
          queue.push(b);
        }
      }
    }
    return d;
  });
}

const cache = new Map<string, { file: SeaMapFile; map: SeaMap }>();

/** The graph of a map file, built once per map id and version (the state keeps only the file). */
export function mapOf(file: SeaMapFile): SeaMap {
  const key = `${file.id}@${file.version}`;
  const hit = cache.get(key);
  if (hit && (hit.file === file || JSON.stringify(hit.file) === JSON.stringify(file))) return hit.map;
  const map = loadMap(file);
  cache.set(key, { file, map });
  return map;
}

/** The numbers of the rules with their defaults. */
export function seaNumbers(r: SeaRules) {
  const near = r.near ?? 0;
  return {
    near,
    far: r.far ?? near + 1,
    steps: r.steps ?? 1,
    pearlSteps: r.pearlSteps ?? 1,
    shoalSails: r.shoalSails ?? 2,
    reefDamage: r.reefDamage ?? 1,
    fortDamage: r.fortDamage ?? 2,
    loot: r.loot ?? 2,
    cove: r.cove ?? 2,
    fortFrom: r.fortFrom ?? 1,
    galleon: r.galleon ?? 2,
    maelpool: r.maelpool ?? 1,
  };
}

/** «в упор» (0), «на дистанции» (1) or out of reach (2) between two cells; fog leaves only «в упор». */
export function reachBetween(map: SeaMap, r: SeaRules, a: number, b: number): 0 | 1 | 2 {
  const { near, far } = seaNumbers(r);
  const d = map.dist[a]?.[b] ?? Infinity;
  if (d <= near) return 0;
  // «Маяк» (a new mechanic): a ship in its zone or next to it fires into and out of fog as on open sea.
  const lit = hasMech(r, 'lighthouse') && (map.mech.lighthouse ?? []).some((l) => (map.dist[l]?.[a] ?? Infinity) <= 1);
  const fog = !lit && (map.cells[a]?.type === 'fog' || map.cells[b]?.type === 'fog');
  return d <= (fog ? Math.min(far, near + (r.fogReach ?? 0)) : far) ? 1 : 2;
}

/**
 * The reach of a Volley from the cell `from` at a ship in the cell `to`: as `reachBetween`, but «в упор» at a ship in a
 * bay counts as «на дистанции» (the hex variant's «Бухта»).
 */
export function fireReach(map: SeaMap, r: SeaRules, from: number, to: number): 0 | 1 | 2 {
  const reach = reachBetween(map, r, from, to);
  const shelter = map.cells[to]?.type === 'bay' || (hasMech(r, 'shelter') && !!map.mech.shelter?.includes(to));
  return reach === 0 && shelter ? 1 : reach;
}

/** Whether a ship with `sails` Sails now may stand in the cell. */
export function canEnter(map: SeaMap, r: SeaRules, cell: number, sails: number): boolean {
  const c = map.cells[cell];
  if (!c || c.type === 'island') return false;
  if (c.type === 'shoal' && sails < seaNumbers(r).shoalSails) return false;
  return true;
}

/**
 * The cells a ship reaches in at most `steps` steps from `from`, each with the fewest reefs entered on the way (a reef
 * hurts the ship that enters it, also on the way through). Cells the ship may not enter stop the way.
 */
export function reachable(map: SeaMap, r: SeaRules, from: number, steps: number, sails: number): Map<number, { steps: number; reefs: number }> {
  const out = new Map<number, { steps: number; reefs: number }>();
  out.set(from, { steps: 0, reefs: 0 });
  let frontier = [from];
  for (let k = 1; k <= steps; k++) {
    const next: number[] = [];
    for (const a of frontier) {
      const base = out.get(a)!;
      for (const b of map.adj[a]) {
        if (!canEnter(map, r, b, sails)) continue;
        const reefs = base.reefs + (map.cells[b].type === 'reef' ? 1 : 0);
        const had = out.get(b);
        if (!had) {
          out.set(b, { steps: k, reefs });
          next.push(b);
        } else if (had.steps === k && reefs < had.reefs) had.reefs = reefs;
      }
    }
    frontier = next;
  }
  return out;
}
