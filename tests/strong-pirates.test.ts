// Stream «Боты», 29.12 (docs/progress/boty-29-12.md): how the strong bot imagines the turns ahead, and its time limits.
import { afterEach, describe, expect, it, vi } from 'vitest';
import raw from '../data/game-data.json';
import { AHEAD_DEFAULT, baseAgent, choose, determinizeFor, pendingSide, playAgents, turnCandidates } from '../src/engine/ai/ahead';
import { BASE_TUNE, type BotOff } from '../src/engine/ai/bot';
import { captainLikes, captainsOn } from '../src/engine/ai/captains';
import { quickMove, strongMove } from '../src/engine/ai/strongMove';
import { STRONG_TUNE } from '../src/engine/ai/strongTune';
import { cloneState } from '../src/engine/clone';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { createRng } from '../src/engine/rng';
import { cardByCode, type GameState } from '../src/engine/state';
import type { Side } from '../src/engine/types';
import { LocalGame } from '../src/net/local';
import { STRONG_ANSWER_MS, STRONG_BUDGET, STRONG_CANDIDATES, STRONG_TURN_MS, strongStep } from '../src/net/strongBot';

/** How many times a state was copied: once for every action applied. */
const work = vi.hoisted(() => ({ copies: 0 }));
vi.mock('../src/engine/clone', async (load) => {
  const real = await load<typeof import('../src/engine/clone')>();
  return { cloneState: <T,>(x: T): T => (work.copies++, real.cloneState(x)) };
});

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
    const plays = turnCandidates(s, data, none, true).map((c) => c.action).filter((a) => a.type === 'playCard');
    expect(new Set(plays.filter((a) => a.card === cardOf('Фонтан молодости')).map((a) => a.ship))).toEqual(new Set(['Ж', 'М']));
    expect(plays.some((a) => a.card === cardOf('Плотник') && a.repair?.hull === 2)).toBe(true);
  });
});

describe('the time of the strong bot', () => {
  afterEach(() => vi.restoreAllMocks());

  /** A clock of a slow device: time goes by with the work done — `ms` for every action the engine applies. */
  function slowClock(ms: number): { now: () => number } {
    const now = () => 1_000_000 + Math.round(work.copies * ms);
    vi.spyOn(Date, 'now').mockImplementation(now);
    return { now };
  }

  it('one decision ends within its time, whatever an action costs', () => {
    const s = createGame(data, { seed: 31 }).state;
    for (const ms of [0.1, 0.5, 2]) {
      const clock = slowClock(ms);
      const from = clock.now();
      const a = strongMove(s, data, { msPerMove: 700, budget: STRONG_BUDGET, maxCandidates: STRONG_CANDIDATES });
      // The preparation or the last guess may run over: about a hundred actions.
      expect(clock.now() - from).toBeLessThanOrEqual(700 + 150 * ms);
      expect(() => applyAction(s, a!, data)).not.toThrow();
      vi.restoreAllMocks();
    }
  }, 60_000);

  it('a whole turn stays under 3 seconds on a device where an action costs 0.5 ms', () => {
    let s: GameState = createGame(data, { seed: 32 }).state;
    const clock = slowClock(0.5);
    for (let turn = 0; turn < 4 && !s.winner; turn++) {
      const key = `${s.round}:${s.active}`;
      let spent = 0;
      for (let i = 0; i < 200 && !s.winner && `${s.round}:${s.active}` === key; i++) {
        const answer = !!s.pending && pendingSide(s) !== s.active;
        const from = clock.now();
        const a = strongStep(s, data, answer ? STRONG_ANSWER_MS : STRONG_TURN_MS - spent, i)!;
        const took = clock.now() - from;
        if (answer) expect(took).toBeLessThanOrEqual(STRONG_ANSWER_MS + 100);
        else spent += took;
        s = applyAction(s, a, data).state;
      }
      expect(`${s.round}:${s.active}` === key && !s.winner).toBe(false);
      expect(spent).toBeLessThan(3000);
    }
  }, 60_000);

  /** Plays a match on the page's side with a strong bot that says every thought took 400 ms; returns the time it was given. */
  async function given(players: Record<Side, 'human' | 'bot'>): Promise<{ key: string; answer: boolean; left: number }[]> {
    const g = new LocalGame(data, { game: { seed: 22 }, players, openHands: true, bots: 'strong' });
    const out: { key: string; answer: boolean; left: number }[] = [];
    (g as unknown as { strong: object }).strong = {
      ask: (s: GameState, left: number, seed: number) => {
        out.push({ key: `${s.round}:${s.active}`, answer: !!s.pending && pendingSide(s) !== s.active, left });
        return Promise.resolve({ action: quickMove(s, data, { seed }), ms: 400 });
      },
      close: () => undefined,
    };
    for (let i = 0; i < 300 && !g.state.winner && g.state.round < 4; i++) {
      if (g.botToMove()) {
        g.botStep();
        await new Promise((r) => setTimeout(r, 0));
      } else expect(g.act(quickMove(g.state, data, { seed: i }))).toBeNull();
    }
    g.dispose();
    return out;
  }

  it('in a match of bots the answers of the other team are a part of the turn’s time', async () => {
    const asks = await given({ ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' });
    expect(asks.some((x) => x.answer)).toBe(true);
    let turn = '';
    let left = 0;
    for (const x of asks) {
      if (x.key !== turn) left = STRONG_TURN_MS;
      turn = x.key;
      expect(x.left).toBe(x.answer ? Math.min(STRONG_ANSWER_MS, left) : left);
      left -= 400;
    }
  });

  it('in a person’s turn every answer of the bot has its own time', async () => {
    const answers = (await given({ ПИРАТЫ: 'human', КОМПАНИЯ: 'bot' })).filter((x) => x.answer);
    expect(answers.length).toBeGreaterThan(1);
    for (const x of answers) expect(x.left).toBe(STRONG_ANSWER_MS);
  });

  it('the quick step never depends on the hidden cards: whole games, the turns and the answers', () => {
    const rng = createRng(8);
    let answers = 0;
    for (const seed of [33, 34, 35, 36]) {
      let s = createGame(data, { seed }).state;
      for (let i = 0; i < 400 && !s.winner; i++) {
        const side = s.pending ? pendingSide(s) : s.active;
        if (s.pending) answers++;
        const a = quickMove(s, data, { seed: i });
        // The same table, everything the side does not see dealt anew.
        expect(quickMove(determinizeFor(s, side, rng, data), data, { seed: i })).toEqual(a);
        s = applyAction(s, a, data).state;
      }
      expect(s.winner).toBeTruthy();
    }
    expect(answers).toBeGreaterThan(10);
  }, 60_000);

  it('the copy of the state is deep and equal', () => {
    const s = createGame(data, { seed: 34 }).state;
    const t = cloneState(s);
    expect(t).toEqual(s);
    t.ships.Ж.hand.pop();
    t.ships.Ж.tracks.hull = 1;
    expect(s).toEqual(createGame(data, { seed: 34 }).state);
  });
});

describe('«Характеры капитанов» of the strong bot', () => {
  const s = createGame(data, { seed: 21 }).state;
  const cands = turnCandidates(s, data, none, true);
  const likes = cands.map((c) => captainLikes(s, data, c.action));
  const pick = (taste: number) => choose(s, data, s.active, cands, { ...AHEAD_DEFAULT, off: { ПИРАТЫ: none, КОМПАНИЯ: none }, budget: 40, maxCandidates: 50, taste }, createRng(5));

  it('the manner decides the move only through the weight given to it', () => {
    expect(new Set(likes).size).toBeGreaterThan(1);
    // A weight above any chance of winning: always the most liked action. No weight — the choice of before.
    expect(likes[pick(10)]).toBe(Math.max(...likes));
    expect(pick(0)).toBe(choose(s, data, s.active, cands, { ...AHEAD_DEFAULT, off: { ПИРАТЫ: none, КОМПАНИЯ: none }, budget: 40, maxCandidates: 50 }, createRng(5)));
  });

  it('in the guesses everyone plays plainly', () => {
    const on: GameState = { ...s, proby: ['kapitany'] };
    expect(captainsOn(on, none)).toBe(true);
    expect(captainsOn(on, new Set(['plain']))).toBe(false);
    expect(captainsOn(s, none)).toBe(false);
  });
});
