// Stream «Боты», docs/tasks/boty.md, item 2: the bot as an ally. Five scenes: it passes a card its ally makes more of,
// keeps what the ally cannot use, says a target and fires where the person fired, takes a kill elsewhere, gives Powder.
import { describe, expect, it } from 'vitest';
import { allyOpening, allyReply, volleyFocus } from '../src/engine/ai/allyBot';
import { botTurn, newBotMemory } from '../src/engine/ai/bot';
import { shipBotStep, type ShipBots } from '../src/engine/ai/shipBot';
import { skilledNext } from '../src/engine/ai/skilled';
import { bestPass } from '../src/engine/ai/teamwork';
import type { Action, GameState } from '../src/engine/state';
import { actDecline, codesOf, data, setHand, turnOf } from './helpers';

const cardCode = (deck: string, name: string) => codesOf(deck, name)[0];

/** The Pirates on turn, both ships whole, hands given by the names of the cards; «Жемчужина» faces «Индевор». */
function scene(pearl: string[], revenge: string[], powder = 4): GameState {
  const s = turnOf('ПИРАТЫ');
  s.teams.ПИРАТЫ.powder = powder;
  setHand(s, 'Ж', pearl);
  setHand(s, 'М', revenge);
  return s;
}

/** The whole turn of the ship bot of «Месть» after the person played `before`; returns the bot's actions. */
function botTurnAfter(s: GameState, before: Action[], asked: string | null = null, said: string | null = null): Action[] {
  for (const a of before) s = actDecline(s, a);
  const runs: ShipBots = {};
  const out: Action[] = [];
  for (let i = 0; i < 40; i++) {
    const a = shipBotStep(runs, s, data, newBotMemory(1).rng, 'М', { asked, said });
    if (!a) break;
    out.push(a);
    s = actDecline(s, a);
    if (s.winner) break;
  }
  return out;
}
const volleyOf = (as: Action[]) => as.find((a) => a.type === 'volley');

describe('a bot is a good ally: five scenes', () => {
  it('1. passes «Плотник» to the hurt ally instead of keeping it on a whole ship', () => {
    const s = scene(['Книппели'], ['Плотник']);
    s.ships.Ж.tracks.hull = 4;
    // «Опытный» plays both ships; the bot next to a person passes it at the start of the turn.
    expect(skilledNext(s, data)).toEqual({ type: 'pass', seat: 'М', card: cardCode('М', 'Плотник') });
    expect(allyOpening(s, data, 'М').pass).toEqual({ type: 'pass', seat: 'М', card: cardCode('М', 'Плотник') });
    // «Обычный» never passes: the balance stands on it.
    const base = botTurn(s, data, newBotMemory(1).rng).next().value as Action;
    expect(base.type).not.toBe('pass');
  });

  it('2. keeps a card the ally has no use or no card play for, and passes nothing to a sunk ship', () => {
    const whole = scene(['Книппели'], ['Плотник']);
    expect(bestPass(whole, data, 'ПИРАТЫ')).toBeNull();
    const busy = scene([], ['Плотник']);
    busy.ships.Ж.tracks.hull = 4;
    busy.turn.played.Ж = busy.turn.limit.Ж;
    expect(bestPass(busy, data, 'ПИРАТЫ')).toBeNull();
    const alone = scene([], ['Плотник']);
    Object.assign(alone.ships.Ж, { sunk: true });
    alone.ships.Ж.tracks.hull = 0;
    expect(bestPass(alone, data, 'ПИРАТЫ')).toBeNull();
    // «Союзники видят руки друг друга» off: what the ally holds changes nothing.
    const held = (hand: string[]) => {
      const s = scene(hand, ['Плотник']);
      s.ships.Ж.tracks.hull = 4;
      return allyOpening(s, data, 'М', false).pass;
    };
    expect(held([])).toEqual(held(['Книппели', 'Компас Джека']));
  });

  it('3. says its target at the start of the turn and fires where the person fired', () => {
    const s = scene([], []);
    // Alone the bot would take the weaker «Голландец», which it faces.
    s.ships.Г.tracks.hull = 9;
    expect(allyOpening(s, data, 'М').say).toEqual({ kind: 'target', target: 'Г' });
    expect(volleyOf(botTurnAfter(s, []))).toMatchObject({ ship: 'М', target: 'Г' });
    const fired: Action = { type: 'volley', ship: 'Ж', target: 'И' };
    expect(volleyOf(botTurnAfter(s, [fired]))).toMatchObject({ ship: 'М', target: 'И' });
    // The person was faster than the bot: it names their target, not its own.
    expect(allyOpening(actDecline(s, fired), data, 'М').say).toEqual({ kind: 'target', target: 'И' });
    // The person neither fires nor asks: the bot fires where it said.
    const named = scene([], []);
    expect(volleyOf(botTurnAfter(named, [], null, 'И'))).toMatchObject({ target: 'И' });
    expect(volleyOf(botTurnAfter(named, [], null, 'Г'))).toMatchObject({ target: 'Г' });
  });

  it('4. agrees to the target the person asks for and fires there; a ship it can sink comes first', () => {
    const s = scene([], []);
    s.ships.Г.tracks.hull = 9;
    expect(allyReply(s, data, 'М', { kind: 'target', target: 'И' })?.say.kind).toBe('yes');
    expect(volleyOf(botTurnAfter(s, [], 'И'))).toMatchObject({ target: 'И' });
    // The person fired at «Голландец» and then asks for «Индевор»: «Согласен» is kept.
    expect(volleyOf(botTurnAfter(s, [{ type: 'volley', ship: 'Ж', target: 'Г' }], 'И'))).toMatchObject({ target: 'И' });
    s.ships.Г.tracks.hull = 2;
    // Without «Корабль в бутылке», which would sink it before the Volley.
    s.ships.М.legend = false;
    expect(volleyFocus(s, data, 'М', 'И')).toBe('Г');
    expect(allyReply(s, data, 'М', { kind: 'target', target: 'И' })?.say.kind).toBe('no');
    expect(volleyOf(botTurnAfter(s, [], 'И'))).toMatchObject({ target: 'Г' });
  });

  it('5. «Нужен Порох»: sells its least card, but not a card it needs', () => {
    const s = scene([], ['Ядра', 'Фонтан молодости'], 0);
    expect(allyReply(s, data, 'М', { kind: 'powder', target: null })).toEqual({
      say: { kind: 'yes', target: null },
      act: { type: 'sell', seat: 'М', card: cardCode('М', 'Ядра') },
    });
    const dear = scene([], ['Ужас Карибского моря'], 4);
    expect(allyReply(dear, data, 'М', { kind: 'powder', target: null })).toEqual({ say: { kind: 'no', target: null }, act: null });
  });
});
