// «Что даст Манёвр» (src/engine/movePreview.ts): the preview of a ship's move on the field Д and the sea map, the word
// «Манёвр» in the steps of the turn, and that the preview reads only what a player sees.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import { BF_CONFIGS } from '../scripts/battlefield-configs';
import { seaRedesign } from '../scripts/pole-mir-configs';
import { SET_0912 } from '../src/engine/rules2';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { manoeuvreName, movePreview, shipMoveLines } from '../src/engine/movePreview';
import { regroupPreview } from '../src/engine/regroupPreview';
import { seaMapOf } from '../src/engine/seaPlay';
import { registerSeaMap } from '../src/engine/seaMaps';
import type { SeaMapFile } from '../src/engine/seaMap';
import archipelagoFile from '../data/maps/archipelago.json';
import type { GameState, Redesign } from '../src/engine/state';
import { forgotten, turnSteps } from '../src/engine/turnSteps';
import { viewFor } from '../src/engine/view';
import { playGame } from '../src/engine/sim/sim';

const data = loadGameData(raw);

/** The Pirates on turn, nothing done, Powder and Sails full, no sea card (it may cut the Sails or stop the moves). */
function game(redesign: Redesign): GameState {
  const s = structuredClone(createGame(data, { seed: 1, redesign }).state);
  s.active = 'ПИРАТЫ';
  s.teams.ПИРАТЫ.powder = 6;
  s.teams.КОМПАНИЯ.powder = 6;
  s.turn = { ...s.turn, volleys: { Ж: 0, М: 0, И: 0, Г: 0 }, firstTarget: null };
  if (s.sea) s.sea.current = null;
  for (const x of Object.values(s.ships)) x.tracks = { ...x.tracks, sails: data.ships.find((d) => d.code === x.code)!.sails };
  return s;
}

const sea = (variant = 'zK', map = 'archipelago') => game(seaRedesign(variant, map));

/**
 * A map of the test's own (the request of «Поле и мир», 17.12: the built-in maps change — archipelago v6 has no open
 * sea): the zones of the built-in archipelago, all open sea but its first reef. The rule under test stays the same.
 */
function plainMap(): string {
  const f = structuredClone(archipelagoFile) as unknown as SeaMapFile;
  let reef = false;
  f.zones = f.zones!.map((z) => {
    if (!reef && z.type === 'reef') {
      reef = true;
      return z;
    }
    return { id: z.id, type: 'sea' as const, label: z.label } as typeof z;
  });
  f.id = 'test-open-reef';
  registerSeaMap(f);
  return f.id;
}

describe('«Что даст Манёвр»: the sea map', () => {
  it('lists every legal move, the best first, each a real move of the engine', () => {
    const s = sea();
    const p = movePreview(s, data, 'ПИРАТЫ');
    if (!p.ok) throw new Error(p.reason);
    expect(p.moves.length).toBeGreaterThan(1);
    for (let i = 1; i < p.moves.length; i++) expect(p.moves[i - 1].score).toBeGreaterThanOrEqual(p.moves[i].score);
    for (const m of p.moves) {
      const after = applyAction(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: m.ship, to: m.to }, data).state;
      expect(after.ships[m.ship].pos).toBe(m.to);
      expect(m.lines[0]).toMatch(/→ зона/);
    }
    expect(p.stay.ours).toHaveLength(2);
  });

  it('a reef on the way shows the Hull lost; wreckage — the Powder taken', () => {
    const s = sea('zK', plainMap());
    const map = seaMapOf(s);
    const reef = map.cells.findIndex((c, i) => c.type === 'reef' && map.adj[i].some((n) => map.cells[n].type === 'sea'));
    expect(reef).toBeGreaterThanOrEqual(0);
    const from = map.adj[reef].find((c) => map.cells[c].type === 'sea')!;
    s.ships.М.pos = from;
    const p = movePreview(s, data, 'ПИРАТЫ');
    if (!p.ok) throw new Error(p.reason);
    const intoReef = p.moves.find((m) => m.ship === 'М' && m.to === reef)!;
    expect(intoReef.hull).toBe(1);
    expect(intoReef.lines).toContain('Корпус −1 (риф)');

    // No map of «Поле и мир» has wreckage yet: a token is put by hand.
    const t = sea('zK', plainMap());
    const tm = seaMapOf(t);
    const wreck = tm.cells.findIndex((c, i) => c.type === 'sea' && tm.adj[i].some((n) => tm.cells[n].type === 'sea'));
    t.seaCells!.loot = [wreck];
    const near = tm.adj[wreck].find((c) => tm.cells[c].type === 'sea')!;
    t.ships.М.pos = near;
    const q = movePreview(t, data, 'ПИРАТЫ');
    if (!q.ok) throw new Error(q.reason);
    const loot = q.moves.find((m) => m.ship === 'М' && m.to === wreck)!;
    expect(loot.powder).toBeGreaterThan(0);
    expect(loot.lines.join(' ')).toMatch(/Порох \+\d \(обломки\)/);
  });

  it('the enemy threat counts the enemy move: out of reach now, in reach after one enemy step', () => {
    const s = sea('zA', plainMap());
    const map = seaMapOf(s);
    // Our ships together in one zone; each enemy ship two zones away: out of reach where it stands (zA: far 1).
    const home = s.ships.Ж.pos;
    s.ships.М.pos = home;
    const two = map.cells.findIndex((c, i) => map.dist[home][i] === 2 && c.type === 'sea');
    expect(two).toBeGreaterThanOrEqual(0);
    s.ships.И.pos = two;
    s.ships.Г.pos = two;
    const p = movePreview(s, data, 'ПИРАТЫ');
    if (!p.ok) throw new Error(p.reason);
    expect(p.stay.theirs.some((x) => x && x.damage > 0)).toBe(true);
    // Running away (any move that puts the ship farther) is shown as safer for that ship.
    const away = p.moves.find((m) => m.ship === 'М' && map.dist[m.to][two] > 2);
    if (away) expect(away.theirs.find((x) => x.ship === 'М')!.after?.damage ?? 0).toBeLessThanOrEqual(away.theirs.find((x) => x.ship === 'М')!.before?.damage ?? 0);
  });

  it('reads only what a player sees: the same preview on the Pirates’ view as on the full state', () => {
    const s = sea();
    const full = movePreview(s, data, 'ПИРАТЫ');
    const view = movePreview(viewFor(s, ['Ж', 'М']), data, 'ПИРАТЫ');
    expect(view).toEqual(full);
  });

  it('in bot games on the 3 maps: the same preview on the team’s view; the enemy’s view never fails', { timeout: 60_000 }, () => {
    let states = 0;
    for (const map of ['archipelago', 'fort-strait', 'open-sea']) {
      playGame(data, 5, 'standard', (st) => {
        if (st.winner || st.pending) return;
        const side = st.active;
        const own = Object.values(st.ships).filter((x) => x.side === side).map((x) => x.code);
        const enemy = Object.values(st.ships).filter((x) => x.side !== side).map((x) => x.code);
        expect(movePreview(viewFor(st, own), data, side)).toEqual(movePreview(st, data, side));
        expect(() => movePreview(viewFor(st, enemy), data, side)).not.toThrow();
        states++;
      }, { redesign: seaRedesign('zK', map), off: new Set(['trick:regroup']) });
    }
    expect(states).toBeGreaterThan(50);
  });

  it('after the first Volley no ship moves (beforeVolley): the preview says why', () => {
    const s = sea();
    s.turn.volleys.Ж = 1;
    const p = movePreview(s, data, 'ПИРАТЫ');
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.reason).toMatch(/до первого Залпа/);
  });
});

describe('«Что даст Манёвр»: the field Д and the set 09.12', () => {
  it('field Д: the moves by columns with the numbers', () => {
    const s = game(BF_CONFIGS.gridB.redesign!);
    const p = movePreview(s, data, 'ПИРАТЫ');
    if (!p.ok) throw new Error(p.reason);
    expect(p.moves.length).toBeGreaterThan(0);
    expect(p.moves[0].lines[0]).toMatch(/→ колонка [123]/);
  });

  it('without a field the manoeuvre of 09.12 is the swap: regroupPreview, the word «Манёвр»', () => {
    const main = game({});
    expect(manoeuvreName(main)).toBe('Перестроение');
    const s = game(SET_0912);
    expect(manoeuvreName(s)).toBe('Манёвр');
    expect(movePreview(s, data, 'ПИРАТЫ').ok).toBe(false);
    s.active = 'КОМПАНИЯ';
    const r = regroupPreview(s, data, 'ПИРАТЫ');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('Манёвр — только в свой ход');
  });
});

describe('«Шаги хода» with the manoeuvre', () => {
  it('the sea map: «Манёвр» before the Volleys, the ships that may move; a tip in «Не забыли?»', () => {
    const s = sea();
    const steps = turnSteps(s, data, 'ПИРАТЫ');
    const keys = steps.map((x) => x.key);
    expect(keys.indexOf('regroup')).toBeLessThan(keys.indexOf('volleys'));
    const move = steps.find((x) => x.key === 'regroup')!;
    expect(move.title).toBe('Манёвр');
    expect(move.status).toBe('open');
    expect(move.detail).toMatch(/может сходить/);
    expect(forgotten(s, data, 'ПИРАТЫ').find((x) => x.key === 'regroup')?.text).toMatch(/^Манёвр доступен/);

    s.turn.volleys.Ж = 1;
    const later = turnSteps(s, data, 'ПИРАТЫ').find((x) => x.key === 'regroup')!;
    expect(later.status).toBe('skip');
    expect(forgotten(s, data, 'ПИРАТЫ').some((x) => x.key === 'regroup')).toBe(false);
  });

  it('the main game keeps «Перестроение»; the set 09.12 says «Манёвр»', () => {
    expect(turnSteps(game({}), data, 'ПИРАТЫ').find((x) => x.key === 'regroup')!.title).toBe('Перестроение');
    expect(turnSteps(game(SET_0912), data, 'ПИРАТЫ').find((x) => x.key === 'regroup')!.title).toBe('Манёвр');
  });
});

describe('«Что даст Манёвр»: lines for one ship', () => {
  it('staying first, then the best moves of the ship with what they cost', () => {
    const s = sea();
    const lines = shipMoveLines(movePreview(s, data, 'ПИРАТЫ'), 'М');
    expect(lines[0]).toMatch(/^Остаться: Залп (до \d|нет), по нему до \d+\.$/);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.length).toBeLessThanOrEqual(4);
    expect(lines[1]).toMatch(/^Зона .+: Залп (до \d|нет), по нему до \d+/);
  });
});
