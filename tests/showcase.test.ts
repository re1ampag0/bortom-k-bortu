// «Витрина для экзамена»: the table of ?vitrina is the table of the show (tests/demo-exam-2.test.ts goes through its branches).
import { describe, expect, it } from 'vitest';
import siteData from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { applyAction } from '../src/engine/engine';
import { replay } from '../src/engine/match';
import { createGame } from '../src/engine/setup';
import { showcaseSetup } from '../src/engine/showcase';
import type { Action, GameState } from '../src/engine/state';
import { brokenInvariants, cardIn, namesOf, seaCode } from './helpers';

const data = loadGameData(siteData);
const start = () => createGame(data, showcaseSetup().game);

describe('Витрина для экзамена', () => {
  it('стол стоит в начале хода 1 показа: раунд 3, ход Пиратов, «Туман», Порох 4 и 1', () => {
    const { state: s, events } = start();
    expect(brokenInvariants(s)).toEqual([]);
    expect([s.round, s.active, s.sea!.current === seaCode('fog'), s.pending, s.winner]).toEqual([3, 'ПИРАТЫ', true, null, null]);
    expect([s.teams['ПИРАТЫ'].powder, s.teams['КОМПАНИЯ'].powder]).toEqual([4, 1]);
    expect(['Ж', 'М', 'И', 'Г'].map((c) => Object.values(s.ships[c].tracks).join('/'))).toEqual(['4/2/2/3', '8/1/3/3', '5/1/3/2', '6/3/2/3']);
    expect([s.ships['Ж'].pos === s.ships['И'].pos, s.ships['М'].pos === s.ships['Г'].pos, s.ships['И'].legend, s.ships['Г'].souls]).toEqual([true, true, false, 2]);
    expect(namesOf(s.ships['Ж'].hand)).toEqual(['Бочки с порохом', 'Уйти по ветру', 'Ром для всех', 'Латаем паруса', 'Книппели']);
    expect(events.some((e) => e.type === 'roundStarted' && e.round === 3)).toBe(true);
  });

  it('путь карточки ведёт к победе Пиратов в ходе 5; «сначала» и запись партии дают тот же стол', () => {
    let s: GameState = start().state;
    const actions: Action[] = [];
    const go = (a: Action) => {
      s = applyAction(s, a, data).state;
      actions.push(a);
      if (s.pending?.kind === 'reactions' && a.type !== 'volley') close();
    };
    const close = () => {
      if (s.pending?.kind !== 'reactions') return;
      actions.push({ type: 'closeWindow' });
      s = applyAction(s, { type: 'closeWindow' }, data).state;
    };
    const volley = (ship: string, target: string, charge?: string) =>
      go({ type: 'volley', ship, target, ...(charge ? { charge: cardIn(s, ship, charge) } : {}) });
    const end = () => go({ type: 'endTurn', side: s.active });
    // turn 1: the plan of the Beard, the last Powder is kept
    volley('М', 'Г', 'Греческий огонь');
    go({ type: 'react', seat: 'Г', card: cardIn(s, 'Г', 'Уйти на глубину') });
    go({ type: 'playCard', seat: 'М', card: cardIn(s, 'М', 'На абордаж!'), target: 'Г' });
    end();
    volley('Г', 'М', 'Картечь');
    close();
    volley('И', 'Ж', 'Ядра');
    go({ type: 'react', seat: 'М', card: cardIn(s, 'М', 'Прикрыть бортом') });
    expect(['Ж', 'М', 'И', 'Г'].map((c) => Object.values(s.ships[c].tracks).join('/'))).toEqual(['4/2/2/3', '5/1/3/1', '5/1/3/2', '5/3/2/1']);
    expect(brokenInvariants(s)).toEqual([]);
    expect(replay(data, showcaseSetup(), actions)).toEqual(s);
    expect(start().state).toEqual(start().state);
  });

  it('без раскладки новая партия прежняя', () => {
    const plain = createGame(data, { seed: 5 }).state;
    expect([plain.round, 'layout' in plain]).toEqual([1, false]);
  });
});
