// Stream «Боты», 29.12 (docs/progress/boty-29-12.md): how the strong bot imagines the turns ahead, and its time limits.
import { afterEach, describe, expect, it, vi } from 'vitest';
import raw from '../data/game-data.json';
import { baseAgent, playAgents, turnCandidates } from '../src/engine/ai/ahead';
import { BASE_TUNE, type BotOff } from '../src/engine/ai/bot';
import { quickMove, strongMove } from '../src/engine/ai/strongMove';
import { STRONG_TUNE } from '../src/engine/ai/strongTune';
import { cloneState } from '../src/engine/clone';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { cardByCode, type GameState } from '../src/engine/state';
import type { Side } from '../src/engine/types';
import { STRONG_ANSWER_MS, STRONG_BUDGET, STRONG_CANDIDATES, STRONG_TURN_MS, strongStep } from '../src/net/strongBot';

const data = loadGameData(raw);
const cardOf = (name: string): string => createGame(data, { seed: 1 }).state.ships.М.deck.concat(createGame(data, { seed: 1 }).state.ships.М.hand).find((c) => cardByCode(data, c).name === name)!;
const none: BotOff = new Set();
const tuned = (side: Side): BotOff => Object.assign(new Set<string>(), { tune: STRONG_TUNE[side] });

/** The Pirates' wins of quick games, in percent. */
function pirates(p: BotOff, c: BotOff, games: number): number {
  let won = 0;
  for (let i = 0; i < games; i++) {
    const r = playAgents(data, createGame(data, { seed: 5000 + i }).state, { ПИРАТЫ: baseAgent(p, i + 1), КОМПАНИЯ: baseAgent(c, i + 900) });
    if (r.winner === 'ПИРАТЫ') won++;
  }
  return (100 * won) / games;
}

describe('the turns the strong bot imagines', () => {
  it('are played far better than by the base bot, for each side', () => {
    expect(pirates(tuned('ПИРАТЫ'), none, 400)).toBeGreaterThan(65);
    expect(pirates(none, tuned('КОМПАНИЯ'), 400)).toBeLessThan(35);
  }, 60_000);

  it('the base bot keeps its own numbers: empty numbers play the same game', () => {
    const own: BotOff = Object.assign(new Set<string>(), { tune: BASE_TUNE });
    const game = (off: BotOff) => playAgents(data, createGame(data, { seed: 77 }).state, { ПИРАТЫ: baseAgent(off, 3), КОМПАНИЯ: baseAgent(off, 4) }).state;
    expect(game(own)).toEqual(game(none));
  });

  it('a Repair may go to the other ship and to the Hull', () => {
    const s = createGame(data, { seed: 5 }).state;
    s.ships.М.hand = [cardOf('Фонтан молодости'), cardOf('Плотник')];
    s.ships.Ж.tracks.hull = 3;
    s.ships.М.tracks.hull = 5;
    s.ships.М.tracks.guns = 1;
    s.teams.ПИРАТЫ.powder = 4;
    const plays = turnCandidates(s, data, none).map((c) => c.action).filter((a) => a.type === 'playCard');
    expect(new Set(plays.filter((a) => a.card === cardOf('Фонтан молодости')).map((a) => a.ship))).toEqual(new Set(['Ж', 'М']));
    expect(plays.some((a) => a.card === cardOf('Плотник') && a.repair?.hull === 2)).toBe(true);
  });
});

describe('the time of the strong bot', () => {
  afterEach(() => vi.restoreAllMocks());

  /** A clock of a slow device: every look at it costs `ms` (the search looks before every guess). */
  function slowClock(ms: number): { now: () => number } {
    let t = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (t += ms));
    return { now: () => t };
  }

  it('one decision ends within its time, whatever a guess costs', () => {
    const s = createGame(data, { seed: 31 }).state;
    for (const ms of [2, 20, 60]) {
      const clock = slowClock(ms);
      const from = clock.now();
      const a = strongMove(s, data, { msPerMove: 700, budget: STRONG_BUDGET, maxCandidates: STRONG_CANDIDATES });
      expect(clock.now() - from).toBeLessThanOrEqual(700 + 4 * ms);
      expect(() => applyAction(s, a!, data)).not.toThrow();
      vi.restoreAllMocks();
    }
  }, 60_000);

  it('a whole turn stays under 3 seconds on a device where a guess costs 40 ms', () => {
    let s: GameState = createGame(data, { seed: 32 }).state;
    const clock = slowClock(40);
    for (let turn = 0; turn < 4 && !s.winner; turn++) {
      const key = `${s.round}:${s.active}`;
      let spent = 0;
      for (let i = 0; i < 200 && !s.winner && `${s.round}:${s.active}` === key; i++) {
        const answer = !!s.pending;
        const from = clock.now();
        const a = strongStep(s, data, answer ? STRONG_ANSWER_MS : STRONG_TURN_MS - spent, i)!;
        const took = clock.now() - from;
        if (answer) expect(took).toBeLessThanOrEqual(1200);
        else spent += took;
        s = applyAction(s, a, data).state;
      }
      expect(`${s.round}:${s.active}` === key && !s.winner).toBe(false);
      expect(spent).toBeLessThan(3000);
    }
  }, 60_000);

  it('the quick step does not look at the hidden cards', () => {
    const s = createGame(data, { seed: 33 }).state;
    const t = cloneState(s);
    for (const x of ['И', 'Г']) [t.ships[x].hand[0], t.ships[x].deck[0]] = [t.ships[x].deck[0], t.ships[x].hand[0]];
    t.rng = (t.rng * 31 + 7) >>> 0;
    expect(quickMove(t, data, { seed: 4 })).toEqual(quickMove(s, data, { seed: 4 }));
  });

  it('the copy of the state is deep and equal', () => {
    const s = createGame(data, { seed: 34 }).state;
    const t = cloneState(s);
    expect(t).toEqual(s);
    t.ships.Ж.hand.pop();
    t.ships.Ж.tracks.hull = 1;
    expect(s).toEqual(createGame(data, { seed: 34 }).state);
  });
});
