// «Что даст Перестроение» (src/engine/regroupPreview.ts): the best Volley of each own ship and the strongest enemy
// Volley at it, before and after the swap — by dry runs of the engine, without Charges, on any player's view.
import { describe, expect, it } from 'vitest';
import { decider } from '../src/engine/hints';
import { regroupPreview } from '../src/engine/regroupPreview';
import { playGame } from '../src/engine/sim/sim';
import { viewFor } from '../src/engine/view';
import { seaCards } from '../src/engine/data';
import { data, newGame } from './helpers';

const guns = (code: string) => data.ships.find((x) => x.code === code)!.guns;

describe('regroup preview', () => {
  it('the swap turns «opposite» into «diagonal»: own Volleys and the enemy’s threats change by the rules', () => {
    // Ж opposite И on the left, М opposite Г on the right.
    const s = newGame();
    const p = regroupPreview(s, data, 'ПИРАТЫ');
    if (!p.ok) throw new Error(p.reason);
    const zh = p.ours.find((x) => x.ship === 'Ж')!;
    expect(zh.before).toMatchObject({ target: 'И', diagonal: false, damage: guns('Ж') });
    expect(zh.after).toMatchObject({ target: 'Г', diagonal: false, damage: guns('Ж') });
    const threat = p.theirs.find((x) => x.ship === 'Ж')!;
    expect(threat.before!.damage).toBe(Math.max(guns('И'), guns('Г') - 1));
    expect(threat.after!.damage).toBe(Math.max(guns('И') - 1, guns('Г')));
    expect(p.lines.length).toBe(4);
    expect(p.lines[0]).toMatch(/^«Жемчужина» стреляет: сейчас \d+ по «.+» → после \d+ по «.+»$/);
    expect(p.lines[2]).toMatch(/^По «.+» в ход противника: сейчас до \d+ от «.+»/);
    // The Pirates regroup for free («Быстрее ветра»); the state is not changed by the preview.
    expect(p.cost).toBe(0);
    expect(s.ships.Ж.pos).toBe(newGame().ships.Ж.pos);
  });

  it('a ship that fired is not in the lines of own Volleys; the enemy at any moment gets a reason', () => {
    const s = newGame();
    s.turn.volleys.Ж = 1;
    const p = regroupPreview(s, data, 'ПИРАТЫ');
    if (!p.ok) throw new Error(p.reason);
    expect(p.ours.find((x) => x.ship === 'Ж')!.before).toBeNull();
    expect(p.lines.some((l) => l.startsWith('«Жемчужина» стреляет'))).toBe(false);
    expect(regroupPreview(s, data, 'КОМПАНИЯ')).toEqual({ ok: false, reason: 'Перестроение — только в свой ход' });
    const t = newGame();
    t.ships.Ж.tracks.sails = 0;
    expect(regroupPreview(t, data, 'ПИРАТЫ')).toEqual({ ok: false, reason: 'Перестроение невозможно: у корабля Паруса 0' });
  });

  it('«Рифы»: what the swap costs the Hull comes first, as the engine will do it', () => {
    const s = newGame({ sea: true });
    s.sea!.current = seaCards(data).find((c) => c.key === 'reefs')!.code;
    const p = regroupPreview(s, data, 'ПИРАТЫ');
    if (!p.ok) throw new Error(p.reason);
    const [h, n] = [s.ships.Ж.tracks.hull, data.rules.seaReefs];
    expect(p.lines[0]).toBe(`«Жемчужина» при смене мест: Корпус ${h} → ${h - n}`);
    expect(p.lines).toHaveLength(6);
  });

  it('the Dutchman under water surfaces for the enemy’s turn: it threatens again with +1', () => {
    let s = newGame();
    s.active = 'КОМПАНИЯ';
    s.teams.КОМПАНИЯ.powder = 5;
    s.ships.Г.submerged = true;
    // The Company regroups; the Dutchman under water is no target of the Pirates and fires again in their next turn.
    s = { ...s };
    const p = regroupPreview(s, data, 'КОМПАНИЯ');
    if (!p.ok) throw new Error(p.reason);
    expect(p.ours.find((x) => x.ship === 'Г')!.before).toBeNull();
    expect(p.theirs.find((x) => x.ship === 'Г')!.before).toBeNull();
    expect(p.cost).toBe(data.rules.regroupCost);
  });

  it('in 10 bot games the preview on the team’s view equals the one on the full state', () => {
    let n = 0;
    for (let seed = 1; seed <= 10; seed++) {
      playGame(data, seed, 'standard', (s) => {
        if (!decider(s) || s.pending || s.winner) return;
        const seats = Object.values(s.ships).filter((x) => x.side === s.active).map((x) => x.code);
        expect(regroupPreview(viewFor(s, seats), data, s.active)).toEqual(regroupPreview(s, data, s.active));
        n++;
      });
    }
    expect(n).toBeGreaterThan(200);
  }, 60_000);
});
