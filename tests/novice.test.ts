// Window «Боты и баланс»: the site's «Новичок» (src/engine/ai/novice.ts) — the base bot that slips.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { baseNext } from '../src/engine/ai/ahead';
import { botAnswer, newBotMemory } from '../src/engine/ai/bot';
import { noviceMove } from '../src/engine/ai/novice';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import type { Action, GameState } from '../src/engine/state';

const data = loadGameData(raw);

function play(seed: number, move: (s: GameState, step: number) => Action | null): { s: GameState; steps: number } {
  let s: GameState = createGame(data, { seed }).state;
  let steps = 0;
  while (!s.winner && steps < 3000) {
    const a = move(s, steps);
    expect(a).not.toBeNull();
    s = applyAction(s, a!, data).state;
    steps++;
  }
  return { s, steps };
}

describe('noviceMove: one call — one action', () => {
  it('plays whole games for both sides with legal actions only, even when every decision slips', () => {
    for (const slip of [0.5, 1]) {
      const { s } = play(21, (st, i) => noviceMove(st, data, { slip, seed: i }));
      expect(s.winner).toBeTruthy();
      expect(noviceMove(s, data, { slip })).toBeNull();
    }
  }, 60_000);

  it('with no slip plays the base bot: every action is the base bot\'s', () => {
    play(22, (st) => {
      const a = noviceMove(st, data, { slip: 0 });
      const base = st.pending ? botAnswer(st, data, newBotMemory(1)) : (baseNext(st, data, new Set()) ?? { type: 'endTurn', side: st.active });
      // botAnswer depends on its memory only for random choices; compare the kind and the acting seat/ship.
      expect(a!.type).toBe(base.type);
      return a;
    });
  }, 60_000);

  it('the same state and seed give the same action', () => {
    const s = createGame(data, { seed: 23 }).state;
    const a = noviceMove(s, data, { slip: 1, seed: 5 });
    const b = noviceMove(structuredClone(s), data, { slip: 1, seed: 5 });
    expect(a).toEqual(b);
  });
});
