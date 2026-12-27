// Revizor (review of PR #120): the animation planner on games on the sea map the site plays.
// A planner clip of kind 'fallback' puts the raw event type on the table (misc.ts PLAY.fallback),
// e.g. «SeaMoved» over the sea when a ship changes zone. tests/fx-plan.test.ts checks only classic games.
import { describe, expect, it } from 'vitest';
import { botAnswer, botTurn, newBotMemory, type BotFeedback } from '../src/engine/ai/bot';
import { deckCards, legendCards, seaCards } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { seaGameRedesign } from '../src/engine/seaPlay';
import { RuleError, type Action, type GameEvent, type GameState } from '../src/engine/state';
import { eventsFor } from '../src/engine/view';
import { createPlanner, type FxCards } from '../src/ui/game/fx/planFx';
import { SIDES } from './fx-games';
import { data } from './helpers';

const cards: FxCards = Object.fromEntries([...deckCards(data), ...legendCards(data)].map((c) => [c.code, c]));
const seaKeyOf = Object.fromEntries(seaCards(data).map((c) => [c.code, c.key]));
const ships = Object.fromEntries(data.ships.map((s) => [s.code, { side: s.side }]));

/** A bot game on the sea map, as tests/fx-games.ts playGame plays a classic one. */
function playSea(seed: number, map: string, pole = false): { start: GameState; steps: { events: Record<'P' | 'C', GameEvent[]>; action: Action }[] } {
  const mem = newBotMemory(seed ^ 0x2545f491);
  const created = createGame(data, { seed, variant: 'standard', redesign: seaGameRedesign(map), ...(pole ? { proby: ['pole'] } : {}) });
  let state = created.state;
  const start = state;
  const steps: { events: Record<'P' | 'C', GameEvent[]>; action: Action }[] = [];
  const apply = (action: Action) => {
    const r = applyAction(state, action, data);
    state = r.state;
    steps.push({ action, events: { P: eventsFor(state, SIDES.P, r.events), C: eventsFor(state, SIDES.C, r.events) } });
  };
  const settle = () => {
    while (state.pending && !state.winner) {
      const p = state.pending as { kind: string; waiting?: string[] };
      apply(p.kind === 'reactions' && p.waiting && p.waiting.length === 0 ? ({ type: 'closeWindow' } as Action) : botAnswer(state, data, mem));
    }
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
  return { start, steps };
}

function fallbacks(map: string, seeds: number[], pole = false): { types: Set<string>; seaMoved: number } {
  const types = new Set<string>();
  let seaMoved = 0;
  for (const seed of seeds) {
    const { start, steps } = playSea(seed, map, pole);
    for (const side of ['P', 'C'] as const) {
      const planner = createPlanner({ cards, ships, viewer: SIDES[side], sea: start.sea?.current ?? null, seaKey: (c: string) => seaKeyOf[c] });
      for (const st of steps) {
        seaMoved += st.events[side].filter((e) => e.type === 'seaMoved').length;
        for (const c of planner.feed(st.events[side], st.action)) if (c.kind === 'fallback') types.add(String((c as { type?: string }).type) + ((c as { key?: string }).key ? ':' + (c as { key?: string }).key : ''));
      }
    }
  }
  return { types, seaMoved };
}

describe('Revizor: the animation planner on the sea map', () => {
  it('the bots move ships on the sea map (the checks below are not empty)', () => {
    expect(fallbacks('open-sea', [1, 2, 3]).seaMoved).toBeGreaterThan(0);
  }, 120_000);

  // R-16: these events had no cue and were not QUIET, so PLAY.fallback (misc.ts) showed the raw type on the table
  // for 0.8 s: «SeaMoved» on every move on the map, «SeaEffect» when a fort is taken. Fixed by «Анимации»
  // (feat/look-v3-fx, planFx.ts); the tests guard it.
  it('a move on the sea map does not fall back to the raw type tag «SeaMoved»', () => {
    expect([...fallbacks('open-sea', [1, 2, 3]).types]).not.toContain('seaMoved');
  }, 120_000);

  it('a taken fort does not fall back to the raw type tag «SeaEffect»', () => {
    expect([...fallbacks('fort-strait', [11, 12]).types]).not.toContain('seaEffect:fortTaken');
  }, 120_000);

  it('nor do the turns, the galleon and the whirlpool of the proba «pole»', () => {
    const all = new Set<string>();
    for (const map of ['open-sea', 'archipelago']) for (const t of fallbacks(map, [11, 12, 13], true).types) all.add(t);
    expect([...all]).toEqual([]);
  }, 120_000);

  it('no other event of a sea-map game falls back (open-sea, archipelago, fort-strait)', () => {
    const all = new Set<string>();
    for (const map of ['open-sea', 'archipelago', 'fort-strait']) for (const t of fallbacks(map, [11, 12, 13, 14]).types) all.add(t);
    all.delete('seaMoved');
    all.delete('seaEffect:fortTaken');
    expect([...all]).toEqual([]);
  }, 120_000);
});
