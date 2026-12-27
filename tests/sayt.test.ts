// The probes of the site («sayt», «zhurnal», «legenda-ryadom»): the logic under the windows. The game itself does not change.
import { describe, expect, it } from 'vitest';
import phrases from '../data/gazette.json';
import { gazetteFacts, gazettes, NEWS, paperText, type GazettePhrases } from '../src/engine/gazette';
import { guessOptions, instinctAfter, instinctLine, makeGuess, newInstinct, NO_VOLLEY } from '../src/engine/instinct';
import { legendNow, teamLegendNow } from '../src/engine/legendNow';
import { replay, type MatchSetup } from '../src/engine/match';
import type { GameEvent } from '../src/engine/state';
import { applyAction } from '../src/engine/engine';
import { runSims } from '../src/engine/sim/sim';
import { viewFor } from '../src/engine/view';
import { forkBoard, forkLines, forkRecord, forkVerdict } from '../src/engine/whatIf';
import { forkHash, hasFork, MAX_LINK, readFork, seatFork } from '../src/net/forkLink';
import { LocalGame } from '../src/net/local';
import { data, newGame, passTo } from './helpers';

const PHRASES = phrases as unknown as GazettePhrases;

function botGame(seed: number, proby?: string[]): LocalGame {
  const setup: MatchSetup = { game: { seed, ...(proby ? { proby } : {}) }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true };
  const g = new LocalGame(data, setup);
  for (let i = 0; i < 2000 && !g.state.winner; i++) g.botStep();
  expect(g.state.winner).toBeTruthy();
  return g;
}
const games = [29, 224, 271, 5, 7, 11, 13, 17].map((x) => botGame(x));

describe('the probes of the site change nothing in the game', () => {
  it('the bots play the same games with them', () => {
    const plain = runSims(data, { games: 30, seed: 1 }).wins;
    expect(runSims(data, { games: 30, seed: 1, proby: ['sayt', 'zhurnal', 'legenda-ryadom'] }).wins).toEqual(plain);
    expect(botGame(29, ['sayt']).actions).toEqual(games[0].actions);
  });
});

describe('«А если бы?»', () => {
  const g = games[0];
  it('goes on from any step but the last, with the same state', () => {
    for (const n of [0, 1, Math.floor(g.actions.length / 2), g.actions.length - 1]) {
      const r = forkRecord(data, g, n, 'ПИРАТЫ')!;
      expect(r.actions).toEqual(g.actions.slice(0, n));
      expect(r.setup.players).toEqual({ ПИРАТЫ: 'human', КОМПАНИЯ: 'bot' });
      expect(r.setup.openHands).toBe(false);
      expect(LocalGame.fromRecord(data, r).state).toEqual(replay(data, g.setup, g.actions.slice(0, n)));
    }
    expect(forkRecord(data, g, g.actions.length, 'ПИРАТЫ')).toBeNull();
    expect(forkRecord(data, g, -1, 'ПИРАТЫ')).toBeNull();
    expect(forkRecord(data, { setup: g.setup, actions: g.actions.slice(0, 5) }, 2, 'both')).toBeNull();
  });
  it('tells «Тогда» and «Теперь», a fork of a fork keeps the first end', () => {
    const r = forkRecord(data, g, 10, 'both')!;
    const lines = forkLines(r.setup.fork!, { winner: 'НИЧЬЯ', round: 9 });
    expect(lines[0]).toMatch(/^Развилка: раунд \d+, ход (Пиратов|Компании)$/);
    expect(lines[1]).toBe(`Тогда: победа ${g.state.winner === 'ПИРАТЫ' ? 'Пиратов' : 'Компании'}, раунд ${g.state.round}`);
    expect(lines[2]).toBe('Теперь: ничья, раунд 9');
    expect(forkVerdict(r.setup.fork!, 'НИЧЬЯ')).toBe('Судьба переписана');
    expect(forkVerdict(r.setup.fork!, g.state.winner!)).toBe('Вышло так же');
    const again = new LocalGame(data, { ...r.setup, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' } }, r.actions);
    for (let i = 0; i < 2000 && !again.state.winner; i++) again.botStep();
    expect(forkRecord(data, again, 3, 'both')!.setup.fork!.winner).toBe(g.state.winner);
    expect(forkBoard(data, LocalGame.fromRecord(data, r).state)).toMatch(/^Пираты: «.+» Корпус \d+.* · Компания: «.+» Корпус \d+/);
  });
  it('travels in a link and comes back the same', async () => {
    for (const x of games) {
      const r = forkRecord(data, x, x.actions.length - 2, 'КОМПАНИЯ')!;
      const hash = (await forkHash(data, r))!;
      expect(hasFork(hash)).toBe(true);
      expect(hash.length).toBeLessThan(MAX_LINK / 2);
      expect(await readFork(data, hash)).toEqual(r);
    }
    const r = seatFork(forkRecord(data, g, 4, 'ПИРАТЫ')!, 'КОМПАНИЯ');
    expect(r.setup.players).toEqual({ ПИРАТЫ: 'bot', КОМПАНИЯ: 'human' });
  });
  it('a spoiled link and a game by older cards are told in words', async () => {
    const hash = (await forkHash(data, forkRecord(data, g, 8, 'ПИРАТЫ')!))!;
    await expect(readFork(data, hash.slice(0, -20))).rejects.toThrow('повреждена');
    await expect(readFork(data, '#razvilka=привет')).rejects.toThrow('повреждена');
    await expect(readFork({ ...data, version: '0.4' }, hash)).rejects.toThrow('старым картам');
    const other = structuredClone(data);
    for (const c of Object.values(other.decks).flat()) c.cost += 1;
    other.rules.hand -= 1;
    await expect(readFork(other, hash)).rejects.toThrow('старым картам');
  });
});

describe('«Свежие газеты»', () => {
  it('two papers, the winner first; every fact is in both, nothing unfilled, no phrase twice', () => {
    for (const g of games) {
      const papers = gazettes(data, g.setup, g.actions, PHRASES);
      expect(papers.map((p) => p.side)).toEqual(g.state.winner === 'КОМПАНИЯ' ? ['КОМПАНИЯ', 'ПИРАТЫ'] : ['ПИРАТЫ', 'КОМПАНИЯ']);
      const sunk = Object.values(g.state.ships).filter((x) => x.sunk).length;
      for (const p of papers) {
        expect(paperText(p)).not.toMatch(/[{}]|undefined|«»| {2}/);
        expect(new Set(p.items).size).toBe(p.items.length);
        expect(p.items.length).toBeLessThanOrEqual(NEWS + 3);
        expect(p.items.length).toBeGreaterThanOrEqual(3);
        expect(p.headline).toBeTruthy();
      }
      expect(gazetteFacts(data, g.setup, g.actions).facts.filter((f) => f.kind === 'sunk')).toHaveLength(sunk);
      expect(gazettes(data, g.setup, g.actions, PHRASES)).toEqual(papers);
    }
  });
  it('the numbers are the game’s: the best Volley of each team', () => {
    const g = games[0];
    let best = 0;
    replay(data, g.setup, g.actions, ({ after, events }) => {
      for (const e of events) if (e.type === 'hit' && after.ships[e.ship].side === 'ПИРАТЫ') best = Math.max(best, e.damage);
    });
    expect(gazetteFacts(data, g.setup, g.actions).facts.find((f) => f.kind === 'best' && f.side === 'ПИРАТЫ')?.n).toBe(best);
  });
  it('a miss is the deed of the ship that fired: its own paper speaks as the gunner', () => {
    let seen = 0;
    for (const g of games) {
      const misses = gazetteFacts(data, g.setup, g.actions).facts.filter((f) => f.kind === 'miss');
      for (const f of misses) expect(f.side).toBe(newGame().ships[f.ship].side);
      seen += misses.length;
    }
    expect(seen).toBeGreaterThan(0);
  });
  it('has a phrase for each kind in both voices', () => {
    const both = ['win', 'winClose', 'lose', 'loseClose', 'draw', 'sunkOur', 'sunkFoe', 'bestOur', 'bestFoe', 'legendOur', 'legendFoe', 'missOur', 'missFoe', 'leadOur', 'leadFoe', 'burned', 'calm', 'ads'];
    for (const [side, kinds] of [['ПИРАТЫ', [...both, 'jackOur']], ['КОМПАНИЯ', [...both, 'jackFoe']]] as const) {
      for (const k of kinds) expect(PHRASES[side][k]?.length, `${side} ${k}`).toBeGreaterThanOrEqual(2);
      const all = Object.values(PHRASES[side]).filter(Array.isArray).flat();
      expect(new Set(all).size).toBe(all.length);
    }
  });
});

describe('«Чую, куда ударит»', () => {
  const ships = newGame().ships;
  const volley = (ship: string, target: string) => ({ type: 'volley', ship, target }) as unknown as GameEvent;
  const end = (side: string) => ({ type: 'turnEnded', side }) as unknown as GameEvent;

  it('offers the ships afloat and «обойдётся»', () => {
    const s = newGame();
    expect(guessOptions(s, 'ПИРАТЫ').sort()).toEqual(['none', 'Ж', 'М'].sort());
    s.ships.Ж.sunk = true;
    expect(guessOptions(s, 'ПИРАТЫ')).toEqual(['М', NO_VOLLEY]);
  });
  it('counts the first Volley of the enemy only', () => {
    let m = makeGuess(newInstinct(), 'М');
    m = instinctAfter(m, [volley('И', 'М')], ships, 'ПИРАТЫ', 'КОМПАНИЯ');
    expect(m).toMatchObject({ right: 1, total: 1, streak: 1, closed: true, last: { ok: true, was: 'М' } });
    expect(makeGuess(m, 'Ж')).toBe(m);
    expect(instinctAfter(m, [volley('Г', 'Ж')], ships, 'ПИРАТЫ', 'КОМПАНИЯ')).toEqual(m);
    m = instinctAfter(m, [end('КОМПАНИЯ')], ships, 'ПИРАТЫ', 'КОМПАНИЯ');
    expect(m).toMatchObject({ guess: null, closed: false, total: 1 });
    // the player's own Volley and the end of the own turn do not answer
    m = makeGuess(m, 'Ж');
    expect(instinctAfter(m, [volley('М', 'И'), end('ПИРАТЫ')], ships, 'ПИРАТЫ', 'ПИРАТЫ')).toEqual(m);
    m = instinctAfter(m, [volley('И', 'М')], ships, 'ПИРАТЫ', 'КОМПАНИЯ');
    expect(m).toMatchObject({ right: 1, total: 2, streak: 0, best: 1 });
    expect(instinctLine(m)).toBe('Чутьё: 1 из 2');
  });
  it('a turn without a Volley is «обойдётся», no guess is no answer', () => {
    let m = instinctAfter(makeGuess(newInstinct(), NO_VOLLEY), [end('КОМПАНИЯ')], ships, 'ПИРАТЫ', 'КОМПАНИЯ');
    expect(m).toMatchObject({ right: 1, total: 1, last: { ok: true, was: NO_VOLLEY } });
    m = instinctAfter(m, [volley('И', 'Ж'), end('КОМПАНИЯ')], ships, 'ПИРАТЫ', 'КОМПАНИЯ');
    expect(m.total).toBe(1);
    expect(instinctLine(newInstinct())).toBeNull();
  });
  it('a chosen answer is taken back by the same press', () => {
    expect(makeGuess(makeGuess(newInstinct(), 'Ж'), 'Ж').guess).toBeNull();
  });
});

describe('«Легенда рядом»', () => {
  it('the numbers are what the engine does', () => {
    const s = passTo(newGame({ legends: true, sea: false }), 'КОМПАНИЯ');
    s.teams.КОМПАНИЯ.powder = 8;
    s.ships.Ж.tracks.sails = 0;
    s.ships.М.tracks.hull = 2;
    const l = legendNow(s, data, 'И')!;
    expect(l).toMatchObject({ name: 'Армада Компании', ready: true, charge: { have: 8, need: 2, what: 'Порох' } });
    let after = applyAction(s, { type: 'playLegend', seat: 'И' }, data).state;
    if (after.pending) after = applyAction(after, { type: 'closeWindow' }, data).state;
    expect(l.now).toContain(`«Жемчужина»: Корпус ${s.ships.Ж.tracks.hull} → ${after.ships.Ж.tracks.hull}`);
    expect(l.now).toContain('«Месть»: потопит');
    expect(after.ships.М.sunk).toBe(true);
  });
  it('«Корабль в бутылке»: whom it sinks or why nobody', () => {
    const s = newGame({ legends: true });
    s.teams.ПИРАТЫ.powder = 1;
    const l = legendNow(s, data, 'М')!;
    expect(l.ready).toBe(false);
    expect(l.status).toBe('Не хватает: Порох 1 из 3');
    expect(l.now[0]).toMatch(/^Пока некого: у «(Индевора|Голландца)» Корпус \d+, у «(Индевора|Голландца)» Корпус \d+, а нужно 3 или меньше$/);
    s.ships.И.tracks.hull = 3;
    expect(legendNow(s, data, 'М')!.now).toEqual(['«Индевор»: потопит сразу']);
  });
  it('«Кракен» asks for Souls, «Джек ускользает» waits for the end', () => {
    const s = newGame({ legends: true });
    expect(legendNow(s, data, 'Г')!.charge).toEqual({ have: s.ships.Г.souls, need: 3, what: 'Души' });
    expect(legendNow(s, data, 'Г')!.now.at(-1)).toBe('Одна цель на выбор');
    s.teams.ПИРАТЫ.powder = 2;
    expect(legendNow(s, data, 'Ж')!.now[0]).toContain('уцелеет: Корпус станет 2');
    s.teams.ПИРАТЫ.powder = 1;
    expect(legendNow(s, data, 'Ж')!.now[0]).toContain('не спасёт');
    s.ships.Ж.legend = false;
    expect(legendNow(s, data, 'Ж', true)).toMatchObject({ charge: null, status: 'Уже сыграна', now: [] });
  });
  it('is the same from the view of the enemy: nothing hidden is read', () => {
    const s = newGame({ legends: true });
    for (const code of ['Ж', 'М', 'И', 'Г']) {
      expect(legendNow(viewFor(s, ['Ж', 'М']), data, code)).toEqual(legendNow(s, data, code));
      expect(legendNow(viewFor(s, ['И', 'Г']), data, code)).toEqual(legendNow(s, data, code));
    }
  });
  it('has a place for the Legend of the team', () => {
    const s = newGame();
    expect(teamLegendNow(s, 'ПИРАТЫ')).toBeNull();
    s.redesign = { legend2: { weak: 3, full: 5, boost: [1, 2], shield: [1, 2] } };
    s.r2 = { charges: { ПИРАТЫ: 2 } };
    expect(teamLegendNow(s, 'ПИРАТЫ')).toMatchObject({ kind: 'team', ready: false, charge: { have: 2, need: 3 } });
    s.r2.charges!.ПИРАТЫ = 5;
    expect(teamLegendNow(s, 'ПИРАТЫ')).toMatchObject({ ready: true, status: 'Заряжена полностью' });
  });
});
