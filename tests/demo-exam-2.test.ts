// The demo of 21.01.2027, second version: real choices for the guests. Every branch named on the host's card
// (KARTOCHKA-2) goes through the real engine. Rules 0.3 and data/game-data.json are not changed.
import { describe, expect, it } from 'vitest';
import siteData from '../data/game-data.json';
import { deckCards, loadGameData } from '../src/engine/data';
import { applyAction } from '../src/engine/engine';
import { RuleError, type Action, type GameEvent, type GameState } from '../src/engine/state';
import { brokenInvariants, cardIn, codesOf, namesOf, newGame, nameOf, passTo, seaCode } from './helpers';

const data = loadGameData(siteData);

interface Seat {
  hull: number;
  sails: number;
  guns: number;
  crew: number;
  hand: string[];
  top: string[];
}

/** Seats on the Battle Scheme: И opposite Ж, Г opposite М. */
const LAYOUT: Record<string, Seat> = {
  Ж: {
    hull: 4, sails: 2, guns: 2, crew: 3,
    hand: ['Бочки с порохом', 'Уйти по ветру', 'Ром для всех', 'Латаем паруса', 'Книппели'],
    top: ['Компас Джека', 'Обезьянка Джек', 'Гиббс за штурвалом', 'Тиа Дальма'],
  },
  М: {
    hull: 8, sails: 1, guns: 3, crew: 3,
    hand: ['Греческий огонь', 'На абордаж!', 'Прикрыть бортом', 'Ядра', 'Живые снасти'],
    top: ['Огонь по орудиям', 'Картечь', 'Анжелика', 'Зомби-офицеры', 'Плотник'],
  },
  И: {
    hull: 5, sails: 1, guns: 3, crew: 2,
    hand: ['Ядра', 'Двойная обшивка', 'Шпион Мерсер', 'Подкрепление флота', 'Картечь'],
    top: ['Залп всей батареей', 'Каперский патент', 'Выгодная сделка'],
  },
  Г: {
    hull: 6, sails: 3, guns: 2, crew: 3,
    hand: ['Уйти на глубину', 'Картечь', 'Чёрная метка', 'Сундук мертвеца', 'Вербовка утопленников'],
    top: ['Прихлоп Билл', 'Норрингтон на борту', 'Морские наросты'],
  },
};
const SOULS = 2;
const SEA = { top: ['fog', 'caravan', 'storm'], open: 'wind' };

/** The end of round 2 with everything laid out; the engine opens the sea card and round 3 itself. */
function laidOut(): GameState {
  const s = passTo(newGame({ sea: true, legends: true }), 'КОМПАНИЯ');
  s.round = 2;
  for (const [code, seat] of Object.entries(LAYOUT)) {
    const ship = s.ships[code];
    Object.assign(ship.tracks, { hull: seat.hull, sails: seat.sails, guns: seat.guns, crew: seat.crew });
    const free = deckCards(data, code).map((c) => c.code);
    const take = (names: string[]) => names.map((name) => free.splice(free.findIndex((c) => nameOf(c) === name), 1)[0]);
    ship.hand = take(seat.hand);
    ship.deck = [...take(seat.top), ...free];
    ship.discard = [];
    ship.plans = [];
  }
  s.ships['И'].legend = false; // «Армада Компании» is played already
  s.ships['Г'].souls = SOULS;
  s.teams['ПИРАТЫ'].powder = 1;
  s.teams['КОМПАНИЯ'].powder = 1;
  const top = SEA.top.map(seaCode);
  const open = seaCode(SEA.open);
  const all = [...s.sea!.deck, ...s.sea!.discard, s.sea!.current!];
  s.sea = { deck: [...top, ...all.filter((c) => ![...top, open].includes(c))], discard: [], current: open };
  expect(brokenInvariants(s)).toEqual([]);
  return s;
}

class Demo {
  events: GameEvent[] = [];
  constructor(public s: GameState) {}
  do(action: Action): this {
    const r = applyAction(this.s, action, data);
    this.s = r.state;
    this.events = r.events;
    expect(brokenInvariants(this.s)).toEqual([]);
    return this;
  }
  volley = (ship: string, target: string, charge?: string) =>
    this.do({ type: 'volley', ship, target, ...(charge ? { charge: cardIn(this.s, ship, charge) } : {}) });
  card = (seat: string, name: string, target?: string) =>
    this.do({ type: 'playCard', seat, card: cardIn(this.s, seat, name), ...(target ? { target } : {}) });
  react = (seat: string, name: string) => this.do({ type: 'react', seat, card: cardIn(this.s, seat, name) });
  legend = (seat: string, target: string) => this.do({ type: 'playLegend', seat, target });
  jack = (play: boolean) => this.do({ type: 'jack', play });
  regroup = () => this.do({ type: 'regroup', side: 'ПИРАТЫ' });
  sell = (seat: string, name: string) => this.do({ type: 'sell', seat, card: cardIn(this.s, seat, name) });
  end = () => this.do({ type: 'endTurn', side: this.s.active });
  /** Nobody plays more Reactions in the open window. */
  noMore = () => (this.s.pending?.kind === 'reactions' ? this.do({ type: 'closeWindow' }) : this);
  hit = () => {
    const e = [...this.events].reverse().find((x) => x.type === 'hit');
    return e?.type === 'hit' ? e.damage : null;
  };
  hull = (code: string) => (this.s.ships[code].sunk ? 0 : this.s.ships[code].tracks.hull);
  hulls = () => ['Ж', 'М', 'И', 'Г'].map(this.hull).join(' ');
  powder = () => `${this.s.teams['ПИРАТЫ'].powder}:${this.s.teams['КОМПАНИЯ'].powder}`;
  hand = (seat: string) => namesOf(this.s.ships[seat].hand);
  sea = () => data.sea.find((c) => seaCode(c.key) === this.s.sea!.current)!.name;
}

type Foe = 'И' | 'Г';
/** Turn 1, what the guests agree on: «план Бороды» — fire and boarding, «план Джека» — the barrels at one of the ships. */
type First = 'борода' | 'бочки И' | 'бочки Г';
/** Turn 1, the last Powder: kept for a rainy day, or the Pearl fires it. */
type Last = 'сберечь' | 'выстрел';
type Save = 'ветер' | 'борт';
type Final = 'бутылка' | 'бочки';

const begin = () => new Demo(laidOut()).end();

function turn1(d: Demo, first: First, last: Last): Demo {
  // The first Volley at the Dutchman always goes into the water.
  d.volley('М', 'Г', first === 'борода' ? 'Греческий огонь' : undefined).react('Г', 'Уйти на глубину').noMore();
  if (first === 'борода') d.card('М', 'На абордаж!', 'Г').noMore();
  else d.card('Ж', 'Бочки с порохом', first.at(-1)).noMore();
  if (last === 'выстрел' && !d.s.ships['И'].sunk) d.volley('Ж', 'И').noMore();
  return d;
}
/** The Company: grapeshot at the Revenge (the third Soul), then a Volley that would sink the Pearl. */
function turn2(d: Demo, save: Save | null): Demo {
  if (!d.s.ships['Г'].sunk) d.volley('Г', 'М', 'Картечь').noMore();
  if (d.s.ships['И'].sunk) return d;
  d.volley('И', 'Ж', 'Ядра');
  if (save === 'ветер') d.react('Ж', 'Уйти по ветру');
  if (save === 'борт') d.react('М', 'Прикрыть бортом');
  return d.noMore();
}
/** Both Pirates fire at one ship. For the Endeavour they swap places first (free while the Pearl is afloat). */
function turn3(d: Demo, foe: Foe): Demo {
  if (d.s.ships['М'].pos !== d.s.ships[foe].pos) d.regroup();
  d.volley('М', foe, 'Ядра').noMore();
  if (!d.s.ships[foe].sunk) d.volley('Ж', foe).noMore();
  return d;
}
/** The revenge of the ship that is left. */
function turn4(d: Demo, jack: boolean): Demo {
  if (!d.s.ships['Г'].sunk) {
    d.volley('Г', 'Ж').noMore();
    if (d.s.pending?.kind !== 'jack') d.legend('Г', 'Ж').noMore();
  } else {
    d.card('Г', 'Чёрная метка', 'Ж').noMore();
    d.volley('И', 'Ж', 'Залп всей батареей').noMore();
  }
  expect(d.s.pending?.kind).toBe('jack');
  return d.jack(jack).noMore();
}
function turn5(d: Demo, foe: Foe, final: Final): Demo {
  if (d.s.ships['М'].pos !== d.s.ships[foe].pos) d.regroup();
  if (final === 'бочки') {
    d.card('Ж', 'Бочки с порохом', foe).noMore();
    if (!d.s.ships[foe].sunk) d.volley('М', foe).noMore();
  } else {
    if (d.hull(foe) > 3) d.volley('М', foe).noMore();
    d.legend('М', foe).noMore();
  }
  return d;
}

const tracks = (d: Demo, code: string) => {
  const { hull, sails, guns, crew } = d.s.ships[code].tracks;
  return d.s.ships[code].sunk ? 'на дне' : `${hull}/${sails}/${guns}/${crew}`;
};
const other = (foe: Foe): Foe => (foe === 'И' ? 'Г' : 'И');

describe('Показ 21.01, вторая версия: карточка ведущего', () => {
  it('раскладка собирается из одного экземпляра набора и не выше стартовых клеток', () => {
    for (const [code, seat] of Object.entries(LAYOUT)) {
      expect(seat.hand, code).toHaveLength(data.rules.hand);
      const names = [...seat.hand, ...seat.top];
      for (const name of names) {
        expect(names.filter((x) => x === name).length, `${code}: ${name}`).toBeLessThanOrEqual(codesOf(code, name).length);
      }
      const ship = data.ships.find((x) => x.code === code)!;
      for (const track of ['hull', 'sails', 'guns', 'crew'] as const) expect(seat[track]).toBeLessThanOrEqual(ship[track]);
    }
  });

  it('путь А: абордаж, Порох сберегли, прикрыла «Месть», тонет «Голландец», Джек, бутылка', () => {
    const d = begin();
    expect([d.s.round, d.s.active, d.sea(), d.powder()]).toEqual([3, 'ПИРАТЫ', 'Туман', '4:1']);
    expect(['Ж', 'М', 'И', 'Г'].map((c) => tracks(d, c))).toEqual(['4/2/2/3', '8/1/3/3', '5/1/3/2', '6/3/2/3']);
    expect(() => d.volley('М', 'И')).toThrow(RuleError); // Fog: only the ship opposite
    d.volley('М', 'Г', 'Греческий огонь').react('Г', 'Уйти на глубину').noMore();
    expect([tracks(d, 'Г'), d.powder()]).toEqual(['6/3/2/3', '2:0']);
    d.card('М', 'На абордаж!', 'Г').noMore();
    expect([tracks(d, 'Г'), d.powder()]).toEqual(['5/3/2/1', '1:0']);

    d.end();
    expect(d.powder()).toBe('1:3');
    d.volley('Г', 'М', 'Картечь').noMore();
    expect([tracks(d, 'М'), d.s.ships['Г'].souls]).toEqual(['8/1/3/1', 3]);
    d.volley('И', 'Ж', 'Ядра').react('М', 'Прикрыть бортом').noMore();
    expect([d.hit(), d.hulls(), d.powder()]).toEqual([3, '4 5 5 5', '1:1']);

    d.end();
    expect([d.sea(), d.powder()]).toEqual(['Торговый караван', '6:3']);
    d.volley('М', 'Г', 'Ядра').noMore();
    expect([d.hit(), d.hull('Г')]).toEqual([4, 1]);
    d.volley('Ж', 'Г').noMore();
    expect([d.hit(), d.hulls(), d.powder()]).toEqual([2, '4 5 5 0', '4:3']);

    d.end();
    expect([d.powder(), d.hand('И').at(-1)]).toEqual(['4:6', 'Залп всей батареей']);
    d.card('Г', 'Чёрная метка', 'Ж').noMore();
    d.volley('И', 'Ж', 'Залп всей батареей').noMore();
    expect([d.hit(), d.s.pending?.kind]).toEqual([8, 'jack']);
    d.jack(true).noMore();
    expect([tracks(d, 'Ж'), d.s.ships['М'].pos === d.s.ships['И'].pos, d.powder()]).toEqual(['2/2/2/3', true, '2:2']);

    d.end();
    expect([d.sea(), d.powder()]).toEqual(['Буря', '5:2']);
    expect(() => d.legend('М', 'И')).toThrow(RuleError); // Hull 5: too early for the Bottle
    d.volley('М', 'И').noMore();
    expect([d.hit(), d.hull('И')]).toEqual([2, 3]);
    d.legend('М', 'И');
    expect([d.s.winner, d.powder(), d.hulls()]).toEqual(['ПИРАТЫ', '1:2', '2 5 0 0']);
  });

  it('путь Б: бочки под «Голландца», выстрелили последним Порохом, тонет «Индевор», Кракен, бутылка', () => {
    const d = turn1(begin(), 'бочки Г', 'выстрел');
    expect([d.hulls(), d.powder()]).toEqual(['4 8 3 2', '0:0']);
    d.end();
    // Nothing in the Hold: «Уйти по ветру» costs 1 Powder, only the ally can help.
    d.volley('Г', 'М', 'Картечь').noMore().volley('И', 'Ж', 'Ядра');
    expect(d.s.pending?.kind === 'reactions' && d.s.pending.waiting).toEqual(['М']);
    d.react('М', 'Прикрыть бортом').noMore().end();
    expect([d.hulls(), d.powder()]).toEqual(['4 5 3 2', '5:3']);
    turn3(d, 'И');
    expect(d.hulls()).toBe('4 5 0 2');
    expect(tracks(d, 'Г')).toBe('2/3/2/3');
    d.end();
    d.volley('Г', 'Ж').noMore();
    expect([d.hit(), d.hull('Ж')]).toEqual([2, 2]);
    d.legend('Г', 'Ж').noMore();
    expect([d.s.pending?.kind, d.s.ships['Г'].souls]).toEqual(['jack', 0]);
    d.jack(true).noMore();
    expect([tracks(d, 'Ж'), d.s.ships['М'].pos === d.s.ships['Г'].pos]).toEqual(['2/2/2/1', true]);
    d.end().legend('М', 'Г');
    expect(d.s.winner).toBe('ПИРАТЫ');
  });

  it('все сочетания выборов гостей с карточки кончаются победой Пиратов в ходе 5', () => {
    const lines: string[] = [];
    const powder: number[] = [];
    for (const first of ['борода', 'бочки Г'] as First[])
      for (const last of ['сберечь', 'выстрел'] as Last[])
        for (const save of (last === 'сберечь' ? ['ветер', 'борт'] : ['борт']) as Save[])
          for (const foe of ['Г', 'И'] as Foe[])
            for (const jack of [true, false])
              for (const final of (first === 'борода' ? ['бутылка', 'бочки'] : ['бутылка']) as Final[]) {
                const d = turn4(turn3(turn2(turn1(begin(), first, last).end(), save).end(), foe).end(), jack).end();
                expect([d.s.round, d.s.winner]).toEqual([5, null]);
                turn5(d, other(foe), final);
                const line = [first, last, save, foe, jack, final].join(' · ');
                expect(d.s.winner, line).toBe('ПИРАТЫ');
                lines.push(line);
                powder.push(d.s.teams['ПИРАТЫ'].powder);
              }
    expect(lines).toHaveLength(36);
    expect([Math.min(...powder), Math.max(...powder)]).toEqual([0, 3]);
  });

  it('короткий показ начинается с хода 3: раскладка из плана Б', () => {
    const d = turn2(turn1(begin(), 'борода', 'сберечь').end(), 'борт');
    expect(['Ж', 'М', 'И', 'Г'].map((c) => tracks(d, c))).toEqual(['4/2/2/3', '5/1/3/1', '5/1/3/2', '5/3/2/1']);
    expect([d.powder(), d.s.ships['Г'].souls]).toEqual(['1:1', 3]);
    expect(d.hand('М')).toEqual(['Ядра', 'Живые снасти']);
    expect(d.hand('И')).toEqual(['Двойная обшивка', 'Шпион Мерсер', 'Подкрепление флота', 'Картечь']);
    expect(d.hand('Г')).toEqual(['Чёрная метка', 'Сундук мертвеца', 'Вербовка утопленников', 'Прихлоп Билл']);
  });
});

describe('Показ 21.01, вторая версия: гости решили по-своему', () => {
  it('ход 1: бочки под «Индевор», последним Порохом добивают — «Двойная обшивка» спасает, показ идёт дальше', () => {
    const d = begin().volley('М', 'Г').react('Г', 'Уйти на глубину').noMore();
    d.card('Ж', 'Бочки с порохом', 'И').noMore();
    expect(d.hull('И')).toBe(1);
    d.volley('Ж', 'И').react('И', 'Двойная обшивка').noMore();
    expect([d.hit(), d.hull('И')]).toEqual([0, 1]);
    turn2(d.end(), 'борт').end();
    turn4(turn3(d, 'Г').end(), true).end();
    turn5(d, 'И', 'бутылка');
    expect(d.s.winner).toBe('ПИРАТЫ');
  });

  it('ход 2: никто не спас — «Жемчужина» тонет, «Месть» с Джеком на борту всё равно побеждает в ходе 5', () => {
    const d = turn2(turn1(begin(), 'борода', 'сберечь').end(), null).end();
    expect([d.hulls(), d.powder()]).toEqual(['0 8 5 5', '6:3']);
    d.card('Ж', 'Бочки с порохом', 'Г').noMore().volley('М', 'Г').noMore();
    expect([d.hulls(), d.powder()]).toEqual(['0 8 5 0', '3:3']);
    d.end().card('Г', 'Чёрная метка', 'М').noMore();
    d.volley('И', 'М', 'Залп всей батареей').noMore();
    expect([d.hit(), d.hull('М')]).toEqual([7, 1]);
    d.end().regroup().volley('М', 'И').noMore();
    expect([d.hull('И'), d.powder()]).toEqual([3, '4:2']);
    d.legend('М', 'И');
    expect(d.s.winner).toBe('ПИРАТЫ');
  });

  it('ход 4: «Месть» прикрыла от батареи — у неё Корпус 1, «Джек» не понадобился, победа та же', () => {
    const d = turn3(turn2(turn1(begin(), 'борода', 'сберечь').end(), 'ветер').end(), 'Г').end();
    d.card('Г', 'Чёрная метка', 'Ж').noMore().volley('И', 'Ж', 'Залп всей батареей').react('М', 'Прикрыть бортом').noMore();
    expect([d.hit(), d.hulls(), d.s.pending]).toEqual([7, '3 1 5 0', null]);
    turn5(d.end(), 'И', 'бутылка');
    expect(d.s.winner).toBe('ПИРАТЫ');
  });

  it('ход 4: «Уйти по ветру» от залпа «Голландца» — Кракен всё равно топит, на «Джека» и бутылку Пороха хватает', () => {
    const d = turn3(turn2(turn1(begin(), 'борода', 'сберечь').end(), 'борт').end(), 'И').end();
    d.volley('Г', 'Ж').react('Ж', 'Уйти по ветру').noMore();
    expect(d.hull('Ж')).toBe(4);
    d.legend('Г', 'Ж').noMore();
    expect(d.s.pending?.kind).toBe('jack');
    turn5(d.jack(true).noMore().end(), 'Г', 'бутылка');
    expect([d.s.winner, d.powder()]).toEqual(['ПИРАТЫ', '0:5']);
  });

  it('ход 5: двух залпов в бурю не хватает, а недостающий Порох даёт проданная карта', () => {
    const d = turn4(turn3(turn2(turn1(begin(), 'борода', 'сберечь').end(), 'ветер').end(), 'Г').end(), true).end();
    expect(d.powder()).toBe('4:2');
    d.volley('М', 'И').noMore().volley('Ж', 'И').noMore();
    expect([d.hull('И'), d.powder(), d.s.winner]).toEqual([2, '2:2', null]);
    d.sell('Ж', 'Книппели').legend('М', 'И');
    expect(d.s.winner).toBe('ПИРАТЫ');
  });

  it('ход 3: ранняя победа в обе цели — её отменяет «Двойная обшивка»', () => {
    const d = turn2(turn1(begin(), 'бочки Г', 'сберечь').end(), 'борт').end();
    expect([d.hulls(), d.powder()]).toEqual(['4 5 5 2', '6:3']);
    d.volley('М', 'Г').noMore().volley('Ж', 'И');
    const early = new Demo(d.s).noMore();
    expect(early.hulls()).toBe('4 5 3 0');
    expect(early.legend('М', 'И').s.winner).toBe('ПИРАТЫ'); // the game would end two turns too early
    d.react('И', 'Двойная обшивка').noMore();
    expect(d.hulls()).toBe('4 5 5 0');
  });
});

describe('Показ 21.01, вторая версия: 7 минут, начинаем с хода 2', () => {
  /** What PLAN-B-2 says to lay out: turn 1 is over, «Туман» lies open, the Company goes next. */
  const SHORT: Record<string, Seat> = {
    Ж: { ...LAYOUT['Ж'] },
    М: { ...LAYOUT['М'], hand: ['Прикрыть бортом', 'Ядра', 'Живые снасти'] },
    И: { ...LAYOUT['И'] },
    Г: { ...LAYOUT['Г'], hull: 5, crew: 1, hand: ['Картечь', 'Чёрная метка', 'Сундук мертвеца', 'Вербовка утопленников'] },
  };
  const short = () => {
    const s = passTo(newGame({ sea: true, legends: true }), 'ПИРАТЫ');
    s.round = 3;
    for (const [code, seat] of Object.entries(SHORT)) {
      const ship = s.ships[code];
      Object.assign(ship.tracks, { hull: seat.hull, sails: seat.sails, guns: seat.guns, crew: seat.crew });
      const free = deckCards(data, code).map((c) => c.code);
      const take = (names: string[]) => names.map((name) => free.splice(free.findIndex((c) => nameOf(c) === name), 1)[0]);
      ship.hand = take(seat.hand);
      ship.deck = [...take(seat.top), ...free];
      ship.discard = [];
      ship.plans = [];
    }
    s.ships['И'].legend = false;
    s.ships['Г'].souls = SOULS;
    s.teams['ПИРАТЫ'].powder = 1;
    s.teams['КОМПАНИЯ'].powder = 0;
    const [fog, ...top] = SEA.top.map(seaCode);
    const all = [...s.sea!.deck, ...s.sea!.discard, s.sea!.current!];
    s.sea = { deck: [...top, ...all.filter((c) => ![...top, fog].includes(c))], discard: [], current: fog };
    expect(brokenInvariants(s)).toEqual([]);
    return new Demo(s).end();
  };

  it('раскладка даёт ход 2 карточки, и все 16 сочетаний выборов кончаются победой в ходе 5', () => {
    const d0 = short();
    expect([d0.s.active, d0.sea(), d0.powder(), d0.hulls()]).toEqual(['КОМПАНИЯ', 'Туман', '1:3', '4 8 5 5']);
    let n = 0;
    for (const save of ['ветер', 'борт'] as Save[])
      for (const foe of ['Г', 'И'] as Foe[])
        for (const jack of [true, false])
          for (const final of ['бутылка', 'бочки'] as Final[]) {
            const d = turn4(turn3(turn2(short(), save).end(), foe).end(), jack).end();
            expect([d.s.round, d.s.winner]).toEqual([5, null]);
            turn5(d, other(foe), final);
            expect(d.s.winner, [save, foe, jack, final].join(' · ')).toBe('ПИРАТЫ');
            n += 1;
          }
    expect(n).toBe(16);
  });
});

describe('Показ 21.01, вторая версия: карт не хватает', () => {
  it('нет «Чёрной метки»: батарея одна даёт 6 урона, «Жемчужина» всё равно тонет', () => {
    const d = turn3(turn2(turn1(begin(), 'борода', 'сберечь').end(), 'борт').end(), 'Г').end();
    d.volley('И', 'Ж', 'Залп всей батареей').noMore();
    expect([d.hit(), d.s.pending?.kind]).toEqual([6, 'jack']);
  });

  it('у «Мести» нет «Ядер» в ходе 3: «Греческий огонь» даёт тот же урон 4, «Голландец» тонет', () => {
    const d = turn2(turn1(begin(), 'бочки Г', 'сберечь').end(), 'ветер').end();
    d.volley('М', 'Г', 'Греческий огонь').noMore();
    expect([d.hit(), d.hull('Г')]).toEqual([4, 0]);
  });
});
