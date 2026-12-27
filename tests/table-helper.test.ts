// «Помощник за столом» (src/engine/tableHelper.ts): the phone leads a cardboard game — the sea deck, the Powder, the steps.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData, seaCards } from '../src/engine/data';
import { createGame } from '../src/engine/engine';
import { helperAct, helperForgotten, helperStart, helperSteps, type Helper, type HelperAct } from '../src/engine/tableHelper';

const data = loadGameData(raw);
const act = (h: Helper, ...acts: HelperAct[]) => acts.reduce((x, a) => helperAct(x, data, a), h);

describe('table helper', () => {
  it('starts like the engine: the first sea card open, the Hold of the first turn, the second team’s Powder', () => {
    const h = helperStart(data, { seed: 3 });
    const g = createGame(data, { seed: 3 }).state;
    expect(h.round).toBe(1);
    expect(h.active).toBe('ПИРАТЫ');
    expect(h.powder).toEqual({ ПИРАТЫ: g.teams.ПИРАТЫ.powder, КОМПАНИЯ: g.teams.КОМПАНИЯ.powder });
    expect(h.sea!.current).not.toBeNull();
    const steps = helperSteps(h, data);
    expect(steps.map((x) => x.key)).toEqual(['sea', 'hold', 'fires', 'draw', 'cards', 'volleys', 'regroup', 'legend', 'plans', 'end']);
    expect(steps.filter((x) => x.status === 'done').map((x) => x.key)).toEqual(['sea', 'hold']);
    expect(steps.find((x) => x.key === 'hold')!.detail).toBe(`+${data.econ.first_income} Пороха — теперь ${h.powder.ПИРАТЫ} Пороха`);
  });

  it('turns and rounds: the Company’s Hold, then a new round with the next sea card', () => {
    let h = helperStart(data, { seed: 3 });
    const firstCard = h.sea!.current;
    h = act(h, { type: 'powder', side: 'ПИРАТЫ', n: -1 }, { type: 'endTurn' });
    expect(h.active).toBe('КОМПАНИЯ');
    expect(h.round).toBe(1);
    expect(h.powder).toEqual({ ПИРАТЫ: data.econ.first_income - 1, КОМПАНИЯ: data.econ.second_start + data.econ.income });
    h = act(h, { type: 'endTurn' });
    expect(h.round).toBe(2);
    expect(h.active).toBe('ПИРАТЫ');
    expect(h.powder.ПИРАТЫ).toBe(data.econ.first_income - 1 + data.econ.income);
    expect(h.sea!.current).not.toBe(firstCard);
    expect(h.sea!.discard).toEqual([firstCard]);
    expect(h.log.at(-1)).toMatch(/^Пираты: в Трюм \+3 Пороха/);
  });

  it('the sea deck: every card once, then shuffled again from the discard; the same seed — the same order', () => {
    const cards = seaCards(data).length;
    const run = (seed: number) => {
      let h = helperStart(data, { seed });
      const seen = [h.sea!.current!];
      for (let r = 1; r < cards + 3; r++) {
        h = act(h, { type: 'endTurn' }, { type: 'endTurn' });
        seen.push(h.sea!.current!);
      }
      return seen;
    };
    const a = run(5);
    expect(new Set(a.slice(0, cards)).size).toBe(cards);
    expect(a).toEqual(run(5));
    expect(a).not.toEqual(run(6));
  });

  it('«Не забыли?»: Volleys and Fires warn until marked', () => {
    let h = helperStart(data, { seed: 1 });
    h = act(h, { type: 'fire', ship: 'М', n: 1 });
    const keys = (x: Helper) => helperForgotten(x, data).map((r) => `${r.key}:${r.level}`);
    expect(keys(h)).toEqual(expect.arrayContaining(['volley:warn', 'fire:warn', 'cards:tip']));
    h = act(h, { type: 'step', key: 'volleys' }, { type: 'step', key: 'fires' }, { type: 'step', key: 'cards' });
    expect(keys(h).filter((x) => x.endsWith('warn'))).toEqual([]);
  });

  it('undo gives back exactly the helper before the act; a team with no ship afloat loses', () => {
    const h0 = helperStart(data, { seed: 2 });
    const h1 = act(h0, { type: 'powder', side: 'КОМПАНИЯ', n: 2 }, { type: 'endTurn' });
    const back = act(h1, { type: 'undo' }, { type: 'undo' });
    expect(back).toEqual(h0);
    const end = act(h0, { type: 'sunk', ship: 'И' }, { type: 'sunk', ship: 'Г' });
    expect(end.winner).toBe('ПИРАТЫ');
    expect(end.log.at(-1)).toBe('Победа: Пираты');
  });

  it('the manoeuvre of 09.12 and «Первая партия» without the sea deck and the Legends', () => {
    const m = helperSteps(helperStart(data, { seed: 1, manoeuvre: 'manoeuvre' }), data).find((x) => x.key === 'regroup')!;
    expect(m.title).toBe('Манёвр');
    expect(m.detail).toMatch(/между Залпами — бесплатно/);
    const first = helperStart(data, { seed: 1, sea: false, legends: false, firstGame: true });
    expect(first.powder.КОМПАНИЯ).toBe(data.rules.firstGameSecondStart);
    expect(helperSteps(first, data).map((x) => x.key)).not.toContain('sea');
    expect(helperSteps(first, data).map((x) => x.key)).not.toContain('legend');
  });

  it('a ship has at most maxFires Fires (Ревизор R-06)', () => {
    let h = helperStart(data, { seed: 2 });
    const ship = data.ships[0].code;
    for (let i = 0; i < 5; i++) h = act(h, { type: 'fire', ship, n: 1 });
    expect(h.fires[ship]).toBe(data.rules.maxFires);
    h = act(h, { type: 'fire', ship, n: -1 });
    expect(h.fires[ship]).toBe(data.rules.maxFires - 1);
  });

  it('the Hold has a cap: Powder above it burns, like addPowder of the engine (RULES.md 6.2)', () => {
    let h = helperStart(data, { seed: 2 });
    h = act(h, { type: 'powder', side: 'ПИРАТЫ', n: 50 });
    expect(h.powder.ПИРАТЫ).toBe(data.econ.cap);
    expect(h.log.at(-1)).toMatch(/сгорело сверх Трюма/);
    // the Company starts its turn near the cap: the income is cut to the cap as well
    h = act(h, { type: 'powder', side: 'КОМПАНИЯ', n: data.econ.cap }, { type: 'endTurn' });
    expect(h.active).toBe('КОМПАНИЯ');
    expect(h.powder.КОМПАНИЯ).toBe(data.econ.cap);
    // paying never goes below zero
    h = act(h, { type: 'powder', side: 'КОМПАНИЯ', n: -99 });
    expect(h.powder.КОМПАНИЯ).toBe(0);
  });
});
