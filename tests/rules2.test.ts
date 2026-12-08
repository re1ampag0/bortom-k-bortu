// «Правила 2.0» (docs/rules-2/): the team rules work only behind GameOptions.redesign, and bots play them to the end.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';
import { RuleError, type Redesign } from '../src/engine/state';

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
