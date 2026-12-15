// Runs 3, item A (docs/rules-2/legend-ideas.md): the seven variants of the team Legend work only behind
// Redesign.legend3, do what the player text says, and bots play each of them to the end.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';
import { SET_0912, charges } from '../src/engine/rules2';
import { L3_NUMBERS as N, l3VolleyMod } from '../src/engine/legend3';
import { RuleError, cardByCode, type Action, type GameState, type L3Company, type L3Pirates, type Redesign } from '../src/engine/state';

const data = loadGameData(raw);
const set = (p: L3Pirates, c: L3Company): Redesign => ({ ...SET_0912, legend3: { p, c } });

/** A game of the variant with both teams at 5 charges and 6 Powder, `side` to move. */
function game(p: L3Pirates, c: L3Company, side: 'ПИРАТЫ' | 'КОМПАНИЯ' = 'ПИРАТЫ'): GameState {
  const s = structuredClone(createGame(data, { seed: 1, redesign: set(p, c) }).state);
  s.active = side;
  s.r2!.charges = { ПИРАТЫ: 5, КОМПАНИЯ: 5 };
  s.teams.ПИРАТЫ.powder = 6;
  s.teams.КОМПАНИЯ.powder = 6;
  return s;
}

function act(s: GameState, a: Action): GameState {
  let r = applyAction(s, a, data).state;
  while (r.pending?.kind === 'reactions') r = applyAction(r, { type: 'closeWindow' }, data).state;
  return r;
}

const opposite = (s: GameState, code: string) => Object.values(s.ships).find((x) => x.side !== s.ships[code].side && x.pos === s.ships[code].pos)!;
const diagonal = (s: GameState, code: string) => Object.values(s.ships).find((x) => x.side !== s.ships[code].side && x.pos !== s.ships[code].pos)!;

describe('runs 3, item A: the variants of the team Legend', () => {
  it('without legend3 the action is refused', () => {
    const s = structuredClone(createGame(data, { seed: 1, redesign: SET_0912 }).state);
    s.r2!.charges = { ПИРАТЫ: 5 };
    expect(() => applyAction(s, { type: 'legend3', seat: 'М', full: true, cards: [] }, data)).toThrow(RuleError);
  });

  it('«Пороховая бочка»: both ships give cards, the Volley +1 per card (+2 per Reaction); charges back to 0', () => {
    const s = game('barrel', 'reserve');
    const cards = [s.ships.Ж.hand[0], s.ships.М.hand[0]];
    const bonus = cards.reduce((n, c) => n + (cardByCode(data, c).type === 'РЕАКЦИЯ' ? 2 : 1), 0);
    expect(() => applyAction(s, { type: 'legend3', seat: 'М', full: false, cards }, data)).toThrow(/Столько карт/);
    const r = act(s, { type: 'legend3', seat: 'М', full: true, cards });
    expect(r.turn.boost).toEqual({ ship: 'М', n: bonus });
    expect(r.ships.Ж.hand).not.toContain(cards[0]);
    expect(r.ships.М.hand).not.toContain(cards[1]);
    expect(charges(r, 'ПИРАТЫ')).toBe(0);
    const t = opposite(r, 'М');
    const after = act(r, { type: 'volley', ship: 'М', target: t.code });
    expect(t.tracks.hull - after.ships[t.code].tracks.hull).toBe(r.ships.М.tracks.guns + bonus);
  });

  it('«Резерв флота»: cards under the Legend take 1 damage each from the Pirates’ Volleys', () => {
    let s = game('barrel', 'reserve', 'КОМПАНИЯ');
    const g = Object.values(s.ships).find((x) => x.side === 'КОМПАНИЯ')!;
    s = act(s, { type: 'legend3', seat: g.code, full: false, cards: g.hand.slice(0, 2) });
    expect(s.r2!.l3!.reserve).toBe(2);
    s.active = 'ПИРАТЫ';
    const t = opposite(s, 'М');
    const after = act(s, { type: 'volley', ship: 'М', target: t.code });
    expect(t.tracks.hull - after.ships[t.code].tracks.hull).toBe(s.ships.М.tracks.guns - N.reserveWeak);
  });

  it('«Всё или ничего»: Volleys at the named ship +n; afloat at the end — the Company gets the charges', () => {
    let s = game('wager', 'ranks');
    s.r2!.charges!.КОМПАНИЯ = 0;
    const t = opposite(s, 'М');
    s = act(s, { type: 'legend3', seat: 'М', full: false, target: t.code });
    const hit = act(s, { type: 'volley', ship: 'М', target: t.code });
    expect(t.tracks.hull - hit.ships[t.code].tracks.hull).toBe(s.ships.М.tracks.guns + N.wagerBonus);
    const end = applyAction(hit, { type: 'endTurn', side: 'ПИРАТЫ' }, data).state;
    expect(charges(end, 'КОМПАНИЯ')).toBeGreaterThanOrEqual(N.wagerGift);
  });

  it('«Сомкнуть строй»: the Hull damage of a Volley is split between the two ships', () => {
    let s = game('wager', 'ranks', 'КОМПАНИЯ');
    const g = Object.values(s.ships).find((x) => x.side === 'КОМПАНИЯ')!;
    s = act(s, { type: 'legend3', seat: g.code, full: false });
    s.active = 'ПИРАТЫ';
    const t = opposite(s, 'М');
    const ally = Object.values(s.ships).find((x) => x.side === 'КОМПАНИЯ' && x.code !== t.code)!;
    const after = act(s, { type: 'volley', ship: 'М', target: t.code });
    const lost = t.tracks.hull - after.ships[t.code].tracks.hull + ally.tracks.hull - after.ships[ally.code].tracks.hull;
    expect(lost).toBe(s.ships.М.tracks.guns);
    expect(ally.tracks.hull - after.ships[ally.code].tracks.hull).toBeGreaterThan(0);
  });

  it('«Абордажный крюк»: only the ship opposite; no Reactions to Volleys at it; full — the ally’s Volley +1 and the risk', () => {
    const s = game('hook', 'line');
    expect(() => applyAction(s, { type: 'legend3', seat: 'М', full: true, target: diagonal(s, 'М').code }, data)).toThrow(/напротив/);
    const t = opposite(s, 'М');
    const r = act(s, { type: 'legend3', seat: 'М', full: false, target: t.code });
    expect(r.r2!.l3?.hookBack).toBeUndefined();
    expect(l3VolleyMod(r, r.ships.Ж, r.ships[t.code]).noReact).toBe(true);
    expect(l3VolleyMod(r, r.ships.М, r.ships[t.code])).toMatchObject({ noReact: true, n: 0 });
    const after = act(r, { type: 'volley', ship: 'Ж', target: t.code });
    expect(t.tracks.hull - after.ships[t.code].tracks.hull).toBe(r.ships.Ж.tracks.guns - 1 + N.hookWeak);
    const f = act(s, { type: 'legend3', seat: 'М', full: true, target: t.code });
    expect(f.r2!.l3!.hookBack).toEqual({ from: t.code, to: 'М' });
    expect(l3VolleyMod(f, f.ships.Ж, f.ships[t.code]).n).toBe(N.hookFull);
    expect(f.ships[t.code].tracks.crew).toBe(Math.max(1, t.tracks.crew - N.hookCrew));
  });

  it('«Линия баталии»: the Pirates change no places, no Sword; full — the diagonal −1 − lineDiag', () => {
    let s = game('hook', 'line', 'КОМПАНИЯ');
    const g = Object.values(s.ships).find((x) => x.side === 'КОМПАНИЯ')!;
    s = act(s, { type: 'legend3', seat: g.code, full: true });
    s.active = 'ПИРАТЫ';
    expect(() => applyAction(s, { type: 'regroup', side: 'ПИРАТЫ' }, data)).toThrow(/Линия баталии/);
    expect(() => applyAction(s, { type: 'sword', ship: 'М' }, data)).toThrow(/Линия баталии/);
    const t = diagonal(s, 'М');
    const after = act(s, { type: 'volley', ship: 'М', target: t.code });
    expect(t.tracks.hull - after.ships[t.code].tracks.hull).toBe(Math.max(0, s.ships.М.tracks.guns - 1 - N.lineDiag));
  });

  it('«Фрегат Компании»: the frigate takes the Volleys at its ship first', () => {
    let s = game('fireship', 'frigate', 'КОМПАНИЯ');
    const t = opposite(s, 'М');
    s = act(s, { type: 'legend3', seat: t.code, full: false, target: t.code });
    expect(s.r2!.l3!.frigate).toEqual({ ship: t.code, hull: 3 });
    s.active = 'ПИРАТЫ';
    const after = act(s, { type: 'volley', ship: 'М', target: t.code });
    expect(after.ships[t.code].tracks.hull).toBe(t.tracks.hull);
    expect(after.r2!.l3!.frigate).toBeUndefined();
  });

  it('«Брандер»: the ally gives a card, the enemy gets a Fire (full: 2 and 1 Hull)', () => {
    const s = game('fireship', 'frigate');
    const t = opposite(s, 'М');
    const before = s.ships.Ж.hand.length;
    const r = act(s, { type: 'legend3', seat: 'М', full: true, target: t.code });
    expect(r.ships.Ж.hand.length).toBe(before - 1);
    expect(r.ships[t.code].fires).toBe(2);
    expect(r.ships[t.code].tracks.hull).toBe(t.tracks.hull - 1);
  });

  it('«Встречный огонь»: the Company’s other ship fires at the shooter before the damage', () => {
    let s = game('ambush', 'crossfire', 'КОМПАНИЯ');
    const g = Object.values(s.ships).find((x) => x.side === 'КОМПАНИЯ')!;
    s = act(s, { type: 'legend3', seat: g.code, full: true });
    s.active = 'ПИРАТЫ';
    const t = opposite(s, 'М');
    const other = Object.values(s.ships).find((x) => x.side === 'КОМПАНИЯ' && x.code !== t.code)!;
    const after = act(s, { type: 'volley', ship: 'М', target: t.code });
    const guns = Math.max(0, s.ships.М.tracks.guns - other.tracks.guns);
    expect(after.ships.М.tracks.guns).toBe(guns);
    expect(t.tracks.hull - after.ships[t.code].tracks.hull).toBe(guns);
    expect(after.r2!.l3!.trap).toBeUndefined();
  });

  it('«Всё или ничего»: only a ship with Hull wagerMin or more may be named', () => {
    const s = game('wager', 'ranks');
    const t = opposite(s, 'М');
    s.ships[t.code].tracks.hull = N.wagerMin - 1;
    expect(() => applyAction(s, { type: 'legend3', seat: 'М', full: true, target: t.code }, data)).toThrow(new RegExp(`Корпусом ${N.wagerMin}`));
  });

  it('«Флагман принимает огонь»: the Pirates fire only at the flagship, −1; it does not dive', () => {
    let s = game('boarding', 'flagfire', 'КОМПАНИЯ');
    s = act(s, { type: 'legend3', seat: 'Г', full: false });
    expect(() => applyAction(s, { type: 'dive', ship: 'Г' }, data)).toThrow(/не уходит под воду/);
    s.active = 'ПИРАТЫ';
    expect(() => applyAction(s, { type: 'volley', ship: 'М', target: 'И' }, data)).toThrow(/Флагман/);
    const after = act(s, { type: 'volley', ship: 'М', target: 'Г' });
    const diag = s.ships.М.pos !== s.ships.Г.pos ? 1 : 0;
    expect(s.ships.Г.tracks.hull - after.ships.Г.tracks.hull).toBe(s.ships.М.tracks.guns - diag - 1);
  });

  it('«На абордаж всей командой»: both ships give up their Volleys; the fists decide; every card opened is discarded', () => {
    const s = game('boarding', 'flagfire');
    const t = opposite(s, 'М');
    const cards = [...s.ships.Ж.hand.slice(0, 3), ...s.ships.М.hand.slice(0, 3)];
    expect(() => applyAction(s, { type: 'legend3', seat: 'М', full: false, target: t.code, cards }, data)).toThrow(/не больше 2/);
    const r = applyAction(s, { type: 'legend3', seat: 'М', full: true, target: t.code, cards }, data);
    const fx = r.events.find((e) => e.type === 'legend3fx');
    expect(fx && fx.type === 'legend3fx' && ['boardWon', 'boardLost'].includes(fx.what)).toBe(true);
    expect(() => applyAction(r.state, { type: 'volley', ship: 'Ж', target: t.code }, data)).toThrow(RuleError);
    const lostCards = r.state.ships.Ж.hand.length + r.state.ships.М.hand.length;
    expect(lostCards).toBe(s.ships.Ж.hand.length + s.ships.М.hand.length - 6);
  });

  it('«На абордаж» with boardTargetOnly and boardCompanyMax: only the target’s player puts cards, all it may', () => {
    const s = game('boarding', 'flagfire');
    s.redesign!.legend3!.n = { boardTargetOnly: 1, boardCompanyMax: 1 };
    const t = opposite(s, 'М');
    const other = Object.values(s.ships).find((x) => x.side === 'КОМПАНИЯ' && x.code !== t.code)!;
    const r = applyAction(s, { type: 'legend3', seat: 'М', full: false, target: t.code, cards: [] }, data).state;
    expect(r.ships[other.code].hand.length).toBe(s.ships[other.code].hand.length);
    expect(r.ships[t.code].hand.length).toBe(Math.max(0, s.ships[t.code].hand.length - N.boardWeak));
  });

  it('«Всё или ничего» with wagerFullMin: the full version only at a ship with that much Hull', () => {
    const s = game('wager', 'ranks');
    s.redesign!.legend3!.n = { wagerFullMin: 9 };
    const t = opposite(s, 'М');
    s.ships[t.code].tracks.hull = 8;
    expect(() => applyAction(s, { type: 'legend3', seat: 'М', full: true, target: t.code }, data)).toThrow(/Корпусом 9/);
    expect(() => applyAction(s, { type: 'legend3', seat: 'М', full: false, target: t.code }, data)).not.toThrow();
  });

  it('«Свистать всех наверх»: the ship gives its Volley, the ally fires twice', () => {
    let s = game('relay', 'flagship');
    s = act(s, { type: 'legend3', seat: 'Ж', full: false });
    expect(() => applyAction(s, { type: 'volley', ship: 'Ж', target: opposite(s, 'Ж').code }, data)).toThrow(RuleError);
    const t = opposite(s, 'М');
    s = act(s, { type: 'volley', ship: 'М', target: t.code });
    expect(() => act(s, { type: 'volley', ship: 'М', target: t.code })).not.toThrow();
  });

  it('bots play every variant to the end and play the Legend on both sides', () => {
    const pairs: [L3Pirates, L3Company][] = [
      ['barrel', 'reserve'], ['wager', 'ranks'], ['hook', 'line'], ['fireship', 'frigate'], ['byShip', 'byShip'], ['ambush', 'crossfire'], ['relay', 'flagship'],
      ['boarding', 'flagfire'],
    ];
    for (const [p, c] of pairs) {
      const by: Record<string, number> = {};
      for (const seed of labSeeds(1, 25)) {
        const g = playGame(data, seed, 'standard', undefined, { redesign: set(p, c), off: new Set(['trick:regroup']) });
        expect(g.winner).not.toBeNull();
        for (const [side, st] of Object.entries(g.stats)) by[side] = (by[side] ?? 0) + (st.counts['team:legend2'] ?? 0);
      }
      expect(by.ПИРАТЫ, `${p}`).toBeGreaterThan(0);
      expect(by.КОМПАНИЯ, `${c}`).toBeGreaterThan(0);
    }
  });
});
