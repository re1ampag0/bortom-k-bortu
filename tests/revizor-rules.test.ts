// Window «Ревизор» (docs/review/2026-12.md, point 2): the rule points no test named before — RULES.md 1.2, 1.5,
// 3.2–3.7, 18.17, 18.20 — checked by the rules as they are. The tracks (3.2–3.7) are checked in the base game and
// under the rules behind the flags (the set of 09.12, FULL) and on the sea map of the site: they add new ways to deal
// damage and repair, and the limits of the tracks must hold there too. The «Помощник за столом» (a phone counting a
// table game) must keep the same limits of the Hold and the Fires (RULES.md 4, 10).
import { describe, expect, it } from 'vitest';
import { FULL } from '../scripts/battlefield-configs';
import { deckCards, legendCards, seaCards } from '../src/engine/data';
import { SET_0912 } from '../src/engine/rules2';
import { seaGameRedesign } from '../src/engine/seaPlay';
import type { Action, GameState, Redesign } from '../src/engine/state';
import { helperAct, helperStart } from '../src/engine/tableHelper';
import { act, cardIn, data, give, namesOf, passTo, turnOf } from './helpers';

const CONFIGS: [string, Redesign | undefined][] = [
  ['основная игра', undefined],
  ['набор 09.12', SET_0912],
  ['FULL', FULL],
  ['морская карта сайта', seaGameRedesign('open-sea')],
];

const play = (s: GameState, seat: string, name: string, extra: Partial<Extract<Action, { type: 'playCard' }>> = {}) =>
  act(s, { type: 'playCard', seat, card: cardIn(s, seat, name), ...extra }).state;

/** The start of a ship (the star on the board, RULES.md 3.1). */
const start = (code: string) => data.ships.find((x) => x.code === code)!;

/** On the sea map a Volley or a card needs the target in reach: the tests are about the tracks, so it stands close. */
function near(s: GameState, from: string, to: string): void {
  if (s.ships[from].pos !== undefined) s.ships[to].pos = s.ships[from].pos;
}

describe('Ревизор: the tracks of a ship (RULES.md 3.2–3.7) in the base game and behind the flags', () => {
  for (const [name, redesign] of CONFIGS) {
    const turn = (side: GameState['active'], hands: Record<string, string[]> = {}) => turnOf(side, hands, redesign ? { redesign } : {});

    it(`${name}: Hull 0 — the ship sinks; the Hull never goes below 0 (RULES.md 3.2)`, () => {
      // «Месть», not «Жемчужина»: at Hull 0 the Pearl first waits for «Джек ускользает» (RULES.md 15).
      const s = turn('КОМПАНИЯ', { И: ['Ничего личного'] });
      near(s, 'И', 'М');
      s.ships['М'].tracks.hull = 2;
      const r = play(s, 'И', 'Ничего личного', { target: 'М' });
      expect(r.ships['М'].tracks.hull).toBe(0);
      // FULL has «Последний бой»: a ship at Hull 0 may burn on to the end of its team's turn — but at 0, not below.
      if (!redesign?.survival) expect(r.ships['М'].sunk).toBe(true);
    });

    it(`${name}: Sails 0 — no Reaction; Sails 1 — one Reaction in the enemy turn (RULES.md 3.3)`, () => {
      let s = turn('ПИРАТЫ', { И: ['Двойная обшивка', 'Ответный огонь'] });
      near(s, 'Ж', 'И');
      if (s.ships['М'].pos !== undefined) s.ships['М'].pos = s.ships['Ж'].pos;
      s.ships['И'].tracks.sails = 0;
      const at = (x: GameState) => x.pending?.kind === 'reactions' && x.pending.waiting.includes('И');
      const first = act(s, { type: 'volley', ship: 'Ж', target: 'И' });
      expect(at(first.state)).toBe(false);
      s.ships['И'].tracks.sails = 1;
      s = act(s, { type: 'volley', ship: 'Ж', target: 'И' }).state;
      expect(at(s)).toBe(true);
      s = act(s, { type: 'react', seat: 'И', card: cardIn(s, 'И', 'Двойная обшивка') }).state;
      while (s.pending?.kind === 'reactions') s = act(s, { type: 'closeWindow' }).state;
      const second = act(s, { type: 'volley', ship: 'М', target: 'И' }).state;
      expect(at(second)).toBe(false);
      if (second.pending?.kind === 'reactions') expect(() => act(second, { type: 'react', seat: 'И', card: cardIn(second, 'И', 'Ответный огонь') })).toThrow();
    });

    it(`${name}: Guns 0 — no Volley (RULES.md 3.4)`, () => {
      const s = turn('ПИРАТЫ');
      s.ships['М'].tracks.guns = 0;
      for (const target of ['И', 'Г']) expect(() => act(s, { type: 'volley', ship: 'М', target })).toThrow();
    });

    it(`${name}: the Crew never goes below 1 (RULES.md 3.5)`, () => {
      let s = turn('КОМПАНИЯ', { Г: ['Жатва'], И: ['Указ о казнях'] });
      s.ships['Ж'].tracks.crew = 1;
      s.ships['М'].tracks.crew = 2;
      s = play(s, 'Г', 'Жатва');
      expect([s.ships['Ж'].tracks.crew, s.ships['М'].tracks.crew]).toEqual([1, 1]);
      s = play(s, 'И', 'Указ о казнях');
      expect([s.ships['Ж'].tracks.crew, s.ships['М'].tracks.crew]).toEqual([1, 1]);
    });

    it(`${name}: Souls of the Dutchman stay within 0–5 (RULES.md 3.6)`, () => {
      const s = turn('КОМПАНИЯ', { Г: ['Прихлоп Билл', 'Часть корабля — часть команды', 'Сто лет службы'] });
      s.ships['Г'].souls = 5;
      s.ships['Г'].tracks.crew = start('Г').crew - 1;
      let r = play(s, 'Г', 'Прихлоп Билл');
      expect(r.ships['Г'].souls).toBe(5);
      r = play(r, 'Г', 'Часть корабля — часть команды');
      expect(r.ships['Г'].souls).toBe(5);
      // «Сто лет службы» costs 2 Souls: with 1 it cannot be played (no Souls below 0).
      const poor = structuredClone(s);
      poor.ships['Г'].souls = 1;
      expect(() => play(poor, 'Г', 'Сто лет службы', { target: 'Ж' })).toThrow();
    });

    it(`${name}: Repair moves up, never above the start (RULES.md 3.7)`, () => {
      let s = turn('КОМПАНИЯ', { Г: ['Морские наросты', 'Вербовка утопленников'] });
      s.ships['Г'].tracks.hull = start('Г').hull - 1;
      s.ships['Г'].tracks.crew = start('Г').crew - 1;
      s = play(s, 'Г', 'Морские наросты');
      expect(s.ships['Г'].tracks.hull).toBe(start('Г').hull);
      s = play(s, 'Г', 'Вербовка утопленников');
      expect(s.ships['Г'].tracks.crew).toBe(start('Г').crew);
      // Repair of the ally: «Фонтан молодости» of «Месть» on «Жемчужина» one Hull short.
      let t = turn('ПИРАТЫ', { М: ['Фонтан молодости'] });
      t.ships['Ж'].tracks.hull = start('Ж').hull - 1;
      t = play(t, 'М', 'Фонтан молодости', { target: 'Ж' });
      expect(t.ships['Ж'].tracks.hull).toBe(start('Ж').hull);
    });
  }
});

describe('Ревизор: the goal and the components (RULES.md 1.2, 1.5, 18.17)', () => {
  it('a team without ships loses; the other team wins (RULES.md 1.2)', () => {
    const s = turnOf('ПИРАТЫ');
    s.ships['И'].tracks.hull = 1;
    s.ships['Г'].tracks.hull = 1;
    let r = act(s, { type: 'volley', ship: 'Ж', target: 'И' }).state;
    while (r.pending?.kind === 'reactions') r = act(r, { type: 'closeWindow' }).state;
    expect(r.winner).toBeFalsy();
    r = act(r, { type: 'volley', ship: 'М', target: 'Г' }).state;
    while (r.pending?.kind === 'reactions') r = act(r, { type: 'closeWindow' }).state;
    expect(r.ships['И'].sunk && r.ships['Г'].sunk).toBe(true);
    expect(r.winner).toBe('ПИРАТЫ');
  });

  it('the components: 4 decks of 24, 4 Legends, 17 sea cards — 117 cards; codes Ж, М, И, Г (RULES.md 1.5)', () => {
    expect(data.ships.map((x) => x.code).sort()).toEqual(['Г', 'Ж', 'И', 'М']);
    for (const x of data.ships) expect(deckCards(data, x.code)).toHaveLength(24);
    expect(deckCards(data)).toHaveLength(96);
    expect(legendCards(data).map((c) => c.code).sort()).toEqual(['Г-Л', 'Ж-Л', 'И-Л', 'М-Л']);
    expect(seaCards(data)).toHaveLength(17);
    expect(deckCards(data).length + legendCards(data).length + seaCards(data).length).toBe(117);
  });

  it('«Удачный манёвр» is not in the decks (RULES.md 18.17)', () => {
    expect(deckCards(data).map((c) => c.name)).not.toContain('Удачный манёвр');
  });
});

describe('Ревизор: the choice of the enemy player and of the card (RULES.md 18.20)', () => {
  it('«Обезьянка Джек»: the one who plays chooses the enemy player; the card is random from that hand', () => {
    for (const target of ['И', 'Г']) {
      const s = turnOf('ПИРАТЫ', { Ж: ['Обезьянка Джек'], И: ['Двойная обшивка'], Г: ['Сундук мертвеца'] });
      const before = [...s.ships[target].hand];
      let r = play(s, 'Ж', 'Обезьянка Джек', { target });
      while (r.pending?.kind === 'reactions') r = act(r, { type: 'closeWindow' }).state;
      expect(r.ships[target].hand).toHaveLength(0);
      expect(r.ships['Ж'].hand).toContain(before[0]);
    }
  });

  it('the captain of a sunk ship is a player too: «Шпион Мерсер» may look at his hand', () => {
    let s = turnOf('ПИРАТЫ');
    s.ships['И'].tracks.hull = 1;
    s = act(s, { type: 'volley', ship: 'Ж', target: 'И' }).state;
    while (s.pending?.kind === 'reactions') s = act(s, { type: 'closeWindow' }).state;
    expect(s.ships['И'].sunk).toBe(true);
    s = passTo(s, 'КОМПАНИЯ');
    s.ships['И'].hand = [];
    give(s, 'И', 'Шпион Мерсер');
    s.ships['Ж'].hand = [];
    give(s, 'Ж', 'Уйти по ветру');
    give(s, 'Ж', 'Гиббс за штурвалом');
    // The captain of «Индевор» (on board «Голландца») plays the card and chooses the enemy player.
    let r = play(s, 'И', 'Шпион Мерсер', { target: 'Ж' });
    while (r.pending?.kind === 'reactions') r = act(r, { type: 'closeWindow' }).state;
    expect(r.pending).toMatchObject({ kind: 'choice', what: 'spy', seat: 'И' });
    // The player who plays chooses the Reaction to discard (the card says so).
    r = act(r, { type: 'choose', seat: 'И', cards: [cardIn(r, 'Ж', 'Уйти по ветру')] }).state;
    expect(namesOf(r.ships['Ж'].hand)).toEqual(['Гиббс за штурвалом']);
  });
});

describe('Ревизор: «Помощник за столом» keeps the limits of the rules', () => {
  // Found by the code critic (docs/progress/revizor.md, R-06): the phone adds the income without the cap of the Hold
  // and lets a ship have more Fires than the rules allow. Logic only (no screen yet): marked `fails` until fixed.
  it.fails('the Hold holds at most 8 Powder (data econ.cap) after many turns', () => {
    let h = helperStart(data, { seed: 1 });
    for (let i = 0; i < 8; i++) h = helperAct(h, data, { type: 'endTurn' });
    expect(Math.max(h.powder.ПИРАТЫ, h.powder.КОМПАНИЯ)).toBeLessThanOrEqual(data.econ.cap);
  });

  it.fails('a ship has at most 3 Fires (data rules.maxFires)', () => {
    let h = helperStart(data, { seed: 1 });
    for (let i = 0; i < 6; i++) h = helperAct(h, data, { type: 'fire', ship: 'И', n: 1 });
    expect(h.fires['И']).toBeLessThanOrEqual(data.rules.maxFires);
  });
});
