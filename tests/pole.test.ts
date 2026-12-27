// The proba «pole» (docs/rules-2/pole-zamysel.md): «Борт и нос», the galleon, the whirlpool — only on the sea map and only
// with the key; and «видно до хода» (seaPlan.ts): what the map window promises before a move is what the engine then does.
import { describe, expect, it } from 'vitest';
import { applyAction, createGame } from '../src/engine/engine';
import { describe as describeLog } from '../src/engine/log';
import { previewVolley, tryAction } from '../src/engine/hints';
import { galleonZone, lineOf } from '../src/engine/seaMap';
import { axisOf, seaEndTurn, seaMapOf, seaRoundStart, seaRulesOf } from '../src/engine/seaPlay';
import { seaPlan, seaStay } from '../src/engine/seaPlan';
import { createRng } from '../src/engine/rng';
import { runSims } from '../src/engine/sim/sim';
import type { Action, Ctx, GameState } from '../src/engine/state';
import { data, seaCode } from './helpers';

function game(map: string, on = true): GameState {
  const s = structuredClone(createGame(data, { seed: 1, seaMap: map, ...(on ? { proby: ['pole'] } : {}) }).state);
  s.active = 'ПИРАТЫ';
  s.teams.ПИРАТЫ.powder = 6;
  s.teams.КОМПАНИЯ.powder = 6;
  s.turn = { ...s.turn, volleys: { Ж: 0, М: 0, И: 0, Г: 0 }, firstTarget: null };
  s.sea!.current = null;
  for (const x of Object.values(s.ships)) x.tracks = { ...x.tracks, sails: data.ships.find((d) => d.code === x.code)!.sails };
  return s;
}
const zone = (s: GameState, id: string) => seaMapOf(s).cells.findIndex((c) => c.id === id);
const ctx = (s: GameState): Ctx => ({ s, data, rng: createRng(1), events: [] });
const act = (s: GameState, a: Action) => applyAction(s, a, data).state;
const term = (s: GameState, ship: string, target: string, what: string) => {
  const p = previewVolley(s, data, { ship, target });
  if (!p.ok) throw new Error(p.reason);
  return p.terms.find((t) => t.what === what)?.n ?? 0;
};

describe('the key', () => {
  it('without it a sea-map game has none of the new rules', () => {
    const s = game('open-sea', false);
    expect(seaRulesOf(s)!.bow).toBeUndefined();
    expect(seaRulesOf(s)!.mech).toBeUndefined();
    expect(tryAction(s, { type: 'seaTurn', side: 'ПИРАТЫ', ship: 'Ж' }, data).ok).toBe(false);
  });
  it('with it the ordinary game («Борт к борту») plays the same games', () => {
    expect(runSims(data, { games: 40, seed: 1, proby: ['pole'] }).wins).toEqual(runSims(data, { games: 40, seed: 1 }).wins);
  });
  it('each map has its own: a galleon or a whirlpool', () => {
    expect(['open-sea', 'archipelago', 'fort-strait', 'hex-windward', 'random-15'].map((m) => seaRulesOf(game(m))!.mech)).toEqual([['galleon'], ['maelpool'], ['maelpool'], ['galleon'], undefined]);
  });
});

describe('«Борт и нос»', () => {
  it('a ship lies the way it sailed; a turn on the spot takes the place of the move', () => {
    const s = game('open-sea');
    expect(axisOf(s, 'Ж')).toBe('v');
    const east = act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: zone(s, 'b') });
    expect(axisOf(east, 'Ж')).toBe('h');
    expect(tryAction(east, { type: 'seaTurn', side: 'ПИРАТЫ', ship: 'Ж' }, data).ok).toBe(false);
    const turned = act(s, { type: 'seaTurn', side: 'ПИРАТЫ', ship: 'Ж' });
    expect(axisOf(turned, 'Ж')).toBe('h');
    expect(tryAction(turned, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: zone(s, 'b') }, data).ok).toBe(false);
  });
  it('at a distance one Gun over the bow, +1 into a bow; side by side in one zone — neither', () => {
    const s = game('open-sea');
    s.ships.М.pos = zone(s, 'b');
    s.ships.И.pos = zone(s, 'c');
    expect(lineOf(seaMapOf(s), s.ships.М.pos, s.ships.И.pos)).toBe('h');
    expect([term(s, 'М', 'И', 'с носа'), term(s, 'М', 'И', 'в нос')]).toEqual([0, 0]);
    s.seaCells!.axis = { М: 'h' };
    expect(term(s, 'М', 'И', 'с носа')).toBe(1 - s.ships.М.tracks.guns);
    s.seaCells!.axis = { И: 'h' };
    expect(term(s, 'М', 'И', 'в нос')).toBe(1);
    s.seaCells!.axis = { М: 'h', И: 'h' };
    s.ships.И.pos = s.ships.М.pos;
    expect([term(s, 'М', 'И', 'с носа'), term(s, 'М', 'И', 'в нос')]).toEqual([0, 0]);
  });
  it('no turn after the first Volley of the team', () => {
    const s = game('open-sea');
    s.turn.volleys.М = 1;
    expect(tryAction(s, { type: 'seaTurn', side: 'ПИРАТЫ', ship: 'Ж' }, data).ok).toBe(false);
  });
  it('in «Штиль» a ship goes one zone on the oars, for Powder', () => {
    const calm = seaCode('calm');
    const s = game('open-sea');
    s.sea!.current = calm;
    expect(act(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: zone(s, 'b') }).teams.ПИРАТЫ.powder).toBe(5);
    expect(tryAction(s, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: zone(s, 'c') }, data).ok).toBe(false);
    const plain = game('open-sea', false);
    plain.sea!.current = calm;
    expect(tryAction(plain, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: zone(s, 'b') }, data).ok).toBe(false);
  });
});

describe('«Галеон»', () => {
  it('a ship in its zone raises the flag instead of its Volley; it pays at the start of a round until it leaves', () => {
    const s = game('open-sea');
    const at = galleonZone(seaMapOf(s), seaRulesOf(s)!, 1)!;
    expect(tryAction(s, { type: 'seaFort', side: 'ПИРАТЫ', ship: 'М' }, data).ok).toBe(false);
    s.ships.М.pos = at;
    const t = structuredClone(act(s, { type: 'seaFort', side: 'ПИРАТЫ', ship: 'М' }));
    expect(t.seaCells!.prize).toBe('ПИРАТЫ');
    expect(t.turn.volleys.М).toBe(1);
    const before = t.teams.ПИРАТЫ.powder;
    t.round = 2;
    seaRoundStart(ctx(t));
    expect(t.teams.ПИРАТЫ.powder).toBe(before + 2);
    t.round = 9;
    seaRoundStart(ctx(t));
    expect(t.teams.ПИРАТЫ.powder).toBe(before + 2);
    // in the last zone of its way a flag would bring nothing: it is not offered
    const way = seaMapOf(s).mech.galleon!;
    s.round = way.length;
    s.ships.М.pos = way[way.length - 1];
    expect(tryAction(s, { type: 'seaFort', side: 'ПИРАТЫ', ship: 'М' }, data).ok).toBe(false);
  });
});

describe('«Водоворот»', () => {
  const setup = () => {
    const s = game('archipelago');
    const pool = seaMapOf(s).mech.maelpool![0];
    const side = seaMapOf(s).adj[pool].find((z) => seaMapOf(s).cells[z].to === null && seaMapOf(s).cells[z].type === 'sea') ?? seaMapOf(s).adj[pool][0];
    return { s, pool, side };
  };
  it('pulls in a ship that did not sail, and takes a Sail once a round', () => {
    const { s, pool, side } = setup();
    s.ships.М.pos = side;
    seaMapOf(s);
    const c = ctx(s);
    seaEndTurn(c, 'ПИРАТЫ');
    expect(s.ships.М.pos).toBe(pool);
    expect(c.events.some((e) => e.type === 'seaMoved' && e.reason === 'whirl')).toBe(true);
    expect(s.seaCells!.poolHit).toMatchObject({ М: s.round });
    expect(JSON.stringify(s.queue)).toContain('sails');
  });
  it('lets go a ship that sailed this turn', () => {
    const { s, side, pool } = setup();
    s.ships.М.pos = side;
    s.turn.seaMoved = ['М'];
    seaEndTurn(ctx(s), 'ПИРАТЫ');
    expect(s.ships.М.pos).not.toBe(pool);
  });
});

describe('«видно до хода» (seaPlan)', () => {
  for (const [map, on] of [['open-sea', false], ['open-sea', true], ['archipelago', true], ['fort-strait', false], ['hex-windward', true]] as const) {
    it(`${map}${on ? ' with the proba' : ''}: the numbers of every move are those of the engine after it`, () => {
      const s = game(map, on);
      // nearer to the enemy, so that there is somebody to hit
      const m = seaMapOf(s);
      s.ships.Ж.pos = m.cells.findIndex((c, z) => c.type !== 'island' && m.dist[z][s.ships.Г.pos] === 3);
      let shots = 0;
      let plans = 0;
      m.cells.forEach((_, to) => {
        const a = { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to } as const;
        const p = seaPlan(s, data, a);
        expect(!!p).toBe(tryAction(s, a, data).ok);
        if (!p) return;
        plans++;
        const after = act(s, a);
        expect(p.to).toBe(after.ships.Ж.pos);
        expect(p.hull).toBe(after.ships.Ж.tracks.hull - s.ships.Ж.tracks.hull);
        expect(p.powder).toBe(after.teams.ПИРАТЫ.powder - s.teams.ПИРАТЫ.powder);
        for (const target of ['И', 'Г']) {
          const real = previewVolley(after, data, { ship: 'Ж', target });
          expect(p.shots.get(target)?.damage ?? null).toBe(real.ok ? real.damage : null);
          if (real.ok) shots++;
        }
      });
      expect(plans).toBeGreaterThan(2);
      expect(shots).toBeGreaterThan(0);
    });
  }
  it('tells where the current takes the ship at the end of the turn', () => {
    const s = game('open-sea');
    expect(seaPlan(s, data, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: zone(s, 'b') })!.end.to).toBe(zone(s, 'c'));
  });
  it('tells what the ship loses at the end of the turn: a reef down the current, the whirlpool next to a ship that stays', () => {
    const reef = game('archipelago', false);
    const plan = seaPlan(reef, data, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: zone(reef, 'b') })!;
    expect(plan.end).toEqual({ to: zone(reef, 'a'), whirl: false, hull: -1, sails: 0 });
    const s = game('archipelago');
    expect(seaStay(s, data, 'Ж')).toEqual({ to: zone(s, 'b'), whirl: true, hull: 0, sails: -1 });
    // and so it is: the team ends its turn without a move
    const after = act(s, { type: 'endTurn', side: 'ПИРАТЫ' });
    expect([after.ships.Ж.pos, after.ships.Ж.tracks.sails]).toEqual([zone(s, 'b'), s.ships.Ж.tracks.sails - 1]);
  });
  it('the team that moves second: the answer comes under the next sea card, not under the one of this round', () => {
    const s = game('open-sea');
    s.active = 'КОМПАНИЯ';
    s.ships.М.pos = s.ships.И.pos;
    const answer = (key: string) => {
      s.sea = { ...s.sea!, current: seaCode(key) };
      return seaPlan(s, data, { type: 'seaTurn', side: 'КОМПАНИЯ', ship: 'И' })!.answers.get('М');
    };
    expect(answer('storm')).toBeGreaterThan(0);
    expect(answer('storm')).toBe(answer('rum'));
    expect(answer('fog')).toBe(answer('rum'));
  });
});

describe('the log on the sea map', () => {
  it('names the Powder of the wreckage', () => {
    const s = game('open-sea');
    const a = { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: zone(s, 'e') } as const;
    const text = describeLog(data, s, a, applyAction(s, a, data).events, 0).map((l) => l.text).join('\n');
    expect(text).toContain('Пороха (обломки)');
  });
  it('after «Джек ускользает» counts the Hull from what the Legend left', () => {
    const s = game('open-sea');
    s.ships.Ж.tracks.hull = 0;
    s.ships.Ж.tracks.crew = 1;
    const text = describeLog(data, s, null, [{ type: 'jackEscaped', ship: 'Ж' }, { type: 'damage', ship: 'Ж', track: 'crew', amount: 0, toHull: 1 }] as never, 0).map((l) => l.text).join('\n');
    expect(text).toContain('Корпус 2 → 1');
  });
});
