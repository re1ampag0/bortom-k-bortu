// The flow «Баланс», 27.12.2026 (docs/rules-2/balans-27-12.md): the proby «balans» and «mech», off by default.
import { describe, expect, it } from 'vitest';
import { BALANS_CARDS, balansCards } from '../src/engine/balansCards';
import { applyAction, createGame } from '../src/engine/engine';
import { abilityButtons, previewVolley, tryAction } from '../src/engine/hints';
import { ramRefusal } from '../src/engine/balans';
import { describe as describeLog } from '../src/engine/log';
import { createRng } from '../src/engine/rng';
import { sideCoverRefusal } from '../src/engine/rules2';
import { seaCards } from '../src/engine/data';
import { patchData, probyData, probyRedesign } from '../src/engine/proby';
import type { Action, GameState } from '../src/engine/state';
import { dodgeNow } from '../src/ui/game/alarm';
import { act, actDeclining, cardIn, data as main, declineAll, passTo, POSITIONS, setHand } from './helpers';

const balans = { redesign: probyRedesign(['balans']) };
const mech = { redesign: probyRedesign(['mech']) };

function start(side: GameState['active'], options: Partial<Parameters<typeof createGame>[1]> = {}, data = main): GameState {
  const s = passTo(createGame(data, { seed: 1, positions: POSITIONS, sea: false, ...options }).state, side);
  s.teams['ПИРАТЫ'].powder = 8;
  s.teams['КОМПАНИЯ'].powder = 8;
  for (const ship of Object.values(s.ships)) setHand(s, ship.code, []);
  return s;
}

describe('«Пираты перестраиваются в чужой ход»', () => {
  it('the ship beside the target takes the Volley, free, once in a turn of the Company', () => {
    let s = start('КОМПАНИЯ', balans);
    s = act(s, { type: 'volley', ship: 'И', target: 'Ж' }).state;
    expect(s.pending).toMatchObject({ kind: 'reactions' });
    expect(dodgeNow(s, main, ['Ж', 'М'])).toEqual({ seat: 'М', label: 'Поменяться местами · бесплатно', what: 'Залп примет «Месть»: Корпус 11 → 8' });
    const r = act(s, { type: 'cover', seat: 'М' });
    s = declineAll(r.state);
    expect([s.ships['Ж'].pos, s.ships['М'].pos]).toEqual([1, 0]);
    expect([s.ships['Ж'].tracks.hull, s.ships['М'].tracks.hull]).toEqual([9, 8]);
    expect(s.teams['ПИРАТЫ'].powder).toBe(8);
    s = act(s, { type: 'volley', ship: 'Г', target: 'Ж' }).state;
    expect(dodgeNow(s, main, ['Ж', 'М'])).toBeNull();
    expect(s.pending).toBeNull(); // nothing to answer with: the window does not open
  });

  it('the lone ship moves to the empty place and takes 2 less, for 1 Powder', () => {
    const s = start('КОМПАНИЯ', balans);
    s.ships['Ж'].sunk = true;
    s.ships['Ж'].tracks.hull = 0;
    const v = act(s, { type: 'volley', ship: 'Г', target: 'М' }).state;
    expect(dodgeNow(v, main, ['М'])).toMatchObject({ seat: 'М', label: 'Уйти из-под борта · 1 П', what: 'Залп слабее на 2: урона не будет' });
    const move = act(v, { type: 'cover', seat: 'М' });
    const lines = describeLog(main, v, { type: 'cover', seat: 'М' }, move.events, 0).map((l) => l.text);
    expect(lines[0]).toBe('«Месть» уходит из-под борта на пустое место: Залп слабее на 2.');
    expect(lines.join(' ')).not.toContain('поменялись местами');
    const after = declineAll(move.state);
    expect(after.ships['М'].tracks.hull).toBe(11 - 2 + 2);
    expect(after.teams['ПИРАТЫ'].powder).toBe(7);
    expect(after.ships['М'].pos).toBe(v.ships['М'].pos === 0 ? 1 : 0);
  });

  it('after surfacing the Dutchman is answered with the change of places only, not with a card', () => {
    const s = start('КОМПАНИЯ', balans);
    setHand(s, 'М', ['Прикрыть бортом']);
    s.ships['Г'].surfaced = true;
    const v = act(s, { type: 'volley', ship: 'Г', target: 'Ж' }).state;
    expect(v.pending).toMatchObject({ kind: 'reactions' });
    expect(tryAction(v, { type: 'react', seat: 'М', card: cardIn(s, 'М', 'Прикрыть бортом') }, main)).toMatchObject({ ok: false, reason: expect.stringContaining('перестроиться') });
    const r = act(v, { type: 'cover', seat: 'М' }).state;
    expect(r.pending).toBeNull();
    expect([r.ships['Ж'].tracks.hull, r.ships['М'].tracks.hull]).toEqual([9, 11 - (2 - 1 + 1)]); // 2 Guns, the diagonal, surfacing
    // Without the proba the Volley is not answered at all.
    const plain = start('КОМПАНИЯ');
    plain.ships['Г'].surfaced = true;
    expect(act(plain, { type: 'volley', ship: 'Г', target: 'Ж' }).state.pending).toBeNull();
  });

  it('the button does not count the damage twice when the window after the hit opens at once', () => {
    const s = start('КОМПАНИЯ', balans);
    setHand(s, 'М', ['Огненная стена']);
    const v = act(s, { type: 'volley', ship: 'И', target: 'Ж' }).state;
    expect(dodgeNow(v, main, ['Ж', 'М'])!.what).toBe('Залп примет «Месть»: Корпус 11 → 8');
    expect(act(v, { type: 'cover', seat: 'М' }).state.ships['М'].tracks.hull).toBe(8);
  });

  it('«Рифы»: the button names the price in Hull; a ship that would sink on the reef does not move', () => {
    const s = start('КОМПАНИЯ', balans);
    s.sea = { deck: [], discard: [], current: seaCards(main).find((c) => c.key === 'reefs')!.code };
    const v = act(s, { type: 'volley', ship: 'И', target: 'Ж' }).state;
    expect(dodgeNow(v, main, ['Ж', 'М'])).toMatchObject({ label: 'Поменяться местами · −1 Корпус', what: 'Залп примет «Месть»: Корпус 11 → 7' });
    const r = declineAll(act(v, { type: 'cover', seat: 'М' }).state);
    expect([r.ships['Ж'].tracks.hull, r.ships['М'].tracks.hull]).toEqual([8, 7]);
    v.ships['М'].tracks.hull = 1;
    expect(dodgeNow(v, main, ['Ж', 'М'])).toBeNull();
  });

  it('after «Прикрыть бортом» the ships do not change places as well: the Volley would go back to its first target', () => {
    const s = start('КОМПАНИЯ', balans);
    setHand(s, 'М', ['Прикрыть бортом']);
    const v = act(s, { type: 'volley', ship: 'И', target: 'Ж' }).state;
    const r = act(v, { type: 'react', seat: 'М', card: cardIn(s, 'М', 'Прикрыть бортом') }).state;
    expect(r.pending === null || dodgeNow(r, main, ['Ж', 'М']) === null).toBe(true);
    expect(tryAction(r, { type: 'cover', seat: 'Ж' }, main).ok).toBe(false);
  });

  it('on the sea map neither the change of places under a Volley nor the throw of the Sword', () => {
    const s = createGame(main, { seed: 3, seaMap: 'open-sea', proby: ['balans', 'mech'] }).state;
    const ctx = { s, data: main, rng: createRng(1), events: [] };
    expect(sideCoverRefusal(ctx, 'М')).toContain('морской карте');
    expect(ramRefusal(ctx, s.ships['М'])).toContain('морской карте');
    expect(abilityButtons(s, probyData(main, ['balans', 'mech']), 'М').some((b) => b.label.startsWith('Столкнуть'))).toBe(false);
  });

  it('the Pirates do not regroup in their own turn; the Company does and cannot change places under a Volley', () => {
    const p = start('ПИРАТЫ', balans);
    expect(tryAction(p, { type: 'regroup', side: 'ПИРАТЫ' }, main)).toMatchObject({ ok: false, reason: expect.stringContaining('в ход врага') });
    const v = act(p, { type: 'volley', ship: 'М', target: 'Г' }).state;
    expect(v.pending).toBeNull();
    expect(tryAction(start('КОМПАНИЯ', balans), { type: 'regroup', side: 'КОМПАНИЯ' }, main).ok).toBe(true);
  });
});

describe('«Сигнал»: the Company announces its Legend a turn ahead', () => {
  it('«Армада» acts at the start of the next turn of the Company', () => {
    const r = actDeclining(start('КОМПАНИЯ', balans), { type: 'playLegend', seat: 'И' });
    expect(r.events).toContainEqual({ type: 'legendSignal', seat: 'И', card: 'И-Л', target: null });
    expect(r.state.ships['Ж'].tracks.hull).toBe(9);
    expect(r.state.signals).toEqual([{ seat: 'И', card: 'И-Л', target: null }]);
    const next = passTo(passTo(r.state, 'ПИРАТЫ'), 'КОМПАНИЯ');
    expect([next.ships['Ж'].tracks.hull, next.ships['М'].tracks.hull]).toEqual([7, 9]);
    expect(next.signals).toBeUndefined();
  });

  it('the Legend is lost when its ship sinks first', () => {
    const s = act(start('КОМПАНИЯ', balans), { type: 'playLegend', seat: 'И' }).state;
    s.ships['И'].sunk = true;
    s.ships['И'].tracks.hull = 0;
    const mine = passTo(s, 'ПИРАТЫ');
    const r = actDeclining(mine, { type: 'endTurn', side: 'ПИРАТЫ' });
    expect(r.events).toContainEqual({ type: 'signalLost', seat: 'И', card: 'И-Л' });
    expect(r.state.ships['Ж'].tracks.hull).toBe(9);
  });

  it('the main game has none of it', () => {
    const s = start('КОМПАНИЯ');
    const r = actDeclining(s, { type: 'playLegend', seat: 'И' });
    expect(r.state.ships['Ж'].tracks.hull).toBe(7);
    expect(tryAction(act(s, { type: 'volley', ship: 'И', target: 'Ж' }).state, { type: 'cover', seat: 'М' }, main).ok).toBe(false);
  });
});

describe('«Меч Тритона» of the proba «mech»', () => {
  it('instead of the Volley the enemy ships change places and lose 2 Hull each', () => {
    const s = start('ПИРАТЫ', mech);
    expect(abilityButtons(s, main, 'М').find((b) => b.key === 'sword')?.label).toBe('Столкнуть · 1 П');
    const r = actDeclining(s, { type: 'sword', ship: 'М' }).state;
    expect([r.ships['И'].tracks.hull, r.ships['Г'].tracks.hull]).toEqual([10, 9]);
    expect([r.ships['И'].pos, r.ships['Г'].pos]).toEqual([1, 0]);
    expect(r.teams['ПИРАТЫ'].powder).toBe(7);
    expect(tryAction(r, { type: 'volley', ship: 'М', target: 'И' }, main).ok).toBe(false);
  });

  it('needs two enemy ships above the water', () => {
    const s = start('ПИРАТЫ', mech);
    s.ships['Г'].submerged = true;
    expect(tryAction(s, { type: 'sword', ship: 'М' }, main)).toMatchObject({ ok: false, reason: 'Корабль под водой не столкнуть' });
  });

  it('the sheets of the ships tell the rules of the proba', () => {
    const text = (ids: string[], ship: string, name: string) => probyData(main, ids).ships.find((x) => x.code === ship)!.abilities.find((a) => a.name === name)!.text;
    expect(text(['mech'], 'М', 'Меч Тритона')).toContain('вместо своего Залпа');
    expect(text(['balans'], 'Г', 'Погружение')).toContain('Перестроиться под ним можно');
    expect(text(['balans'], 'Ж', 'Быстрее ветра')).toContain('объявил Залп');
    expect(text([], 'Г', 'Погружение')).toContain('без Реакций');
  });

  it('two proby join the groups of rules', () => {
    expect(probyRedesign(['balans', 'mech'])).toMatchObject({ balans: { signal: 'always', swordRam: 2 }, perekos: { surfaceReact: 'swap' } });
  });
});

describe('the cards of the proba', () => {
  it('«Калёные ядра» count and put out the Fires of the ship the Volley really hits', () => {
    const d = patchData(main, balansCards(Object.keys(BALANS_CARDS)));
    const s = start('ПИРАТЫ', {}, d);
    setHand(s, 'М', ['Калёные ядра']);
    setHand(s, 'Г', ['Прикрыть бортом']);
    s.ships['И'].fires = 2;
    const v = applyAction(s, { type: 'volley', ship: 'М', target: 'И', charge: cardIn(s, 'М', 'Калёные ядра') }, d).state;
    const r = declineAll(applyAction(v, { type: 'react', seat: 'Г', card: cardIn(s, 'Г', 'Прикрыть бортом') }, d).state, d);
    expect(r.ships['И']).toMatchObject({ fires: 2, tracks: { hull: 12 } });
    expect(r.ships['Г'].tracks.hull).toBeGreaterThanOrEqual(11 - 3);
  });

  const data = patchData(main, balansCards(Object.keys(BALANS_CARDS)));
  const go = (s: GameState, a: Action) => applyAction(s, a, data);
  const down = (s: GameState, a: Action) => declineAll(go(s, a).state, data);

  it('every changed card is a card of the game and keeps its name', () => {
    for (const c of Object.values(BALANS_CARDS)) expect(main.decks[c.ship].some((x) => x.name === c.card)).toBe(true);
    expect(probyData(main, [])).toBe(main);
  });

  it('«Калёные ядра»: +1 and +1 for each Fire, then the Fires go out', () => {
    const s = start('ПИРАТЫ', {}, data);
    setHand(s, 'М', ['Калёные ядра']);
    s.ships['Г'].fires = 2;
    const r = down(s, { type: 'volley', ship: 'М', target: 'Г', charge: cardIn(s, 'М', 'Калёные ядра') });
    expect(r.ships['Г'].tracks.hull).toBe(11 - 3 - 1 - 2);
    expect(r.ships['Г'].fires).toBe(0);
  });

  it('«Книппели»: the Hull as usual and 2 Sails; «Картечь» of the Revenge: 2 Crew, the rest goes to the Hull', () => {
    const s = start('ПИРАТЫ', {}, data);
    setHand(s, 'Ж', ['Книппели']);
    setHand(s, 'М', ['Картечь']);
    const order = { ship: 'Ж', target: 'Г', charge: cardIn(s, 'Ж', 'Книппели') };
    expect(previewVolley(s, data, order)).toMatchObject({ ok: true, damage: 1, also: ' и 2 по Парусам' });
    const a = down(s, { type: 'volley', ship: 'Ж', target: 'Г', charge: cardIn(s, 'Ж', 'Книппели') });
    expect(a.ships['Г'].tracks).toMatchObject({ hull: 11 - 1, sails: 1 });
    const b = down(a, { type: 'volley', ship: 'М', target: 'И', charge: cardIn(s, 'М', 'Картечь') });
    expect(b.ships['И'].tracks).toMatchObject({ hull: 12 - 2 - 1, crew: 1 });
  });

  it('«Морская пехота»: a Volley at the Hull is 1 weaker, the damage to the Crew is cancelled whole', () => {
    const s = start('ПИРАТЫ', {}, data);
    setHand(s, 'М', ['Картечь']);
    setHand(s, 'И', ['Морская пехота']);
    const v = go(s, { type: 'volley', ship: 'М', target: 'Г', charge: cardIn(s, 'М', 'Картечь') }).state;
    const r = declineAll(go(v, { type: 'react', seat: 'И', card: cardIn(s, 'И', 'Морская пехота') }).state, data);
    expect(r.ships['Г'].tracks).toMatchObject({ hull: 11 - 2, crew: 3 });
  });
});
