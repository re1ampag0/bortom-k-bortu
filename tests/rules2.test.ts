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
