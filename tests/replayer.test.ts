// «Повтор партии» (src/engine/replayer.ts): the frames are the states of the record replayed, their lines together are
// the log of the game, the moves go by steps, by turns and to the moments.
import { describe, expect, it } from 'vitest';
import { replay, type MatchSetup } from '../src/engine/match';
import { frameOfAction, frameTitle, moveTo, replayFrames } from '../src/engine/replayer';
import { teamReport } from '../src/engine/teamPlay';
import { LocalGame } from '../src/net/local';
import { data } from './helpers';

/** A finished game of four bots, played by the LocalGame of the site. */
function botGame(seed: number) {
  const setup: MatchSetup = { game: { seed, variant: 'standard' }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true };
  const g = new LocalGame(data, setup);
  for (let i = 0; i < 5000 && !g.state.winner; i++) if (!g.botStep()) break;
  return g;
}

describe('replay frames', () => {
  const games = [11, 12, 13].map(botGame);

  it('the frames are the states of the record; their lines together are the log of the game', () => {
    for (const g of games) {
      expect(g.state.winner).toBeTruthy();
      const frames = replayFrames(data, g.setup, g.actions);
      expect(frames).toHaveLength(g.actions.length + 1);
      const states = [] as unknown[];
      replay(data, g.setup, g.actions, (step) => states.push(step.after));
      expect(frames.map((f) => f.state)).toEqual(states);
      expect(frames.flatMap((f) => f.lines)).toEqual(g.log);
      expect(frames.at(-1)!.state.winner).toBe(g.state.winner);
    }
  });

  it('moves: by steps and turns, never out of the game', () => {
    const frames = replayFrames(data, games[0].setup, games[0].actions);
    const last = frames.length - 1;
    expect(moveTo(frames, 0, 'prev')).toBe(0);
    expect(moveTo(frames, last, 'next')).toBe(last);
    expect(moveTo(frames, 5, 'first')).toBe(0);
    expect(moveTo(frames, 5, 'last')).toBe(last);
    // Turn by turn to the end: each stop is a start of a turn; and back again.
    const starts = frames.filter((f) => f.turnStart).map((f) => f.n);
    const forward: number[] = [0];
    for (let at = 0; at < last; ) {
      at = moveTo(frames, at, 'nextTurn');
      forward.push(at);
    }
    expect(forward.slice(0, -1)).toEqual(starts);
    expect(forward.at(-1)).toBe(last);
    const inside = starts[3] + 1;
    expect(moveTo(frames, inside, 'prevTurn')).toBe(starts[3]);
    expect(moveTo(frames, starts[3], 'prevTurn')).toBe(starts[2]);
    expect(moveTo(frames, 0, 'prevTurn')).toBe(0);
    expect(frameTitle(frames, starts[1])).toMatch(/^Раунд \d+ · ход (Пиратов|Компании) · шаг \d+ из \d+$/);
  });

  it('a key moment opens at the frame of its action, with its line in the log of that step', () => {
    const g = games[1];
    const frames = replayFrames(data, g.setup, g.actions);
    const sunk = teamReport(data, g.setup, g.actions).moments.filter((m) => m.kind === 'sunk');
    expect(sunk.length).toBeGreaterThan(0);
    for (const m of sunk) {
      const f = frames[frameOfAction(m.action)];
      expect(Object.values(f.state.ships).some((x) => x.sunk && !frames[f.n - 1].state.ships[x.code].sunk)).toBe(true);
    }
  });
});
