// «?nabor=» (docs/tasks/mehaniki-nabory.md): every new mechanic is its own switch, any set of them goes on together, and
// the old proby made of several mechanics play as before they were divided.
import { describe, expect, it } from 'vitest';
import { BALANS_CARDS, balansCards } from '../src/engine/balansCards';
import { applyAction, createGame } from '../src/engine/engine';
import { PROBY, parseNabor, patchData, probyData, probyFromSearch, probyNames, probyParts, probyRedesign } from '../src/engine/proby';
import { seaGameRedesign } from '../src/engine/seaPlay';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame, runSims } from '../src/engine/sim/sim';
import { sideCoverRefusal } from '../src/engine/rules2';
import { createRng } from '../src/engine/rng';
import type { GameState } from '../src/engine/state';
import { regroupRefusal } from '../src/engine/turn';
import { cleanSettings } from '../server/rooms';
import { act, data, passTo, POSITIONS, setHand } from './helpers';

const cards = Object.keys(BALANS_CARDS);
const parts = (id: string) => PROBY.find((p) => p.id === id)!.parts!;
const refusals = (s: GameState) => ({ s, data, rng: createRng(1), events: [] });

describe('the old addresses', () => {
  it('tick the same proby as before', () => {
    expect(probyFromSearch('?proby=balans')).toEqual(['balans']);
    expect(probyFromSearch('?proby=legendy')).toEqual(['legendy']);
    expect(probyFromSearch('?proby=pole')).toEqual(['pole']);
    expect(probyFromSearch('?proby=mehaniki')).toEqual(['eskadra', 'zavtra', 'bezbiletnik']);
  });

  it('turn on the rules and the cards they had in one piece', () => {
    expect(probyRedesign(['balans'])).toEqual({
      sideCover: { cost: 0, pearlFree: true, lone: 1, loneCut: 2, side: 'ПИРАТЫ', free: true, pair: true, alone: true },
      perekos: { surfaceReact: 'swap' },
      balans: { signal: 'always' },
    });
    expect(probyRedesign(['zavtra'])).toEqual({ loot: true, morrow: true });
    expect(probyRedesign(['pole'])).toEqual({ pole: { bow: true, galleon: true, maelpool: true } });
    const was = patchData(data, balansCards(cards));
    const now = probyData(data, ['balans']);
    expect(now.decks).toEqual(was.decks);
    expect(now.ships.find((x) => x.code === 'Ж')!.abilities.find((a) => a.name === 'Быстрее ветра')!.text).toContain('когда он объявил Залп');
    expect(now.ships.find((x) => x.code === 'Г')!.abilities.find((a) => a.name === 'Погружение')!.text).toContain('Перестроиться под ним можно');
  });

  it('«Живое поле» is the same on every map', () => {
    for (const map of ['open-sea', 'archipelago', 'fort-strait', 'hex-windward']) {
      const field = (o: object) => createGame(data, { seed: 1, seaMap: map, ...o }).state.redesign!.field;
      expect(field({ proby: ['pole'] })).toEqual(createGame(data, { seed: 1, redesign: { ...seaGameRedesign(map), pole: true } }).state.redesign!.field);
      expect(field({ proby: ['bort'] })!.sea).toMatchObject({ bow: { rake: 1, chase: 1 } });
      expect(field({ proby: ['bort'] })!.sea!.mech).toBeUndefined();
      expect(field({ proby: ['galeon', 'vodovorot'] })!.sea!.bow).toBeUndefined();
    }
    expect(createGame(data, { seed: 1, seaMap: 'open-sea', proby: ['galeon'] }).state.redesign!.field!.sea!.mech).toEqual(['galleon']);
    expect(createGame(data, { seed: 1, seaMap: 'open-sea', proby: ['vodovorot'] }).state.redesign!.field!.sea!.mech).toBeUndefined();
  });

  it('play the games counted before the proby were divided', () => {
    // [the Pirates' wins, rounds, actions] of 60 games on integration/2026-12 18f107f. When the base bot is changed on
    // purpose, these are counted anew; otherwise a saved link plays another game than it did.
    const count = (proby: string[], map?: string) => {
      const sum = [0, 0, 0];
      for (const seed of labSeeds(1, 60)) {
        const g = playGame(data, seed, 'standard', undefined, { proby, ...(map ? { redesign: seaGameRedesign(map) } : {}) });
        [Number(g.winner === 'ПИРАТЫ'), g.rounds, g.actions].forEach((n, i) => (sum[i] += n));
      }
      return sum;
    };
    expect(count(['balans'])).toEqual([29, 269, 3802]);
    expect(count(['zavtra'])).toEqual([28, 289, 4157]);
    expect(count(['pole'], 'open-sea')).toEqual([34, 291, 4522]);
    expect(count(['pole'], 'archipelago')).toEqual([33, 270, 4321]);
  }, 60_000);

  it('a proba and the set of its parts are the same games', () => {
    for (const id of ['balans', 'zavtra']) {
      const play = (proby: string[]) => {
        const log: string[] = [];
        for (let seed = 1; seed <= 6; seed++) playGame(data, seed, 'standard', undefined, { proby, onEvents: (_b, a, e) => log.push(JSON.stringify([a, e])) });
        return log;
      };
      expect(play(parts(id))).toEqual(play([id]));
    }
  });
});

describe('«?nabor»', () => {
  it('ticks single mechanics: a proba of several gives its parts, a group its words, each once', () => {
    expect(probyFromSearch('?nabor=signal, mesta,mesta')).toEqual(['mesta', 'signal']);
    expect(probyFromSearch('?nabor')).toEqual([]);
    expect(probyFromSearch('?nabor=balans')!.sort()).toEqual([...parts('balans')].sort());
    expect(probyFromSearch('?nabor=mehaniki')).toEqual(['eskadra', 'bezbiletnik', 'grabezh', 'prikaz-zavtra']);
    expect(probyFromSearch('?nabor=karty')).toHaveLength(9);
    expect(probyFromSearch('?proby=pole&nabor=signal')).toEqual(['pole', 'signal']);
    expect(probyFromSearch('?seed=1')).toBeNull();
  });

  it('names the words it does not know', () => {
    expect(parseNabor('signal,singal,mesto')).toEqual({ ids: ['signal'], unknown: ['singal', 'mesto'] });
    expect(parseNabor('')).toEqual({ ids: [], unknown: [] });
  });

  it('the note before the game stays short', () => {
    expect(probyNames(['mesta', 'signal'])).toBe('«Поменяться под Залпом», «Легенда по сигналу»');
    expect(probyNames(probyFromSearch('?nabor=balans,mech')!)).toBe('«Баланс: стороны и карты», «Меч Тритона: столкнуть корабли»');
    expect(probyNames(probyFromSearch('?nabor=karty,mesta,odinokiy,signal')!)).toBe('«Девять карт», «Поменяться под Залпом», «Уйти из-под борта» и ещё 1');
  });

  it('a mechanic ticked twice, by itself and inside its proba, is laid once', () => {
    expect(probyRedesign(['balans', 'signal'])).toEqual(probyRedesign(['balans']));
    expect(probyData(data, ['balans', 'k-kalenye'])).toBe(probyData(data, ['balans']));
  });

  it('every mechanic is off by default, changes the game alone, and a room keeps it', () => {
    const main = createGame(data, { seed: 1 }).state;
    expect(main.redesign).toBeUndefined();
    for (const p of PROBY.filter((x) => x.part)) {
      const s = createGame(data, { seed: 1, proby: [p.id] }).state;
      expect(!!s.redesign || probyData(data, [p.id]) !== data, p.id).toBe(true);
      expect(cleanSettings({ proby: [p.id] }).proby).toEqual([p.id]);
    }
    // Every part belongs to a proba (or takes an old rule away), and a proba made of parts brings nothing else.
    const used = [...PROBY.flatMap((p) => p.parts ?? []), 'bez-mecha', 'bez-perestroeniya'];
    expect(PROBY.filter((p) => p.part).map((p) => p.id).sort()).toEqual([...used].sort());
    for (const p of PROBY) if (p.parts) expect([p.redesign, p.data]).toEqual([undefined, undefined]);
  });

  it('«bez-mecha» and «bez-perestroeniya» take the old rules away', () => {
    const s = createGame(data, { seed: 1, positions: POSITIONS, sea: false, proby: ['bez-mecha', 'bez-perestroeniya'] }).state;
    s.teams['ПИРАТЫ'].powder = 8;
    expect(() => applyAction(s, { type: 'sword', ship: 'М' }, data)).toThrow();
    expect(regroupRefusal(refusals(s), 'ПИРАТЫ')).toContain('нет Перестроения');
    expect(probyData(data, ['bez-mecha']).ships.find((x) => x.code === 'М')!.abilities.map((a) => a.name)).toEqual(['Греческий огонь']);
    expect(parseNabor('constructor').unknown).toEqual(['constructor']);
  });

  it('all of them together: the bots finish the games', () => {
    const all = probyParts(PROBY.map((p) => p.id)).map((p) => p.id);
    expect(runSims(data, { games: 12, seed: 1, proby: all }).wins.НИЧЬЯ).toBe(0);
    for (const map of ['open-sea', 'archipelago']) runSims(data, { games: 4, seed: 1, proby: all, redesign: seaGameRedesign(map) });
  });
});

describe('the two halves of «Пираты меняются в чужой ход»', () => {
  const volley = (proby: string[], lone: boolean): GameState => {
    const s = passTo(createGame(data, { seed: 1, positions: POSITIONS, sea: false, proby }).state, 'КОМПАНИЯ');
    for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as const) s.teams[side].powder = 8;
    for (const x of Object.values(s.ships)) setHand(s, x.code, []);
    setHand(s, 'М', ['Огненная стена']); // the window opens in any case
    if (lone) Object.assign(s.ships['Ж'], { sunk: true, tracks: { ...s.ships['Ж'].tracks, hull: 0 } });
    return act(s, { type: 'volley', ship: 'И', target: lone ? 'М' : 'Ж' }).state;
  };
  it('«mesta» is for two ships, «odinokiy» for the last one', () => {
    expect(sideCoverRefusal(refusals(volley(['mesta'], false)), 'М')).toBeNull();
    expect(sideCoverRefusal(refusals(volley(['mesta'], true)), 'М')).toContain('нельзя');
    expect(sideCoverRefusal(refusals(volley(['odinokiy'], false)), 'М')).toContain('нельзя');
    expect(sideCoverRefusal(refusals(volley(['odinokiy'], true)), 'М')).toBeNull();
    for (const lone of [false, true]) expect(sideCoverRefusal(refusals(volley(['mesta', 'odinokiy'], lone)), 'М')).toBeNull();
  });
  it('the Regroup in the own turn stays where the half does not replace it', () => {
    const s = (proby: string[]) => createGame(data, { seed: 1, positions: POSITIONS, sea: false, proby }).state;
    expect(regroupRefusal(refusals(s(['mesta'])), 'ПИРАТЫ')).toContain('в ход врага');
    expect(regroupRefusal(refusals(s(['odinokiy'])), 'ПИРАТЫ')).toBeNull();
    expect(regroupRefusal(refusals(s(['mesta', 'odinokiy'])), 'ПИРАТЫ')).toContain('в ход врага');
    expect(regroupRefusal(refusals(s(['mesta'])), 'КОМПАНИЯ')).toBeNull();
  });
});
