// «?pokaz» — the table of the host's printed sheet for 21.01.2027 (docs/deliverables/pokaz-yanvar.md). The numbers
// of the sheet go through the real engine: a change here means the printed sheet is wrong.
import { describe, expect, it } from 'vitest';
import siteData from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { applyAction } from '../src/engine/engine';
import { replay } from '../src/engine/match';
import { createGame } from '../src/engine/setup';
import { showcaseSetup } from '../src/engine/showcase';
import type { Action, GameEvent, GameState } from '../src/engine/state';
import { brokenInvariants, cardIn, namesOf, seaCode } from './helpers';

const data = loadGameData(siteData);

class Show {
  s: GameState = createGame(data, showcaseSetup('pokaz').game).state;
  actions: Action[] = [];
  damage: number | null = null;
  do(a: Action): this {
    const r = applyAction(this.s, a, data);
    this.s = r.state;
    this.actions.push(a);
    const hit = r.events.filter((e): e is Extract<GameEvent, { type: 'hit' }> => e.type === 'hit').at(-1);
    if (hit) this.damage = hit.damage;
    expect(brokenInvariants(this.s)).toEqual([]);
    return this;
  }
  /** Declares a Volley, plays the Reactions named («Г: Водоворот»), then nobody answers any more. */
  volley(ship: string, target: string, charge?: string, ...answers: string[]): this {
    this.do({ type: 'volley', ship, target, ...(charge ? { charge: cardIn(this.s, ship, charge) } : {}) });
    for (const a of answers) {
      const [seat, card] = a.split(': ');
      this.do({ type: 'react', seat, card: cardIn(this.s, seat, card) });
    }
    return this.close();
  }
  close = () => (this.s.pending?.kind === 'reactions' ? this.do({ type: 'closeWindow' }) : this);
  card = (seat: string, name: string, target: string) => this.do({ type: 'playCard', seat, card: cardIn(this.s, seat, name), target }).close();
  bottle = () => this.do({ type: 'playLegend', seat: 'М', target: 'Г' }).close();
  jack = () => this.do({ type: 'jack', play: true }).close();
  end = () => this.do({ type: 'endTurn', side: this.s.active });
  hull = (code: string) => (this.s.ships[code].sunk ? 0 : this.s.ships[code].tracks.hull);
  powder = () => [this.s.teams['ПИРАТЫ'].powder, this.s.teams['КОМПАНИЯ'].powder];
}
const show = () => new Show();
const DEEP = 'Г: Уйти на глубину';
const WHIRL = 'Г: Водоворот';
const WIND = 'Ж: Уйти по ветру';
const BOARD = 'М: Прикрыть бортом';
const fires = (d: Show) => d.s.ships['Г'].fires;

describe('Показ по шпаргалке: раскладка', () => {
  it('третий раунд, «Ясное небо», шкалы, Порох, руки и сброс — как в шпаргалке', () => {
    const { s } = show();
    expect([s.round, s.active, s.sea!.current === seaCode('clear'), s.sea!.discard.length, s.pending]).toEqual([3, 'ПИРАТЫ', true, 2, null]);
    expect([s.teams['ПИРАТЫ'].powder, s.teams['КОМПАНИЯ'].powder]).toEqual([4, 2]);
    const { Ж, М, И, Г } = s.ships;
    expect([Ж, М, И, Г].map((x) => Object.values(x.tracks).join('/'))).toEqual(['5/2/2/3', '8/1/3/3', '6/1/3/2', '7/3/2/3']);
    expect([Ж.pos === И.pos, М.pos === Г.pos, Г.souls]).toEqual([true, true, 1]);
    expect([Ж, М, И, Г].map((x) => x.legend)).toEqual([true, true, false, true]);
    expect([Ж, М, И, Г].map((x) => [x.fires, x.plans.length, x.discard.length])).toEqual(Array(4).fill([0, 0, 5]));
    expect([Ж, М, И, Г].map((x) => namesOf(x.hand))).toEqual([
      ['Ядра', 'Книппели', 'Уйти по ветру', 'Гиббс за штурвалом', 'Плотник'],
      ['Ядра', 'Греческий огонь', 'Прикрыть бортом', 'Плотник', 'На абордаж!'],
      ['Ядра', 'Двойная обшивка', 'Ничего личного', 'Плотник', 'Приказ лорда Беккета'],
      ['Ядра', 'Картечь', 'Уйти на глубину', 'Водоворот', 'Чёрная метка'],
    ]);
    expect(brokenInvariants(s)).toEqual([]);
  });

  it('«Сначала» и запись партии дают тот же стол', () => {
    expect(show().s).toEqual(show().s);
    const d = planB().end();
    expect(replay(data, showcaseSetup('pokaz'), d.actions)).toEqual(d.s);
  });
});

const planB = (first: string[] = [], second: string[] = []) => show().volley('М', 'Г', 'Греческий огонь', ...first).volley('Ж', 'Г', 'Ядра', ...second);

describe('Показ по шпаргалке: ход Пиратов', () => {
  it('план А: без ответа «Бутылка» топит «Голландца», Пороха 0', () => {
    const d = show().volley('М', 'Г', 'Ядра');
    expect([d.damage, d.hull('Г')]).toEqual([5, 2]);
    d.bottle();
    expect([d.hull('Г'), d.powder()]).toEqual([0, [0, 2]]);
  });

  it('план А, «Водоворот»: урон 4, Корпус 3, «Бутылка» всё равно топит', () => {
    const d = show().volley('М', 'Г', 'Ядра', WHIRL);
    expect([d.damage, d.hull('Г')]).toEqual([4, 3]);
    expect(d.bottle().hull('Г')).toBe(0);
  });

  it('план А, «Уйти на глубину»: «Бутылку» играть нельзя, но 3 Пороха целы — ещё Залп и абордаж', () => {
    const d = show().volley('М', 'Г', 'Ядра', DEEP);
    expect([d.hull('Г'), d.powder()]).toEqual([7, [3, 1]]);
    expect(() => d.bottle()).toThrow('Корпусом 3 или меньше');
    d.volley('Ж', 'Г', 'Ядра');
    expect([d.damage, d.hull('Г')]).toEqual([2, 5]);
    d.card('М', 'На абордаж!', 'Г');
    expect([d.hull('Г'), d.s.ships['Г'].tracks.crew, d.powder()]).toEqual([4, 1, [1, 1]]);
  });

  it('план Б: без ответа «Голландец» тонет, 1 Порох в запасе', () => {
    const first = show().volley('М', 'Г', 'Греческий огонь');
    expect([first.damage, first.hull('Г'), fires(first)]).toEqual([5, 2, 1]);
    const d = planB();
    expect([d.damage, d.hull('Г'), d.powder()]).toEqual([3, 0, [1, 2]]);
  });

  it('план Б, четыре ответа Компании', () => {
    const deep = planB([DEEP]);
    expect([deep.damage, deep.hull('Г'), fires(deep)]).toEqual([2, 5, 0]);
    const trap = planB([WHIRL]);
    expect([trap.hull('Г'), fires(trap)]).toEqual([1, 1]);
    expect(trap.end().s.ships['Г'].sunk).toBe(true);
    const late = planB([], [DEEP]);
    expect([late.hull('Г'), fires(late), late.end().hull('Г')]).toEqual([2, 1, 1]);
    const both = planB([WHIRL], [DEEP]);
    expect([both.hull('Г'), fires(both), both.powder()]).toEqual([3, 1, [1, 0]]);
    expect([both.end().hull('Г'), both.powder()]).toEqual([2, [1, 3]]);
  });

  it('план В: Джек спасает от первого удара; от Залпа «Голландца» с Ядрами — только «Прикрыть бортом», от «Ничего личного» — ничто', () => {
    const c = () => show().volley('М', 'Г', 'Ядра').end().volley('И', 'Ж', 'Ядра').jack();
    const d = c();
    expect([d.hull('Г'), d.hull('Ж'), d.powder(), d.s.ships['Ж'].pos === d.s.ships['Г'].pos]).toEqual([2, 2, [1, 4], true]);
    expect([d.volley('Г', 'Ж', 'Ядра').damage, d.hull('Ж')]).toEqual([5, 0]);
    expect(c().volley('Г', 'Ж', 'Ядра', WIND).hull('Ж')).toBe(0);
    expect(c().volley('Г', 'Ж', 'Ядра', BOARD).hull('М')).toBe(4);
    expect(c().card('И', 'Ничего личного', 'Ж').hull('Ж')).toBe(0);
  });

  it('гости по-своему: первой стреляет «Жемчужина» — «Голландец» тонет за 2 Пороха', () => {
    const d = show().volley('Ж', 'Г');
    expect([d.damage, d.hull('Г')]).toEqual([1, 6]);
    d.volley('М', 'Г', 'Ядра');
    expect([d.damage, d.hull('Г'), d.powder()]).toEqual([6, 0, [2, 2]]);
  });

  it('гости по-своему: Залпы по «Индевору»; одна «Двойная обшивка» не спасает, с «Водоворотом» — спасает', () => {
    const PLATE = 'И: Двойная обшивка';
    const at = (first: string[] = [], second: string[] = []) => show().volley('Ж', 'И', 'Ядра', ...first).volley('М', 'И', 'Ядра', ...second);
    expect(show().volley('Ж', 'И', 'Ядра').damage).toBe(4);
    expect([at().damage, at().hull('И'), at().powder()]).toEqual([4, 0, [2, 2]]);
    expect([at([PLATE]).hull('И'), at([], [PLATE]).hull('И')]).toEqual([0, 0]);
    expect(at([PLATE, WHIRL]).hull('И')).toBe(2);
  });

  it('гости по-своему: нырнул от плана А — Перестроение, Залп «Жемчужины», проданная карта и «Бутылка»', () => {
    const d = show().volley('М', 'Г', 'Ядра', DEEP).do({ type: 'regroup', side: 'ПИРАТЫ' });
    expect(d.powder()).toEqual([3, 1]);
    d.volley('Ж', 'Г', 'Ядра');
    expect([d.damage, d.hull('Г')]).toEqual([4, 3]);
    d.do({ type: 'sell', seat: 'М', card: cardIn(d.s, 'М', 'Плотник') });
    expect([d.powder()[0], d.bottle().hull('Г')]).toEqual([3, 0]);
  });

  it('«Плотник» заранее: 5 → 7, удар «Индевора» на 5 оставляет 2', () => {
    const d = show().volley('М', 'Г', 'Ядра').bottle();
    d.do({ type: 'playCard', seat: 'Ж', card: cardIn(d.s, 'Ж', 'Плотник'), repair: { hull: 2 } });
    expect(d.hull('Ж')).toBe(7);
    expect(d.end().volley('И', 'Ж', 'Ядра').hull('Ж')).toBe(2);
  });
});

describe('Показ по шпаргалке: ход Компании', () => {
  /** After the best answer to plan B: the Dutchman went deep, the Pirates kept 1 Powder. */
  const company = () => planB([DEEP]).end();

  it('Порох 1 и 4; руки Пиратов и «Индевора» не меняются, «Голландец» добирает карту', () => {
    const d = company();
    expect(d.powder()).toEqual([1, 4]);
    expect(['И', 'Г'].map((c) => d.s.ships[c].hand.length)).toEqual([5, 5]);
    expect(namesOf(d.s.ships['Г'].hand).slice(0, 4)).toEqual(['Ядра', 'Картечь', 'Водоворот', 'Чёрная метка']);
    expect(namesOf(d.s.ships['Г'].hand).at(-1)).toBe('Ответ из пучины');
    expect(namesOf(planB([WHIRL], [DEEP]).end().s.ships['Г'].hand).slice(3)).toEqual(['Ответ из пучины', 'Сто лет службы']);
  });

  it('Кракен не сработает: «Картечь», даже с «Чёрной меткой», даёт вторую Душу, а не третью', () => {
    for (const d of [company(), company().card('Г', 'Чёрная метка', 'М')]) {
      d.volley('Г', 'М', 'Картечь');
      expect(d.s.ships['Г'].souls).toBe(2);
      expect(() => d.do({ type: 'playLegend', seat: 'Г', target: 'Ж' })).toThrow();
    }
  });

  it('«Индевор» с Ядрами топит «Жемчужину»; спасают «Уйти по ветру» и «Прикрыть бортом»', () => {
    const none = company().volley('И', 'Ж', 'Ядра');
    expect([none.damage, none.hull('Ж')]).toEqual([5, 0]);
    expect(company().volley('И', 'Ж', 'Ядра', WIND).hull('Ж')).toBe(3);
    const board = company().volley('И', 'Ж', 'Ядра', BOARD);
    expect([board.damage, board.hull('М'), board.hull('Ж')]).toEqual([4, 4, 5]);
  });

  it('«Чёрная метка» и «Прикрыть бортом»: «Месть» получает 6, Корпус 2', () => {
    const d = company().card('Г', 'Чёрная метка', 'Ж').volley('И', 'Ж', 'Ядра', BOARD);
    expect([d.damage, d.hull('М')]).toEqual([6, 2]);
    const wind = company().card('Г', 'Чёрная метка', 'Ж').volley('И', 'Ж', 'Ядра', WIND);
    expect(wind.hull('Ж')).toBe(1);
    expect(wind.volley('Г', 'Ж').hull('Ж')).toBe(0);
  });

  it('«Ничего личного» и Залп: «Уйти по ветру» уже не спасает, «Прикрыть бортом» спасает', () => {
    const d = () => company().card('И', 'Ничего личного', 'Ж');
    expect(d().hull('Ж')).toBe(2);
    expect(d().volley('И', 'Ж', 'Ядра', WIND).hull('Ж')).toBe(0);
    expect(company().volley('И', 'Ж', 'Ядра', WIND).card('И', 'Ничего личного', 'Ж').hull('Ж')).toBe(0);
    const saved = d().volley('И', 'Ж', 'Ядра', BOARD);
    expect([saved.hull('Ж'), saved.hull('М')]).toEqual([2, 4]);
  });

  it('Залп «Голландца» по диагонали: 1, с Ядрами 2, вторым в ход на 1 больше', () => {
    expect(company().volley('Г', 'Ж').damage).toBe(1);
    expect(company().volley('Г', 'Ж', 'Ядра').damage).toBe(2);
    expect(company().volley('И', 'Ж', 'Ядра', WIND).volley('Г', 'Ж').damage).toBe(2);
    expect(company().volley('И', 'Ж', 'Ядра', WIND).volley('Г', 'Ж', 'Ядра').damage).toBe(3);
  });

  it('после удачного плана А спасает только «Прикрыть бортом»; если «Голландец» нырнул, есть ветер и Джек', () => {
    const won = () => show().volley('М', 'Г', 'Ядра').bottle().end();
    expect(won().volley('И', 'Ж', 'Ядра').hull('Ж')).toBe(0);
    expect(won().do({ type: 'volley', ship: 'И', target: 'Ж' }).s.pending).toMatchObject({ kind: 'reactions', waiting: ['М'] });
    expect(won().volley('И', 'Ж', 'Ядра', BOARD).hull('М')).toBe(4);
    const deep = () => show().volley('М', 'Г', 'Ядра', DEEP).end();
    expect(deep().volley('И', 'Ж', 'Ядра', WIND).hull('Ж')).toBe(3);
    const jack = deep().volley('И', 'Ж', 'Ядра').jack();
    expect([jack.hull('Ж'), jack.powder()]).toEqual([2, [1, 3]]);
  });
});
