// Runs 3, item B (docs/rules-2/runs-2026-12-3.md): the strong bots of src/engine/ai/smart.ts — they guess the hidden
// cards instead of reading them, try the plans the rules allow, and play games to the end. Bot games only.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { createGame } from '../src/engine/engine';
import { createRng } from '../src/engine/rng';
import { SET_0912 } from '../src/engine/rules2';
import { BASE_WEIGHTS, determinize, evaluate, monteCarloChooser, playMatch, plans, weightedChooser } from '../src/engine/ai/smart';
import type { BotOff } from '../src/engine/ai/bot';
import type { GameState, L3Company, L3Pirates } from '../src/engine/state';

const data = loadGameData(raw);
const off: Record<'ПИРАТЫ' | 'КОМПАНИЯ', BotOff> = { ПИРАТЫ: new Set(['trick:regroup']), КОМПАНИЯ: new Set(['trick:regroup']) };

function start(p?: L3Pirates, c?: L3Company, seed = 3): GameState {
  return createGame(data, { seed, redesign: p && c ? { ...SET_0912, legend3: { p, c } } : SET_0912 }).state;
}

const sorted = (a: string[]) => [...a].sort();

describe('runs 3, item B: strong bots', () => {
  it('determinize: own cards stay, the enemy cards are reshuffled between hand, Plans and deck', () => {
    const s = start();
    let changed = false;
    for (let i = 0; i < 5; i++) {
      const g = determinize(s, 'ПИРАТЫ', createRng(i + 1));
      for (const ship of Object.values(s.ships)) {
        const x = g.ships[ship.code];
        if (ship.side === 'ПИРАТЫ') {
          expect(x.hand).toEqual(ship.hand);
          expect(x.plans).toEqual(ship.plans);
          continue;
        }
        expect(x.hand.length).toBe(ship.hand.length);
        expect(x.plans.length).toBe(ship.plans.length);
        expect(sorted([...x.hand, ...x.plans, ...x.deck])).toEqual(sorted([...ship.hand, ...ship.plans, ...ship.deck]));
        if (sorted(x.hand).join() !== sorted(ship.hand).join()) changed = true;
      }
    }
    expect(changed).toBe(true);
  });

  it('plans: the base plan first, the Legend options only with enough charges, the boarding with fists', () => {
    const s = structuredClone(start('boarding', 'flagfire'));
    s.active = 'ПИРАТЫ';
    s.r2!.charges = { ПИРАТЫ: 0 };
    const none = plans(s, data, off.ПИРАТЫ, createRng(1), 100);
    expect(none[0].label).toBe('база');
    expect(none.some((p) => p.label.startsWith('Легенда'))).toBe(false);
    s.r2!.charges = { ПИРАТЫ: 5 };
    const all = plans(s, data, off.ПИРАТЫ, createRng(1), 100).map((p) => p.label);
    expect(all.some((l) => /^Легенда полная: .* кулак 3/.test(l))).toBe(true);
    expect(all.some((l) => /^Легенда слабая: .* кулак 0/.test(l))).toBe(true);
    expect(all).toContain('перестроиться сразу');
  });

  it('evaluate: a sunk enemy ship is better than a sunk own ship', () => {
    const s = start();
    const a = structuredClone(s);
    const b = structuredClone(s);
    a.ships.И.sunk = true;
    a.ships.И.tracks.hull = 0;
    b.ships.Ж.sunk = true;
    b.ships.Ж.tracks.hull = 0;
    expect(evaluate(a, data, 'ПИРАТЫ', BASE_WEIGHTS)).toBeGreaterThan(evaluate(b, data, 'ПИРАТЫ', BASE_WEIGHTS));
  });

  it('the Monte Carlo bot and the weighted bot play games to the end, the same way on the same seed', () => {
    const mc = monteCarloChooser({ guesses: 1, limit: 4, off });
    const w = weightedChooser({ weights: BASE_WEIGHTS, guesses: 1, limit: 4, off });
    const s = start('wager', 'ranks', 5);
    const a = playMatch(data, s, { ПИРАТЫ: mc, КОМПАНИЯ: w }, off, 5);
    const b = playMatch(data, s, { ПИРАТЫ: mc, КОМПАНИЯ: w }, off, 5);
    expect(['ПИРАТЫ', 'КОМПАНИЯ', 'НИЧЬЯ']).toContain(a.winner);
    expect(a.rounds).toBeGreaterThan(0);
    expect(b).toEqual(a);
  }, 60000);
});
