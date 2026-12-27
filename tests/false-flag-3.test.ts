// Window «Механики и командная игра» (docs/rules-2/false-flag-3.md): «Ложный флаг» 3, the author's edit of 09.12 — the
// flag opens at ANY Company Volley at its ship in the Company turn (once a Legend), as the Pirates' answer before the
// damage; the Pirates answer at every Volley at their ships, so the window opens at the blank too. Bot games only.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame } from '../src/engine/sim/sim';
import { SET_0912 } from '../src/engine/rules2';
import { eventsFor, viewFor } from '../src/engine/view';
import { type Action, type GameState, type Redesign } from '../src/engine/state';

const data = loadGameData(raw);
const N = { ambushTokens: 1, ambushAsk: 1, ambushOpenAt: 4, depthBefore: 1, depthPayNow: 1, depthWeak: 1, depthFull: 3 };
const set: Redesign = { ...SET_0912, legend3: { p: 'ambush', c: 'depth', n: N } };

function armed(full: boolean, flag = 'М'): GameState {
  let s = structuredClone(createGame(data, { seed: 1, redesign: set }).state);
  s.active = 'ПИРАТЫ';
  s.r2!.charges = { ПИРАТЫ: 5, КОМПАНИЯ: 0 };
  s.teams.ПИРАТЫ.powder = 6;
  s.teams.КОМПАНИЯ.powder = 6;
  s = applyAction(s, { type: 'legend3', seat: 'Ж', full, target: flag }, data).state;
  s.active = 'КОМПАНИЯ';
  s.turn = { ...s.turn, volleys: { И: 0, Г: 0, Ж: 0, М: 0 } };
  return s;
}

const step = (s: GameState, a: Action) => applyAction(s, a, data).state;
const close = (s: GameState) => {
  while (s.pending?.kind === 'reactions') s = step(s, { type: 'closeWindow' });
  return s;
};

describe('«Ложный флаг» 3: the flag at any Company Volley', () => {
  it('a Volley at either Pirate ship asks the Pirates, the flag waits through a small Volley and opens at the next one', () => {
    let s = armed(false);
    expect(s.r2!.l3!.trap).toMatchObject({ flag: 'М', full: false });
    // A Volley at the blank: the window opens too (the pause tells nothing), but the flag cannot be opened there.
    let r = step(s, { type: 'volley', ship: 'Г', target: 'Ж' });
    expect(r.pending?.kind).toBe('reactions');
    expect(() => step(r, { type: 'openFlag', seat: 'Ж' })).toThrow(/пустышка/);
    r = close(r);
    expect(r.r2!.l3!.trap?.flag).toBe('М');
    // The first Volley at the flag: the Pirates say «нет» — the damage goes, the flag stays.
    const hull = r.ships.М.tracks.hull;
    let t = step(r, { type: 'volley', ship: 'И', target: 'М' });
    expect(t.pending?.kind).toBe('reactions');
    t = close(t);
    expect(t.ships.М.tracks.hull).toBeLessThan(hull);
    expect(t.r2!.l3!.trap?.flag).toBe('М');
  });

  it('opened: the weak flag cancels the Volley (its Powder spent), the trap is gone, the next Volley is not asked', () => {
    let s = armed(false);
    const hull = s.ships.М.tracks.hull;
    const powder = s.teams.КОМПАНИЯ.powder;
    s = step(s, { type: 'volley', ship: 'И', target: 'М' });
    s = close(step(s, { type: 'openFlag', seat: 'М' }));
    expect(s.ships.М.tracks.hull).toBe(hull);
    expect(s.teams.КОМПАНИЯ.powder).toBeLessThan(powder);
    expect(s.r2!.l3!.trap).toBeUndefined();
    expect(s.turn.volleys.И).toBeGreaterThan(0);
  });

  it('opened in full: «свои по своим» — the other Company ship loses the shooter’s Guns − 1 Hull', () => {
    let s = armed(true);
    const guns = s.ships.И.tracks.guns;
    const other = s.ships.Г.tracks.hull;
    s = step(s, { type: 'volley', ship: 'И', target: 'М' });
    s = close(step(s, { type: 'openFlag', seat: 'Ж' }));
    expect(s.ships.Г.tracks.hull).toBe(Math.max(0, other - (guns - 1)));
  });

  it('a lone Pirate ship opens the flag only at the first Volley at it', () => {
    let s = armed(false);
    s.ships.Ж.sunk = true;
    s.ships.Ж.tracks.hull = 0;
    s = close(step(s, { type: 'volley', ship: 'Г', target: 'М' }));
    s = step(s, { type: 'volley', ship: 'И', target: 'М' });
    expect(s.pending?.kind).toBe('reactions');
    expect(() => step(s, { type: 'openFlag', seat: 'М' })).toThrow(/первый Залп/);
  });

  it('the event of the Legend does not tell the Company the flag ship (finding R-05 of «Ревизор»)', () => {
    let s = structuredClone(createGame(data, { seed: 1, redesign: set }).state);
    s.active = 'ПИРАТЫ';
    s.r2!.charges = { ПИРАТЫ: 5, КОМПАНИЯ: 0 };
    s.teams.ПИРАТЫ.powder = 6;
    const r = applyAction(s, { type: 'legend3', seat: 'Ж', full: false, target: 'М' }, data);
    const shown = (viewer: string[]) => eventsFor(r.state, viewer, r.events).filter((e) => e.type === 'legend3');
    expect(shown(['И', 'Г'])).toHaveLength(1);
    expect(JSON.stringify(shown(['И', 'Г']))).not.toContain('"М"');
    expect(shown(['Ж', 'М'])[0]).toMatchObject({ target: 'М' });
  });

  it('the flag ends with the Company turn; the Company does not see where it lies', () => {
    const s = armed(false);
    expect(viewFor(s, ['И', 'Г']).r2!.l3!.trap!.flag).not.toBe('М');
    expect(viewFor(s, ['Ж', 'М']).r2!.l3!.trap!.flag).toBe('М');
    const after = close(step(s, { type: 'endTurn', side: 'КОМПАНИЯ' }));
    expect(after.r2!.l3!.trap).toBeUndefined();
  });

  it('bot games play to the end and the site bot opens the flag', () => {
    let opened = 0;
    let wins = 0;
    for (const seed of labSeeds(3, 40)) {
      const g = playGame(data, seed, 'standard', undefined, { redesign: set, off: new Set(['trick:regroup']) });
      wins += g.winner === 'ПИРАТЫ' ? 1 : 0;
      const c = g.stats.ПИРАТЫ.counts;
      opened += (c['team:fx:ambush'] ?? 0) + (c['team:fx:ambushFull'] ?? 0);
    }
    expect(wins).toBeGreaterThan(5);
    expect(opened).toBeGreaterThan(0);
  });
});
