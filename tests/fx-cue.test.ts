// Window «Анимации», wave 2: the point for the sound (src/ui/game/fx/cue.ts). A cue at the start of every clip, its name
// the same as the reference gives (planfx.js cueName), and the show keeps its timings with or without listeners.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deckCards, legendCards, seaCards } from '../src/engine/data';
import { cueAt, cueOutside, onCue, onOutsideCue, startClip } from '../src/ui/game/fx/cue';
import { createPlanner, cueName, type FxCards, type FxClip } from '../src/ui/game/fx/planFx';
import { playGame, SIDES } from './fx-games';
import { data } from './helpers';

const cards: FxCards = Object.fromEntries([...deckCards(data), ...legendCards(data)].map((c) => [c.code, c]));
const seaKeyOf = Object.fromEntries(seaCards(data).map((c) => [c.code, c.key]));
const ships = Object.fromEntries(data.ships.map((s) => [s.code, { side: s.side }]));

function referenceCueName(): (c: unknown) => string {
  const sandbox: Record<string, unknown> = {};
  sandbox.window = sandbox;
  runInNewContext(readFileSync(new URL('../docs/mockups/anim/level1/planfx.js', import.meta.url), 'utf8'), sandbox);
  return (sandbox as { FX: { cueName: (c: unknown) => string } }).FX.cueName;
}

/** A player as the clips are: waits in steps of a timer (the clip ends when its last wait ends). */
const player = (steps: number[]) => async () => {
  for (const ms of steps) await new Promise((res) => setTimeout(res, ms));
};

afterEach(() => {
  vi.useRealTimers();
});

describe('the cue for the sound', () => {
  it('the port names every clip as the reference does (12 bot games, both sides)', () => {
    const ref = referenceCueName();
    const names = new Set<string>();
    for (let k = 0; k < 12; k++) {
      const { start, steps } = playGame(5001 + k, k % 2 === 1);
      for (const side of ['P', 'C'] as const) {
        const planner = createPlanner({ cards, ships, viewer: [...SIDES[side]], sea: start.sea?.current ?? null, seaKey: (c: string) => seaKeyOf[c] });
        for (const st of steps) {
          for (const c of planner.feed(st.events[side], st.action)) {
            const plain = JSON.parse(JSON.stringify(c));
            expect(cueName(c)).toBe(ref(plain));
            names.add(cueName(c));
          }
        }
      }
    }
    // the common clips are there and the names carry their variants
    for (const n of ['announce', 'shot', 'turn', 'draw', 'powder:gain']) expect(names).toContain(n);
    expect([...names].some((n) => n.startsWith('sea:'))).toBe(true);
  });

  it('is called once at the start of every clip, in order, with the time since the show began', async () => {
    vi.useFakeTimers();
    const got: [string, number][] = [];
    const off = onCue((name, at) => got.push([name, at]));
    const clips: FxClip[] = [
      { kind: 'turn', side: 'ПИРАТЫ', mine: true, effects: [], ev: [0] },
      { kind: 'powder', side: 'ПИРАТЫ', n: 2, ev: [1] },
      { kind: 'draw', seat: 'Ж', count: 2, cards: null, ev: [2] },
    ] as FxClip[];
    const t0 = performance.now();
    const show = (async () => {
      for (const c of clips) await startClip(c, null, player([200, 100]), t0);
    })();
    await vi.runAllTimersAsync();
    await show;
    off();
    expect(got).toEqual([
      ['turn', 0],
      ['powder:gain', 300],
      ['draw', 600],
    ]);
  });

  it('does not change the timings: the clips end at the same moments without a listener, with one and with one that throws', async () => {
    const run = async (listen: 'none' | 'quiet' | 'throws') => {
      vi.useFakeTimers();
      const off = listen === 'none' ? () => {} : onCue(() => {
        if (listen === 'throws') throw new Error('a broken sound');
      });
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      const ends: number[] = [];
      const t0 = performance.now();
      const clips = [[420, 380, 650], [120], [300, 300, 300, 50]];
      const show = (async () => {
        for (const steps of clips) {
          await startClip({ kind: 'turn', side: 'ПИРАТЫ', mine: false, effects: [], ev: [] } as FxClip, null, player(steps), t0);
          ends.push(performance.now() - t0);
        }
      })();
      await vi.runAllTimersAsync();
      await show;
      off();
      err.mockRestore();
      vi.useRealTimers();
      return ends;
    };
    const plain = await run('none');
    expect(plain).toEqual([1450, 1570, 2520]);
    expect(await run('quiet')).toEqual(plain);
    expect(await run('throws')).toEqual(plain);
  });

  it('no listener — no work: cueAt returns nothing', () => {
    expect(cueAt({ kind: 'turn', side: 'ПИРАТЫ', mine: false, effects: [], ev: [] } as FxClip, 0)).toBeNull();
  });

  it('wave 3: an effect outside the queue (a signal) goes to onOutsideCue by name, never to onCue', () => {
    const named: string[] = [], clips: string[] = [];
    const off1 = onOutsideCue((n) => named.push(n)), off2 = onCue((n) => clips.push(n));
    const off3 = onOutsideCue(() => { throw new Error('a broken listener'); });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    cueOutside('signal:target');
    cueOutside('signal:yes');
    off1(); off2(); off3();
    cueOutside('signal:no');
    expect(named).toEqual(['signal:target', 'signal:yes']);
    expect(clips).toEqual([]);
    expect(err).toHaveBeenCalledTimes(2);
    err.mockRestore();
  });
});
