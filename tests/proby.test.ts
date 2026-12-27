// «Пробы» (src/engine/proby.ts): off by default the game is the main one to the last byte; on — the rules and the cards
// of the proba in the engine, the record, the server and the bots.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyAction, createGame } from '../src/engine/engine';
import { deckCards } from '../src/engine/data';
import { PROBY, cleanProby, patchData, probyData, probyFromSearch, probyNames, type Proba } from '../src/engine/proby';
import { runSims } from '../src/engine/sim/sim';
import { viewFor } from '../src/engine/view';
import { cleanSettings } from '../server/rooms';
import { data } from './helpers';

const TEST: Proba[] = [
  { id: 'test-rules', name: 'Правила', note: 'для теста', redesign: { noRegroup: true } },
  { id: 'test-cards', name: 'Карты', note: 'для теста', data: { rules: { hand: 4 }, decks: { Ж: { Ядра: { cost: 3 } } } } },
];
const list = PROBY as Proba[];
const real = PROBY.length;

describe('the list', () => {
  it('has ids fit for the address, each once, with a name and a note', () => {
    expect(new Set(PROBY.map((p) => p.id)).size).toBe(PROBY.length);
    for (const p of PROBY) {
      expect(p.id).toMatch(/^[a-z0-9-]+$/);
      expect(p.name && p.note).toBeTruthy();
    }
  });
  it('changes only what is in the data', () => {
    for (const p of PROBY) if (p.data) expect(() => patchData(data, p.data!)).not.toThrow();
    expect(() => patchData(data, { decks: { Ж: { 'Нет такой': { cost: 1 } } } })).toThrow('Нет такой');
  });
});

describe('without the key', () => {
  it('the state has no trace of the proby and the data is the same object', () => {
    const { state } = createGame(data, { seed: 1 });
    expect('proby' in state).toBe(false);
    expect('redesign' in state).toBe(false);
    expect(createGame(data, { seed: 1, proby: [] }).state).toEqual(state);
    expect(probyData(data, undefined)).toBe(data);
    expect(probyData(data, [])).toBe(data);
  });
  it('60 bot games are the games counted before the proby came', () => {
    // Counted on integration/2026-12 28b4a64; the 46.5 % of 3000 games is checked by `npm run sim:check` (CI).
    expect(runSims(data, { games: 60, seed: 1 }).wins).toEqual({ ПИРАТЫ: 35, КОМПАНИЯ: 25, НИЧЬЯ: 0 });
  });
});

describe('with the key', () => {
  beforeAll(() => void list.push(...TEST));
  afterAll(() => void list.splice(real));

  it('reads the address: no key — null, an unknown id — dropped', () => {
    expect(probyFromSearch('?seed=1')).toBeNull();
    expect(probyFromSearch('?proby')).toEqual([]);
    expect(probyFromSearch('?proby=test-cards, nope ,test-rules')).toEqual(['test-rules', 'test-cards']);
    expect(cleanProby('test-rules')).toEqual([]);
    expect(probyNames(['test-cards'])).toBe('«Карты»');
  });
  it('turns on the rules and the cards; the main data stays', () => {
    const { state } = createGame(data, { seed: 1, proby: ['test-rules', 'test-cards'] });
    expect(state.proby).toEqual(['test-rules', 'test-cards']);
    expect(state.redesign).toEqual({ noRegroup: true });
    expect(state.ships.Ж.hand.length).toBe(4);
    const patched = probyData(data, state.proby);
    expect(deckCards(patched, 'Ж').find((c) => c.name === 'Ядра')!.cost).toBe(3);
    expect(deckCards(data, 'Ж').find((c) => c.name === 'Ядра')!.cost).toBe(0);
    expect(data.proby).toBeUndefined();
    // The same data again, also after a trip to a worker.
    expect(probyData(patched, state.proby)).toBe(patched);
    const clone = structuredClone(patched);
    expect(probyData(clone, state.proby)).toBe(clone);
  });
  it('bots play a game to the end with the cards of the proba', () => {
    const r = runSims(data, { games: 4, seed: 1, proby: ['test-rules', 'test-cards'] });
    expect(r.wins.НИЧЬЯ).toBe(0);
  });
  it('goes over the rules given to the game', () => {
    const { state } = createGame(data, { seed: 1, redesign: { allyCards: true }, proby: ['test-rules'] });
    expect(state.redesign).toEqual({ allyCards: true, noRegroup: true });
  });
  it('the engine refuses by the rules of the proba, from the main data too', () => {
    const { state } = createGame(data, { seed: 1, proby: ['test-rules'] });
    expect(() => applyAction(state, { type: 'regroup', side: state.active }, data)).toThrow();
  });
  it('every player sees which proby are on', () => {
    const { state } = createGame(data, { seed: 1, proby: ['test-rules'] });
    expect(viewFor(state, ['И']).proby).toEqual(['test-rules']);
  });
  it('a game with a proba that is gone is an error, the settings of a room just drop it', () => {
    expect(() => createGame(data, { seed: 1, proby: ['gone'] })).toThrow('gone');
    expect(cleanSettings({ proby: ['gone', 'test-rules'] }).proby).toEqual(['test-rules']);
    expect(cleanSettings({}).proby).toEqual([]);
  });
});
