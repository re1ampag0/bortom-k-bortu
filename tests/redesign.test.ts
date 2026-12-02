// The redesign proposal (docs/ideas/redesign.md): its rules work only behind GameOptions.redesign.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { createGame } from '../src/engine/engine';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';
import type { Redesign } from '../src/engine/state';

const data = loadGameData(raw);
const TEAM: Redesign = { cover: { cost: 1, reduce: 2, pearlFree: true }, allyCards: true, teamLegend: { ПИРАТЫ: 'М', КОМПАНИЯ: 'И' } };

describe('redesign rules', () => {
  it('the main game has no redesign field', () => {
    expect(createGame(data, { seed: 1 }).state.redesign).toBeUndefined();
  });

  it('a team Legend is kept by one ship of each team', () => {
    const { state } = createGame(data, { seed: 1, redesign: TEAM });
    expect(Object.values(state.ships).filter((x) => x.legend).map((x) => x.code).sort()).toEqual(['И', 'М']);
  });

  it('bots play the team rules to the end: they cover, play cards for the ally and never regroup', () => {
    let covers = 0;
    let ally = 0;
    let regroups = 0;
    for (const seed of labSeeds(1, 40)) {
      const g = playGame(data, seed, 'standard', undefined, { redesign: TEAM });
      expect(g.winner).not.toBeNull();
      for (const st of Object.values(g.stats)) {
        covers += st.counts.covers ?? 0;
        ally += (st.counts.allyPlays ?? 0) + (st.counts.allyCharges ?? 0);
        regroups += st.counts.regroups ?? 0;
      }
    }
    expect(covers).toBeGreaterThan(0);
    expect(ally).toBeGreaterThan(0);
    expect(regroups).toBe(0);
  });
});
