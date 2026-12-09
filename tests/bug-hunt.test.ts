// Bugs found by the bug hunt of December 2026 (docs/review/bugs-2026-12.md). Each test failed before its fix.
import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/engine/engine';
import { RuleError } from '../src/engine/state';
import { act, data, give, newGame, passTo } from './helpers';

describe('a ship code that is not a ship (bug hunt №3)', () => {
  it('«__proto__» as a target is refused and pollutes nothing', () => {
    let s = passTo(newGame(), 'ПИРАТЫ');
    s.teams['ПИРАТЫ'].powder = 8;
    const parley = give(s, 'Ж', 'Право на переговоры');
    const barrels = give(s, 'Ж', 'Бочки с порохом');
    for (const action of [
      { type: 'playCard', seat: 'Ж', card: parley, target: '__proto__' },
      { type: 'playCard', seat: 'Ж', card: barrels, target: '__proto__' },
      { type: 'volley', ship: 'Ж', target: '__proto__' },
      { type: 'playCard', seat: '__proto__', card: barrels },
      { type: 'dive', ship: 'constructor' },
    ] as const) {
      expect(() => applyAction(s, action, data)).toThrow(RuleError);
    }
    expect(({} as Record<string, unknown>).parley).toBeUndefined();
    // The game goes on.
    s = act(s, { type: 'endTurn', side: 'ПИРАТЫ' }).state;
    expect(s.active).toBe('КОМПАНИЯ');
  });
});
