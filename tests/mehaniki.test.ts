// Proby of «Новые механики» (src/engine/mehaniki.ts, team.ts squadron; docs/rules-2/legenda/pasporta.md 8–13): off — the
// main game; on — each does what its text says and takes its old rule away; nothing secret reaches the enemy.
import { describe, expect, it } from 'vitest';
import { runSims, playGame } from '../src/engine/sim/sim';
import { probyFromSearch } from '../src/engine/proby';
import type { Action, GameState } from '../src/engine/state';
import type { Side } from '../src/engine/types';
import { HIDDEN, eventsFor, viewFor } from '../src/engine/view';
import { refusal } from '../server/permissions';
import { act, cardsByOwner, data, declineAll, newGame, passTo, setHand } from './helpers';

function game(id: string, side: Side = 'ПИРАТЫ'): GameState {
  let s = newGame({ proby: [id] });
  if (side === 'КОМПАНИЯ') s = passTo(s, side);
  s.teams.ПИРАТЫ.powder = 5;
  s.teams.КОМПАНИЯ.powder = 5;
  for (const x of ['Ж', 'М', 'И', 'Г']) setHand(s, x, []);
  return s;
}
/** Different cards of the ship by type (their names, for setHand). */
const of = (ship: string, type: string) => [...new Set(data.decks[ship].filter((c) => c.type === type).map((c) => c.name))];

describe('without the keys', () => {
  it('no trace in the state, the actions are refused, the games are the same', () => {
    const s = newGame();
    expect('mk' in s).toBe(false);
    expect(() => act(s, { type: 'mehanika', what: 'morrow', seat: 'И', card: s.ships['И'].hand[0] })).toThrow();
    expect(() => act(s, { type: 'volley', ship: 'Ж', target: 'И', loot: 'powder' })).toThrow('Пираты');
    expect(() => act(s, { type: 'volley', ship: 'Ж', target: 'И', squad: true })).toThrow('нет');
    expect(runSims(data, { games: 60, seed: 1 }).wins).toEqual({ ПИРАТЫ: 35, КОМПАНИЯ: 25, НИЧЬЯ: 0 });
  });
  it('«?proby=mehaniki» ticks the three', () => {
    expect(probyFromSearch('?proby=mehaniki')).toEqual(['eskadra', 'zavtra', 'bezbiletnik']);
  });
});

describe('«Залп эскадры»', () => {
  it('one Volley of both Guns for 2 Powder, no diagonal; both Volleys are spent', () => {
    let s = game('eskadra');
    s = declineAll(act(s, { type: 'volley', ship: 'М', target: 'И', squad: true }).state);
    expect(s.ships['И'].tracks.hull).toBe(12 - s.ships['М'].tracks.guns - s.ships['Ж'].tracks.guns);
    expect(s.teams.ПИРАТЫ.powder).toBe(3);
    expect(() => act(s, { type: 'volley', ship: 'Ж', target: 'И' })).toThrow('уже дал Залп');
  });
  it('there is no joint +1 any more', () => {
    let s = game('eskadra');
    s = declineAll(act(s, { type: 'volley', ship: 'М', target: 'И' }).state);
    const before = s.ships['И'].tracks.hull;
    s = declineAll(act(s, { type: 'volley', ship: 'Ж', target: 'И' }).state);
    expect(before - s.ships['И'].tracks.hull).toBe(s.ships['Ж'].tracks.guns);
  });
});

describe('«Грабёж»', () => {
  const fire = (s: GameState, loot: 'card' | 'powder', target = 'Г') => act(s, { type: 'volley', ship: 'М', target, loot });
  it('2 less damage, 1 Powder of the enemy; once a turn; the Pirates sell as always', () => {
    let s = game('zavtra');
    s = declineAll(fire(s, 'powder').state);
    expect(s.ships['Г'].tracks.hull).toBe(11 - 1);
    expect(s.teams).toMatchObject({ ПИРАТЫ: { powder: 5 - 1 + 1 }, КОМПАНИЯ: { powder: 4 } });
    expect(() => act(s, { type: 'volley', ship: 'Ж', target: 'И', loot: 'card' })).toThrow('раз в ход');
    setHand(s, 'Ж', of('Ж', 'ПРИКАЗ').slice(0, 1));
    expect(() => act(s, { type: 'sell', seat: 'Ж', card: s.ships['Ж'].hand[0] })).not.toThrow();
  });
  it('«Картечь» stopped by «Морская пехота»: no damage — no loot', () => {
    const s = game('zavtra');
    const seat = data.decks['И'].some((c) => c.name === 'Морская пехота') ? 'И' : 'Г';
    setHand(s, 'М', ['Картечь']);
    setHand(s, seat, ['Морская пехота']);
    let r = act(s, { type: 'volley', ship: 'М', target: 'Г', loot: 'powder', charge: s.ships['М'].hand[0] }).state;
    const powder = r.teams.КОМПАНИЯ.powder;
    r = declineAll(act(r, { type: 'react', seat, card: r.ships[seat].hand[0] }).state);
    expect(r.ships['Г'].tracks).toMatchObject({ hull: 11, crew: 3 });
    expect(r.teams.КОМПАНИЯ.powder).toBeLessThanOrEqual(powder);
    expect(r.teams.ПИРАТЫ.powder).toBeLessThan(5);
  });
  it('a card: only the thief and the robbed team see which one', () => {
    const s = game('zavtra');
    setHand(s, 'Г', of('Г', 'ПРИКАЗ').slice(0, 1));
    const card = s.ships['Г'].hand[0];
    const r = fire(s, 'card');
    expect(r.state.ships['М'].hand).toContain(card);
    expect(r.state.ships['Г'].hand).toEqual([]);
    const stolen = eventsFor(r.state, [], r.events).find((e) => e.type === 'stolen');
    expect(stolen).toMatchObject({ card: HIDDEN });
  });
  it('only the ship opposite; no damage left — no loot, the Volley hits in full', () => {
    const s = game('zavtra');
    expect(() => fire(s, 'powder', 'И')).toThrow('напротив');
    s.ships['М'].tracks.guns = 2;
    const r = declineAll(fire(s, 'powder').state);
    expect(r.ships['Г'].tracks.hull).toBe(9);
    expect(r.teams.КОМПАНИЯ.powder).toBe(5);
  });
});

describe('«Приказ на завтра»', () => {
  const order = data.decks['И'].find((c) => c.type === 'ПРИКАЗ' && c.cost === 1)!;
  let card = '';
  const laid = () => {
    const s = game('zavtra', 'КОМПАНИЯ');
    [card] = setHand(s, 'И', [order.name]);
    return act(s, { type: 'mehanika', what: 'morrow', seat: 'И', card });
  };
  it('paid at once, lies in the open; next turn free and beyond the Crew limit; no Treasury', () => {
    let { state: s } = laid();
    expect(s.teams.КОМПАНИЯ.powder).toBe(4);
    expect(s.ships['И'].hand).toEqual([]);
    expect(viewFor(s, ['Ж']).mk!.morrow!.card).toBe(card);
    expect(() => act(s, { type: 'treasury', ship: 'И' })).toThrow('Казны');
    s = passTo(passTo(s, 'ПИРАТЫ'), 'КОМПАНИЯ');
    expect(s.mk!.ready).toBe(card);
    expect(s.ships['И'].hand).toContain(card);
    expect(() => act(s, { type: 'sell', seat: 'И', card })).toThrow('заплачено');
    s.turn.played['И'] = s.turn.limit['И'];
    s.teams.КОМПАНИЯ.powder = 0;
    const params = JSON.stringify(order.fx).includes('enemy') ? { target: 'Ж' } : {};
    const r = act(s, { type: 'playCard', seat: 'И', card, ...params }).state;
    expect(r.mk!.ready).toBeUndefined();
    expect(r.turn.played['И']).toBe(r.turn.limit['И']);
  });
  it('6 Hull lost break it, 5 do not', () => {
    for (const [lost, kept] of [[5, true], [6, false]] as const) {
      const s = passTo(laid().state, 'ПИРАТЫ');
      s.mk!.morrow!.lost = lost;
      const r = passTo(s, 'КОМПАНИЯ');
      expect(r.ships['И'].hand.includes(card)).toBe(kept);
      expect(r.ships['И'].discard.includes(card)).toBe(!kept);
    }
  });
});

describe('«Безбилетник»', () => {
  /** «Месть» is sunk, its captain holds a card; the Endeavour holds two. */
  const aboard = () => {
    const s = game('bezbiletnik');
    Object.assign(s.ships['М'], { sunk: true, tracks: { ...s.ships['М'].tracks, hull: 0 } });
    setHand(s, 'М', of('М', 'ЗАРЯД').slice(0, 2));
    setHand(s, 'И', of('И', 'ЗАРЯД').slice(0, 2));
    return act(s, { type: 'mehanika', what: 'board', seat: 'М', target: 'И' }).state;
  };
  it('swaps a card at once; nobody but him sees the hand and the card he leaves', () => {
    const s = aboard();
    const give = s.ships['М'].hand[0];
    const want = s.ships['И'].hand[1];
    const r = act(s, { type: 'mehanika', what: 'swap', seat: 'М', card: give }).state;
    const seen = viewFor(r, ['Ж']).pending;
    expect(JSON.stringify(seen)).not.toContain(want);
    const enemy = JSON.stringify(viewFor(r, ['И', 'Г']).pending);
    expect(enemy).not.toContain(give);
    const done = act(r, { type: 'choose', seat: 'М', cards: [want] }).state;
    expect(done.ships['М'].hand).toContain(want);
    expect(done.ships['И'].hand).toContain(give);
    expect(done.pending).toBeNull();
    expect(() => act(done, { type: 'mehanika', what: 'wet', seat: 'М', card: want })).toThrow('занят');
  });
  it('on board he plays nothing for the ally; wet Charges last one turn of the ship', () => {
    let s = aboard();
    const [a, b] = s.ships['М'].hand;
    expect(() => act(s, { type: 'volley', ship: 'Ж', target: 'И', charge: a, chargeFrom: 'М' })).toThrow('вражеском');
    s = passTo(act(s, { type: 'mehanika', what: 'wet', seat: 'М', card: b }).state, 'КОМПАНИЯ');
    const charge = s.ships['И'].hand[0];
    s.teams.КОМПАНИЯ.powder = 8;
    expect(() => act(s, { type: 'volley', ship: 'И', target: 'Ж', charge })).toThrow('подмочены');
    expect(passTo(s, 'ПИРАТЫ').mk!.wet).toBeUndefined();
  });
  it('is caught for one card play of that ship; goes home when the ship sinks', () => {
    const s = passTo(aboard(), 'КОМПАНИЯ');
    expect(() => act(s, { type: 'mehanika', what: 'catch', seat: 'Г' })).toThrow('нет');
    const r = act(s, { type: 'mehanika', what: 'catch', seat: 'И' }).state;
    expect(r.mk!.stow).toBeUndefined();
    expect(r.turn.played['И']).toBe(1);
    // The crew knows him now: this ship no more, the other one still.
    const next = passTo(r, 'ПИРАТЫ');
    expect(() => act(next, { type: 'mehanika', what: 'board', seat: 'М', target: 'И' })).toThrow('уже поймали');
    expect(() => act(next, { type: 'mehanika', what: 'board', seat: 'М', target: 'Г' })).not.toThrow();
  });
});

describe('«Починка всей командой» (a prototype, not in the list)', () => {
  it('2 cells and the Fires instead of the Volley; no Reactions; not two turns in a row', () => {
    let s = newGame({ redesign: { mend: true } });
    Object.assign(s.ships['Ж'], { fires: 2 });
    s.ships['Ж'].tracks.hull = 5;
    const mend: Action = { type: 'mehanika', what: 'mend', seat: 'Ж', tracks: ['hull', 'hull'] };
    s = act(s, mend).state;
    expect(s.ships['Ж']).toMatchObject({ fires: 0, tracks: { hull: 7 } });
    expect(s.mk!.quiet).toEqual(['Ж']);
    expect(() => act(s, { type: 'volley', ship: 'Ж', target: 'И' })).toThrow('уже дал Залп');
    s = passTo(passTo(s, 'КОМПАНИЯ'), 'ПИРАТЫ');
    expect(s.mk!.quiet).toEqual([]);
    s.ships['Ж'].tracks.hull = 5;
    expect(() => act(s, mend)).toThrow('подряд');
  });
});

describe('the bots and the server', () => {
  it('a player does it only with the own ship', () => {
    const s = newGame({ proby: ['bezbiletnik'] });
    const a: Action = { type: 'mehanika', what: 'board', seat: 'М', target: 'И' };
    const ctx = { bots: new Set<string>(), offers: [] } as unknown as Parameters<typeof refusal>[5];
    expect(refusal(s, data, ['Ж'], a, false, ctx)).toBeTruthy();
    expect(refusal(s, data, ['М'], a, false, ctx)).toBeNull();
  });
  it('all three together: the games end, no card is lost, each is played', () => {
    const seen = new Set<string>();
    const whole = cardsByOwner(newGame());
    for (let seed = 1; seed <= 40; seed++) {
      playGame(data, seed, 'standard', undefined, {
        proby: ['eskadra', 'zavtra', 'bezbiletnik'],
        onEvents: (_b, _a, events, after) => {
          for (const e of events) if (e.type === 'mehanika' || e.type === 'teamFx') seen.add(e.what);
          const laid = after.mk?.morrow ? 1 : 0;
          const count = (s: GameState) => Object.values(cardsByOwner(s)).reduce((n: number, x) => n + (Array.isArray(x) ? x.length : Number(x)), 0);
          if (!after.pending && !after.card) expect(count(after) + laid).toBe(Object.values(whole).reduce((n: number, x) => n + (Array.isArray(x) ? x.length : Number(x)), 0));
        },
      });
    }
    expect([...seen].sort()).toEqual(['board', 'broken', 'catch', 'home', 'loot', 'morrow', 'ready', 'squadron', 'swap', 'wet'].filter((x) => x !== 'home'));
  });
});
