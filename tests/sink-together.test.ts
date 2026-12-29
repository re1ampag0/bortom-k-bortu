// «Джек ускользает» in the middle of one effect that sinks ships of both teams (RULES.md 11.2, 15.2, 19.2, 20.2).
// Found by the check of the games of 29.12.2026 (docs/progress/proverka-29-12.md).
import { describe, expect, it } from 'vitest';
import { checkGameOver } from '../src/engine/damage';
import { applyAction } from '../src/engine/engine';
import { runQueue } from '../src/engine/queue';
import { createRng } from '../src/engine/rng';
import { oneEffect, type Ctx, type GameState } from '../src/engine/state';
import { act, data, newGame, nextSea, passTo } from './helpers';

/** «Гроза» at the start of round 2: `hit` ships have Sails 1 and Hull 1 (2 Sails damage sinks them), the others Sails 0. */
function thunder(hit: string[], sunk: string[], variant: GameState['variant']): GameState {
  let s = passTo(newGame({ variant }), 'КОМПАНИЯ');
  s.sea = { deck: [], discard: [], current: null };
  s = nextSea(s, 'thunder');
  s.teams['ПИРАТЫ'].powder = 3;
  for (const x of Object.values(s.ships)) {
    x.sunk = sunk.includes(x.code);
    x.tracks.sails = hit.includes(x.code) ? 1 : 0;
    if (hit.includes(x.code)) x.tracks.hull = 1;
  }
  return act(s, { type: 'endTurn', side: 'КОМПАНИЯ' }).state;
}

describe('the last ships of both teams in one effect, the Pearl may escape', () => {
  it('the Pearl does not escape: a draw, not a win of the Company (19.2)', () => {
    const asked = thunder(['Ж', 'Г'], ['М', 'И'], 'standard');
    expect(asked.pending).toEqual({ kind: 'jack', ship: 'Ж' });
    const s = act(asked, { type: 'jack', play: false }).state;
    expect([s.ships['Ж'].sunk, s.ships['Г'].sunk]).toEqual([true, true]);
    expect(s.winner).toBe('НИЧЬЯ');
  });

  it('the Pearl escapes: the Pirates win', () => {
    const s = act(thunder(['Ж', 'Г'], ['М', 'И'], 'standard'), { type: 'jack', play: true }).state;
    expect([s.ships['Ж'].sunk, s.ships['Г'].sunk]).toEqual([false, true]);
    expect(s.winner).toBe('ПИРАТЫ');
  });

  it('the Company’s last ship is hit first: the Pearl is still asked, «no» is a draw', () => {
    const start = newGame();
    start.ships['М'].sunk = true;
    start.ships['И'].sunk = true;
    start.ships['Ж'].tracks.hull = 1;
    start.ships['Г'].tracks.hull = 1;
    start.queue = oneEffect(['Г', 'Ж'].map((ship) => ({ k: 'damage', ship, track: 'hull', n: 1, src: null })));
    const ctx: Ctx = { s: start, data, rng: createRng(start.rng), events: [] };
    runQueue(ctx);
    expect(start.winner).toBeNull();
    expect(start.pending).toEqual({ kind: 'jack', ship: 'Ж' });
    expect(applyAction(structuredClone(start), { type: 'jack', play: false }, data).state.winner).toBe('НИЧЬЯ');
    const saved = applyAction(structuredClone(start), { type: 'jack', play: true }, data).state;
    expect(saved.winner).toBe('ПИРАТЫ');
    expect(saved.ships['Ж'].tracks.hull).toBe(2);
  });
});

describe('«Быстрый бой»: ships of one effect', () => {
  it('«Месть» sinks and the Pearl is at Hull 0: she sinks too, nobody is asked (11.2)', () => {
    const s = newGame({ variant: 'quick' });
    s.ships['М'].sunk = true;
    s.ships['Ж'].tracks.hull = 0;
    s.pending = { kind: 'jack', ship: 'Ж' };
    const ctx: Ctx = { s, data, rng: createRng(s.rng), events: [] };
    expect(checkGameOver(ctx)).toBe(true);
    expect(s.ships['Ж'].sunk).toBe(true);
    expect(s.pending).toBeNull();
    expect(s.winner).toBe('КОМПАНИЯ');
    expect(ctx.events.map((e) => e.type)).toEqual(['sunk', 'gameOver']);
  });

  it('the Pearl escapes in the middle: the rest of the effect still counts, both teams lost a ship — a draw (20.2)', () => {
    const start = newGame({ variant: 'quick' });
    for (const code of ['Ж', 'М', 'Г']) start.ships[code].tracks.hull = 1;
    start.queue = oneEffect(['М', 'Ж', 'Г'].map((ship) => ({ k: 'damage', ship, track: 'hull', n: 1, src: null })));
    const ctx: Ctx = { s: start, data, rng: createRng(start.rng), events: [] };
    runQueue(ctx);
    expect(start.pending).toEqual({ kind: 'jack', ship: 'Ж' });
    const s = applyAction(start, { type: 'jack', play: true }, data).state;
    expect([s.ships['М'].sunk, s.ships['Ж'].sunk, s.ships['Г'].sunk]).toEqual([true, false, true]);
    expect(s.winner).toBe('НИЧЬЯ');
  });
});
