// Window «Механики и командная игра» (docs/rules-2/team-ideas.md): the team mechanics behind Redesign.team do what the
// text says and bots play them to the end. Bot games only.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';
import { SET_0912 } from '../src/engine/rules2';
import { cardByCode, type Action, type GameState } from '../src/engine/state';
import type { TeamRules } from '../src/engine/team';

const data = loadGameData(raw);

function game(team: TeamRules): GameState {
  const s = structuredClone(createGame(data, { seed: 1, redesign: { ...SET_0912, team } }).state);
  s.active = 'ПИРАТЫ';
  s.teams.ПИРАТЫ.powder = 6;
  s.turn = { ...s.turn, volleys: { И: 0, Г: 0, Ж: 0, М: 0 }, played: { И: 0, Г: 0, Ж: 0, М: 0 } };
  return s;
}

function act(s: GameState, a: Action): GameState {
  let r = applyAction(s, a, data).state;
  while (r.pending?.kind === 'reactions') r = applyAction(r, { type: 'closeWindow' }, data).state;
  return r;
}

const opposite = (s: GameState, code: string) => Object.values(s.ships).find((x) => x.side !== s.ships[code].side && x.pos === s.ships[code].pos)!.code;

describe('team mechanics (Redesign.team)', () => {
  it('И1 «Плотники союзнику»: instead of its Volley the ship repairs the ally, once a turn', () => {
    let s = game({ aid: 2, aidCrew: 1 });
    s.ships.М.tracks.hull = 5;
    s = act(s, { type: 'aid', ship: 'Ж' });
    expect(s.ships.М.tracks.hull).toBe(7);
    expect(s.ships.Ж.tracks.crew).toBe(2);
    expect(() => act(s, { type: 'volley', ship: 'Ж', target: opposite(s, 'Ж') })).toThrow(/Залп/);
    expect(() => act(s, { type: 'aid', ship: 'М' })).toThrow(/раз за ход/);
  });

  it('И2 «Сигнал цели»: every later Volley at the first declared target gets +1, other targets do not', () => {
    const s = game({ signal: true });
    const t = opposite(s, 'М');
    const hull = s.ships[t].tracks.hull;
    let r = act(s, { type: 'volley', ship: 'М', target: t });
    const first = hull - r.ships[t].tracks.hull;
    const before = r.ships[t].tracks.hull;
    r = act(r, { type: 'volley', ship: 'Ж', target: t });
    const diag = r.ships.Ж.pos !== r.ships[t].pos ? 1 : 0;
    expect(before - r.ships[t].tracks.hull).toBe(Math.max(0, r.ships.Ж.tracks.guns - diag + 1));
    expect(first).toBeGreaterThan(0);
  });

  it('И3 «Одна команда на двоих»: a ship plays over its own Crew while the team has plays left', () => {
    const setup = (team: TeamRules) => {
      const s = game(team);
      const charge = [...s.ships.Ж.deck, ...s.ships.Ж.hand].find((c) => cardByCode(data, c).type === 'ЗАРЯД' && cardByCode(data, c).cost === 0)!;
      s.ships.Ж.deck = s.ships.Ж.deck.filter((c) => c !== charge);
      s.ships.Ж.hand = [...s.ships.Ж.hand.filter((c) => c !== charge), charge];
      s.turn.limit = { ...s.turn.limit, Ж: 1, М: 3 };
      s.turn.played = { ...s.turn.played, Ж: 1, М: 0 };
      return { s, a: { type: 'volley', ship: 'Ж', target: opposite(s, 'Ж'), charge } as Action };
    };
    const shared = setup({ sharedCrew: true });
    expect(() => act(shared.s, shared.a)).not.toThrow();
    const own = setup({ signal: true });
    expect(() => act(own.s, own.a)).toThrow(/лимит/);
  });

  it('И4 «Залп эскадры»: one Volley with the Guns of both, one Powder, the ally’s Volley spent', () => {
    const s = game({ squadron: true });
    const t = opposite(s, 'М');
    const powder = s.teams.ПИРАТЫ.powder;
    const hull = s.ships[t].tracks.hull;
    const r = act(s, { type: 'volley', ship: 'М', target: t, squad: true });
    const diag = s.ships.Ж.pos !== s.ships[t].pos ? 1 : 0;
    expect(hull - r.ships[t].tracks.hull).toBe(s.ships.М.tracks.guns + Math.max(0, s.ships.Ж.tracks.guns - diag));
    expect(r.teams.ПИРАТЫ.powder).toBe(powder - 1);
    expect(() => act(r, { type: 'volley', ship: 'Ж', target: t })).toThrow(/Залп/);
  });

  it('И5 «Подносчики»: the second ship’s Volley at the first target costs no Powder and has no +1', () => {
    const s = game({ freeSecond: true });
    const t = opposite(s, 'М');
    let r = act(s, { type: 'volley', ship: 'М', target: t });
    const powder = r.teams.ПИРАТЫ.powder;
    const before = r.ships[t].tracks.hull;
    r = act(r, { type: 'volley', ship: 'Ж', target: t });
    expect(r.teams.ПИРАТЫ.powder).toBe(powder);
    const diag = r.ships.Ж.pos !== r.ships[t].pos ? 1 : 0;
    expect(before - r.ships[t].tracks.hull).toBe(Math.max(0, r.ships.Ж.tracks.guns - diag));
  });

  it('after the critic: no carpenters from a ship that cannot fire; the Dutchman that sent them gets no «Сердце Джонса»', () => {
    const s = game({ aid: 2, aidByGuns: true });
    s.ships.Ж.tracks.guns = 0;
    s.ships.М.tracks.hull = 5;
    expect(() => act(s, { type: 'aid', ship: 'Ж' })).toThrow(/стрелять не может/);
    const g = game({ aid: 2, aidByGuns: true });
    g.ships.Ж.tracks.hull = 4;
    const r = act(g, { type: 'aid', ship: 'М' });
    expect(r.ships.Ж.tracks.hull).toBe(4 + g.ships.М.tracks.guns - 1);
    let c = game({ aid: 2 });
    c.active = 'КОМПАНИЯ';
    c.ships.И.tracks.hull = 6;
    c = act(c, { type: 'aid', ship: 'Г' });
    expect(c.ships.И.tracks.hull).toBe(8);
    expect(() => act(c, { type: 'volley', ship: 'Г', target: opposite(c, 'Г'), heart: true })).toThrow(/Сердца Джонса/);
  });

  it('after the critic: a squadron Volley is never «без Реакций» and leaves no «Сердце Джонса»', () => {
    let c = game({ squadron: true });
    c.active = 'КОМПАНИЯ';
    c.teams.КОМПАНИЯ.powder = 6;
    c = act(c, { type: 'volley', ship: 'И', target: opposite(c, 'И'), squad: true });
    expect(() => act(c, { type: 'volley', ship: 'Г', target: opposite(c, 'Г'), heart: true })).toThrow(/эскадры/);
  });

  it('bot games with each mechanic play to the end', () => {
    for (const team of [{ aid: 2 }, { aid: 2, aidByGuns: true }, { signal: true }, { sharedCrew: true }, { sharedCrew: true, sharedCap: 1 }, { squadron: true }, { freeSecond: true }] as TeamRules[]) {
      for (const seed of labSeeds(5, 15)) {
        const g = playGame(data, seed, 'standard', undefined, { redesign: { ...SET_0912, team }, off: new Set(['trick:regroup']) });
        expect(['ПИРАТЫ', 'КОМПАНИЯ', 'НИЧЬЯ']).toContain(g.winner);
      }
    }
  });
});
