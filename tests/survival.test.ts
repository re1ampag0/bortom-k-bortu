// The window «Живучесть» (docs/rules-2/survival.md): each variant works only behind redesign.survival, bots play it.
import { describe, expect, it } from 'vitest';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';
import { RuleError, type GameEvent, type GameState, type Redesign } from '../src/engine/state';
import type { SurvivalRules } from '../src/engine/survival';
import { act, actDeclining, data, declineAll, newGame, turnOf } from './helpers';

const R = (survival: SurvivalRules): Redesign => ({ survival });
const LAST = R({ lastStand: { volley: 1 } });

/** The Company's turn; the Pearl without «Джек ускользает» and with `hull` Hull. */
function companyTurn(redesign: Redesign, hull: number): GameState {
  const s = turnOf('КОМПАНИЯ', {}, { redesign });
  s.ships.Ж.legend = false;
  s.ships.Ж.tracks.hull = hull;
  return s;
}

function hits(events: GameEvent[]) {
  return events.filter((e): e is Extract<GameEvent, { type: 'hit' }> => e.type === 'hit');
}

describe('survival: the main game', () => {
  it('has no survival rules: a ship at Hull 0 sinks at once', () => {
    const s = turnOf('КОМПАНИЯ');
    s.ships.Ж.legend = false;
    s.ships.Ж.tracks.hull = 2;
    const after = actDeclining(s, { type: 'volley', ship: 'И', target: 'Ж' }).state;
    expect(after.ships.Ж.sunk).toBe(true);
    expect(after.ships.Ж.burning).toBeUndefined();
  });
});

describe('«Последний бой»', () => {
  it('a ship at Hull 0 burns, cannot be targeted, fights its next turn (+1) and sinks at its end', () => {
    let s = companyTurn(LAST, 2);
    s = actDeclining(s, { type: 'volley', ship: 'И', target: 'Ж' }).state;
    expect(s.ships.Ж.sunk).toBe(false);
    expect(s.ships.Ж.burning).toBe(true);
    expect(s.ships.Ж.tracks.hull).toBe(0);
    expect(() => act(s, { type: 'volley', ship: 'Г', target: 'Ж' })).toThrow(RuleError);
    s = declineAll(act(s, { type: 'endTurn', side: 'КОМПАНИЯ' }).state);
    expect(s.active).toBe('ПИРАТЫ');
    expect(s.ships.Ж.sunk).toBe(false);
    const r = actDeclining(s, { type: 'volley', ship: 'Ж', target: 'И' });
    expect(hits(r.events)[0].terms.some((t) => t.what === 'Последний бой' && t.n === 1)).toBe(true);
    s = declineAll(act(r.state, { type: 'endTurn', side: 'ПИРАТЫ' }).state);
    expect(s.ships.Ж.sunk).toBe(true);
  });

  it('a burning ship is not a target of «Корабль в бутылке» or a Volley', () => {
    const s = turnOf('ПИРАТЫ', {}, { redesign: LAST });
    s.ships.И.burning = true;
    s.ships.И.tracks.hull = 0;
    expect(() => act(s, { type: 'playLegend', seat: 'М', target: 'И' })).toThrow(RuleError);
    expect(() => act(s, { type: 'volley', ship: 'Ж', target: 'И' })).toThrow(RuleError);
  });
});

describe('«Последний бой» after the first review', () => {
  const G = R({ lastStand: { volley: 1, gunsOnly: true } });

  it('a Volley at a burning ship hits only its Guns', () => {
    let s = companyTurn(G, 2);
    s = actDeclining(s, { type: 'volley', ship: 'И', target: 'Ж' }).state;
    const guns = s.ships.Ж.tracks.guns;
    s = actDeclining(s, { type: 'volley', ship: 'Г', target: 'Ж' }).state;
    expect(s.ships.Ж.tracks.guns).toBeLessThan(guns);
    expect(s.ships.Ж.tracks.hull).toBe(0);
    expect(s.ships.Ж.sunk).toBe(false);
  });

  it('a burning Dutchman gets no Volley from «Сердце Дейви Джонса»', () => {
    const s = turnOf('КОМПАНИЯ', {}, { redesign: G });
    s.ships.Г.burning = true;
    s.ships.Г.tracks.hull = 0;
    expect(() => act(s, { type: 'volley', ship: 'Г', target: 'М', heart: true })).toThrow(RuleError);
  });

  it('the last ship sinks while every enemy ship burns: the burning enemy wins', () => {
    let s = companyTurn(G, 2);
    s.ships.М.sunk = true;
    s.ships.Г.sunk = true;
    s.ships.И.burning = true;
    s.ships.И.tracks.hull = 0;
    s = actDeclining(s, { type: 'volley', ship: 'И', target: 'Ж' }).state;
    expect(s.ships.Ж.burning).toBe(true);
    s = act(s, { type: 'endTurn', side: 'КОМПАНИЯ' }).state;
    expect(s.winner).toBe('ПИРАТЫ');
  });
});

describe('«Сближение»', () => {
  const APP = R({ approach: { rounds: 1, volley: 1, noJoint: true, legendFrom: 2 } });

  it('in round 1 Volleys −1, no joint volley, no Legend-Orders', () => {
    let s = turnOf('КОМПАНИЯ', {}, { redesign: APP });
    expect(s.round).toBe(1);
    expect(() => act(s, { type: 'playLegend', seat: 'И' })).toThrow(RuleError);
    const a = actDeclining(s, { type: 'volley', ship: 'И', target: 'Ж' });
    expect(hits(a.events)[0].terms.some((t) => t.what === 'Сближение' && t.n === -1)).toBe(true);
    s = a.state;
    const b = actDeclining(s, { type: 'volley', ship: 'Г', target: 'Ж' });
    expect(hits(b.events)[0].terms.some((t) => t.src?.kind === 'joint')).toBe(false);
  });
});

describe('«Взять на буксир»', () => {
  const TOW = R({ tow: { hull: 2, allyHull: 2, powder: 0, cards: 0, per: 'team' } });

  it('the ally gives 2 Hull, the ship keeps 2; once a game for the team', () => {
    let s = companyTurn(TOW, 2);
    const allyHull = s.ships.М.tracks.hull;
    s = actDeclining(s, { type: 'volley', ship: 'И', target: 'Ж' }).state;
    expect(s.ships.Ж.sunk).toBe(false);
    expect(s.ships.Ж.tracks.hull).toBe(2);
    expect(s.ships.М.tracks.hull).toBe(allyHull - 2);
    s = actDeclining(s, { type: 'volley', ship: 'Г', target: 'Ж' }).state;
    expect(s.ships.Ж.sunk).toBe(true);
  });
});

describe('«Раненый зверь» and «Перекрёстный огонь»', () => {
  it('a Volley at a ship with Hull ≤ 4 and its ally afloat deals 1 less', () => {
    const s = companyTurn(R({ wounded: { hull: 4, guard: 1, fury: 0 } }), 4);
    const r = actDeclining(s, { type: 'volley', ship: 'И', target: 'Ж' });
    expect(hits(r.events)[0].terms.some((t) => t.what === 'Раненый зверь' && t.n === -1)).toBe(true);
  });

  it('the second ship gets +1 at the other target and no joint volley', () => {
    let s = turnOf('КОМПАНИЯ', {}, { redesign: R({ crossfire: { split: 1, focus: 0 } }) });
    s = actDeclining(s, { type: 'volley', ship: 'И', target: 'Ж' }).state;
    const b = actDeclining(s, { type: 'volley', ship: 'Г', target: 'М' });
    expect(hits(b.events)[0].terms.some((t) => t.what === 'Перекрёстный огонь' && t.n === 1)).toBe(true);
  });
});

describe('bots play the variants to the end', () => {
  const variants: SurvivalRules[] = [
    { lastStand: { volley: 1 } },
    { lastStand: { volley: 0 }, wounded: { hull: 4, guard: 1, fury: 0 } },
    { lastStand: { volley: 0 }, approach: { rounds: 1, volley: 1 } },
    { tow: { hull: 2, allyHull: 2, powder: 0, cards: 0, per: 'team' }, approach: { rounds: 1, volley: 1, noJoint: true, legendFrom: 2 } },
    { crossfire: { split: 1, focus: 0 } },
    { twoCrews: { volleys: 2 } },
  ];
  for (const v of variants) {
    it(Object.keys(v).join(' + '), () => {
      for (const seed of labSeeds(1, 15)) {
        const g = playGame(data, seed, 'standard', undefined, { redesign: R(v) });
        expect(g.winner).not.toBeNull();
      }
    });
  }

  it('the main game without the flag is unchanged by the hook (newGame has no redesign)', () => {
    expect(newGame().redesign).toBeUndefined();
  });
});
