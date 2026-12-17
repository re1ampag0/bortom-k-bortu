// Window «Поле и мир» (docs/rules-2/sea-map.md): the sea map works only behind Redesign.field = { kind: 'sea' }, its
// cells do what the player text says, and the site's bots play every map to the end. Without the flag nothing changes.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { MAPS, SEA_VARIANTS, seaRedesign } from '../scripts/pole-mir-configs';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { inReach } from '../src/engine/field';
import { canEnter, fireReach, loadMap, reachBetween, stormZone, type SeaMech, type SeaRules } from '../src/engine/seaMap';
import { HEX_GAME_RULES, seaGameRedesign, seaMapOf, seaMoves, seaReach, seaRoundStart, seaRulesOf, seaSwordRefusal } from '../src/engine/seaPlay';
import { randomHexMap, randomSeaMap } from '../src/engine/seaRandom';
import { seaMapFile } from '../src/engine/seaMaps';
import { createRng } from '../src/engine/rng';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';
import type { Action, GameState } from '../src/engine/state';
import { brokenInvariants } from './helpers';

const data = loadGameData(raw);

function game(map = 'archipelago', variant = 'zK', mech: SeaMech[] = []): GameState {
  const redesign = seaRedesign(variant, map);
  if (mech.length) redesign.field!.sea!.mech = mech;
  const s = structuredClone(createGame(data, { seed: 1, redesign }).state);
  s.active = 'ПИРАТЫ';
  s.teams.ПИРАТЫ.powder = 6;
  s.teams.КОМПАНИЯ.powder = 6;
  s.turn = { ...s.turn, volleys: { Ж: 0, М: 0, И: 0, Г: 0 }, firstTarget: null };
  s.sea!.current = null; // no sea card (round 1 may open «Гроза», which cuts the Sails)
  for (const x of Object.values(s.ships)) x.tracks = { ...x.tracks, sails: data.ships.find((d) => d.code === x.code)!.sails };
  return s;
}

function act(s: GameState, a: Action): GameState {
  let r = applyAction(s, a, data).state;
  while (r.pending?.kind === 'reactions') r = applyAction(r, { type: 'closeWindow' }, data).state;
  return r;
}

const zone = (s: GameState, id: string) => seaMapOf(s).cells.findIndex((c) => c.id === id);

describe('sea map: the map files', () => {
  for (const [id, file] of Object.entries(MAPS)) {
    it(`${id}: zones are connected, neighbours both ways, starts on water`, () => {
      const m = loadMap(file);
      m.adj.forEach((list, i) => list.forEach((j) => expect(m.adj[j]).toContain(i)));
      // Every water cell reaches every other (a hex grid keeps its island cells in the list; they have no way).
      const water = m.cells.flatMap((c, i) => (c.type === 'island' ? [] : [i]));
      for (const i of water) for (const j of water) expect(m.dist[i][j]).toBeLessThan(Infinity);
      for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as const) {
        expect(m.starts[side]).toHaveLength(2);
        for (const c of m.starts[side]) expect(m.cells[c].type).not.toBe('island');
      }
      // The two teams start out of reach of each other (distance 3 or more).
      for (const p of m.starts.ПИРАТЫ) for (const c of m.starts.КОМПАНИЯ) expect(m.dist[p][c]).toBeGreaterThanOrEqual(3);
    });
  }

  it('a wrong map stops at loading with a plain message (Ревизор 15.12): one start, a start on an island, off the grid', () => {
    const hex = MAPS['hex-windward'];
    const zones = MAPS.archipelago;
    expect(() => loadMap({ ...zones, starts: { ...zones.starts, ПИРАТЫ: [zones.starts.ПИРАТЫ[0]] } })).toThrow(/ПИРАТЫ needs 2 starts/);
    expect(() => loadMap({ ...hex, starts: { ...hex.starts, КОМПАНИЯ: [[3, 0], [5, 1]] } })).toThrow(/on an island/);
    expect(() => loadMap({ ...hex, features: [{ at: [9, 9], kind: 'loot' }] })).toThrow(/off the 7×6 grid/);
    expect(() => loadMap({ ...hex, starts: { ...hex.starts, ПИРАТЫ: [[1, 2], [-1, 0]] } })).toThrow(/off the 7×6 grid/);
    expect(() => createGame(data, { seed: 1, seaMap: 'no-such-map' })).toThrow();
    // The editor draws a map before its starts are put.
    expect(loadMap({ ...zones, starts: { ПИРАТЫ: [], КОМПАНИЯ: [] } }, { partial: true }).cells.length).toBeGreaterThan(0);
  });

  it('reach: the same zone «в упор», one or two zones «на дистанции», farther out of reach; fog only «в упор»', () => {
    const m = loadMap(MAPS['open-sea']);
    const r: SeaRules = { map: 'open-sea', far: 2 };
    const id = (z: string) => m.cells.findIndex((c) => c.id === z);
    expect(reachBetween(m, r, id('a'), id('a'))).toBe(0);
    expect(reachBetween(m, r, id('a'), id('b'))).toBe(1);
    expect(reachBetween(m, r, id('a'), id('c'))).toBe(1);
    expect(reachBetween(m, r, id('a'), id('d'))).toBe(2);
    expect(reachBetween(m, r, id('b'), id('m'))).toBe(2); // m is the fog bank
    expect(reachBetween(m, r, id('m'), id('m'))).toBe(0);
  });
});

describe('sea map: play', () => {
  it('the main game has no sea map', () => {
    const s = createGame(data, { seed: 1 }).state;
    expect(s.seaCells).toBeUndefined();
    expect(s.redesign).toBeUndefined();
  });

  it('ships start on the starts of the map', () => {
    const s = game('fort-strait');
    const m = seaMapOf(s);
    expect([s.ships.Ж.pos, s.ships.М.pos].sort()).toEqual([...m.starts.ПИРАТЫ].sort());
    expect([s.ships.И.pos, s.ships.Г.pos].sort()).toEqual([...m.starts.КОМПАНИЯ].sort());
  });

  it('a ship moves one zone, the Pearl two; each ship once a turn; only before the first Volley', () => {
    let s = game('archipelago');
    s.ships.Ж.pos = zone(s, 'a');
    s.ships.М.pos = zone(s, 'a');
    s = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: zone(s, 'f') }); // a → b (shoal) → f
    expect(s.ships.Ж.pos).toBe(zone(s, 'f'));
    expect(() => act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: zone(s, 'b') })).toThrow(/уже ходил/);
    expect(() => act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to: zone(s, 'f') })).toThrow(/далеко/);
    s.turn.volleys.Ж = 1;
    expect(() => act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to: zone(s, 'b') })).toThrow(/до первого Залпа/);
  });

  it('a shoal lets in only a ship with Sails 2 or more', () => {
    let s = game('archipelago');
    s.active = 'КОМПАНИЯ';
    // «Архипелаг» v6 (wave 4): the shoals are the start corners d and i.
    s.ships.И.pos = zone(s, 'c');
    expect(() => act(s, { type: 'bfMove', side: 'КОМПАНИЯ', ship: 'И', to: zone(s, 'd') })).toThrow(/Парусами 2/);
    s.ships.Г.pos = zone(s, 'c');
    s = act(s, { type: 'bfMove', side: 'КОМПАНИЯ', ship: 'Г', to: zone(s, 'd') });
    expect(s.ships.Г.pos).toBe(zone(s, 'd'));
  });

  it('a reef hurts the ship that enters it, at most once a round', () => {
    let s = game('archipelago');
    // «Архипелаг» v6 (wave 4): the reefs are the corners a and l.
    s.ships.М.pos = zone(s, 'e');
    const hull = s.ships.М.tracks.hull;
    s = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to: zone(s, 'a') });
    expect(s.ships.М.tracks.hull).toBe(hull - 1);
    s.turn.seaMoved = [];
    s = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to: zone(s, 'e') });
    s.turn.seaMoved = [];
    s = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to: zone(s, 'a') });
    expect(s.ships.М.tracks.hull).toBe(hull - 1);
  });

  it('a Volley «в упор» is full, «на дистанции» −1, and a ship that came close this turn fires «с хода» −1', () => {
    let s = game('open-sea');
    s.ships.И.pos = zone(s, 'c');
    s.ships.Г.pos = zone(s, 'l');
    s.ships.М.pos = zone(s, 'b');
    s.ships.Ж.pos = zone(s, 'i');
    expect(inReach(s, s.ships.М, s.ships.И)).toBe(true);
    expect(inReach(s, s.ships.М, s.ships.Г)).toBe(false);
    const before = s.ships.И.tracks.hull;
    s = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to: zone(s, 'c') });
    s = act(s, { type: 'volley', ship: 'М', target: 'И' } as Action);
    expect(s.ships.И.tracks.hull).toBe(before - (s.ships.М.tracks.guns - 1));
  });

  it('the currents carry the ships at the end of their team turn', () => {
    let s = game('open-sea');
    s.ships.Ж.pos = zone(s, 'b');
    s = act(s, { type: 'endTurn', side: 'ПИРАТЫ' });
    expect(s.ships.Ж.pos).toBe(zone(s, 'c'));
  });

  it('a fort taken instead of a Volley fires at the other team in its zone at the start of a round', () => {
    let s = game('fort-strait');
    s.ships.М.pos = zone(s, 'e');
    s.redesign!.field!.sea!.fortFrom = 2;
    expect(() => act(s, { type: 'seaFort', side: 'ПИРАТЫ', ship: 'М' })).toThrow('с раунда 2');
    s.round = 2;
    s = act(s, { type: 'seaFort', side: 'ПИРАТЫ', ship: 'М' });
    expect(s.seaCells!.fort[zone(s, 'F')]).toBe('ПИРАТЫ');
    expect(() => act(s, { type: 'volley', ship: 'М', target: 'И' } as Action)).toThrow();
  });

  it('a ship moves by its own event: the log says where, not «Перестроение»; no Guns — no flag over a fort', () => {
    const s = game('archipelago');
    s.ships.Ж.pos = zone(s, 'a');
    const r = applyAction(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: zone(s, 'e') } as Action, data);
    expect(r.events.filter((e) => e.type === 'seaMoved')).toEqual([{ type: 'seaMoved', side: 'ПИРАТЫ', ship: 'Ж', from: zone(s, 'a'), to: zone(s, 'e'), reason: 'move' }]);
    expect(r.events.some((e) => e.type === 'regrouped' || e.type === 'swapped')).toBe(false);
    const f = game('fort-strait');
    f.ships.М.pos = zone(f, 'e');
    f.ships.М.tracks.guns = 0;
    expect(() => act(f, { type: 'seaFort', side: 'ПИРАТЫ', ship: 'М' })).toThrow('нет Пушек');
  });

  it('the sword does not pull an enemy «в упор» to the own ships', () => {
    const s = game('open-sea');
    s.ships.М.pos = zone(s, 'f');
    s.ships.Ж.pos = zone(s, 'f');
    s.ships.И.pos = zone(s, 'm');
    expect(seaSwordRefusal(s, 'ПИРАТЫ', 'И', zone(s, 'f'))).toMatch('в упор');
    expect(seaSwordRefusal(s, 'ПИРАТЫ', 'И', zone(s, 'g'))).toBeNull();
  });

  it('bots play every map to the end with every variant', { timeout: 120_000 }, () => {
    for (const map of Object.keys(MAPS)) {
      // «Клетки» (h…) on the hex maps, zones (z…) on the zone maps.
      for (const variant of Object.keys(SEA_VARIANTS).filter((v) => v.startsWith(map.startsWith('hex-') ? 'h' : 'z'))) {
        for (const seed of labSeeds(1, 3)) {
          const g = playGame(data, seed, 'standard', (st) => expect(brokenInvariants(st).filter((m) => !st.ships[m.split(':')[0]]?.burning)).toEqual([]), {
            redesign: seaRedesign(variant, map),
            off: new Set(['trick:regroup']),
          });
          expect(g.winner).not.toBeNull();
        }
      }
    }
  });
});

describe('sea map: «Клетки» (hex grid, window «Поле и мир 2»)', () => {
  const at = (s: GameState, x: number, y: number) => y * seaMapOf(s).w + x;

  it('one hex — one zone: each water hex is drawn as its own zone, islands as land', () => {
    const m = loadMap(MAPS['hex-windward']);
    const water = m.cells.filter((c) => c.type !== 'island');
    expect(water.length).toBeGreaterThanOrEqual(30);
    expect(water.length).toBeLessThanOrEqual(40);
    m.cells.forEach((c, i) => expect(m.hexes![i]).toEqual(c.type === 'island' ? [] : [[c.x, c.y]]));
    expect(m.land!.length).toBe(m.cells.length - water.length);
  });

  it('a real game on a hex map takes the rules of «Клетки»: a move of 2 cells, «на дистанции» 1–2 cells', () => {
    const r = seaGameRedesign('hex-windward');
    expect(r.field!.sea).toMatchObject({ ...HEX_GAME_RULES, map: 'hex-windward' });
    const s = createGame(data, { seed: 3, seaMap: 'hex-windward' }).state;
    const m = seaMapOf(s);
    expect([s.ships.Ж.pos, s.ships.М.pos].sort()).toEqual([...m.starts.ПИРАТЫ].sort());
    expect(seaGameRedesign('open-sea').field!.sea!.steps).toBeUndefined();
  });

  it('«Пассат»: a ship that starts its move there goes one cell farther', () => {
    const s = game('hex-windward', 'hK');
    s.ships.М.pos = at(s, 1, 2); // wind
    expect(seaMapOf(s).cells[s.ships.М.pos].type).toBe('wind');
    const far = Math.max(...[...seaMoves({ s, data, events: [] } as never, 'М').values()].map((w) => w.steps));
    expect(far).toBe(3);
    s.ships.М.pos = at(s, 0, 2); // plain sea next to it
    const near = Math.max(...[...seaMoves({ s, data, events: [] } as never, 'М').values()].map((w) => w.steps));
    expect(near).toBe(2);
  });

  it('wreckage: a ship that comes by its own move takes it; a current does not', () => {
    let s = game('hex-windward', 'hK');
    const wreck = at(s, 2, 0);
    expect(s.seaCells!.loot).toContain(wreck);
    s.ships.Ж.pos = at(s, 1, 0); // the current (1,0) carries east onto the wreck
    s.ships.М.pos = at(s, 1, 4);
    s = act(s, { type: 'endTurn', side: 'ПИРАТЫ' } as Action);
    expect(s.ships.Ж.pos).toBe(wreck);
    expect(s.seaCells!.loot).toContain(wreck);
    s.active = 'ПИРАТЫ';
    s.turn = { ...s.turn, volleys: { Ж: 0, М: 0, И: 0, Г: 0 }, firstTarget: null, seaMoved: [] };
    s.ships.Ж.pos = at(s, 1, 1);
    const powder = s.teams.ПИРАТЫ.powder;
    s = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: wreck });
    expect(s.seaCells!.loot).not.toContain(wreck);
    expect(s.teams.ПИРАТЫ.powder).toBe(powder + 2);
  });

  it('«Бухта»: a Volley «в упор» at a ship in a bay counts as «на дистанции» (−1)', () => {
    let s = game('hex-windward', 'hK');
    const bay = at(s, 2, 2);
    expect(seaMapOf(s).cells[bay].type).toBe('bay');
    s.ships.И.pos = bay;
    s.ships.М.pos = bay;
    expect(seaReach(s, s.ships.М, s.ships.И)).toBe(1);
    const before = s.ships.И.tracks.hull;
    s = act(s, { type: 'volley', ship: 'М', target: 'И' } as Action);
    expect(s.ships.И.tracks.hull).toBe(before - (s.ships.М.tracks.guns - 1));
    // Out of the bay the same cells are «в упор».
    const sea = at(s, 0, 2);
    expect(reachBetween(seaMapOf(s), seaRulesOf(s)!, sea, sea)).toBe(0);
  });
});

describe('sea map: new mechanics behind flags (wave 3)', () => {
  const moves = (s: GameState, code: string) => [...seaMoves({ s, data, events: [] } as never, code).keys()];

  it('off by default: a real game on the sea map has no mechanic switched on', () => {
    expect(seaGameRedesign('open-sea').field!.sea!.mech).toBeUndefined();
    expect(seaRedesign('zK', 'open-sea').field!.sea!.mech).toBeUndefined();
  });

  it('«Ветер раунда»: downwind a move goes one zone farther — east in odd rounds, west in even', () => {
    const plain = game('open-sea');
    const s = game('open-sea', 'zK', ['wind']);
    for (const x of [plain, s]) x.ships.М.pos = zone(x, 'f');
    const from = seaMapOf(s).cells[zone(s, 'f')].x;
    const base = moves(plain, 'М');
    s.round = 1;
    const east = moves(s, 'М');
    expect(east.length).toBeGreaterThan(base.length);
    for (const c of east) if (!base.includes(c)) expect(seaMapOf(s).cells[c].x).toBeGreaterThan(from);
    s.round = 2;
    const west = moves(s, 'М');
    for (const c of west) if (!base.includes(c)) expect(seaMapOf(s).cells[c].x).toBeLessThan(from);
  });

  it('«Бухта-укрытие»: a Volley «в упор» at a ship in a shelter is «на дистанции»; only with the flag', () => {
    const on = game('open-sea', 'zK', ['shelter']);
    const off = game('open-sea');
    const d = zone(on, 'd');
    expect(fireReach(seaMapOf(on), seaRulesOf(on)!, d, d)).toBe(1);
    expect(fireReach(seaMapOf(off), seaRulesOf(off)!, d, d)).toBe(0);
  });

  it('«Водоворот»: at the end of a turn ships next to it are pulled in (both teams), a ship of the team in it loses 1 Sail', () => {
    let s = game('open-sea', 'zK', ['whirlpool']);
    const map = seaMapOf(s);
    const pool = zone(s, 'm');
    // A ship next to the pool after the currents have carried it (they act first at the end of the turn): a neighbour
    // with no current, or one whose current runs to another neighbour of the pool.
    const next = map.adj[pool].find((c) => {
      const { type, to } = map.cells[c];
      if (type === 'sea' || type === 'shoal') return true;
      return type === 'current' && to != null && to !== pool && map.adj[pool].includes(to);
    })!;
    expect(next).toBeDefined();
    s.ships.Ж.pos = pool;
    s.ships.М.pos = next;
    // Wave 4: it pulls the ships of both teams at the end of every turn; the Sail is lost only at the end of one's own.
    s.ships.И.pos = next;
    s.ships.Г.pos = pool;
    const sails = s.ships.Ж.tracks.sails;
    const gSails = s.ships.Г.tracks.sails;
    s = act(s, { type: 'endTurn', side: 'ПИРАТЫ' } as Action);
    expect(s.ships.Ж.tracks.sails).toBe(sails - 1);
    expect(s.ships.М.pos).toBe(pool);
    expect(s.ships.И.pos).toBe(pool);
    expect(s.ships.Г.tracks.sails).toBe(gSails);
  });

  it('«Сокровище на мели»: a token on the treasure zones, 3 Powder to the first ship by its own move', () => {
    const s = game('archipelago', 'zK', ['treasure']);
    const t = seaMapOf(s).mech.treasure!;
    expect(t.length).toBeGreaterThan(0);
    for (const z of t) expect(s.seaCells!.loot).toContain(z);
    expect(game('archipelago').seaCells!.loot.filter((z) => t.includes(z) && !seaMapOf(s).cells[z].loot)).toEqual([]);
  });

  it('«Буря»: goes along its way one zone a round and hurts a ship in it at the start of the round', () => {
    const s = game('open-sea', 'zK', ['storm']);
    const map = seaMapOf(s);
    const way = map.mech.storm!;
    expect(stormZone(map, seaRulesOf(s)!, 1)).toBe(way[0]);
    expect(stormZone(map, seaRulesOf(s)!, way.length + 2)).toBe(way[1]);
    expect(stormZone(map, seaRulesOf(game('open-sea'))!, 1)).toBeNull();
    s.ships.И.pos = way[0];
    s.round = 1;
    s.queue = [];
    seaRoundStart({ s, data, events: [] } as never);
    expect(JSON.stringify(s.queue)).toMatch(/"ship":"И","track":"hull","n":1/);
  });

  it('«Прилив»: in even rounds a ship with Sails 1 may enter a shoal', () => {
    const s = game('archipelago', 'zK', ['tide']);
    const shoal = seaMapOf(s).cells.findIndex((c) => c.type === 'shoal');
    s.round = 1;
    expect(canEnter(seaMapOf(s), seaRulesOf(s)!, shoal, 1)).toBe(false);
    s.round = 2;
    expect(canEnter(seaMapOf(s), seaRulesOf(s)!, shoal, 1)).toBe(true);
  });

  it('«Строй»: a ship in one zone with an ally goes one zone farther', () => {
    const s = game('open-sea', 'zK', ['convoy']);
    s.ships.М.pos = zone(s, 'e');
    s.ships.Ж.pos = zone(s, 'a');
    const alone = moves(s, 'М').length;
    s.ships.Ж.pos = zone(s, 'e');
    expect(moves(s, 'М').length).toBeGreaterThan(alone);
  });
});

describe('sea map: random maps', () => {
  it('a seed gives the same map; every zone is reachable; the starts are 3 zones apart or more', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const file = randomSeaMap(createRng(seed), seed);
      expect(randomSeaMap(createRng(seed), seed)).toEqual(file);
      const m = loadMap(file);
      expect(m.cells).toHaveLength(12);
      expect(m.dist.flat().every(Number.isFinite)).toBe(true);
      for (const p of m.starts.ПИРАТЫ) for (const c of m.starts.КОМПАНИЯ) expect(m.dist[p][c]).toBeGreaterThanOrEqual(3);
      // Left/right pairs share one type.
      const type = (id: string) => m.cells.find((c) => c.id === id)!.type;
      for (const [a, b] of ['bc', 'eh', 'fg', 'jk']) expect(type(a)).toBe(type(b));
    }
  });

  it('on cells: a seed gives the same map; all water is one sea; turned by 180° the sea is the same for both teams', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const file = randomHexMap(createRng(seed), seed);
      expect(randomHexMap(createRng(seed), seed)).toEqual(file);
      expect(seaMapFile(`hexrandom-${seed}`)).toEqual(file);
      const m = loadMap(file);
      const water = m.cells.map((c, i) => (c.type === 'island' ? -1 : i)).filter((i) => i >= 0);
      for (const i of water) for (const j of water) expect(Number.isFinite(m.dist[i][j])).toBe(true);
      for (const p of m.starts.ПИРАТЫ) for (const c of m.starts.КОМПАНИЯ) expect(m.dist[p][c]).toBeGreaterThanOrEqual(3);
      for (const p of m.starts.ПИРАТЫ) expect(Math.min(...m.starts.КОМПАНИЯ.map((c) => m.dist[p][c]))).toBeLessThanOrEqual(5);
      const turned = (i: number) => m.cells.findIndex((d) => d.x === file.w - 1 - m.cells[i].x && d.y === file.h - 1 - m.cells[i].y);
      m.cells.forEach((c, i) => {
        const t = m.cells[turned(i)];
        expect(t.type).toBe(c.type);
        expect(t.loot).toBe(c.loot);
        expect(t.to === null ? null : turned(t.to)).toBe(c.to);
      });
      expect(m.starts.КОМПАНИЯ.map(turned).sort()).toEqual([...m.starts.ПИРАТЫ].sort());
    }
  });
});
