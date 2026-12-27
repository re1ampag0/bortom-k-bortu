// Window «Боты и баланс»: the strong bot's entry point for the site (src/engine/ai/strongMove.ts).
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { strongMove } from '../src/engine/ai/strongMove';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import type { GameState } from '../src/engine/state';

const data = loadGameData(raw);

describe('strongMove: one call — one action', () => {
  it('plays a whole game for both sides with legal actions only (the main game)', () => {
    let s: GameState = createGame(data, { seed: 11 }).state;
    let steps = 0;
    while (!s.winner && steps < 1500) {
      const a = strongMove(s, data, { budget: 4, msPerMove: 10_000, seed: steps });
      expect(a).not.toBeNull();
      s = applyAction(s, a!, data).state;
      steps++;
    }
    expect(s.winner).toBeTruthy();
    expect(strongMove(s, data)).toBeNull();
  }, 60_000);

  it('with no time left still answers at once with a legal action', () => {
    const s = createGame(data, { seed: 12 }).state;
    const t = Date.now();
    const a = strongMove(s, data, { msPerMove: 0 });
    expect(Date.now() - t).toBeLessThan(1500);
    expect(() => applyAction(structuredClone(s), a!, data)).not.toThrow();
  });
});
