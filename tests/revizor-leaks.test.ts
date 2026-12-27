// Window «Ревизор» (docs/review/2026-12.md): hidden information under the rules behind the flags and on the sea map.
// The older leak tests (view.test.ts) play the base game; here the same checks run on the set of 09.12, FULL, the
// «Ложный флаг» pair and the sea map of a real game, and the new previews are checked not to read hidden cards.
import { describe, expect, it } from 'vitest';
import { fuzzGame } from '../scripts/fuzz';
import { FULL } from '../scripts/battlefield-configs';
import { applyAction, createGame } from '../src/engine/engine';
import { forgotten, turnSteps } from '../src/engine/turnSteps';
import { movePreview } from '../src/engine/movePreview';
import { regroupPreview } from '../src/engine/regroupPreview';
import { shipNotes } from '../src/engine/explain';
import { lastPowderWarning, reactionFate } from '../src/engine/comfort';
import { SET_0912 } from '../src/engine/rules2';
import { seaGameRedesign } from '../src/engine/seaPlay';
import { seatsOf, type GameEvent, type GameState, type Redesign } from '../src/engine/state';
import type { Side } from '../src/engine/types';
import { eventsFor, viewFor } from '../src/engine/view';
import { data } from './helpers';

const SIDES: Side[] = ['ПИРАТЫ', 'КОМПАНИЯ'];
const other = (side: Side): Side => (side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ');
const team = (s: GameState, side: Side) => seatsOf(s, side).map((x) => x.code);

/** Cards the team of `side` may not know: the enemy hands and Plans and the enemy decks. */
function hiddenFrom(s: GameState, side: Side): Set<string> {
  const out = new Set<string>();
  for (const ship of Object.values(s.ships)) if (ship.side !== side) for (const c of [...ship.hand, ...ship.plans, ...ship.deck]) out.add(c);
  return out;
}

/** Every string anywhere in a value. */
function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) for (const x of v) strings(x, out);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) strings(x, out);
  return out;
}

const CONFIGS: [string, Redesign][] = [
  ['набор 09.12', SET_0912],
  ['FULL', FULL],
  ['«Ложный флаг» + «Удар из глубины»', { ...SET_0912, legend3: { p: 'ambush', c: 'depth', n: { ambushTokens: 1, ambushAsk: 1 } } }],
  ['морская карта сайта (open-sea)', seaGameRedesign('open-sea')],
  ['морская карта сайта (fort-strait)', seaGameRedesign('fort-strait')],
];

describe('Ревизор: hidden cards under the rules behind the flags and on the sea map', () => {
  for (const [name, redesign] of CONFIGS) {
    it(`${name}: in 25 random games neither the team view nor the events it gets name a hidden enemy card`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        const problems: string[] = [];
        let before: GameState | null = null;
        const r = fuzzGame(seed * 7919, 'standard', (action, after, events: GameEvent[]) => {
          const prev = before ?? after;
          before = after;
          if (problems.length > 0) return;
          for (const side of SIDES) {
            const viewer = team(after, side);
            // Hidden both before and after the action: a card stolen from the team was the team's own, a card played
            // is public after the action.
            const was = hiddenFrom(prev, side);
            const hidden = new Set([...hiddenFrom(after, side)].filter((c) => was.has(c)));
            const view = viewFor(after, viewer);
            // The chooser sees the options by the rule («Шпион Мерсер» shows the enemy Reactions; view.test.ts).
            if (view.pending?.kind === 'choice' && viewer.includes(view.pending.seat)) view.pending.options = [];
            const seen = [...strings(view).filter((x) => hidden.has(x) && !viewerOwns(after, viewer, x))];
            // «Игра в кости лжеца» opens both cards by the rule (data: «вскрываете»).
            const told = strings(eventsFor(after, viewer, events).filter((e) => e.type !== 'dice')).filter((x) => hidden.has(x));
            if (seen.length > 0) problems.push(`вид ${side}: ${seen.join(', ')}`);
            if (told.length > 0) problems.push(`события ${side} после ${JSON.stringify(action)}: ${told.join(', ')}`);
          }
        }, redesign);
        expect(r.failure, `${name}, seed ${seed * 7919}`).toBeNull();
        expect(problems, `${name}, seed ${seed * 7919}`).toEqual([]);
      }
    }, 120_000);
  }

  // A card id can be in the viewer's own zone and in an enemy one only if ids repeat; then seeing it is no leak.
  function viewerOwns(s: GameState, viewer: string[], card: string): boolean {
    return viewer.some((v) => s.ships[v].hand.includes(card) || s.ships[v].plans.includes(card));
  }
});

describe('Ревизор: the previews of a turn read only what the team sees', () => {
  // Turn steps, «Не забыли?», «Что даст Манёвр / Перестроение» and «Что это?» run in the browser on the state the
  // player has. Computed on the full state and on the team's view they must say the same: otherwise a preview either
  // tells something about the enemy hands (a hot-seat or bot game holds the full state) or differs by network.
  const CASES: [string, Redesign | undefined][] = [
    ['основная игра', undefined],
    ['набор 09.12', SET_0912],
    ['FULL', FULL],
    ['морская карта сайта', seaGameRedesign('archipelago')],
  ];
  for (const [name, redesign] of CASES) {
    it(`${name}: turnSteps, forgotten, regroupPreview, movePreview and shipNotes are the same on the team view`, () => {
      const diffs: string[] = [];
      for (let seed = 1; seed <= 6 && diffs.length === 0; seed++) {
        let n = 0;
        fuzzGame(seed * 104729, 'standard', (_action, after) => {
          if (diffs.length > 0 || after.winner || n++ % 3 !== 0) return;
          const side = after.active;
          const view = viewFor(after, team(after, side));
          const pairs: [string, () => unknown, () => unknown][] = [
            ['turnSteps', () => turnSteps(after, data, side), () => turnSteps(view, data, side)],
            ['forgotten', () => forgotten(after, data, side), () => forgotten(view, data, side)],
            ['regroupPreview', () => regroupPreview(after, data, side), () => regroupPreview(view, data, side)],
            ['movePreview', () => movePreview(after, data, side), () => movePreview(view, data, side)],
            ...team(after, other(side)).map((code): [string, () => unknown, () => unknown] => [
              `shipNotes ${code}`,
              () => shipNotes(after, data, code),
              () => shipNotes(view, data, code),
            ]),
          ];
          for (const [what, full, seen] of pairs) {
            let a: string;
            let b: string;
            try {
              a = JSON.stringify(full());
            } catch (e) {
              a = `throws ${String(e)}`;
            }
            try {
              b = JSON.stringify(seen());
            } catch (e) {
              b = `throws ${String(e)}`;
            }
            if (a !== b) diffs.push(`${name}, seed ${seed * 104729}, раунд ${after.round}, ${side}, ${what}:\n полное: ${a.slice(0, 300)}\n вид:    ${b.slice(0, 300)}`);
          }
        }, redesign);
      }
      expect(diffs.slice(0, 2)).toEqual([]);
    }, 120_000);
  }
});

describe('Ревизор: the comfort previews (PR #126) read only what the team sees', () => {
  // «Что даст Реакция» (Alarm.tsx) and «Последний Порох» (Panels.tsx) run a dry action in the browser. On the full
  // state of a hot-seat game and on the team's view of a network game they must say the same.
  const CASES: [string, Redesign | undefined][] = [
    ['основная игра', undefined],
    ['набор 09.12', SET_0912],
    ['FULL', FULL],
    ['морская карта сайта', seaGameRedesign('open-sea')],
  ];
  const json = (f: () => unknown) => {
    try {
      return JSON.stringify(f());
    } catch (e) {
      return `throws ${String(e)}`;
    }
  };
  for (const [name, redesign] of CASES) {
    it(`${name}: reactionFate and lastPowderWarning are the same on the team view`, () => {
      const diffs: string[] = [];
      let fates = 0, warnings = 0;
      for (let seed = 1; seed <= 8 && diffs.length === 0; seed++) {
        fuzzGame(seed * 7919, 'standard', (_action, after) => {
          if (diffs.length > 0 || after.winner) return;
          const p = after.pending;
          if (p?.kind === 'reactions') {
            for (const seat of p.waiting) {
              const side = team(after, 'ПИРАТЫ').includes(seat) ? 'ПИРАТЫ' : 'КОМПАНИЯ';
              const view = viewFor(after, team(after, side));
              const hand = after.ships[seat]?.hand ?? [];
              for (const card of [null, ...hand]) {
                const a = json(() => reactionFate(after, data, seat, card));
                const b = json(() => reactionFate(view, data, seat, card));
                if (a !== 'null') fates++;
                if (a !== b) diffs.push(`${name}, seed ${seed * 7919}, reactionFate ${seat} ${card}:\n полное: ${a}\n вид:    ${b}`);
              }
            }
            return;
          }
          if (p) return;
          const side = after.active;
          const view = viewFor(after, team(after, side));
          for (const ship of Object.values(after.ships)) {
            if (ship.side !== side || ship.sunk) continue;
            for (const target of Object.values(after.ships)) {
              if (target.side === side || target.sunk) continue;
              const action = { type: 'volley', ship: ship.code, target: target.code } as const;
              const a = json(() => lastPowderWarning(after, data, side, action));
              const b = json(() => lastPowderWarning(view, data, side, action));
              if (a !== 'null') warnings++;
              if (a !== b) diffs.push(`${name}, seed ${seed * 7919}, lastPowderWarning ${ship.code}→${target.code}:\n полное: ${a}\n вид:    ${b}`);
            }
          }
        }, redesign);
      }
      expect(diffs.slice(0, 2)).toEqual([]);
      expect(fates).toBeGreaterThan(0);
      // on open-sea the ships are mostly out of reach: a refused Volley gives no warning
      if (!name.startsWith('морская')) expect(warnings).toBeGreaterThan(0);
    }, 120_000);
  }
});

describe('Ревизор: «Ложный флаг» — which ship holds the flag', () => {
  // viewFor hides trap.flag from the Company (view.ts). The event of the Legend carries its target, and for «Ложный
  // флаг» 2/3 the target IS the flag ship: eventsFor must not hand it to the Company (R-05, fixed in claude/mechanics-2).
  it('the Company does not learn the flag ship from the event of the Legend', () => {
    const set: Redesign = { ...SET_0912, legend3: { p: 'ambush', c: 'depth', n: { ambushTokens: 1, ambushAsk: 1 } } };
    const s = structuredClone(createGame(data, { seed: 1, redesign: set }).state);
    s.active = 'ПИРАТЫ';
    s.r2!.charges = { ПИРАТЫ: 5, КОМПАНИЯ: 0 };
    s.teams.ПИРАТЫ.powder = 6;
    const r = applyAction(s, { type: 'legend3', seat: 'Ж', full: false, target: 'М' }, data);
    const company = team(r.state, 'КОМПАНИЯ');
    expect(viewFor(r.state, company).r2!.l3!.trap!.flag).not.toBe('М');
    expect(strings(eventsFor(r.state, company, r.events))).not.toContain('М');
  });
});
