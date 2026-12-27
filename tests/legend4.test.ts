// Window «Легенда 4» (docs/rules-2/legend4-variants.md): the new and reworked variants of the team Legend work only
// behind Redesign.legend3 with their numbers, do what the player text says, and bots play them to the end.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';
import { SET_0912 } from '../src/engine/rules2';
import { l3VolleyMod } from '../src/engine/legend3';
import { type Action, type GameState, type L3Company, type L3Pirates, type Redesign } from '../src/engine/state';

const data = loadGameData(raw);
const V4 = { boardV2: 1, boardCap: 4, boardCapFull: 5, hookV2: 1, flagNoRepeat: 1, flagWeak: 0, flagFull: 1, ambushTokens: 1 };
const set = (p: L3Pirates, c: L3Company, n: Record<string, number> = V4): Redesign => ({ ...SET_0912, legend3: { p, c, n } });

function game(p: L3Pirates, c: L3Company, side: 'ПИРАТЫ' | 'КОМПАНИЯ' = 'ПИРАТЫ', n: Record<string, number> = V4): GameState {
  const s = structuredClone(createGame(data, { seed: 1, redesign: set(p, c, n) }).state);
  s.active = side;
  s.r2!.charges = { ПИРАТЫ: 5, КОМПАНИЯ: 5 };
  s.teams.ПИРАТЫ.powder = 6;
  s.teams.КОМПАНИЯ.powder = 6;
  return s;
}

function act(s: GameState, a: Action): GameState {
  let r = applyAction(s, a, data).state;
  while (r.pending?.kind === 'reactions') r = applyAction(r, { type: 'closeWindow' }, data).state;
  return r;
}

const opposite = (s: GameState, code: string) => Object.values(s.ships).find((x) => x.side !== s.ships[code].side && x.pos === s.ships[code].pos)!;
const hullOf = (s: GameState, side: string) => Object.values(s.ships).filter((x) => x.side === side).reduce((n, x) => n + x.tracks.hull, 0);

describe('window «Легенда 4»: the variants of the team Legend', () => {
  it('«Ложный флаг» 2: a Volley at the blank does nothing, the weak flag cancels the first big Volley at its ship', () => {
    let s = game('ambush', 'flagfire');
    s = act(s, { type: 'legend3', seat: 'Ж', full: false, target: 'М' });
    expect(s.r2!.l3!.trap).toMatchObject({ flag: 'М', full: false });
    s.active = 'КОМПАНИЯ';
    s.turn = { ...s.turn, volleys: { И: 0, Г: 0, Ж: 0, М: 0 } };
    const shooter = Object.values(s.ships).find((x) => x.side === 'КОМПАНИЯ' && x.tracks.guns >= 3)!.code;
    const before = s.ships.М.tracks.hull;
    const r = act(s, { type: 'volley', ship: shooter, target: 'М' });
    expect(r.ships.М.tracks.hull).toBe(before);
    expect(r.r2!.l3!.trap).toBeUndefined();
  });

  it('«Деловое предложение»: the Pirates take the bribe or get the refusal shot; nothing else changes', () => {
    let s = game('ambush', 'deal', 'КОМПАНИЯ');
    const c = Object.values(s.ships).find((x) => x.side === 'КОМПАНИЯ' && x.tracks.guns > 0)!;
    const t = opposite(s, c.code);
    const hold = s.teams.ПИРАТЫ.powder;
    const hull = t.tracks.hull;
    s = act(s, { type: 'legend3', seat: c.code, full: true, target: t.code, n: 2 });
    const took = s.ships[t.code].parley;
    if (took) expect(s.teams.ПИРАТЫ.powder).toBe(hold + 2);
    else expect(s.ships[t.code].tracks.hull).toBe(hull - (c.tracks.guns + 1));
    expect(() => applyAction(game('ambush', 'deal', 'КОМПАНИЯ'), { type: 'legend3', seat: c.code, full: false, target: t.code, n: 3 }, data)).toThrow(/взятку/);
  });

  it('«Удар из глубины»: the ship goes under water instead of its Volley, the ally may not dive too', () => {
    let s = game('ambush', 'depth', 'КОМПАНИЯ');
    s = act(s, { type: 'legend3', seat: 'И', full: true });
    expect(s.ships.И.submerged).toBe(true);
    expect(s.r2!.l3!.depth).toMatchObject({ ship: 'И', n: 2 });
    expect(() => applyAction(s, { type: 'dive', ship: 'Г' } as Action, data)).toThrow();
  });

  it('«На абордаж» 2: only the boarding ship gives up its Volley; Hull lost at most the cap', () => {
    let s = game('boarding', 'flagfire');
    const x = 'М';
    const t = opposite(s, x);
    const cards = [...s.ships.М.hand.slice(0, 2), ...s.ships.Ж.hand.slice(0, 2)];
    const hull = t.tracks.hull;
    s = act(s, { type: 'legend3', seat: x, full: false, target: t.code, cards });
    expect(s.turn.volleys.М).toBeGreaterThan(0);
    expect(s.turn.volleys.Ж ?? 0).toBe(0);
    expect(hull - s.ships[t.code].tracks.hull).toBeLessThanOrEqual(4);
  });

  it('«Выкуп по Кодексу»: paid — no Pirate Volleys at the ship; fight — no Reactions', () => {
    let s = game('ransom', 'flagfire', 'ПИРАТЫ', { ...V4, flagWeak: 0 });
    const t = opposite(s, 'М');
    s = act(s, { type: 'legend3', seat: 'Ж', full: false, target: t.code });
    const r = s.turn.l3!.ransom!;
    if (r.paid) expect(() => applyAction(s, { type: 'volley', ship: 'М', target: t.code }, data)).toThrow(/Выкуп/);
    else expect(l3VolleyMod(s, s.ships.М, s.ships[t.code]).noReact).toBe(true);
  });

  it('«Удар из глубины», final: the Powder is paid at the dive; the ship surfaces at a declared Volley and a sunk shooter does not fire', () => {
    const n = { ...V4, depthPayNow: 1, depthBefore: 1, depthWeak: 1, depthFull: 3 };
    let s = game('ambush', 'depth', 'КОМПАНИЯ', n);
    s = act(s, { type: 'legend3', seat: 'И', full: true });
    expect(s.teams.КОМПАНИЯ.powder).toBe(5);
    s = structuredClone(s);
    s.active = 'ПИРАТЫ';
    s.turn.volleys = {};
    s.ships.М.tracks.hull = 4;
    const before = s.ships.Г.tracks.hull;
    s = act(s, { type: 'volley', ship: 'М', target: 'Г' });
    expect(s.ships.И.submerged).toBe(false);
    expect(s.ships.М.sunk).toBe(true);
    expect(s.ships.Г.tracks.hull).toBe(before);
    expect(s.teams.КОМПАНИЯ.powder).toBe(5);
  });

  it('«На абордаж», final: the cards of the fists are drawn back one turn later', () => {
    let s = game('boarding', 'flagfire', 'ПИРАТЫ', { ...V4, boardFixed: 1, boardCap: 3, boardCapFull: 4, boardFull: 2, boardDrawCost: 1 });
    const t = opposite(s, 'М');
    const cards = [...s.ships.М.hand.slice(0, 2), ...s.ships.Ж.hand.slice(0, 1)];
    s = act(s, { type: 'legend3', seat: 'М', full: true, target: t.code, cards });
    expect(s.r2!.l3!.drawLess).toMatchObject({ М: 2, Ж: 1 });
  });

  it('bots play the new pairs to the end, and the Legends do something', () => {
    const pairs: [L3Pirates, L3Company][] = [['boarding', 'deal'], ['ambush', 'depth'], ['hook', 'smoke'], ['ransom', 'flagfire']];
    for (const [p, c] of pairs) {
      const by: Record<string, number> = {};
      for (const seed of labSeeds(1, 20)) {
        const g = playGame(data, seed, 'standard', undefined, { redesign: set(p, c), off: new Set(['trick:regroup']) });
        expect(g.winner).not.toBeNull();
        for (const [side, st] of Object.entries(g.stats)) by[side] = (by[side] ?? 0) + (st.counts['team:legend2'] ?? 0);
      }
      expect(by.ПИРАТЫ, `${p}`).toBeGreaterThan(0);
      expect(by.КОМПАНИЯ, `${c}`).toBeGreaterThan(0);
    }
    expect(hullOf(game('hook', 'smoke'), 'ПИРАТЫ')).toBeGreaterThan(0);
  });
});
