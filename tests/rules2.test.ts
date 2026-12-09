// «Правила 2.0» (docs/rules-2/): the team rules work only behind GameOptions.redesign, and bots play them to the end.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';
import { SET_0912, charges, noteHullLost } from '../src/engine/rules2';
import { RuleError, shipData, type GameState, type Redesign } from '../src/engine/state';

const data = loadGameData(raw);
const BASE: Redesign = { sword2: true, pearlCover: 2, cover: { cost: 1, reduce: 1, pearlFree: false }, allyCards: true, armadaRound: 3 };
const FLAG: Redesign = { ...BASE, flag: { jointExtra: 1, pearlTwice: true } };
const SHOULDER: Redesign = { ...BASE, cover: { cost: 0, reduce: 0, pearlFree: false }, pearlCover: 1, coverBySails: true, spot: true };
const GLORY: Redesign = { ...BASE, glory: { need: 3, max: 5, ult: { ПИРАТЫ: 'blackFlag', КОМПАНИЯ: 'closeRanks' } } };

function counts(redesign: Redesign, games: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const seed of labSeeds(1, games)) {
    const g = playGame(data, seed, 'standard', undefined, { redesign });
    expect(g.winner).not.toBeNull();
    for (const st of Object.values(g.stats)) for (const [k, n] of Object.entries(st.counts)) out[k] = (out[k] ?? 0) + n;
  }
  return out;
}

describe('rules 2.0', () => {
  it('the main game has no flag and no Glory', () => {
    const { state } = createGame(data, { seed: 1 });
    expect(state.teams.ПИРАТЫ.flag).toBeUndefined();
    expect(state.teams.ПИРАТЫ.glory).toBeUndefined();
  });

  it('the flag is raised when the turn starts and is spent once', () => {
    const { state } = createGame(data, { seed: 1, redesign: FLAG });
    expect(state.teams.ПИРАТЫ.flag).toBe(true);
    const after = applyAction(state, { type: 'signal', side: 'ПИРАТЫ' }, data).state;
    expect(after.teams.ПИРАТЫ.flag).toBe(false);
    expect(after.turn.signal).toBe(true);
    expect(() => applyAction(after, { type: 'signal', side: 'ПИРАТЫ' }, data)).toThrow(RuleError);
  });

  it('the signal is refused in the main game', () => {
    const { state } = createGame(data, { seed: 1 });
    expect(() => applyAction(state, { type: 'signal', side: 'ПИРАТЫ' }, data)).toThrow(RuleError);
  });

  it('bots play each variant to the end and use its team moves', () => {
    expect(counts(FLAG, 30)['team:signal']).toBeGreaterThan(0);
    const s = counts(SHOULDER, 30);
    expect(s['team:spot']).toBeGreaterThan(0);
    expect(s.covers).toBeGreaterThan(0);
    const g = counts(GLORY, 30);
    expect((g['team:ult'] ?? 0) + (g['team:ultStrong'] ?? 0)).toBeGreaterThan(0);
  });
});

// Runs of December 2026 (docs/rules-2/runs-2026-12.md): each rule only behind its flag, and bots play it to the end.
describe('runs of December 2026', () => {
  const ZERO: Redesign = { sideCover: { cost: 1, pearlFree: true, lone: 1 }, crewMove: true, spot2: true, swordPairs: true, armadaRound: 2 };

  it('the main game refuses the new actions', () => {
    const { state } = createGame(data, { seed: 1 });
    const [a, b] = Object.values(state.ships).filter((x) => x.side === 'ПИРАТЫ');
    expect(() => applyAction(state, { type: 'crewMove', from: a.code, to: b.code }, data)).toThrow(RuleError);
    expect(() => applyAction(state, { type: 'hold', ship: a.code }, data)).toThrow(RuleError);
    expect(() => applyAction(state, { type: 'stance', side: 'ПИРАТЫ', stance: 'attack' }, data)).toThrow(RuleError);
    expect(state.r2).toBeUndefined();
  });

  it('A: no Regroup after the first Volley of the team', () => {
    const { state } = createGame(data, { seed: 1, redesign: { regroupBeforeVolley: true } });
    const [a] = Object.values(state.ships).filter((x) => x.side === 'ПИРАТЫ');
    const enemy = Object.values(state.ships).find((x) => x.side === 'КОМПАНИЯ' && x.pos === a.pos)!;
    let s = applyAction(state, { type: 'volley', ship: a.code, target: enemy.code }, data).state;
    while (s.pending?.kind === 'reactions') s = applyAction(s, { type: 'closeWindow' }, data).state;
    expect(() => applyAction(s, { type: 'regroup', side: 'ПИРАТЫ' }, data)).toThrow(/до первого Залпа/);
  });

  it('C: a sailor moves in the draw step only, once a turn', () => {
    const { state } = createGame(data, { seed: 1, redesign: ZERO });
    const [a, b] = Object.values(state.ships).filter((x) => x.side === 'ПИРАТЫ');
    const s = applyAction(state, { type: 'crewMove', from: a.code, to: b.code }, data).state;
    expect(s.ships[a.code].tracks.crew).toBe(state.ships[a.code].tracks.crew - 1);
    expect(s.ships[b.code].tracks.crew).toBe(state.ships[b.code].tracks.crew + 1);
    expect(s.turn.limit[b.code]).toBe(state.turn.limit[b.code] + 1);
    expect(() => applyAction(s, { type: 'crewMove', from: b.code, to: a.code }, data)).toThrow(RuleError);
  });

  it('bots play every run to the end and use the new moves', () => {
    const b1 = counts({ firstSink: true, hullCap: 4 }, 20);
    expect(b1['team:adrift'] ?? 0).toBe(0);
    const c = counts(ZERO, 30);
    expect(c['team:sideCover']).toBeGreaterThan(0);
    expect(c['team:crewMove']).toBeGreaterThan(0);
    expect(c['team:spot']).toBeGreaterThan(0);
    const h = counts({ ...ZERO, spot2: false, holdFire: true }, 30);
    expect(h['team:holdShot']).toBeGreaterThan(0);
    const b3 = counts({ breach: true, finalRound: true, doubleCrew: true }, 30);
    expect(b3['team:adrift']).toBeGreaterThan(0);
    const d = counts({ stances: true, sideCover: { cost: 1, pearlFree: true, lone: 1 } }, 20);
    expect((d['team:stance:attack'] ?? 0) + (d['team:stance:defence'] ?? 0)).toBeGreaterThan(0);
  });

  it('B1: the first ship sunk ends the game', () => {
    for (const seed of labSeeds(1, 20)) {
      let sunk = 0;
      const g = playGame(data, seed, 'standard', (s) => (sunk = Object.values(s.ships).filter((x) => x.sunk).length), { redesign: { firstSink: true, hullCap: 4 } });
      expect(g.winner).not.toBeNull();
      expect(sunk).toBeGreaterThanOrEqual(1);
      expect(sunk).toBeLessThanOrEqual(2);
    }
  });
});

// Runs 2 of December 2026 (docs/rules-2/runs-2026-12-2.md): «Командная Легенда», the manoeuvre, «Меч Тритона» answers.
describe('runs 2 of December 2026', () => {
  const LEGEND: Redesign = { legend2: { weak: 3, full: 5, boost: [0, 1], shield: [1, 2] } };
  const pirates = (s: GameState) => Object.values(s.ships).filter((x) => x.side === 'ПИРАТЫ');

  it('the main game refuses the team Legend and keeps no charges', () => {
    const { state } = createGame(data, { seed: 1 });
    expect(() => applyAction(state, { type: 'legend2', seat: pirates(state)[0].code, full: false }, data)).toThrow(RuleError);
    expect(state.r2).toBeUndefined();
  });

  it('charges: +1 when the team turn starts, +1 for every 3 Hull lost, never above the full version', () => {
    const { state } = createGame(data, { seed: 1, redesign: LEGEND });
    expect(charges(state, state.active)).toBe(1);
    const ship = pirates(state)[0];
    const s = structuredClone(state);
    s.r2!.charges = { ПИРАТЫ: 1 };
    noteHullLost(s, ship, 2);
    expect(charges(s, 'ПИРАТЫ')).toBe(1);
    noteHullLost(s, ship, 1);
    expect(charges(s, 'ПИРАТЫ')).toBe(2);
    noteHullLost(s, ship, 30);
    expect(charges(s, 'ПИРАТЫ')).toBe(5);
  });

  it('the Pirates play it by one ship: its Volley gets the bonus and no Reactions; the charges go to 0', () => {
    const { state } = createGame(data, { seed: 1, redesign: LEGEND });
    expect(state.active).toBe('ПИРАТЫ');
    const m = pirates(state).find((x) => x.code === 'М')!;
    expect(() => applyAction(state, { type: 'legend2', seat: m.code, full: false }, data)).toThrow(/зарядов/);
    const s0 = structuredClone(state);
    s0.r2!.charges = { ПИРАТЫ: 5 };
    const s1 = applyAction(s0, { type: 'legend2', seat: m.code, full: true }, data).state;
    expect(charges(s1, 'ПИРАТЫ')).toBe(0);
    expect(s1.turn.boost).toEqual({ ship: m.code, n: 1 });
    const enemy = Object.values(s1.ships).find((x) => x.side === 'КОМПАНИЯ' && x.pos === m.pos)!;
    const r = applyAction(s1, { type: 'volley', ship: m.code, target: enemy.code }, data);
    const v = r.events.find((e) => e.type === 'volley');
    expect(v?.type === 'volley' && v.terms.some((t) => t.what === 'Командная Легенда' && t.n === 1)).toBe(true);
    expect(r.events.some((e) => e.type === 'windowOpened')).toBe(false);
  });

  it('the manoeuvre between the Volleys: free for both or 1 Powder for both', () => {
    for (const [maneuver, paid] of [['free', 0], ['always', 1]] as const) {
      const { state } = createGame(data, { seed: 1, redesign: { maneuver } });
      const [a] = pirates(state);
      const enemy = Object.values(state.ships).find((x) => x.side === 'КОМПАНИЯ' && x.pos === a.pos)!;
      let s = applyAction(state, { type: 'volley', ship: a.code, target: enemy.code }, data).state;
      while (s.pending?.kind === 'reactions') s = applyAction(s, { type: 'closeWindow' }, data).state;
      const before = s.teams.ПИРАТЫ.powder;
      s = applyAction(s, { type: 'regroup', side: 'ПИРАТЫ' }, data).state;
      expect(before - s.teams.ПИРАТЫ.powder).toBe(paid);
    }
  });

  it('3a: after «Меч Тритона» in its turn the enemy may not change places', () => {
    const { state } = createGame(data, { seed: 1, redesign: { maneuver: 'free', swordBlock: true } });
    const s = structuredClone(state);
    s.turn.swapBlocked = true;
    expect(() => applyAction(s, { type: 'regroup', side: 'ПИРАТЫ' }, data)).toThrow(/Меч Тритона/);
  });

  it('3b: «Месть» fires at the enemy on its diagonal right after the enemy Regroup, for 1 Powder', () => {
    const { state } = createGame(data, { seed: 1, redesign: { maneuver: 'free', revengeShot: true } });
    const s = structuredClone(state);
    s.active = 'КОМПАНИЯ';
    s.teams.ПИРАТЫ.powder = 3;
    s.teams.КОМПАНИЯ.powder = 3;
    const r = applyAction(s, { type: 'regroup', side: 'КОМПАНИЯ' }, data);
    const shot = r.events.find((e) => e.type === 'revengeShot');
    expect(shot?.type === 'revengeShot' && shot.ship).toBe('М');
    const m = r.state.ships.М;
    const t = shot?.type === 'revengeShot' ? r.state.ships[shot.target] : null;
    expect(t?.pos).not.toBe(m.pos);
    expect(r.state.teams.ПИРАТЫ.powder).toBe(2);
    expect(t!.tracks.hull).toBe(shipData(data, t!.code).hull - m.tracks.guns);
  });

  it('bots play the new rules to the end and use them', () => {
    const c = counts({ ...LEGEND, maneuver: 'free', swordBlock: true }, 30);
    expect(c['team:legend2']).toBeGreaterThan(0);
  });
});

// Runs 3 (docs/rules-2/runs-2026-12-3.md): «набор 09.12» — the author's answers together, behind the flag only.
describe('runs 3: the set of 09.12', () => {
  const company = (s: GameState) => Object.values(s.ships).filter((x) => x.side === 'КОМПАНИЯ');

  /** The first Volley of the side in its turn (Reactions closed), so the next change of places is «between the Volleys». */
  function afterFirstVolley(s0: GameState, side: 'ПИРАТЫ' | 'КОМПАНИЯ'): GameState {
    let s = structuredClone(s0);
    s.active = side;
    s.teams.ПИРАТЫ.powder = 5;
    s.teams.КОМПАНИЯ.powder = 5;
    const a = Object.values(s.ships).find((x) => x.side === side)!;
    const t = Object.values(s.ships).find((x) => x.side !== side && x.pos === a.pos)!;
    s = applyAction(s, { type: 'volley', ship: a.code, target: t.code }, data).state;
    while (s.pending?.kind === 'reactions') s = applyAction(s, { type: 'closeWindow' }, data).state;
    return s;
  }

  it('is the author’s choice: Legend version 2, the manoeuvre free for both, the shot of «Месть»', () => {
    expect(SET_0912).toEqual({ legend2: { weak: 3, full: 5, boost: [0, 1], shield: [1, 2] }, maneuver: 'free', revengeShot: true });
  });

  it('the team Legend: the Company plays its shield, −1 weak and −2 full, on one ship', () => {
    const { state } = createGame(data, { seed: 1, redesign: SET_0912 });
    for (const [full, n] of [[false, 1], [true, 2]] as const) {
      const s = structuredClone(state);
      s.active = 'КОМПАНИЯ';
      s.r2!.charges = { КОМПАНИЯ: 5 };
      const g = company(s)[0];
      const r = applyAction(s, { type: 'legend2', seat: g.code, full }, data).state;
      expect(r.r2?.shield).toEqual({ side: 'КОМПАНИЯ', ship: g.code, n });
      expect(charges(r, 'КОМПАНИЯ')).toBe(0);
    }
  });

  it('the manoeuvre between the Volleys is free for both teams, once a turn', () => {
    for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as const) {
      const s = afterFirstVolley(createGame(data, { seed: 1, redesign: SET_0912 }).state, side);
      const r = applyAction(s, { type: 'regroup', side }, data).state;
      expect(r.teams[side].powder).toBe(s.teams[side].powder);
      expect(() => applyAction(r, { type: 'regroup', side }, data)).toThrow(/один раз/);
    }
  });

  it('«Месть» answers the Company’s change of places with a shot', () => {
    const s = afterFirstVolley(createGame(data, { seed: 1, redesign: SET_0912 }).state, 'КОМПАНИЯ');
    const r = applyAction(s, { type: 'regroup', side: 'КОМПАНИЯ' }, data);
    expect(r.events.some((e) => e.type === 'revengeShot' && e.ship === 'М')).toBe(true);
  });

  it('without the flag everything is as before: the Company pays 1 Powder between the Volleys, no shot, no charges', () => {
    const s = afterFirstVolley(createGame(data, { seed: 1 }).state, 'КОМПАНИЯ');
    expect(s.r2).toBeUndefined();
    const r = applyAction(s, { type: 'regroup', side: 'КОМПАНИЯ' }, data);
    expect(s.teams.КОМПАНИЯ.powder - r.state.teams.КОМПАНИЯ.powder).toBe(data.rules.regroupCost);
    expect(r.events.some((e) => e.type === 'revengeShot')).toBe(false);
    expect(() => applyAction(r.state, { type: 'legend2', seat: company(r.state)[0].code, full: false }, data)).toThrow(RuleError);
  });

  it('bots play the set to the end and use the Legend and the manoeuvre', () => {
    const out: Record<string, number> = {};
    for (const seed of labSeeds(1, 40)) {
      const g = playGame(data, seed, 'standard', undefined, { redesign: SET_0912, off: new Set(['trick:regroup']) });
      expect(g.winner).not.toBeNull();
      for (const st of Object.values(g.stats)) for (const [k, n] of Object.entries(st.counts)) out[k] = (out[k] ?? 0) + n;
    }
    expect(out['team:legend2:full']).toBeGreaterThan(0);
    expect(out['team:regroupBetween']).toBeGreaterThan(0);
  });
});
