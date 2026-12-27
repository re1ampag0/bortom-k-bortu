// Window «Умные боты» (docs/rules-2/smart-bots-2.md): the bot «Наперёд» of src/engine/ai/ahead.ts. Bot games only.
import { describe, expect, it } from 'vitest';
import raw from '../data/game-data.json';
import {
  AHEAD_DEFAULT,
  aheadAgent,
  answerCandidates,
  baseAgent,
  determinizeFor,
  playAgents,
  turnCandidates,
  turnDecision,
} from '../src/engine/ai/ahead';
import { newBotMemory, type BotOff } from '../src/engine/ai/bot';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { createRng } from '../src/engine/rng';
import { SET_0912 } from '../src/engine/rules2';
import { seaRedesign } from '../scripts/pole-mir-configs';
import type { GameState } from '../src/engine/state';

const data = loadGameData(raw);
const off: Record<'ПИРАТЫ' | 'КОМПАНИЯ', BotOff> = { ПИРАТЫ: new Set(['trick:regroup']), КОМПАНИЯ: new Set(['trick:regroup']) };
const start = (seed = 3): GameState => createGame(data, { seed, redesign: SET_0912 }).state;
const sorted = (a: string[]) => [...a].sort();

/** The same game, the enemy's hidden cards lying elsewhere: a hand card of each enemy ship swapped with its deck's last card. */
function swapHidden(s: GameState, viewer: 'ПИРАТЫ' | 'КОМПАНИЯ'): GameState {
  const t = structuredClone(s);
  for (const ship of Object.values(t.ships)) {
    if (ship.side === viewer || ship.hand.length === 0 || ship.deck.length === 0) continue;
    const i = ship.hand.length - 1;
    const j = ship.deck.length - 1;
    [ship.hand[i], ship.deck[j]] = [ship.deck[j], ship.hand[i]];
  }
  t.rng = (t.rng * 31 + 7) >>> 0;
  return t;
}

describe('smart bots 2: «Наперёд»', () => {
  it('determinizeFor: own hand and Plans stay; enemy cards keep their counts; the guess ignores where hidden cards really lie', () => {
    const s = start();
    const g = determinizeFor(s, 'ПИРАТЫ', createRng(5), data);
    for (const ship of Object.values(s.ships)) {
      const x = g.ships[ship.code];
      if (ship.side === 'ПИРАТЫ') {
        expect(x.hand).toEqual(ship.hand);
        expect(x.plans).toEqual(ship.plans);
        expect(sorted(x.deck)).toEqual(sorted(ship.deck));
        continue;
      }
      expect(x.hand.length).toBe(ship.hand.length);
      expect(sorted([...x.hand, ...x.plans, ...x.deck])).toEqual(sorted([...ship.hand, ...ship.plans, ...ship.deck]));
    }
    // No peeking: the same guess when the enemy's hidden cards lie elsewhere.
    const h = determinizeFor(swapHidden(s, 'ПИРАТЫ'), 'ПИРАТЫ', createRng(5), data);
    expect(h.ships).toEqual(g.ships);
    expect(h.sea).toEqual(g.sea);
  });

  it('no peeking: the same decision of the own turn whatever the enemy really holds', () => {
    for (const seed of [3, 4, 5]) {
      const s = start(seed);
      const o = { ...AHEAD_DEFAULT, budget: 12, horizon: 2, off };
      const a = turnDecision(s, data, o, createRng(9));
      const b = turnDecision(swapHidden(s, s.active), data, o, createRng(9));
      expect(b).toEqual(a);
    }
  });

  it('no peeking: which card the enemy gave to its ally stays unknown (the critic\'s case)', () => {
    const s = start(3);
    const pass = (i: number) => {
      const t = structuredClone(s);
      t.active = 'КОМПАНИЯ';
      const card = t.ships.И.hand[i];
      t.active = s.active;
      t.ships.И.hand.splice(i, 1);
      t.ships.Г.hand.push(card);
      return t;
    };
    const a = pass(0);
    const b = pass(1);
    expect(determinizeFor(b, 'ПИРАТЫ', createRng(5), data).ships).toEqual(determinizeFor(a, 'ПИРАТЫ', createRng(5), data).ships);
    const o = { ...AHEAD_DEFAULT, budget: 12, horizon: 1, off };
    expect(turnDecision(b, data, o, createRng(9))).toEqual(turnDecision(a, data, o, createRng(9)));
  });

  it('no peeking: the enemy\'s secret pick of «Игра в кости лжеца» is guessed', () => {
    const s = structuredClone(start(3));
    s.pending = { kind: 'choice', what: 'dice', seat: 'И', waiting: ['Ж'], options: [], picks: { И: s.ships.И.hand[0] } };
    const t = structuredClone(s);
    t.pending = { ...s.pending, picks: { И: s.ships.И.hand[1] } };
    expect(determinizeFor(t, 'ПИРАТЫ', createRng(5), data)).toEqual(determinizeFor(s, 'ПИРАТЫ', createRng(5), data));
  });

  it('turn candidates: Volleys at each enemy, sales, cards to the ally, the end of the turn', () => {
    const s = start();
    const labels = turnCandidates(s, data, off.ПИРАТЫ).map((c) => c.label);
    expect(labels.some((l) => l.startsWith('залп'))).toBe(true);
    expect(labels.some((l) => l.startsWith('продать'))).toBe(true);
    expect(labels.some((l) => l.startsWith('передать'))).toBe(true);
    expect(labels.some((l) => l.startsWith('конец хода'))).toBe(true);
    // Every candidate is an action of the active team.
    for (const c of turnCandidates(s, data, off.ПИРАТЫ)) {
      try {
        applyAction(structuredClone(s), c.action, data);
      } catch (e) {
        expect((e as Error).name).toBe('RuleError');
      }
    }
  });

  it('field (window «Боты и баланс»): the Manoeuvres of Д, the hook of Е2; at least one is allowed; none without a field', () => {
    const labelsOf = (redesign: GameState['redesign']) => {
      const s = createGame(data, { seed: 3, redesign }).state;
      const cs = turnCandidates(s, data, off.ПИРАТЫ);
      const ok = cs.filter((c) => {
        try {
          applyAction(structuredClone(s), c.action, data);
          return true;
        } catch (e) {
          expect((e as Error).name).toBe('RuleError');
          return false;
        }
      });
      return { all: cs.map((c) => c.label), ok: ok.map((c) => c.label) };
    };
    const grid = labelsOf({ ...SET_0912, field: { kind: 'grid3', pearl: 'long', oars: 1, beforeVolley: true } });
    expect(grid.ok.some((l) => l.startsWith('манёвр'))).toBe(true);
    const hook = labelsOf({ ...SET_0912, field: { kind: 'hook', cut: 'volley' } });
    expect(hook.ok.some((l) => l.startsWith('крюк'))).toBe(true);
    const none = labelsOf(SET_0912);
    expect(none.all.some((l) => /^(манёвр|крюк|рубить|дистанция)/.test(l))).toBe(false);
  });

  it('sea map (window «Боты и баланс»): moves to zones and taking the fort are among the candidates, some allowed', () => {
    for (const map of ['open-sea', 'fort-strait']) {
      const s = createGame(data, { seed: 3, redesign: seaRedesign('zJ', map) }).state;
      const cs = turnCandidates(s, data, off.ПИРАТЫ);
      const ok = cs.filter((c) => {
        try {
          applyAction(structuredClone(s), c.action, data);
          return true;
        } catch (e) {
          expect((e as Error).name).toBe('RuleError');
          return false;
        }
      });
      expect(ok.some((c) => c.label.startsWith('ход '))).toBe(true);
      expect(cs.some((c) => c.label.startsWith('форт '))).toBe(true);
    }
  });

  it('ban (window «Боты и баланс»): a banned kind of action is never picked in the own turn', () => {
    const o = { ...AHEAD_DEFAULT, budget: 4, off, ban: ['pass', 'sell', 'endTurn'] };
    const rng = createRng(9);
    let s = start(5);
    for (let i = 0; i < 6 && !s.winner; i++) {
      const c = turnDecision(s, data, o, rng);
      if (!c) break;
      expect(['pass', 'sell', 'endTurn']).not.toContain(c.action.type);
      s = applyAction(structuredClone(s), c.action, data).state;
    }
  });

  it('answer candidates: «без Реакции» is always among them in a Reaction window', () => {
    // Play until a Reaction window opens for the Company.
    let s = start(6);
    const pirates = baseAgent(off.ПИРАТЫ, 1);
    const company = baseAgent(off.КОМПАНИЯ, 2);
    let found = false;
    playAgents(data, s, {
      ПИРАТЫ: {
        ...pirates,
        turn: (x, d, answer) =>
          pirates.turn(x, d, (y) => {
            if (!found && y.pending?.kind === 'reactions') {
              found = true;
              s = y;
            }
            return answer(y);
          }),
      },
      КОМПАНИЯ: company,
    });
    expect(found).toBe(true);
    const labels = answerCandidates(s, data, newBotMemory(1)).map((c) => c.label);
    expect(labels[0]).toBe('база');
    expect(labels).toContain('без Реакции');
  });

  it('plays a game to the end against the base bot, the same way on the same seed', () => {
    const o = { ...AHEAD_DEFAULT, budget: 8, horizon: 1, off };
    const play = () => playAgents(data, start(7), { ПИРАТЫ: aheadAgent(o, 7), КОМПАНИЯ: baseAgent(off.КОМПАНИЯ, 8) });
    const a = play();
    const b = play();
    expect(['ПИРАТЫ', 'КОМПАНИЯ', 'НИЧЬЯ']).toContain(a.winner);
    expect(b.winner).toBe(a.winner);
    expect(b.rounds).toBe(a.rounds);
    expect(b.state.ships).toEqual(a.state.ships);
  }, 120000);
});
