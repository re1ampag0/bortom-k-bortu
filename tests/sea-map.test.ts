// Window «Поле и мир» (docs/rules-2/sea-map.md): the sea map works only behind Redesign.field = { kind: 'sea' }, its
// cells do what the player text says, and the site's bots play every map to the end. Without the flag nothing changes.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { MAPS, SEA_VARIANTS, seaRedesign } from '../scripts/pole-mir-configs';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { inReach } from '../src/engine/field';
import { loadMap, reachBetween, type SeaRules } from '../src/engine/seaMap';
import { seaMapOf, seaSwordRefusal } from '../src/engine/seaPlay';
import { randomSeaMap } from '../src/engine/seaRandom';
import { createRng } from '../src/engine/rng';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';
import type { Action, GameState } from '../src/engine/state';
import { brokenInvariants } from './helpers';

const data = loadGameData(raw);

function game(map = 'archipelago', variant = 'zK'): GameState {
  const s = structuredClone(createGame(data, { seed: 1, redesign: seaRedesign(variant, map) }).state);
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
      for (let i = 0; i < m.cells.length; i++) for (let j = 0; j < m.cells.length; j++) expect(m.dist[i][j]).toBeLessThan(Infinity);
      for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as const) {
        expect(m.starts[side]).toHaveLength(2);
        for (const c of m.starts[side]) expect(m.cells[c].type).not.toBe('island');
      }
      // The two teams start out of reach of each other (distance 3 or more).
      for (const p of m.starts.ПИРАТЫ) for (const c of m.starts.КОМПАНИЯ) expect(m.dist[p][c]).toBeGreaterThanOrEqual(3);
    });
  }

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
    s.ships.И.pos = zone(s, 'd');
    expect(() => act(s, { type: 'bfMove', side: 'КОМПАНИЯ', ship: 'И', to: zone(s, 'c') })).toThrow(/Парусами 2/);
    s.ships.Г.pos = zone(s, 'd');
    s = act(s, { type: 'bfMove', side: 'КОМПАНИЯ', ship: 'Г', to: zone(s, 'c') });
    expect(s.ships.Г.pos).toBe(zone(s, 'c'));
  });

  it('a reef hurts the ship that enters it, at most once a round', () => {
    let s = game('archipelago');
    s.ships.М.pos = zone(s, 'i');
    const hull = s.ships.М.tracks.hull;
    s = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to: zone(s, 'j') });
    expect(s.ships.М.tracks.hull).toBe(hull - 1);
    s.turn.seaMoved = [];
    s = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to: zone(s, 'f') });
    s.turn.seaMoved = [];
    s = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to: zone(s, 'j') });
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
      for (const variant of Object.keys(SEA_VARIANTS)) {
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
});
