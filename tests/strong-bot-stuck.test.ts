// The strong bot's worker does not answer (src/net/strongBot.ts): the game goes on, it does not stay on «Бот думает…».
// Found by the check of the games of 29.12.2026 (docs/progress/proverka-29-12.md).
import { afterEach, describe, expect, it, vi } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { LocalGame } from '../src/net/local';

const { broken } = vi.hoisted(() => ({ broken: { on: false } }));
vi.mock('../src/engine/ai/strongMove', async (original) => {
  const real = await original<typeof import('../src/engine/ai/strongMove')>();
  return {
    ...real,
    strongMove: (...args: Parameters<typeof real.strongMove>) => {
      if (broken.on) throw new Error('the search broke');
      return real.strongMove(...args);
    },
  };
});

const data = loadGameData(raw);
const tick = () => new Promise((r) => setTimeout(r, 0));
const strongGame = () =>
  new LocalGame(data, { game: { seed: 22 }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true, bots: 'strong' });

afterEach(() => {
  broken.on = false;
  vi.unstubAllGlobals();
});

describe('the strong bot always answers', () => {
  it('the worker did not load: the move is made without it, the next ones too', async () => {
    let asked = 0;
    class DeadWorker {
      onmessage = null;
      onmessageerror = null;
      onerror: (() => void) | null = null;
      postMessage(m: { type: string }): void {
        if (m.type !== 'move') return;
        asked++;
        setTimeout(() => this.onerror?.(), 0);
      }
      terminate(): void {}
    }
    vi.stubGlobal('Worker', DeadWorker);
    const g = strongGame();
    g.botStep();
    expect(g.thinking).toBe(true);
    await tick();
    await tick();
    expect(g.actions.length).toBe(1);
    expect(g.thinking).toBe(false);
    g.botStep();
    await tick();
    expect(g.actions.length).toBe(2);
    expect(asked).toBe(1);
    g.dispose();
  }, 30_000);

  it('an error in the search: the base bot’s move instead', async () => {
    broken.on = true;
    const g = strongGame();
    for (let i = 1; i <= 5; i++) {
      g.botStep();
      await tick();
      expect(g.actions.length).toBe(i);
    }
    g.dispose();
  }, 30_000);
});
