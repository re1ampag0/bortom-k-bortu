// Proba «Командные Легенды» (src/engine/legendy.ts, docs/rules-2/legenda/pasporta.md): off — the main game; on — each
// Legend does what its text says, nothing secret reaches the enemy, the bots play every pair to the end.
import { describe, expect, it } from 'vitest';
import { createGame, type GameOptions } from '../src/engine/engine';
import { legendyActions } from '../src/engine/hints';
import { LEGENDY, LEGENDY_N, LEGENDY_POWERS, LEGENDY_TEXT } from '../src/engine/legendy';
import { describe as describeLog } from '../src/engine/log';
import { playGame, runSims } from '../src/engine/sim/sim';
import type { Action, GameState, LegendyKind } from '../src/engine/state';
import type { Side } from '../src/engine/types';
import { HIDDEN, eventsFor, viewFor } from '../src/engine/view';
import { refusal } from '../server/permissions';
import { cleanSettings } from '../server/rooms';
import { DEFAULT_ROOM_SETTINGS } from '../src/net/protocol';
import { Table } from '../server/table';
import { act, cardsByOwner, data, declineAll, newGame, passTo, setHand } from './helpers';

/** A game with these Legends, the scales full, the turn of `side`; Ж opposite И, М opposite Г. */
function ready(side: Side, p: LegendyKind, c: LegendyKind): GameState {
  let s = newGame({ proby: ['legendy'], legendy: { ПИРАТЫ: p, КОМПАНИЯ: c } });
  if (side === 'КОМПАНИЯ') s = passTo(s, side);
  s.leg!.scale = { ...s.leg!.need };
  s.teams.ПИРАТЫ.powder = 5;
  s.teams.КОМПАНИЯ.powder = 5;
  return s;
}
const sideOf = (k: LegendyKind): Side => (LEGENDY.ПИРАТЫ.includes(k) ? 'ПИРАТЫ' : 'КОМПАНИЯ');
const game = (k: LegendyKind) => ready(sideOf(k), sideOf(k) === 'ПИРАТЫ' ? k : 'depth', sideOf(k) === 'КОМПАНИЯ' ? k : 'boarding');
const pick = (s: GameState, seat: string, cards: string[]) => act(s, { type: 'choose', seat, cards });
const other = (side: Side): Side => (side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ');

describe('without the key', () => {
  it('there is no team Legend, the ships keep theirs and the games are the same', () => {
    const s = newGame();
    expect('leg' in s).toBe(false);
    expect(Object.values(s.ships).every((x) => x.legend)).toBe(true);
    expect(() => act(s, { type: 'legendy', seat: 'Ж', target: 'И' })).toThrow('нет');
    // Counted before the proba; the 46.5 % of 3000 games is checked by `npm run sim:check` (CI).
    expect(runSims(data, { games: 60, seed: 1 }).wins).toEqual({ ПИРАТЫ: 35, КОМПАНИЯ: 25, НИЧЬЯ: 0 });
  });
  it('«Первая партия» has no team Legends', () => {
    expect(createGame(data, { seed: 1, variant: 'first', proby: ['legendy'] }).state.leg).toBeUndefined();
  });
});

describe('the scale', () => {
  it('one Legend for a team, the ships keep theirs; an unknown pick is the first of the list', () => {
    const s = newGame({ proby: ['legendy'], legendy: { ПИРАТЫ: 'depth' } as GameOptions['legendy'] });
    expect(s.leg!.pick).toEqual({ ПИРАТЫ: 'boarding', КОМПАНИЯ: 'depth' });
    expect(Object.values(s.ships).every((x) => x.legend)).toBe(true);
  });
  it('+1 at the start of the own turn and +1 for every 3 Hull one ship has lost; the rest is kept', () => {
    let s = newGame({ proby: ['legendy'] });
    expect(s.leg!.scale).toEqual({ ПИРАТЫ: 1, КОМПАНИЯ: 0 });
    setHand(s, 'И', []);
    setHand(s, 'Г', []);
    // «Месть» at the diagonal: 2, the Pearl opposite: 2 + 1 for the joint volley — 5 Hull in all.
    s = declineAll(act(s, { type: 'volley', ship: 'М', target: 'И' }).state);
    const lost = 12 - s.ships['И'].tracks.hull;
    expect(s.leg!.scale.КОМПАНИЯ).toBe(Math.floor(lost / 3));
    expect(s.leg!.lost['И']).toBe(lost % 3);
    s = passTo(s, 'КОМПАНИЯ');
    expect(s.leg!.scale.КОМПАНИЯ).toBe(Math.floor(lost / 3) + 1);
  });
  it('a power needs its price and one card play, and takes the price off the scale', () => {
    const s = game('flag');
    s.leg!.scale.ПИРАТЫ--;
    expect(() => act(s, { type: 'legendy', seat: 'Ж', target: 'Ж' })).toThrow('Шкала');
    s.leg!.scale.ПИРАТЫ++;
    const r = act(s, { type: 'legendy', seat: 'Ж', target: 'М' }).state;
    expect(r.leg!.scale.ПИРАТЫ).toBe(0);
    expect(r.turn.played['Ж']).toBe(1);
    expect(() => act(r, { type: 'legendy', seat: 'Ж', target: 'Ж' })).toThrow('Шкала');
  });
});

describe('«На абордаж всей командой»', () => {
  const start = () => {
    const s = game('boarding');
    setHand(s, 'Ж', ['Ядра', 'Уйти по ветру']);
    setHand(s, 'М', ['Ядра']);
    setHand(s, 'И', ['Ядра', 'Картечь']);
    setHand(s, 'Г', ['Ядра']);
    return s;
  };
  it('only the ship opposite, instead of the Volley; the fists are secret until all are filled', () => {
    const s = start();
    expect(() => act(s, { type: 'legendy', seat: 'Ж', target: 'Г' })).toThrow('напротив');
    let r = act(s, { type: 'legendy', seat: 'Ж', target: 'И' }).state;
    expect(() => pick(r, 'М', [...s.ships['М'].hand, 'Ж-1'])).toThrow();
    r = pick(r, 'Ж', s.ships['Ж'].hand.slice(0, 2)).state;
    r = pick(r, 'М', []).state;
    const enemy = viewFor(r, ['И']).pending;
    expect(enemy?.kind === 'choice' && enemy.picks).toEqual({ Ж: HIDDEN, М: HIDDEN });
    expect(r.ships['Ж'].hand).toEqual(s.ships['Ж'].hand);
    expect(() => act(declineAll(r), { type: 'volley', ship: 'Ж', target: 'И' })).toThrow('Залп');
  });
  it('the stronger Pirates: 4 Hull, 1 Crew, the dearest card; fewer cards at the next draw', () => {
    const s = start();
    let r = act(s, { type: 'legendy', seat: 'Ж', target: 'И' }).state;
    const mine = s.ships['Ж'].hand.slice(0, 2);
    const theirs = s.ships['И'].hand.slice(0, 1);
    r = pick(r, 'Ж', mine).state;
    r = pick(r, 'М', []).state;
    r = pick(r, 'Г', []).state;
    const end = pick(r, 'И', theirs);
    r = end.state;
    // 3 + 2 against 2 + 1.
    expect(r.ships['И'].tracks).toMatchObject({ hull: 12 - LEGENDY_N.boardHull, crew: 1 });
    expect(r.ships['Ж'].hand).toContain(theirs[0]);
    expect(r.ships['Ж'].discard).toEqual(expect.arrayContaining(mine));
    expect(r.leg!.less).toEqual({ Ж: 2, И: 1 });
    expect(describeLog(data, s, null, end.events, 0).map((l) => l.text).join(' ')).toContain('абордаж удался');
    r = passTo(r, 'КОМПАНИЯ');
    // 1 card left in the hand, the draw up to 5 is one card shorter.
    expect(r.ships['И'].hand).toHaveLength(data.rules.hand - 1);
  });
  it('the weaker lose 2 Crew and a card; equal — 1 Crew each', () => {
    const s = start();
    let r = act(s, { type: 'legendy', seat: 'Ж', target: 'И' }).state;
    r = pick(r, 'Ж', []).state;
    r = pick(r, 'М', s.ships['М'].hand).state;
    r = pick(r, 'И', s.ships['И'].hand).state;
    const lost = pick(r, 'Г', s.ships['Г'].hand).state;
    expect(lost.ships['Ж'].tracks.crew).toBe(1);
    expect(lost.ships['И'].hand).toContain(s.ships['М'].hand[0]);
    const even = pick(r, 'Г', []).state;
    expect([even.ships['Ж'].tracks.crew, even.ships['И'].tracks.crew]).toEqual([2, 1]);
  });
});

describe('«Ложный флаг»', () => {
  it('cancels the first Volley at its ship; the enemy never sees where it lies', () => {
    const s = game('flag');
    for (const x of ['Ж', 'М', 'И', 'Г']) setHand(s, x, []);
    const played = act(s, { type: 'legendy', seat: 'М', target: 'Ж' });
    let r = played.state;
    expect(viewFor(r, ['И']).leg!.flag).toBe(HIDDEN);
    expect(viewFor(r, ['М']).leg!.flag).toBe('Ж');
    const seen = eventsFor(r, ['И'], played.events).find((e) => e.type === 'legendy');
    expect(seen).toMatchObject({ what: 'played', target: null });
    r = passTo(r, 'КОМПАНИЯ');
    for (const x of ['Ж', 'М', 'И', 'Г']) setHand(r, x, []);
    // A Volley at the other ship: the window opens too (it must not tell), but there is nothing to open.
    const blank = act(r, { type: 'volley', ship: 'Г', target: 'М' }).state;
    expect(blank.pending?.kind).toBe('reactions');
    expect(() => act(blank, { type: 'legendyAnswer', seat: 'М' })).toThrow('пустышка');
    const powder = r.teams.КОМПАНИЯ.powder;
    r = act(r, { type: 'volley', ship: 'И', target: 'Ж' }).state;
    r = act(r, { type: 'legendyAnswer', seat: 'Ж' }).state;
    expect(r.pending).toBeNull();
    expect(r.ships['Ж'].tracks.hull).toBe(9);
    expect(r.teams.КОМПАНИЯ.powder).toBe(powder - 1);
    expect(r.leg!.flag).toBeUndefined();
  });
  it('does not work at the second Volley at the ship and goes at the next Pirates’ turn', () => {
    let r = act(game('flag'), { type: 'legendy', seat: 'М', target: 'Ж' }).state;
    r = passTo(r, 'КОМПАНИЯ');
    r = declineAll(act(r, { type: 'volley', ship: 'И', target: 'Ж' }).state);
    r = act(r, { type: 'volley', ship: 'Г', target: 'Ж' }).state;
    expect(() => act(r, { type: 'legendyAnswer', seat: 'Ж' })).toThrow('уже попали');
    expect('flagDead' in viewFor(r, ['И']).leg!).toBe(false);
    expect(passTo(r, 'ПИРАТЫ').leg!.flag).toBeUndefined();
  });
});

describe('the server and the empty hands', () => {
  it('«Ложный флаг»: the action itself does not tell the enemy or a spectator where the flag lies', () => {
    const t = new Table(data, { seed: 1, positions: { ПИРАТЫ: ['Ж', 'М'], КОМПАНИЯ: ['И', 'Г'] }, sea: false, proby: ['legendy'], legendy: { ПИРАТЫ: 'flag', КОМПАНИЯ: 'depth' } }, { ...DEFAULT_ROOM_SETTINGS }, [], {} as never, () => {});
    t.state.leg!.scale.ПИРАТЫ = LEGENDY_N.flag;
    expect(t.act({ type: 'legendy', seat: 'Ж', target: 'М' })).toBeNull();
    const { last } = t as unknown as { last: Record<string, { action: Action; events: unknown[] }> };
    const seen = Object.entries(last).map(([key, x]) => [key, (x.action as { target?: string }).target]);
    expect(seen.length).toBeGreaterThan(2);
    for (const [key, target] of seen) expect([key, target]).toEqual([key, key === 'ПИРАТЫ' ? 'М' : undefined]);
  });
  it('«На абордаж»: nobody has a card — the fists open at once and the turn goes on', () => {
    const s = game('boarding');
    for (const x of ['Ж', 'М', 'И', 'Г']) setHand(s, x, []);
    const r = act(s, { type: 'legendy', seat: 'Ж', target: 'И' }).state;
    expect(r.pending).toBeNull();
    expect(passTo(r, 'КОМПАНИЯ').active).toBe('КОМПАНИЯ');
  });
});

describe('«Шлюпка мстителей»', () => {
  const sent = () => {
    const s = game('boat');
    expect(() => act(s, { type: 'legendy', seat: 'М', target: 'И' })).toThrow('капитан');
    s.ships['М'].sunk = true;
    s.ships['М'].tracks.hull = 0;
    s.queue = [];
    let r = act(s, { type: 'legendy', seat: 'М', target: 'И' }).state;
    r = act(r, { type: 'endTurn', side: 'ПИРАТЫ' }).state;
    while (r.pending?.kind === 'reactions') r = act(r, { type: 'noReaction', seat: r.pending.waiting[0] }).state;
    return r;
  };
  it('waits until the Company has drawn, then asks its player', () => {
    const r = sent();
    expect(r.pending).toMatchObject({ kind: 'choice', what: 'boat', waiting: ['И'] });
    expect(r.ships['И'].hand).toHaveLength(data.rules.hand);
    expect(viewFor(r, ['И']).pending).toMatchObject({ options: ['catch', 'endure'] });
  });
  it('caught — the ship does not fire this turn; endured — the captain takes 2 cards of the hand he sees', () => {
    const r = sent();
    const caught = pick(r, 'И', ['catch']).state;
    expect(() => act(caught, { type: 'volley', ship: 'И', target: 'Ж' })).toThrow();
    const open = pick(r, 'И', ['endure']).state;
    expect(open.pending).toMatchObject({ what: 'boatTake', waiting: ['М'] });
    const company = viewFor(open, ['Г'], { allyHands: false }).pending;
    expect(company?.kind === 'choice' && company.options.every((c) => c === HIDDEN)).toBe(true);
    const two = open.ships['И'].hand.slice(0, 2);
    const taken = pick(open, 'М', two).state;
    expect(taken.ships['М'].hand).toEqual(expect.arrayContaining(two));
    expect(taken.ships['И'].hand).toHaveLength(data.rules.hand - 2);
  });
});

describe('«Удар из глубины»', () => {
  const below = () => {
    const s = game('depth');
    expect(() => act(s, { type: 'legendy', seat: 'И' })).toThrow('Нырять');
    const r = act(s, { type: 'legendy', seat: 'Г' }).state;
    expect(r.teams.КОМПАНИЯ.powder).toBe(s.teams.КОМПАНИЯ.powder - 1);
    return passTo(r, 'ПИРАТЫ');
  };
  it('strikes the shooter first: Guns + 2; a sunk shooter does not fire', () => {
    const s = below();
    for (const x of ['Ж', 'М', 'И', 'Г']) setHand(s, x, []);
    s.ships['М'].tracks.hull = 4;
    let r = act(s, { type: 'volley', ship: 'М', target: 'И' }).state;
    expect(r.pending).toMatchObject({ kind: 'reactions', waiting: ['Г'] });
    r = act(r, { type: 'legendyAnswer', seat: 'Г' }).state;
    expect(r.ships['М'].sunk).toBe(true);
    expect(r.ships['И'].tracks.hull).toBe(12);
    expect(r.ships['Г'].submerged).toBe(false);
    s.ships['М'].tracks.hull = 11;
    r = declineAll(act(act(s, { type: 'volley', ship: 'М', target: 'И' }).state, { type: 'legendyAnswer', seat: 'Г' }).state);
    expect(r.ships['М'].tracks.hull).toBe(7);
    expect(r.ships['И'].tracks.hull).toBeLessThan(12);
  });
  it('not used: the Powder comes back, no bonus of surfacing', () => {
    const s = below();
    const powder = s.teams.КОМПАНИЯ.powder;
    const r = passTo(s, 'КОМПАНИЯ');
    expect(r.ships['Г']).toMatchObject({ submerged: false, surfaced: false });
    expect(r.teams.КОМПАНИЯ.powder).toBe(powder + 1 + data.econ.income);
    r.leg!.scale.КОМПАНИЯ = r.leg!.need.КОМПАНИЯ;
    expect(() => act(r, { type: 'legendy', seat: 'Г' })).toThrow('два своих хода подряд');
  });
});

describe('«Сигнал с „Индевора“»', () => {
  const given = () => passTo(act(game('order'), { type: 'legendy', seat: 'И', target: 'Ж' }).state, 'ПИРАТЫ');
  it('hits the place, not the ship; the Endeavour may still fire', () => {
    let s = given();
    expect(passTo(s, 'КОМПАНИЯ').ships['Ж'].tracks.hull).toBe(9 - LEGENDY_N.orderHull);
    s = act(s, { type: 'regroup', side: 'ПИРАТЫ' }).state;
    const r = passTo(s, 'КОМПАНИЯ');
    expect([r.ships['Ж'].tracks.hull, r.ships['М'].tracks.hull]).toEqual([9, 11 - LEGENDY_N.orderHull]);
  });
  it('is broken when the Endeavour has lost 6 Hull', () => {
    const s = given();
    s.leg!.order!.lost = LEGENDY_N.orderBreak - 1;
    expect(passTo(structuredClone(s), 'КОМПАНИЯ').ships['Ж'].tracks.hull).toBe(9 - LEGENDY_N.orderHull);
    s.leg!.order!.lost = LEGENDY_N.orderBreak;
    expect(passTo(s, 'КОМПАНИЯ').ships['Ж'].tracks.hull).toBe(9);
  });
});

describe('«Деловое предложение»', () => {
  const offered = () => act(game('deal'), { type: 'legendy', seat: 'И', target: 'М' }).state;
  it('taken: 2 Powder change hands and the ship does not fire in its next turn', () => {
    const s = offered();
    let r = pick(s, 'М', ['take']).state;
    expect([r.teams.КОМПАНИЯ.powder, r.teams.ПИРАТЫ.powder]).toEqual([s.teams.КОМПАНИЯ.powder - 2, s.teams.ПИРАТЫ.powder + 2]);
    r = passTo(r, 'ПИРАТЫ');
    expect(() => act(r, { type: 'volley', ship: 'М', target: 'И' })).toThrow();
    expect(() => act(r, { type: 'volley', ship: 'Ж', target: 'И' })).not.toThrow();
  });
  it('refused: the Guns of the ship at once, at the diagonal 1 less', () => {
    expect(pick(offered(), 'М', ['refuse']).state.ships['М'].tracks.hull).toBe(11 - 2);
  });
});

describe('the site and the server', () => {
  it('the buttons are the moves the engine allows, with a reason when there are none', () => {
    for (const kind of [...LEGENDY.ПИРАТЫ, ...LEGENDY.КОМПАНИЯ]) {
      const s = game(kind);
      const o = legendyActions(s, data, sideOf(kind));
      if (kind === 'boat') expect(o.reason).toContain('капитан');
      else expect(o.actions.length).toBeGreaterThan(0);
      for (const a of o.actions) expect(() => act(s, a)).not.toThrow();
      expect(legendyActions(s, data, other(sideOf(kind))).actions).toEqual([]);
      expect(LEGENDY_TEXT[kind].text.length).toBeGreaterThan(50);
    }
  });
  it('a player plays the Legend with the own ship only; the settings of a room are cleaned', () => {
    const s = game('boarding');
    const a: Action = { type: 'legendy', seat: 'Ж', target: 'И' };
    const ctx = { bots: new Set<never>(), offers: [] };
    expect(refusal(s, data, ['Ж'], a, false, ctx)).toBeNull();
    expect(refusal(s, data, ['М'], a, false, ctx)).not.toBeNull();
    expect(cleanSettings({ legendy: { ПИРАТЫ: 'boat', КОМПАНИЯ: 'nope' } as never }).legendy).toEqual({ ПИРАТЫ: 'boat', КОМПАНИЯ: 'depth' });
  });
});

describe('bot games of every pair', () => {
  for (const p of LEGENDY.ПИРАТЫ) {
    for (const c of LEGENDY.КОМПАНИЯ) {
      it(`${p} against ${c}: both are played, no card is lost, the enemy never sees the flag or a fist`, () => {
        const played = { ПИРАТЫ: 0, КОМПАНИЯ: 0 };
        const deck = JSON.stringify(Object.entries(cardsByOwner(newGame())).map(([k, v]) => [k, v.length]).sort());
        for (let seed = 1; seed <= 25; seed++) {
          playGame(data, seed, 'standard', undefined, {
            proby: ['legendy'],
            legendy: { ПИРАТЫ: p, КОМПАНИЯ: c },
            onEvents: (_b, _a, events, after) => {
              for (const e of events) if (e.type === 'legendy' && e.what === 'played') played[e.side]++;
              expect(JSON.stringify(Object.entries(cardsByOwner(after)).map(([k, v]) => [k, v.length]).sort())).toBe(deck);
              const company = viewFor(after, ['И', 'Г']);
              if (after.leg!.flag) expect(company.leg!.flag).toBe(HIDDEN);
              for (const e of eventsFor(after, ['И', 'Г'], events)) if (e.type === 'legendy' && e.kind === 'flag' && e.what === 'played') expect(e.target).toBeNull();
              const pend = company.pending;
              if (pend?.kind === 'choice' && pend.what === 'fist') for (const seat of ['Ж', 'М']) if (seat in pend.picks) expect(pend.picks[seat]).toBe(HIDDEN);
            },
          });
        }
        expect(played.ПИРАТЫ).toBeGreaterThan(5);
        expect(played.КОМПАНИЯ).toBeGreaterThan(5);
      });
    }
  }
});

describe('three powers of each Legend, each does another thing', () => {
  const bare = (kind: LegendyKind) => {
    const s = game(kind);
    for (const x of ['Ж', 'М', 'И', 'Г']) setHand(s, x, []);
    return s;
  };
  const sunk = (s: GameState, code: string) => {
    s.ships[code].sunk = true;
    s.ships[code].tracks.hull = 0;
  };
  it('a power of another Legend is refused; the cheap one leaves the rest of the scale', () => {
    const s = bare('boarding');
    expect(() => act(s, { type: 'legendy', seat: 'Ж', target: 'И', power: 'spy' })).toThrow('такой силы нет');
    const r = act(s, { type: 'legendy', seat: 'Ж', target: 'И', power: 'hooks' }).state;
    expect(r.leg!.scale.ПИРАТЫ).toBe(LEGENDY_N.boarding - LEGENDY_N.hooks);
    for (const [kind, forces] of Object.entries(LEGENDY_POWERS)) expect([kind, forces.length >= 2, forces.some((x) => x.id === kind)]).toEqual([kind, true, true]);
  });
  it('«Крючья»: the held ship fires only at the holder, until the next Pirates’ turn', () => {
    let s = act(bare('boarding'), { type: 'legendy', seat: 'Ж', target: 'И', power: 'hooks' }).state;
    s = passTo(s, 'КОМПАНИЯ');
    expect(() => act(s, { type: 'volley', ship: 'И', target: 'М' })).toThrow('Крючья');
    expect(() => act(s, { type: 'volley', ship: 'Г', target: 'М' })).not.toThrow();
    expect(() => act(s, { type: 'volley', ship: 'И', target: 'Ж' })).not.toThrow();
    expect(passTo(s, 'ПИРАТЫ').leg!.hooks).toBeUndefined();
  });
  it('«Набег»: Powder and a card instead of damage, the Volley stays', () => {
    const s = bare('boarding');
    setHand(s, 'Ж', ['Ядра', 'Уйти по ветру']);
    let r = act(s, { type: 'legendy', seat: 'Ж', target: 'И', power: 'raid' }).state;
    r = pick(r, 'Ж', [...r.ships['Ж'].hand]).state;
    expect(r.ships['И'].tracks).toMatchObject({ hull: 12, crew: 2 });
    expect([r.teams.ПИРАТЫ.powder, r.teams.КОМПАНИЯ.powder]).toEqual([5 + LEGENDY_N.raidPowder, 5 - LEGENDY_N.raidPowder]);
    expect(() => act(r, { type: 'volley', ship: 'Ж', target: 'И' })).not.toThrow();
  });
  it('«Ложные огни»: the enemy ships change places; «Белый флаг»: no Volleys at the ship', () => {
    const s = bare('flag');
    const at = s.ships['И'].pos;
    const r = act(s, { type: 'legendy', seat: 'Ж', power: 'lights' }).state;
    expect([r.ships['И'].pos, r.ships['Г'].pos]).toEqual([1 - at, at]);
    let w = act(s, { type: 'legendy', seat: 'М', power: 'white' }).state;
    w = passTo(w, 'КОМПАНИЯ');
    expect(() => act(w, { type: 'volley', ship: 'И', target: 'М' })).toThrow('белым флагом');
    expect(() => act(w, { type: 'volley', ship: 'И', target: 'Ж' })).not.toThrow();
    expect(passTo(w, 'ПИРАТЫ').leg!.white).toBeUndefined();
    sunk(s, 'Ж');
    expect(() => act(s, { type: 'legendy', seat: 'М', power: 'white' })).toThrow('Последний');
  });
  it('«Лазутчик»: one card of the hand he sees; «Брандер»: caught or 5 Hull', () => {
    const s = bare('boat');
    sunk(s, 'М');
    setHand(s, 'И', ['Ядра', 'Картечь']);
    let r = act(s, { type: 'legendy', seat: 'М', target: 'И', power: 'spy' }).state;
    expect(viewFor(r, ['Г']).pending).toMatchObject({ options: [HIDDEN, HIDDEN] });
    const card = r.ships['И'].hand[1];
    r = pick(r, 'М', [card]).state;
    expect([r.ships['М'].hand, r.ships['И'].hand.length, r.pending]).toEqual([[card], 1, null]);
    const f = act(act(s, { type: 'legendy', seat: 'М', target: 'И', power: 'fireboat' }).state, { type: 'endTurn', side: 'ПИРАТЫ' }).state;
    expect(pick(f, 'И', ['endure']).state.ships['И'].tracks.hull).toBe(12 - LEGENDY_N.fireHull);
    expect(() => act(pick(f, 'И', ['catch']).state, { type: 'volley', ship: 'И', target: 'Ж' })).toThrow();
  });
  it('«Выстрелить и уйти»: under water after the Volley; «Засада» at the Guns weakens the Volley', () => {
    const s = bare('depth');
    expect(() => act(s, { type: 'legendy', seat: 'Г', power: 'vanish' })).toThrow('Сначала Залп');
    const r = act(declineAll(act(s, { type: 'volley', ship: 'Г', target: 'М' }).state), { type: 'legendy', seat: 'Г', power: 'vanish' }).state;
    expect(r.ships['Г'].submerged).toBe(true);
    let d = passTo(act(s, { type: 'legendy', seat: 'Г' }).state, 'ПИРАТЫ');
    for (const x of ['Ж', 'М', 'И', 'Г']) setHand(d, x, []);
    d = act(d, { type: 'volley', ship: 'М', target: 'И' }).state;
    const [guns, hull] = [d.ships['М'].tracks.guns, d.ships['И'].tracks.hull];
    d = declineAll(act(d, { type: 'legendyAnswer', seat: 'Г', aim: 'guns' }).state);
    expect(d.ships['М'].tracks.guns).toBe(guns - LEGENDY_N.depthGuns);
    // 3 Guns − 2 − the diagonal: the Volley itself comes to nothing.
    expect(d.ships['И'].tracks.hull).toBe(hull - Math.max(0, guns - LEGENDY_N.depthGuns - 1));
  });
  it('«Поднять со дна»: any card of the own discard, openly, also after the Dutchman sank', () => {
    const s = bare('depth');
    s.ships['И'].discard = ['Ядра', 'Картечь'];
    s.ships['Г'].discard = [];
    expect(() => act(s, { type: 'legendy', seat: 'Г', power: 'raise' })).toThrow('Сброс этого корабля пуст');
    sunk(s, 'Г');
    const r = act(s, { type: 'legendy', seat: 'И', power: 'raise' }).state;
    // The discard lies open: the enemy sees the same cards, but does not choose.
    expect(viewFor(r, ['Ж']).pending).toMatchObject({ what: 'raise', waiting: ['И'], options: r.ships['И'].discard });
    const [left, want] = r.ships['И'].discard;
    const done = pick(r, 'И', [want]).state;
    expect([done.ships['И'].hand, done.ships['И'].discard, done.pending]).toEqual([[want], [left], null]);
    expect(done.leg!.scale.КОМПАНИЯ).toBe(LEGENDY_N.depth - LEGENDY_N.raise);
    expect(() => act(done, { type: 'volley', ship: 'И', target: 'Ж' })).not.toThrow();
  });
  it('«Сбить пушки» — the place; «Накрыть море» — both ships, wherever they are', () => {
    const s = bare('order');
    const before = s.ships['М'].tracks.guns;
    const go = (power: 'disarm' | 'sweep') => {
      const r = passTo(act(s, { type: 'legendy', seat: 'И', ...(power === 'disarm' ? { target: 'М' } : {}), power }).state, 'ПИРАТЫ');
      return { hull: [r.ships['Ж'].tracks.hull, r.ships['М'].tracks.hull], after: passTo(r, 'КОМПАНИЯ') };
    };
    expect(go('disarm').after.ships['М'].tracks.guns).toBe(before - LEGENDY_N.disarmGuns);
    const { hull, after } = go('sweep');
    expect([after.ships['Ж'].tracks.hull, after.ships['М'].tracks.hull]).toEqual(hull.map((x) => x - LEGENDY_N.sweepHull));
  });
  it('«Досмотр»: 2 Powder or a card; «Ультиматум»: the whole hand or 4 Hull, instead of the Volley', () => {
    const s = bare('deal');
    setHand(s, 'М', ['Ядра', 'Картечь']);
    const toll = act(s, { type: 'legendy', seat: 'И', target: 'М', power: 'toll' }).state;
    expect(pick(toll, 'М', ['pay']).state.teams).toMatchObject({ ПИРАТЫ: { powder: 3 }, КОМПАНИЯ: { powder: 7 } });
    const look = pick(toll, 'М', ['inspect']).state;
    expect(look.pending).toMatchObject({ what: 'boatTake', waiting: ['И'] });
    expect(pick(look, 'И', [look.ships['М'].hand[0]]).state.ships['И'].hand.length).toBe(1);
    const threat = act(s, { type: 'legendy', seat: 'И', target: 'М', power: 'threat' }).state;
    const hand = pick(threat, 'М', ['hand']).state;
    expect([hand.ships['М'].hand.length, hand.ships['М'].tracks.hull]).toEqual([0, 11]);
    expect(pick(threat, 'М', ['refuse']).state.ships['М'].tracks.hull).toBe(11 - LEGENDY_N.threatHull);
    expect(() => act(hand, { type: 'volley', ship: 'И', target: 'Ж' })).toThrow('уже дал Залп');
  });
  it('the bots play every power', () => {
    const seen = new Set<string>();
    for (const p of LEGENDY.ПИРАТЫ) {
      LEGENDY.КОМПАНИЯ.forEach((c, k) => {
        for (let i = 0; i < 25; i++) {
          playGame(data, 500 + 40 * k + i, 'standard', undefined, { proby: ['legendy'], legendy: { ПИРАТЫ: p, КОМПАНИЯ: c }, onEvents: (_b, _a, events) => events.forEach((e) => e.type === 'legendy' && e.what === 'played' && seen.add(e.power)) });
        }
      });
    }
    expect([...seen].sort()).toEqual(Object.values(LEGENDY_POWERS).flat().map((x) => x.id).sort());
  });
});
