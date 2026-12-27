// Window «Механики», wave 3 (docs/rules-2/perekos-pravki.md): the edits of «Погружение» (14.8) behind Redesign.perekos.
import { describe, expect, it } from 'vitest';
import type { GameState, Redesign } from '../src/engine/state';
import { previewVolley } from '../src/engine/hints';
import { act, data, newGame, passTo, setHand } from './helpers';

function turnOf(side: GameState['active'], redesign?: Redesign): GameState {
  const s = passTo(newGame(redesign ? { redesign } : {}), side);
  s.teams['ПИРАТЫ'].powder = 8;
  s.teams['КОМПАНИЯ'].powder = 8;
  for (const ship of Object.values(s.ships)) if (ship.side !== side) setHand(s, ship.code, []);
  return s;
}
const nextCompanyTurn = (s: GameState) => passTo(passTo(s, 'ПИРАТЫ'), 'КОМПАНИЯ');

describe('«Погружение» edits (wave 3)', () => {
  it('off by default: the dive is free and puts out the Fires', () => {
    const s = turnOf('КОМПАНИЯ');
    s.ships['Г'].fires = 2;
    const after = act(s, { type: 'dive', ship: 'Г' }).state;
    expect(after.teams['КОМПАНИЯ'].powder).toBe(8);
    expect(after.ships['Г'].fires).toBe(0);
  });

  it('П1: the dive costs 1 Powder; without it there is no dive', () => {
    const s = turnOf('КОМПАНИЯ', { perekos: { diveCost: 1 } });
    expect(act(s, { type: 'dive', ship: 'Г' }).state.teams['КОМПАНИЯ'].powder).toBe(7);
    s.teams['КОМПАНИЯ'].powder = 0;
    expect(() => act(s, { type: 'dive', ship: 'Г' })).toThrow('Не хватает Пороха');
  });

  it('П2: the first Volley after surfacing is an ordinary one (no +1, Reactions allowed)', () => {
    let s = nextCompanyTurn(act(turnOf('КОМПАНИЯ', { perekos: { surfaceFlat: true } }), { type: 'dive', ship: 'Г' }).state);
    expect(s.ships['Г']).toMatchObject({ submerged: false, surfaced: true });
    s.teams['КОМПАНИЯ'].powder = 8;
    setHand(s, 'М', ['Тяжёлый борт']);
    setHand(s, 'Ж', []);
    s = act(s, { type: 'volley', ship: 'Г', target: 'М' }).state;
    expect(s.pending).toMatchObject({ kind: 'reactions', waiting: ['М'] });
  });

  it('П2а: no +1 after surfacing, still no Reactions; П2б: +1, but Reactions allowed', () => {
    const surface = (perekos: Redesign['perekos']) => {
      const s = nextCompanyTurn(act(turnOf('КОМПАНИЯ', { perekos }), { type: 'dive', ship: 'Г' }).state);
      s.teams['КОМПАНИЯ'].powder = 8;
      setHand(s, 'М', ['Тяжёлый борт']);
      setHand(s, 'Ж', []);
      return act(s, { type: 'volley', ship: 'Г', target: 'М' }).state;
    };
    const a = surface({ surfaceNoBonus: true });
    expect(a.pending).toBeNull();
    const plain = surface({});
    expect(plain.pending).toBeNull();
    expect(a.ships['М'].tracks.hull).toBe(plain.ships['М'].tracks.hull + 1);
    expect(surface({ surfaceReact: true }).pending).toMatchObject({ kind: 'reactions', waiting: ['М'] });
  });

  it('the hull damage of the first Volley after rising: +1 by the rules and П2б, none with П2 / П2а; the hint agrees', () => {
    const rise = (perekos: Redesign['perekos']) => {
      const s = nextCompanyTurn(act(turnOf('КОМПАНИЯ', { perekos }), { type: 'dive', ship: 'Г' }).state);
      s.teams['КОМПАНИЯ'].powder = 8;
      setHand(s, 'М', []);
      setHand(s, 'Ж', []);
      return s;
    };
    const hull = (perekos: Redesign['perekos']) => act(rise(perekos), { type: 'volley', ship: 'Г', target: 'М' }).state.ships['М'].tracks.hull;
    const plain = hull({});
    expect(hull({ surfaceReact: true })).toBe(plain);
    expect(hull({ surfaceFlat: true })).toBe(plain + 1);
    expect(hull({ surfaceNoBonus: true })).toBe(plain + 1);
    const hint = (perekos: Redesign['perekos']) => previewVolley(rise(perekos), data, { ship: 'Г', target: 'М' });
    expect(hint({})).toMatchObject({ ok: true, noReact: true });
    expect(hint({ surfaceReact: true })).toMatchObject({ ok: true, noReact: false });
    expect(hint({ surfaceFlat: true })).toMatchObject({ ok: true, noReact: false });
    expect(hint({ surfaceNoBonus: true })).toMatchObject({ ok: true, noReact: true });
    const dmg = (perekos: Redesign['perekos']) => (hint(perekos) as { damage: number }).damage;
    expect(dmg({ surfaceFlat: true })).toBe(dmg({}) - 1);
  });

  it('П3: diving does not put out the Fires', () => {
    const s = turnOf('КОМПАНИЯ', { perekos: { diveKeepsFires: true } });
    s.ships['Г'].fires = 2;
    const after = act(s, { type: 'dive', ship: 'Г' }).state;
    expect(after.ships['Г']).toMatchObject({ submerged: true, fires: 2 });
  });
});

// Wave 4, «Второй рычаг» (docs/rules-2/perekos-pravki.md): what else gives the strong Company its edge.
describe('the second lever (wave 4)', () => {
  it('Р1: the Company starts with `secondStart` Powder (4 by the rules, 2.6)', () => {
    expect(newGame({}).teams['КОМПАНИЯ'].powder).toBe(4);
    expect(newGame({ redesign: { perekos: { secondStart: 2 } } }).teams['КОМПАНИЯ'].powder).toBe(2);
    expect(newGame({ redesign: { perekos: { secondStart: 2 } } }).teams['ПИРАТЫ'].powder).toBe(newGame({}).teams['ПИРАТЫ'].powder);
  });

  it('Р4: in the very first turn the Pirates put `firstIncome` Powder in the Hold (2 by the rules, 5.2); later turns as before', () => {
    expect(newGame({}).teams['ПИРАТЫ'].powder).toBe(2);
    const s = newGame({ redesign: { perekos: { firstIncome: 3 } } });
    expect(s.teams['ПИРАТЫ'].powder).toBe(3);
    expect(passTo(s, 'КОМПАНИЯ').teams['КОМПАНИЯ'].powder).toBe(passTo(newGame({}), 'КОМПАНИЯ').teams['КОМПАНИЯ'].powder);
  });

  it('Р2: the extra Volley by «Сердце Дейви Джонса» costs `heartCost` Powder; the ordinary Volley does not change', () => {
    const heart = (perekos: Redesign['perekos']) => {
      const s = turnOf('КОМПАНИЯ', { perekos });
      setHand(s, 'М', []);
      setHand(s, 'Ж', []);
      return act(s, { type: 'volley', ship: 'Г', target: 'М', heart: true }).state.teams['КОМПАНИЯ'].powder;
    };
    expect(heart({})).toBe(7);
    expect(heart({ heartCost: 2 })).toBe(6);
    const plain = turnOf('КОМПАНИЯ', { perekos: { heartCost: 2 } });
    setHand(plain, 'М', []);
    setHand(plain, 'Ж', []);
    expect(act(plain, { type: 'volley', ship: 'Г', target: 'М' }).state.teams['КОМПАНИЯ'].powder).toBe(7);
    const poor = turnOf('КОМПАНИЯ', { perekos: { heartCost: 2 } });
    poor.teams['КОМПАНИЯ'].powder = 1;
    expect(() => act(poor, { type: 'volley', ship: 'Г', target: 'М', heart: true })).toThrow('Не хватает Пороха');
  });

  it('Р2а: no Charge on the extra Volley by «Сердце»; the ordinary Volley keeps its Charge', () => {
    const s = turnOf('КОМПАНИЯ', { perekos: { heartNoCharge: true } });
    setHand(s, 'М', []);
    setHand(s, 'Ж', []);
    setHand(s, 'Г', ['Ядра']);
    const charge = s.ships['Г'].hand[0];
    expect(() => act(s, { type: 'volley', ship: 'Г', target: 'М', heart: true, charge })).toThrow('Заряд не играют');
    expect(act(s, { type: 'volley', ship: 'Г', target: 'М', heart: true }).state.turn.heartUsed).toBe(true);
    expect(act(s, { type: 'volley', ship: 'Г', target: 'М', charge }).state.ships['Г'].hand).toHaveLength(0);
    const plain = turnOf('КОМПАНИЯ');
    setHand(plain, 'М', []);
    setHand(plain, 'Ж', []);
    setHand(plain, 'Г', ['Ядра']);
    expect(act(plain, { type: 'volley', ship: 'Г', target: 'М', heart: true, charge: plain.ships['Г'].hand[0] }).state.turn.heartUsed).toBe(true);
  });

  it('Р2б: for «Сердце» the Dutchman loses `heartCrew` Crew (1 by the rules)', () => {
    const crew = (perekos: Redesign['perekos']) => {
      const s = turnOf('КОМПАНИЯ', { perekos });
      setHand(s, 'М', []);
      setHand(s, 'Ж', []);
      return act(s, { type: 'volley', ship: 'Г', target: 'М', heart: true }).state.ships['Г'].tracks.crew;
    };
    expect(crew({})).toBe(2);
    expect(crew({ heartCrew: 2 })).toBe(1);
  });

  it('Р5: a card is sold only while the Hold has fewer than `sellBelow` Powder; without the flag at any Powder', () => {
    const s = turnOf('КОМПАНИЯ', { perekos: { sellBelow: 4 } });
    const card = s.ships['И'].hand[0];
    expect(() => act(s, { type: 'sell', seat: 'И', card })).toThrow('меньше 4 Пороха');
    s.teams['КОМПАНИЯ'].powder = 3;
    expect(act(s, { type: 'sell', seat: 'И', card }).state.teams['КОМПАНИЯ'].powder).toBe(4);
    const plain = turnOf('КОМПАНИЯ');
    plain.teams['КОМПАНИЯ'].powder = 7;
    expect(act(plain, { type: 'sell', seat: 'И', card: plain.ships['И'].hand[0] }).state.teams['КОМПАНИЯ'].powder).toBe(8);
  });

  it('Р7: a Legend-Order is played only from round `legendFrom` on', () => {
    const s = turnOf('КОМПАНИЯ', { perekos: { legendFrom: 2 } });
    expect(s.round).toBe(1);
    expect(() => act(s, { type: 'playLegend', seat: 'И' })).toThrow('не раньше 2-го раунда');
    expect(act(turnOf('КОМПАНИЯ'), { type: 'playLegend', seat: 'И' }).state.ships['И'].legend).toBe(false);
    const later = nextCompanyTurn(turnOf('КОМПАНИЯ', { perekos: { legendFrom: 2 } }));
    later.teams['КОМПАНИЯ'].powder = 8;
    expect(later.round).toBe(2);
    expect(act(later, { type: 'playLegend', seat: 'И' }).state.ships['И'].legend).toBe(false);
  });

  it('Р7 holds every Legend-Order («Кракен» too) but not «Джек ускользает», a Reaction', () => {
    const s = turnOf('КОМПАНИЯ', { perekos: { legendFrom: 2 } });
    s.ships['Г'].souls = 3;
    expect(() => act(s, { type: 'playLegend', seat: 'Г', target: 'М' })).toThrow('не раньше 2-го раунда');
    s.ships['Ж'].tracks.hull = 1;
    let after = act(s, { type: 'volley', ship: 'Г', target: 'Ж' }).state;
    expect(after.round).toBe(1);
    expect(after.pending).toEqual({ kind: 'jack', ship: 'Ж' });
    after = act(after, { type: 'jack', play: true }).state;
    expect(after.ships['Ж']).toMatchObject({ sunk: false, legend: false });
    expect(after.ships['Ж'].tracks.hull).toBe(2);
  });

  it('Р8: the Legend costs `legendExtra` more — Powder for «Армада», Souls for «Кракен»', () => {
    expect(act(turnOf('КОМПАНИЯ'), { type: 'playLegend', seat: 'И' }).state.teams['КОМПАНИЯ'].powder).toBe(6);
    expect(act(turnOf('КОМПАНИЯ', { perekos: { legendExtra: { И: 1 } } }), { type: 'playLegend', seat: 'И' }).state.teams['КОМПАНИЯ'].powder).toBe(5);
    const poor = turnOf('КОМПАНИЯ', { perekos: { legendExtra: { И: 1 } } });
    poor.teams['КОМПАНИЯ'].powder = 2;
    expect(() => act(poor, { type: 'playLegend', seat: 'И' })).toThrow('Не хватает Пороха');
    const kraken = (perekos: Redesign['perekos'], souls: number) => {
      const s = turnOf('КОМПАНИЯ', { perekos });
      s.ships['Г'].souls = souls;
      return act(s, { type: 'playLegend', seat: 'Г', target: 'М' }).state.ships['Г'].souls;
    };
    // «Кракен» hits the Crew, so the Dutchman gets a Soul back (14.7): compare with the plain Legend, not with 0.
    expect(kraken({ legendExtra: { Г: 1 } }, 4)).toBe(kraken({}, 3));
    expect(() => kraken({ legendExtra: { Г: 1 } }, 3)).toThrow('Не хватает Душ');
  });

  it('Р9: Souls restore only the Crew', () => {
    const s = turnOf('КОМПАНИЯ', { perekos: { soulsCrewOnly: true } });
    s.ships['Г'].souls = 2;
    s.ships['Г'].tracks.hull -= 2;
    s.ships['Г'].tracks.crew -= 1;
    expect(() => act(s, { type: 'souls', ship: 'Г', track: 'hull' })).toThrow('только Команду');
    expect(act(s, { type: 'souls', ship: 'Г', track: 'crew' }).state.ships['Г'].souls).toBe(1);
    const plain = turnOf('КОМПАНИЯ');
    plain.ships['Г'].souls = 1;
    plain.ships['Г'].tracks.hull -= 2;
    expect(act(plain, { type: 'souls', ship: 'Г', track: 'hull' }).state.ships['Г'].tracks.hull).toBe(plain.ships['Г'].tracks.hull + 1);
  });

  it('Р3: «Казна Компании» costs `treasuryCost` Powder (2 by the rules)', () => {
    expect(act(turnOf('КОМПАНИЯ'), { type: 'treasury', ship: 'И' }).state.teams['КОМПАНИЯ'].powder).toBe(6);
    expect(act(turnOf('КОМПАНИЯ', { perekos: { treasuryCost: 3 } }), { type: 'treasury', ship: 'И' }).state.teams['КОМПАНИЯ'].powder).toBe(5);
  });
});
