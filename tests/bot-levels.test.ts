// Stream «Боты», docs/tasks/boty.md, items 1 and 5: the four levels on one device, the time of a move, the captains.
import { describe, expect, it } from 'vitest';
import { BOT_LEVELS, cleanBotLevel } from '../src/engine/ai/levels';
import { skilledNext } from '../src/engine/ai/skilled';
import { determinizeFor } from '../src/engine/ai/ahead';
import { createRng } from '../src/engine/rng';
import { runSims } from '../src/engine/sim/sim';
import { LocalGame } from '../src/net/local';
import type { BotLevel } from '../src/engine/ai/levels';
import { data } from './helpers';

const bots = { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' } as const;
const game = (seed: number, level?: BotLevel, proby?: string[]) =>
  new LocalGame(data, { game: { seed, ...(proby ? { proby } : {}) }, players: bots, openHands: true, ...(level ? { bots: level } : {}) });
function playOut(g: LocalGame): number {
  let worst = 0;
  for (let i = 0; i < 3000 && !g.state.winner; i++) {
    const t = performance.now();
    g.botStep();
    worst = Math.max(worst, performance.now() - t);
  }
  return worst;
}

describe('the levels of the bots', () => {
  it('are four, weakest first, each with a line; an unknown one is none', () => {
    expect(BOT_LEVELS.map((x) => x.name)).toEqual(['Новичок', 'Обычный', 'Опытный', 'Сильный']);
    for (const x of BOT_LEVELS) expect(x.line.length).toBeLessThan(80);
    expect(cleanBotLevel('strong')).toBe('strong');
    expect(cleanBotLevel('hard')).toBeNull();
  });

  it('«Новичок», «Обычный», «Опытный» play games to the end; a step takes no more than a blink', () => {
    for (const level of ['novice', 'normal', 'skilled'] as const) {
      const steps: number[] = [];
      for (let seed = 1; seed <= 4; seed++) {
        const g = game(seed, level);
        expect(g.botLevel).toBe(level);
        steps.push(playOut(g));
        expect(g.state.winner).toBeTruthy();
        expect(g.thinking).toBe(false);
      }
      // The slowest step of all four games. A generous limit for a busy CI machine; here — docs/progress/boty-27-12.md.
      expect(Math.max(...steps)).toBeLessThan(500);
    }
  });

  it('they are different players: from the same seed the games go differently', () => {
    const acts = (['novice', 'normal', 'skilled'] as const).map((level) => {
      const g = game(5, level);
      playOut(g);
      return JSON.stringify(g.actions);
    });
    expect(new Set(acts).size).toBe(3);
    const plain = game(5);
    playOut(plain);
    expect(JSON.stringify(plain.actions)).toBe(acts[1]);
  });

  it('«Опытный» does not look into hidden cards: the same move whatever the enemy holds', () => {
    const g = game(6, 'skilled');
    for (let i = 0; i < 60 && !g.state.winner; i++) {
      if (!g.state.pending) {
        const other = determinizeFor(g.state, g.state.active, createRng(i), data);
        expect(skilledNext(other, data, { seed: 3 })).toEqual(skilledNext(g.state, data, { seed: 3 }));
      }
      g.botStep();
    }
  });
});

describe('«Характеры капитанов»', () => {
  it('without the proba the bots play as before; with it — otherwise, by the same rules', () => {
    const acts = [undefined, ['kapitany']].map((proby) => {
      const g = game(7, 'normal', proby);
      playOut(g);
      expect(g.state.winner).toBeTruthy();
      return JSON.stringify(g.actions);
    });
    expect(acts[0]).not.toBe(acts[1]);
  });

  it('the captains show: more Fires and Souls over 150 games', () => {
    const count = (proby?: string[]) => {
      let fires = 0;
      let souls = 0;
      for (let seed = 1; seed <= 150; seed++) {
        const g = game(seed, 'normal', proby);
        for (let i = 0; i < 3000 && !g.state.winner; i++) {
          g.botStep();
          for (const e of g.last?.events ?? []) {
            if (e.type === 'fireAdded') fires++;
            if (e.type === 'soulsGained') souls += e.amount;
          }
        }
      }
      return { fires, souls };
    };
    const [a, b] = [count(), count(['kapitany'])];
    expect(b.fires).toBeGreaterThan(a.fires);
    expect(b.souls).toBeGreaterThan(a.souls * 1.15);
  }, 60_000);

  it('the simulator plays them too', () => {
    expect(runSims(data, { games: 4, seed: 1, proby: ['kapitany'] }).games).toBe(4);
  });
});
