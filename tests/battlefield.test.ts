// Window «Поле боя» (docs/rules-2/battlefield.md): the battlefield variants work only behind Redesign.field, do what
// the player text says, and the site's bots play them to the end. Without the flag nothing changes.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { BF_CONFIGS, FULL } from '../scripts/battlefield-configs';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { inReach, partner, rangeOf } from '../src/engine/field';
import { playGame } from '../src/engine/sim/sim';
import type { Action, GameState, Redesign } from '../src/engine/state';
import type { FieldRules } from '../src/engine/field';
import { brokenInvariants, setSea } from './helpers';

const data = loadGameData(raw);

function game(field: FieldRules | undefined, side: 'ПИРАТЫ' | 'КОМПАНИЯ' = 'ПИРАТЫ'): GameState {
  const redesign: Redesign | undefined = field ? { ...FULL, field } : undefined;
  const s = structuredClone(createGame(data, { seed: 1, redesign }).state);
  s.active = side;
  s.teams.ПИРАТЫ.powder = 6;
  s.teams.КОМПАНИЯ.powder = 6;
  s.turn = { ...s.turn, volleys: { Ж: 0, М: 0, И: 0, Г: 0 }, firstTarget: null };
  return s;
}

function act(s: GameState, a: Action): GameState {
  let r = applyAction(s, a, data).state;
  while (r.pending?.kind === 'reactions') r = applyAction(r, { type: 'closeWindow' }, data).state;
  return r;
}

const GRID: FieldRules = { kind: 'grid3', pearl: 'long', oars: 1, beforeVolley: true };

describe('window «Поле боя»: without the flag the main game is untouched', () => {
  it('the places are 0 and 1, every enemy is in reach, the distance does not exist', () => {
    const s = game(undefined);
    expect(Object.values(s.ships).map((x) => x.pos).sort()).toEqual([0, 0, 1, 1]);
    for (const a of Object.values(s.ships)) for (const b of Object.values(s.ships)) expect(inReach(s, a, b)).toBe(true);
    expect(rangeOf(s)).toBe(1);
    expect(() => applyAction(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: 1 }, data)).toThrow();
  });
});

describe('Д «Поле в три колонки»', () => {
  it('a ship two columns away is out of reach; one column away is the diagonal', () => {
    const s = game(GRID);
    Object.assign(s.ships.Ж, { pos: 0 });
    Object.assign(s.ships.И, { pos: 2 });
    Object.assign(s.ships.Г, { pos: 1 });
    expect(() => applyAction(s, { type: 'volley', ship: 'Ж', target: 'И' }, data)).toThrow(/вне выстрела/);
    const hull = s.ships.Г.tracks.hull;
    const r = act(s, { type: 'volley', ship: 'Ж', target: 'Г' });
    expect(r.ships.Г.tracks.hull).toBe(hull - (s.ships.Ж.tracks.guns - 1));
  });

  it('the Manoeuvre: once a turn, only before the first Volley; the Pearl may go two cells', () => {
    const s = game(GRID);
    Object.assign(s.ships.Ж, { pos: 0 });
    Object.assign(s.ships.М, { pos: 1 });
    const r = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: 2 });
    expect(r.ships.Ж.pos).toBe(2);
    expect(() => applyAction(r, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to: 0 }, data)).toThrow(/один раз/);
    const v = { ...s, turn: { ...s.turn, firstTarget: 'И' } };
    expect(() => applyAction(v, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: 2 }, data)).toThrow(/до первого Залпа/);
  });
});

describe('Д: «Попутный ветер» — два Манёвра', () => {
  it('the second Manoeuvre is allowed only under «Попутный ветер»', () => {
    const s = setSea(game(GRID), 'wind');
    Object.assign(s.ships.Ж, { pos: 0 });
    Object.assign(s.ships.М, { pos: 1 });
    const r = act(act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to: 2 }), { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: 1 });
    expect([r.ships.Ж.pos, r.ships.М.pos]).toEqual([1, 2]);
  });
});

describe('В «Дистанция»', () => {
  const RANGE: FieldRules = { kind: 'range', close: 1, counter: true, pearlBack: true, beforeVolley: true };

  it('one shift a turn; at «Борт к борту» by the team\'s own shift the enemy fires back once', () => {
    const s = game(RANGE);
    s.bfRange = 1;
    const hulls = (x: GameState) => x.ships.Ж.tracks.hull + x.ships.М.tracks.hull;
    const r = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: 2 });
    expect(rangeOf(r)).toBe(2);
    expect(hulls(r)).toBeLessThan(hulls(s));
    expect(r.teams.КОМПАНИЯ.powder).toBe(5);
    expect(() => applyAction(r, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: 1 }, data)).toThrow(/один раз/);
  });

  it('«Далеко» −1, «Борт к борту» +1 to every Volley', () => {
    for (const [range, n] of [[0, -1], [2, 1]] as const) {
      const s = game(RANGE);
      s.bfRange = range;
      const hull = s.ships.И.tracks.hull;
      const r = act(s, { type: 'volley', ship: 'Ж', target: 'И' });
      expect(r.ships.И.tracks.hull).toBe(hull - (s.ships.Ж.tracks.guns + n));
    }
  });
});

describe('Е2 «Сцепка»', () => {
  const HOOK: FieldRules = { kind: 'hook', cut: 'volley', boardLater: true };

  it('a grappled ship fires only at its partner; the free ally fires anywhere', () => {
    let s = game(HOOK);
    s = act(s, { type: 'bfHook', side: 'ПИРАТЫ', ship: 'Ж', target: 'И' });
    expect(partner(s, s.ships.Ж)?.code).toBe('И');
    expect(() => applyAction(s, { type: 'volley', ship: 'Ж', target: 'Г' }, data)).toThrow(/сцеплен/);
    expect(() => applyAction(s, { type: 'bfHook', side: 'ПИРАТЫ', ship: 'М', target: 'Г' }, data)).toThrow(/один за ход/);
    const hull = s.ships.Г.tracks.hull;
    expect(act(s, { type: 'volley', ship: 'М', target: 'Г' }).ships.Г.tracks.hull).toBeLessThan(hull);
  });

  it('cutting the ropes takes the ship\'s Volley; the hook breaks when a ship goes under water', () => {
    let s = game(HOOK);
    s = act(s, { type: 'bfHook', side: 'ПИРАТЫ', ship: 'М', target: 'И' });
    s.active = 'КОМПАНИЯ';
    s.turn = { ...s.turn, volleys: { Ж: 0, М: 0, И: 0, Г: 0 }, firstTarget: null };
    const r = act(s, { type: 'bfHook', side: 'КОМПАНИЯ', ship: 'И' });
    expect(partner(r, r.ships.И)).toBeUndefined();
    expect(() => applyAction(r, { type: 'volley', ship: 'И', target: 'М' }, data)).toThrow();
    const d = structuredClone(s);
    d.ships.И.submerged = true;
    expect(partner(d, d.ships.М)).toBeUndefined();
  });
});

describe('the site\'s bots play every variant to the end', () => {
  for (const name of ['gridB', 'openB', 'rangeV', 'hookE2']) {
    it(name, () => {
      const c = BF_CONFIGS[name];
      for (let seed = 1; seed <= 12; seed++) {
        let last: GameState | null = null;
        const g = playGame(data, seed, 'standard', (x) => (last = x), { redesign: c.redesign, off: new Set(c.off ?? []) });
        expect(g.winner).not.toBeNull();
        // «Последний бой» of the set: a burning ship stays afloat at Hull 0.
        const s = last as unknown as GameState;
        expect(brokenInvariants(s).filter((m) => !s.ships[m.split(':')[0]]?.burning)).toEqual([]);
      }
    });
  }
});
