// Bugs found by the bug hunt of December 2026 (docs/review/bugs-2026-12.md). Each test failed before its fix.
import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/engine/engine';
import { RuleError } from '../src/engine/state';
import { fuzzGame } from '../scripts/fuzz';
import { act, cardIn, data, declineAll, give, newGame, passTo, turnOf } from './helpers';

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

describe('«Погружение» after a Volley given by a card (bug hunt №6)', () => {
  it('the Dutchman that fired the Volley of «Всплытие» does not go under water this turn (14.8: «ещё не давал Залп»)', () => {
    let s = turnOf('КОМПАНИЯ', { Г: ['Всплытие'] });
    s.teams['КОМПАНИЯ'].powder = 8;
    s = declineAll(act(s, { type: 'playCard', seat: 'Г', card: cardIn(s, 'Г', 'Всплытие'), target: 'М' }).state);
    expect(s.ships['М'].tracks.hull).toBeLessThan(data.ships.find((x) => x.code === 'М')!.hull);
    expect(() => applyAction(s, { type: 'dive', ship: 'Г' }, data)).toThrow('уже дал Залп');
  });

  it('without a Volley the dive is allowed', () => {
    const s = turnOf('КОМПАНИЯ', {});
    expect(act(s, { type: 'dive', ship: 'Г' }).state.ships['Г'].submerged).toBe(true);
  });
});

describe('random legal play (scripts/fuzz.ts, bug hunt step 2)', () => {
  it('60 random games keep the invariants', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const r = fuzzGame(seed * 7919, (['standard', 'quick', 'first'] as const)[seed % 3]);
      expect(r.failure, `seed ${seed * 7919}, действие ${r.at}`).toBeNull();
    }
  }, 60_000);

  // Known, not fixed (minor, docs/review/bugs-2026-12.md №15): «Быстрый бой», «Армада» sinks «Месть» and takes the
  // Pearl to Hull 0 in one effect — the game is over, the Pearl stays afloat with Hull 0. When fixed, drop `.fails`.
  it.fails('seed 1119957755 («Быстрый бой»), action 107: the game ends with the Pearl afloat at Hull 0', () => {
    const r = fuzzGame(1119957755, 'quick');
    expect(r.failure).toBeNull();
  });
});
