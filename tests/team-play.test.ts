// «Вклад в команду» and «Ключевые моменты» (src/engine/teamPlay.ts): the counts agree with the events of the record,
// the moments come in the order of the game, one for each sunk ship, the curve has a point for each turn.
import { describe, expect, it } from 'vitest';
import { botAnswer, botTurn, newBotMemory, type BotFeedback } from '../src/engine/ai/bot';
import { applyAction, createGame } from '../src/engine/engine';
import { replay, type MatchSetup } from '../src/engine/match';
import { RuleError, type Action, type GameEvent, type GameState } from '../src/engine/state';
import { demoScore, LEAD_GAP, teamPlayLine, teamReport } from '../src/engine/teamPlay';
import { data } from './helpers';

/** A whole game of four bots as a record: the setup and the actions. */
function botRecord(seed: number): { setup: MatchSetup; actions: Action[]; end: GameState } {
  const setup: MatchSetup = { game: { seed, variant: 'standard' }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true };
  const mem = newBotMemory(seed ^ 0x2545f491);
  let state = createGame(data, setup.game).state;
  const actions: Action[] = [];
  const apply = (a: Action) => {
    state = applyAction(state, a, data).state;
    actions.push(a);
  };
  const settle = () => {
    while (state.pending && !state.winner) apply(botAnswer(state, data, mem));
  };
  settle();
  for (let guard = 0; !state.winner && guard < 400; guard++) {
    const turn = botTurn(state, data, mem.rng);
    let next = turn.next();
    while (!next.done && !state.winner) {
      let fb: BotFeedback;
      try {
        apply(next.value);
        fb = { state };
      } catch (e) {
        if (!(e instanceof RuleError)) throw e;
        fb = { state, error: (e as Error).message };
      }
      settle();
      fb.state = state;
      next = turn.next(fb);
    }
  }
  return { setup, actions, end: state };
}

const GAMES = Array.from({ length: 12 }, (_, k) => botRecord(301 + k));

function eventsOf(g: { setup: MatchSetup; actions: Action[] }): { events: GameEvent[]; turns: number } {
  const events: GameEvent[] = [];
  replay(data, g.setup, g.actions, (step) => events.push(...step.events));
  return { events, turns: events.filter((e) => e.type === 'turnEnded').length };
}

describe('team play and key moments over 12 bot games', () => {
  it('counts match the events; a moment for each sunk ship and Legend; the curve has a point a turn', () => {
    let joint = 0;
    let guarded = 0;
    for (const g of GAMES) {
      const r = teamReport(data, g.setup, g.actions);
      const { events, turns } = eventsOf(g);
      const count = (t: GameEvent['type']) => events.filter((e) => e.type === t).length;
      expect(r.team.ПИРАТЫ.passed + r.team.КОМПАНИЯ.passed).toBe(count('passed'));
      expect(r.team.ПИРАТЫ.regroups + r.team.КОМПАНИЯ.regroups).toBe(count('regrouped'));
      expect(r.team.ПИРАТЫ.joint + r.team.КОМПАНИЯ.joint).toBe(events.filter((e) => e.type === 'volley' && e.joint).length);
      expect(r.moments.filter((m) => m.kind === 'sunk')).toHaveLength(count('sunk'));
      expect(r.moments.filter((m) => m.kind === 'legend')).toHaveLength(count('legendPlayed'));
      expect(r.moments.filter((m) => m.kind === 'first').length).toBeLessThanOrEqual(1);
      expect(r.curve).toHaveLength(turns);
      for (const p of r.curve) for (const v of Object.values(p.hull)) expect(v).toBeGreaterThanOrEqual(0);
      const idx = r.moments.map((m) => m.action);
      expect([...idx].sort((a, b) => a - b)).toEqual(idx);
      for (const m of r.moments) expect(m.text).toMatch(/^Раунд \d+: /);
      // The sunk side's enemy gets the moment.
      for (const m of r.moments.filter((x) => x.kind === 'sunk')) expect(m.text).toContain('потоплен');
      joint += r.team.ПИРАТЫ.joint + r.team.КОМПАНИЯ.joint;
      guarded += r.team.ПИРАТЫ.guarded + r.team.КОМПАНИЯ.guarded;
    }
    // Bots fire together and answer for the ally often enough for the counts to be seen.
    expect(joint).toBeGreaterThan(0);
    expect(guarded).toBeGreaterThan(0);
  }, 60_000);

  it('the line of a team in words, without the zeros', () => {
    expect(teamPlayLine({ passed: 2, joint: 1, guarded: 0, captain: 0, regroups: 5 })).toBe('2 карты союзнику · 1 совместный Залп · 5 Перестроений');
    expect(teamPlayLine({ passed: 0, joint: 0, guarded: 0, captain: 0, regroups: 0 })).toBe('каждый сражался сам');
    expect(teamPlayLine({ passed: 0, joint: 0, guarded: 3, captain: 1, regroups: 0 })).toBe('3 Реакции за союзника · 1 карта капитана за союзника');
  });

  it('the best Volley is the strongest hit of the game', () => {
    for (const g of GAMES.slice(0, 4)) {
      const r = teamReport(data, g.setup, g.actions);
      const { events } = eventsOf(g);
      const max = Math.max(0, ...events.map((e) => (e.type === 'hit' ? e.damage : 0)));
      const best = r.moments.find((m) => m.kind === 'best');
      if (max === 0) expect(best).toBeUndefined();
      else expect(best!.text.endsWith(`, ${max}`)).toBe(true);
    }
  });
});

describe('the turns of the battle', () => {
  it('a lead change is counted only when the other team is ahead by a tenth of the Hull at the end of a turn', () => {
    for (const g of GAMES) {
      const r = teamReport(data, g.setup, g.actions);
      let leader: string | null = null;
      const expected: string[] = [];
      for (const p of r.curve) {
        const gap = p.hull.ПИРАТЫ - p.hull.КОМПАНИЯ;
        const ahead = gap >= LEAD_GAP ? 'ПИРАТЫ' : -gap >= LEAD_GAP ? 'КОМПАНИЯ' : null;
        if (ahead && leader && ahead !== leader) expected.push(ahead);
        if (ahead) leader = ahead;
      }
      expect(r.moments.filter((m) => m.kind === 'lead').map((m) => m.side)).toEqual(expected);
    }
  });
});

describe('the score of a game for the demo', () => {
  it('turns, Legends, Jack, a ship lost by each team and a close end of 4–7 rounds score; a long game loses', () => {
    const report = (kinds: string[], hull: [number, number]) =>
      ({
        team: {} as never,
        moments: kinds.map((kind, i) => ({ kind, round: 1, side: i % 2 ? 'КОМПАНИЯ' : 'ПИРАТЫ', action: i, text: '' })),
        curve: [{ round: 5, turn: 'КОМПАНИЯ', hull: { ПИРАТЫ: hull[0], КОМПАНИЯ: hull[1] } }],
      }) as Parameters<typeof demoScore>[0];
    const good = demoScore(report(['lead', 'legend', 'sunk', 'sunk', 'jack'], [0.3, 0.2]), 5);
    // a turn 3, a Legend 3, Jack 4, both teams lost a ship 3, the end 0.1 apart round(4.5) = 5, 5 rounds 3
    expect(good.score).toBe(3 + 3 + 4 + 3 + 5 + 3);
    expect(good.parts).toContain('Джек ускользает +4');
    const dull = demoScore(report(['sunk'], [1, 0]), 12);
    expect(dull.score).toBe(0 - 8);
    expect(dull.score).toBeLessThan(good.score);
  });
});
