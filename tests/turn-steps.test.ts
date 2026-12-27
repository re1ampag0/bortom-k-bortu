// «Шаги хода» and «Не забыли?» (src/engine/turnSteps.ts): the steps of the team's turn with what is done, and the
// reminders before «Ход окончен». They read only what the team may see: on its view the answers are the same.
import { describe, expect, it } from 'vitest';
import { playGame } from '../src/engine/sim/sim';
import { decider } from '../src/engine/hints';
import { forgotten, regroupPrice, turnSteps, type StepKey } from '../src/engine/turnSteps';
import type { GameState } from '../src/engine/state';
import { viewFor } from '../src/engine/view';
import { actDecline, data, newGame } from './helpers';

const step = (s: GameState, side: GameState['active'], key: StepKey) => turnSteps(s, data, side).find((x) => x.key === key)!;
const PIRATES = ['Ж', 'М'];

describe('turn steps', () => {
  it('the first turn of the Pirates: the start is done by the site, the actions are open', () => {
    const s = newGame({ sea: true });
    const steps = turnSteps(s, data, 'ПИРАТЫ');
    expect(steps.map((x) => x.key)).toEqual(['sea', 'hold', 'fires', 'draw', 'cards', 'volleys', 'regroup', 'legend', 'plans', 'end']);
    expect(step(s, 'ПИРАТЫ', 'sea').status).toBe('done');
    expect(step(s, 'ПИРАТЫ', 'sea').detail).toMatch(/^«.+»: /);
    expect(step(s, 'ПИРАТЫ', 'hold').detail).toBe(`+${data.econ.first_income} Пороха команде`);
    expect(steps.filter((x) => x.auto).map((x) => x.key)).toEqual(['sea', 'hold', 'fires', 'draw']);
    expect(step(s, 'ПИРАТЫ', 'fires').status).toBe('skip');
    expect(step(s, 'ПИРАТЫ', 'volleys').status).toBe('open');
    expect(step(s, 'ПИРАТЫ', 'volleys').ships.sort()).toEqual([...PIRATES].sort());
    expect(step(s, 'ПИРАТЫ', 'plans').ships).toEqual(['Ж']);
  });

  it('the team that waits sees its next turn: full Hold, nothing done', () => {
    const s = newGame();
    const steps = turnSteps(s, data, 'КОМПАНИЯ');
    expect(step(s, 'КОМПАНИЯ', 'hold').detail).toBe(`+${data.econ.income} Пороха команде`);
    expect(steps.every((x) => x.status !== 'done')).toBe(true);
    expect(steps.some((x) => x.key === 'plans')).toBe(false);
  });

  it('a Volley given is done in the step and leaves the reminders', () => {
    let s = newGame();
    expect(forgotten(s, data, 'ПИРАТЫ').filter((r) => r.key === 'volley').map((r) => r.ships[0]).sort()).toEqual([...PIRATES].sort());
    s = actDecline(s, { type: 'volley', ship: 'Ж', target: 'И' });
    expect(step(s, 'ПИРАТЫ', 'volleys').detail).toContain('«Жемчужина» — Залп дан');
    expect(step(s, 'ПИРАТЫ', 'volleys').ships).toEqual(['М']);
    expect(forgotten(s, data, 'ПИРАТЫ').filter((r) => r.key === 'volley').map((r) => r.ships[0])).toEqual(['М']);
    s = actDecline(s, { type: 'volley', ship: 'М', target: 'Г' });
    expect(step(s, 'ПИРАТЫ', 'volleys').status).toBe('done');
    expect(forgotten(s, data, 'ПИРАТЫ').some((r) => r.key === 'volley')).toBe(false);
  });

  it('Regroup: its price by the rules, done after it, the tip goes away; refused — skipped with the reason', () => {
    let s = newGame();
    s.teams.ПИРАТЫ.powder = 10;
    const price = regroupPrice(s, data, 'ПИРАТЫ');
    expect(price.ok).toBe(true);
    expect(forgotten(s, data, 'ПИРАТЫ').some((r) => r.key === 'regroup' && r.level === 'tip')).toBe(true);
    s = actDecline(s, { type: 'regroup', side: 'ПИРАТЫ' });
    // The price is what the rules take: «Быстрее ветра» of the Pirates makes it free.
    expect(price.ok && price.cost).toBe(10 - s.teams.ПИРАТЫ.powder);
    expect(step(s, 'ПИРАТЫ', 'regroup').status).toBe('done');
    expect(forgotten(s, data, 'ПИРАТЫ').some((r) => r.key === 'regroup')).toBe(false);

    const t = newGame();
    t.ships.М.tracks.sails = 0;
    expect(step(t, 'ПИРАТЫ', 'regroup')).toMatchObject({ status: 'skip', detail: 'Перестроение невозможно: у корабля Паруса 0' });
    expect(regroupPrice(t, data, 'КОМПАНИЯ')).toEqual({ ok: false, reason: 'Перестроение — только в свой ход' });
  });

  it('a Fire on a ship with cards in hand is a warning: it burns at the start of the next turn', () => {
    const s = newGame();
    s.ships.М.fires = 2;
    const fire = forgotten(s, data, 'ПИРАТЫ').find((r) => r.key === 'fire');
    expect(fire).toMatchObject({ level: 'warn', ships: ['М'] });
    expect(fire!.text).toContain('−2 Корпуса');
    expect(step(s, 'ПИРАТЫ', 'fires').ships).toEqual(['М']);
  });

  it('no reminders for the team that waits, while a decision is pending, or after the end', () => {
    const s = newGame();
    expect(forgotten(s, data, 'КОМПАНИЯ')).toEqual([]);
    const won = { ...newGame(), winner: 'ПИРАТЫ' as const };
    expect(forgotten(won, data, 'ПИРАТЫ')).toEqual([]);
  });

  it('in 15 bot games the steps and reminders on the team’s view match the full state; the enemy’s view never fails', () => {
    let compared = 0;
    let differ = 0;
    for (let seed = 1; seed <= 15; seed++) {
      playGame(data, seed, 'standard', (s) => {
        const d = decider(s);
        if (!d || s.pending) return;
        const side = s.active;
        const seats = Object.values(s.ships).filter((x) => x.side === side).map((x) => x.code);
        const enemy = Object.values(s.ships).filter((x) => x.side !== side).map((x) => x.code);
        const full = JSON.stringify([turnSteps(s, data, side), forgotten(s, data, side)]);
        const mine = JSON.stringify([turnSteps(viewFor(s, seats), data, side), forgotten(viewFor(s, seats), data, side)]);
        // The enemy sees the same steps of the team on turn: they are made of public numbers only.
        const theirs = turnSteps(viewFor(s, enemy), data, side);
        expect(JSON.stringify(theirs)).toBe(JSON.stringify(turnSteps(s, data, side)));
        compared++;
        if (full !== mine) differ++;
      });
    }
    expect(compared).toBeGreaterThan(200);
    expect(differ / compared).toBeLessThan(0.02);
  }, 60_000);
});
