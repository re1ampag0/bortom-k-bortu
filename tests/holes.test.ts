// Window «Боты и баланс»: the holes' flag (src/engine/holes.ts). Bot games only; off by default.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import type { GameState, Redesign } from '../src/engine/state';

const data = loadGameData(raw);

function twoSales(redesign?: Redesign): string | null {
  const s: GameState = createGame(data, { seed: 4, redesign }).state;
  const [a, b] = Object.values(s.ships).filter((x) => x.side === s.active);
  const after = applyAction(structuredClone(s), { type: 'sell', seat: a.code, card: a.hand[0] }, data).state;
  try {
    applyAction(structuredClone(after), { type: 'sell', seat: b.code, card: after.ships[b.code].hand[0] }, data);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

describe('holes: «продажа — раз в ход на команду»', () => {
  it('without the flag both ships of the team sell in one turn (RULES.md 8.1)', () => {
    expect(twoSales()).toBeNull();
  });
  it('with the flag the second sale of the team in the turn is refused', () => {
    expect(twoSales({ holes: { sellPerTeam: true } })).toBe('Продать карту можно один раз за ход на команду');
  });
});
