// Stream «Боты», docs/tasks/boty.md, item 3: «почему бот так сходил» (src/engine/ai/why.ts) — one line in the event
// botWhy, moved by the log to the line of the move. It must not tell a hidden card.
import { describe, expect, it } from 'vitest';
import { determinizeFor } from '../src/engine/ai/ahead';
import { whyMove } from '../src/engine/ai/why';
import { applyAction } from '../src/engine/engine';
import { createRng } from '../src/engine/rng';
import type { Action, GameState } from '../src/engine/state';
import { eventsFor } from '../src/engine/view';
import { LocalGame } from '../src/net/local';
import { data, turnOf } from './helpers';

function botGame(seed: number, onMove: (before: GameState, action: Action, g: LocalGame) => void): LocalGame {
  const g = new LocalGame(data, { game: { seed }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true, bots: seed % 2 ? 'skilled' : 'normal' });
  for (let i = 0; i < 3000 && !g.state.winner; i++) {
    const n = g.actions.length;
    const before = g.state;
    g.botStep();
    if (g.actions.length > n) onMove(before, g.actions[n], g);
  }
  return g;
}

describe('the reason of a bot’s move', () => {
  it('names the numbers everybody sees', () => {
    const s = turnOf('ПИРАТЫ');
    s.ships.И.tracks.hull = 2;
    const a: Action = { type: 'volley', ship: 'Ж', target: 'И' };
    expect(whyMove(data, s, a, applyAction(s, a, data).events)).toBe('«Индевор» может утонуть: Корпус 2, а в Залпе 2');
  });

  it('stands under the move in the log, once for a move, and comes back when the game is loaded', () => {
    const g = botGame(4, () => {});
    const said = g.log.filter((x) => x.why);
    expect(said.length).toBeGreaterThan(5);
    for (const x of said) expect(x.kind).not.toBe('turn');
    expect(new Set(said.map((x) => x.action)).size).toBe(said.length);
    expect(LocalGame.fromRecord(data, g.record()).log).toEqual(g.log);
  });

  it('leak test: in 12 bot games the reason is the same whatever lies in hidden hands, Plans and decks', () => {
    let lines = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const rng = createRng(seed);
      botGame(seed, (before, action, g) => {
        const events = g.last!.events.filter((e) => e.type !== 'botWhy');
        const text = whyMove(data, before, action, events);
        // A hidden act has no reason at all: it would tell of a card nobody sees.
        if (['pass', 'endTurn', 'sell', 'noReaction', 'choose'].includes(action.type)) expect(text).toBeNull();
        if (!text) return;
        lines++;
        for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as const) {
          const other = determinizeFor(before, side, rng, data);
          expect(whyMove(data, other, action, events)).toBe(text);
        }
        // Both teams and a spectator get the same event.
        const why = g.last!.events.filter((e) => e.type === 'botWhy');
        for (const viewer of [['Ж', 'М'], ['И'], []]) expect(eventsFor(g.state, viewer, why)).toEqual(why);
      });
    }
    expect(lines).toBeGreaterThan(100);
  });
});
