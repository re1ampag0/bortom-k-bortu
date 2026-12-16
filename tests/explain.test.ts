// «Что это?» (src/engine/explain.ts): the markers and tokens of a ship in words, the terms of the rules in a text.
// Every note names a point of RULES.md that exists; the notes read only public fields (the same on every view).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findTerms, shipNotes, termList } from '../src/engine/explain';
import { playGame } from '../src/engine/sim/sim';
import { viewFor } from '../src/engine/view';
import { data, newGame } from './helpers';

const RULES = readFileSync(new URL('../RULES.md', import.meta.url), 'utf8');
/** «5.3, 8.4, 13» → each point is a line «5.3.» or a section «## 13.» of RULES.md. */
function missingPoints(rule: string): string[] {
  return rule
    .split(/,\s*/)
    .filter((p) => /^\d+(\.\d+)?$/.test(p))
    .filter((p) => (p.includes('.') ? !RULES.includes(`\n${p}. `) : !RULES.includes(`\n## ${p}. `)));
}

describe('ship notes', () => {
  it('a new ship: four tracks with their star, the Legend ★; the Dutchman — its Souls', () => {
    const s = newGame();
    const notes = shipNotes(s, data, 'Ж');
    expect(notes.map((n) => n.key)).toEqual(['hull', 'sails', 'guns', 'crew', 'legend']);
    const hull = notes[0];
    expect(hull.title).toBe(`Корпус ${s.ships.Ж.tracks.hull} из ★${data.ships.find((x) => x.code === 'Ж')!.hull}`);
    expect(hull.text).toContain('Звезда на планшете');
    expect(notes[4].title).toMatch(/^★ Легенда «.+»$/);
    expect(shipNotes(s, data, 'Г').some((n) => n.key === 'souls')).toBe(true);
  });

  it('statuses: Fire, under water, Blockade, Parley, Voodoo, the Black Spot, no Reactions — each with until when', () => {
    const s = newGame();
    Object.assign(s.ships.И, { fires: 2, blockaded: true, parley: true, voodoo: 'М' });
    s.ships.Г.submerged = true;
    s.turn.marks.И = 2;
    s.turn.noReact.push('И');
    const keys = shipNotes(s, data, 'И').map((n) => n.key);
    expect(keys).toEqual(expect.arrayContaining(['fire', 'blockade', 'parley', 'voodoo', 'mark', 'noReact']));
    const fire = shipNotes(s, data, 'И').find((n) => n.key === 'fire')!;
    expect(fire.title).toBe('Пожар × 2');
    expect(fire.text).toContain('2 урона по Корпусу');
    expect(shipNotes(s, data, 'И').find((n) => n.key === 'voodoo')!.text).toContain('«');
    expect(shipNotes(s, data, 'Г').find((n) => n.key === 'under')!.until).toContain('Компании');
    for (const n of [...shipNotes(s, data, 'И'), ...shipNotes(s, data, 'Г')].filter((x) => !['hull', 'sails', 'guns', 'crew', 'legend', 'souls'].includes(x.key))) {
      expect(n.until, n.key).toBeTruthy();
    }
  });

  it('a sunk ship: one note about the captain on the ally’s board', () => {
    const s = newGame();
    s.ships.М.sunk = true;
    expect(shipNotes(s, data, 'М').map((n) => n.key)).toEqual(['sunk']);
  });

  it('every note and term names points of RULES.md that exist', () => {
    const s = newGame();
    Object.assign(s.ships.И, { fires: 1, blockaded: true, parley: true, voodoo: 'М', submerged: true, surfaced: true });
    s.turn.marks.И = 1;
    s.turn.noReact.push('И');
    const rules = [...['Ж', 'М', 'И', 'Г'].flatMap((c) => shipNotes(s, data, c)), ...termList(data)].map((n) => n.rule);
    for (const rule of rules) expect(missingPoints(rule), rule).toEqual([]);
  });

  it('in 10 bot games the notes on any view equal the notes on the full state', () => {
    let n = 0;
    for (let seed = 1; seed <= 10; seed++) {
      playGame(data, seed, 'standard', (s) => {
        const enemy = Object.values(s.ships).filter((x) => x.side !== s.active).map((x) => x.code);
        for (const code of Object.keys(s.ships)) {
          expect(shipNotes(viewFor(s, enemy), data, code)).toEqual(shipNotes(s, data, code));
          n++;
        }
      });
    }
    expect(n).toBeGreaterThan(1000);
  }, 60_000);
});

describe('terms in a text', () => {
  const terms = (text: string) => findTerms(text, data).map((t) => [text.slice(t.start, t.start + t.length), t.info.term]);

  it('finds the terms in any case ending, not inside other words', () => {
    expect(terms('«Месть»: Залп по «Голландцу». 3 Пушки + 1 Ядра = 3 по Корпусу. Корпус 5 → 2')).toEqual([
      ['Залп', 'Залп'],
      ['Пушки', 'Пушки'],
      ['Корпусу', 'Корпус'],
      ['Корпус', 'Корпус'],
    ]);
    expect(terms('Потушить Пожары, потратив 2 Пороха из Трюма')).toEqual([
      ['Пожары', 'Пожар'],
      ['Пороха', 'Порох'],
      ['Трюма', 'Трюм'],
    ]);
    expect(terms('Залпы, Залпов, Реакцию, Перестроения, Легенду, ★')).toEqual([
      ['Залпы', 'Залп'],
      ['Залпов', 'Залп'],
      ['Реакцию', 'Реакция'],
      ['Перестроения', 'Перестроение'],
      ['Легенду', 'Легенда'],
      ['★', '★'],
    ]);
    // «Залпами» is a word; «Порохов» is not one of the forms; «Заряды» inside «Зарядыш» is not a term.
    expect(terms('Зарядыш')).toEqual([]);
  });

  it('the longer term wins: «совместный залп», «карта моря»', () => {
    expect(terms('совместный залп и карта моря')).toEqual([
      ['совместный залп', 'Совместный залп'],
      ['карта моря', 'Карта моря'],
    ]);
  });
});

// Ревизор R-10 (docs/review/2026-12.md): the numbers of «Что это?» were written in the code; they come from the data now.
describe('the numbers of «Что это?» come from data/game-data.json (R-10)', () => {
  const other = structuredClone(data);
  Object.assign(other.econ, { cap: 9, income: 4, first_income: 1 });
  Object.assign(other.rules, { regroupCost: 2, jointBonus: 3, plansMax: 4 });
  other.ships.find((x) => x.code === 'Г')!.souls = 6;
  const text = (term: string) => termList(other).find((t) => t.term === term)!.text;

  it('the terms: the Hold, the Powder, the Volley, the Regroup, the Plans, the Souls, the joint Volley', () => {
    expect(text('Трюм')).toContain('кладёт в Трюм 4 Пороха (в самый первый ход игры Пираты — 1). Больше 9 сгорает');
    expect(text('Порох')).toContain('(не больше 9)');
    expect(text('Порох')).toContain('Перестроение (2)');
    expect(text('Залп')).toContain('+3 совместный');
    expect(text('Перестроение')).toContain('за 2 Порох');
    expect(text('Планы')).toContain('(не больше 4)');
    expect(text('Души')).toContain('(до 6)');
    expect(text('Совместный залп')).toContain('+3 урона');
  });

  it('the Souls of the Dutchman on its plank: «из» its maximum', () => {
    const s = newGame();
    s.ships.Г.souls = 2;
    expect(shipNotes(s, other, 'Г').find((n) => n.key === 'souls')!.title).toBe('Души 2 из 6');
    expect(shipNotes(s, data, 'Г').find((n) => n.key === 'souls')!.title).toBe('Души 2 из 5');
  });
});
