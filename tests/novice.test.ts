// Window «Боты и баланс»: the site's «Новичок» (src/engine/ai/novice.ts) — the site's bot that slips.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { botAnswer, botTurn, newBotMemory, type BotFeedback } from '../src/engine/ai/bot';
import { noviceSlip } from '../src/engine/ai/novice';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { RuleError, type Action, type GameState } from '../src/engine/state';

const data = loadGameData(raw);

/** A whole game the way src/net/local.ts botStep drives the site's bot, each action passed through `pass`. */
function play(seed: number, pass: (s: GameState, a: Action, step: number) => Action): { s: GameState; slips: number } {
  let s: GameState = createGame(data, { seed }).state;
  const mem = newBotMemory(seed);
  let gen: Generator<Action, void, BotFeedback> | null = null;
  let genTurn = '';
  let error: string | undefined;
  let slips = 0;
  for (let step = 0; step < 5000 && !s.winner; step++) {
    let base: Action;
    if (s.pending) base = botAnswer(s, data, mem);
    else {
      const key = `${s.round}:${s.active}`;
      let next: IteratorResult<Action, void>;
      if (!gen || genTurn !== key) {
        gen = botTurn(s, data, mem.rng);
        genTurn = key;
        next = gen.next();
      } else next = gen.next({ state: s, error });
      error = undefined;
      base = next.done ? { type: 'endTurn', side: s.active } : next.value;
      if (next.done) gen = null;
    }
    const a = pass(s, base, step);
    if (JSON.stringify(a) !== JSON.stringify(base)) slips++;
    try {
      s = applyAction(s, a, data).state;
    } catch (e) {
      // The site's bot may try a move the rules refuse (local.ts skips it); a slip never is one.
      expect(e).toBeInstanceOf(RuleError);
      expect(a).toEqual(base);
      error = (e as Error).message;
    }
  }
  return { s, slips };
}

describe('noviceSlip: the site\'s bot that slips', () => {
  it('with no slip it is the site\'s bot: the same game action for action', () => {
    const ref = play(31, (_s, a) => a);
    const nov = play(31, (s, a, i) => noviceSlip(s, data, a, { slip: 0, seed: i }));
    expect(nov.slips).toBe(0);
    expect(nov.s.winner).toBe(ref.s.winner);
    expect(nov.s.round).toBe(ref.s.round);
  }, 60_000);

  it('slips play whole games with moves the rules allow, even when every decision slips', () => {
    for (const slip of [0.3, 1]) {
      const { s, slips } = play(32, (st, a, i) => noviceSlip(st, data, a, { slip, seed: i }));
      expect(s.winner).toBeTruthy();
      expect(slips).toBeGreaterThan(0);
    }
  }, 60_000);

  it('the same state, base action and seed give the same action', () => {
    const s = createGame(data, { seed: 33 }).state;
    const base: Action = { type: 'endTurn', side: s.active };
    expect(noviceSlip(s, data, base, { slip: 1, seed: 5 })).toEqual(noviceSlip(structuredClone(s), data, base, { slip: 1, seed: 5 }));
  });
});
