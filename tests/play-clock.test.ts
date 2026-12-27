// V7: the minutes of the game (src/ui/game/playClock.ts).
import { describe, expect, it } from 'vitest';
import { addGap, formatPlayTime, openClock, PAUSE_MAX } from '../src/ui/game/playClock';

describe('addGap', () => {
  const c = { id: 'local:1', ms: 60_000 };
  it('adds the time since the last tick', () => {
    expect(addGap(c, 1000, 16_000)).toEqual({ id: 'local:1', ms: 75_000 });
  });
  it('a pause of more than 5 minutes does not count; no last tick (the tab was hidden) — nothing', () => {
    expect(addGap(c, 0, PAUSE_MAX + 1)).toBe(c);
    expect(addGap(c, 0, PAUSE_MAX).ms).toBe(60_000 + PAUSE_MAX);
    expect(addGap(c, null, 99_999)).toBe(c);
    expect(addGap(c, 5000, 4000)).toBe(c);
  });
});

describe('formatPlayTime', () => {
  it('minutes in words, an hour and more — «ч» and «мин»', () => {
    const min = (m: number) => formatPlayTime(m * 60_000);
    expect([0.2, 1, 2, 5, 11, 21, 23, 58].map(min)).toEqual(['меньше минуты', '1 минута', '2 минуты', '5 минут', '11 минут', '21 минута', '23 минуты', '58 минут']);
    expect([60, 72, 125].map(min)).toEqual(['1 ч', '1 ч 12 мин', '2 ч 5 мин']);
  });
});

describe('openClock', () => {
  const kept = { id: 'local:7', ms: 13 * 60_000 };
  it('a game loaded half-way goes on with its kept clock; another game has none', () => {
    expect(openClock(kept, 'local:7', false)).toBe(kept);
    expect(openClock(kept, 'local:8', false)).toBeNull();
    expect(openClock(kept, 'local:8', true)).toEqual({ id: 'local:8', ms: 0 });
  });
  it('a new game on a seed played before starts at 0, not with the minutes of the earlier game', () => {
    expect(openClock(kept, 'local:7', true, true)).toEqual({ id: 'local:7', ms: 0 });
  });
});
