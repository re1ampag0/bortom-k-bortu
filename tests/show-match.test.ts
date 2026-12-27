// «Фичи онлайн 2», item 5: «Матч ботов» for a show (src/engine/showMatch.ts).
import { describe, expect, it } from 'vitest';
import { momentsPlayed, SHOW_SEEDS, showSeedOf, showSetup } from '../src/engine/showMatch';
import { teamReport } from '../src/engine/teamPlay';
import { LocalGame } from '../src/net/local';
import { data } from './helpers';

describe('show match', () => {
  it('the address: «?show» — seed 29, «?show=224» — that one, a broken one — not a show', () => {
    expect(showSeedOf('?show')).toBe(29);
    expect(showSeedOf('?show=224&speed=fast')).toBe(224);
    expect(showSeedOf('?show=abc')).toBeNull();
    expect(showSeedOf('?seed=29')).toBeNull();
    expect(SHOW_SEEDS).toEqual([29, 224, 271]);
  });

  it('each seed of the show plays to a victory with moments enough for the captions, shown as they are played', () => {
    for (const seed of SHOW_SEEDS) {
      const setup = showSetup(seed);
      expect(setup.players).toEqual({ ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' });
      const g = new LocalGame(data, setup);
      for (let i = 0; i < 10_000 && !g.state.winner; i++) if (!g.botStep()) break;
      expect(g.state.winner).not.toBeNull();
      const report = teamReport(data, setup, g.actions);
      expect(report.moments.length).toBeGreaterThanOrEqual(8);
      expect(new Set(report.moments.map((m) => m.kind)).size).toBeGreaterThanOrEqual(4);
      expect(momentsPlayed(report, 0)).toEqual([]);
      expect(momentsPlayed(report, g.actions.length)).toEqual(report.moments);
      const half = momentsPlayed(report, Math.floor(g.actions.length / 2));
      expect(half.every((m) => m.action < g.actions.length / 2)).toBe(true);
    }
  });
});
