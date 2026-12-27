// «Сложность ботов: Сильный» on one device (src/net/strongBot.ts, src/net/local.ts): the strong bot asks its worker,
// the answer is applied when it comes, a turn has a limit of thinking time, past it the base bot plays at once.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { LocalGame } from '../src/net/local';
import { STRONG_RESERVE_MS, strongStep } from '../src/net/strongBot';

const data = loadGameData(raw);
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('strong bots on the site', () => {
  it('with no time left a step is the base bot’s, legal and at once', () => {
    const s = createGame(data, { seed: 21 }).state;
    const t = performance.now();
    const a = strongStep(s, data, STRONG_RESERVE_MS - 1, 1);
    expect(performance.now() - t).toBeLessThan(200);
    expect(() => applyAction(structuredClone(s), a!, data)).not.toThrow();
  });

  it('a game of two strong bots: each botStep asks once, the answer comes later and is applied', async () => {
    const g = new LocalGame(data, { game: { seed: 22 }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true, bots: 'strong' });
    expect(g.botLevel).toBe('strong');
    let versions = g.version;
    // the first ask: nothing applied yet, the bot is thinking
    expect(g.botStep()).toBe(true);
    expect(g.thinking).toBe(true);
    expect(g.actions.length).toBe(0);
    // asking again while it thinks changes nothing
    g.botStep();
    expect(g.actions.length).toBe(0);
    await tick();
    expect(g.thinking).toBe(false);
    expect(g.actions.length).toBe(1);
    expect(g.version).toBeGreaterThan(versions);
    // play on to the end of round 1
    for (let i = 0; i < 400 && g.state.round === 1 && !g.state.winner; i++) {
      versions = g.version;
      g.botStep();
      await tick();
      expect(g.version).toBeGreaterThan(versions);
    }
    expect(g.state.round).toBeGreaterThan(1);
    g.dispose();
  }, 120_000);

  it('the base level stays the base bot (the same game as before)', () => {
    const g = new LocalGame(data, { game: { seed: 22 }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true });
    expect(g.botLevel).toBe('normal');
    g.botStep();
    expect(g.actions.length).toBe(1);
    expect(g.thinking).toBe(false);
  });

  it('an answer for a position that is gone is dropped', async () => {
    const g = new LocalGame(data, { game: { seed: 23 }, players: { ПИРАТЫ: 'human', КОМПАНИЯ: 'bot' }, openHands: true, bots: 'strong' });
    // the Pirates (human) end their turn; the Company bot thinks; the human concedes before the answer comes
    expect(g.act({ type: 'endTurn', side: 'ПИРАТЫ' })).toBeNull();
    g.botStep();
    expect(g.thinking).toBe(true);
    expect(g.act({ type: 'concede', side: 'ПИРАТЫ' })).toBeNull();
    const n = g.actions.length;
    await tick();
    expect(g.actions.length).toBe(n);
    expect(g.state.winner).toBe('КОМПАНИЯ');
  });
});
