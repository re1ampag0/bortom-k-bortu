// The sound engine (window «Звук», src/ui/sound/): run in node with a fake AudioContext.
import { describe, expect, it, beforeEach } from 'vitest';
import catalog from '../src/ui/sound/catalog.json' with { type: 'json' };
import { createSoundEngine, MAX_VOICES, PENDING_MS, volumeGain, type CueDef, type EngineDeps } from '../src/ui/sound/engine';
import { cuesForEvents, volleyCue, type SoundCtx } from '../src/ui/sound/events';
import { DEFAULT_SOUND, getSoundSettings, normalizeSound, resetSoundSettingsCache, setSoundSettings, SOUND_KEY } from '../src/ui/sound/settings';
import type { GameEvent } from '../src/engine/state';
import { SOUND_LOOKS, soundLookFromUrl, soundLookSet, type SoundLookId } from '../src/ui/sound/looks';

// ---------- a fake WebAudio ----------
class Param {
  value: number;
  events: [string, number, number][] = [];
  constructor(v: number) { this.value = v; }
  setValueAtTime(v: number, t: number) { this.events.push(['set', v, t]); this.value = v; return this; }
  linearRampToValueAtTime(v: number, t: number) { this.events.push(['ramp', v, t]); this.value = v; return this; }
  cancelScheduledValues() { return this; }
}
class Node {
  out: unknown[] = [];
  connect(n: unknown) { this.out.push(n); return n; }
  disconnect() { this.out = []; }
}
class Gain extends Node { gain = new Param(1); }
class Source extends Node {
  buffer: { name: string } | null = null;
  loop = false;
  playbackRate = new Param(1);
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  onended: (() => void) | null = null;
  start(t = 0) { this.startedAt = t; }
  stop(t = 0) { this.stoppedAt = t; }
}
class Osc extends Source { frequency = new Param(440); type = 'sine'; }
class FakeContext {
  currentTime = 10;
  state = 'suspended';
  destination = new Node();
  sources: Source[] = [];
  gains: Gain[] = [];
  suspended = 0;
  createGain() { const g = new Gain(); this.gains.push(g); return g; }
  createBufferSource() { const s = new Source(); this.sources.push(s); return s; }
  createOscillator() { return new Osc(); }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.suspended++; this.state = 'suspended'; return Promise.resolve(); }
  decodeAudioData(data: ArrayBuffer) { return Promise.resolve({ name: new TextDecoder().decode(data) }); }
}

const CUES = catalog.cues as CueDef[];
const flush = () => new Promise<void>((res) => setTimeout(res, 0)); // all promise chains of the fake loads settle

function setup(opts: { fail?: (url: string) => boolean; slow?: boolean; look?: SoundLookId } = {}) {
  let ctx: FakeContext | null = null;
  let now = 0;
  let r = 0;
  const randoms: number[] = [];
  const loads: string[] = [];
  const waiting: (() => void)[] = [];
  const timers: (() => void)[] = [];
  const deps: EngineDeps = {
    createContext: () => (ctx = new FakeContext()) as unknown as AudioContext,
    load: (url) => {
      loads.push(url);
      if (opts.fail?.(url)) return Promise.reject(new Error('404'));
      const data = new TextEncoder().encode(url).buffer as ArrayBuffer;
      if (opts.slow) return new Promise((res) => waiting.push(() => res(data)));
      return Promise.resolve(data);
    },
    url: (f) => `/sfx/${f}`,
    random: () => { r = (r * 9301 + 49297) % 233280; const x = r / 233280; randoms.push(x); return x; },
    now: () => now,
    setTimer: (fn) => void timers.push(fn),
  };
  const e = createSoundEngine(CUES, deps, soundLookSet(opts.look ?? null));
  return {
    e, loads, timers, waiting,
    ctx: () => ctx!,
    tick: (ms: number) => { now += ms; },
    started: () => ctx!.sources.filter((s) => s.startedAt !== null && !s.loop),
  };
}
const ON = { ...DEFAULT_SOUND, on: true };

describe('sound engine', () => {
  it('stays silent and creates no audio while the sound is off (the default)', async () => {
    const t = setup();
    t.e.apply(DEFAULT_SOUND);
    expect(t.e.cue('ui-tap')).toBe(false);
    t.e.scene('table');
    await flush();
    expect(t.e.stats().context).toBeNull();
    expect(t.loads).toEqual([]);
  });

  it('after the first touch loads the menu sounds and plays a cue from its file', async () => {
    const t = setup();
    t.e.apply(ON);
    expect(t.e.unlock()).toBe(true);
    await flush();
    expect(t.loads).toContain('/sfx/ui-tap-1.mp3');
    expect(t.loads.some((u) => u.includes('volley'))).toBe(false); // the battle — lazily, later
    expect(t.e.cue('ui-tap')).toBe(true);
    const s = t.started().at(-1)!;
    expect(s.buffer!.name).toMatch(/^\/sfx\/ui-tap-[123]\.mp3$/);
    t.timers.forEach((f) => f());
    await flush();
    expect(t.loads).toContain('/sfx/volley-1.mp3');
  });

  it('never plays more than MAX_VOICES effects at once: the oldest is faded out', async () => {
    const t = setup();
    t.e.apply(ON);
    t.e.unlock();
    await t.e.preload(['ui-tap', 'card-draw', 'card-play', 'coins', 'hit-hull', 'hit-sails', 'miss-water', 'fire', 'sink', 'boarding', 'turn-end', 'powder-hold']);
    const ids = ['ui-tap', 'card-draw', 'card-play', 'coins', 'hit-hull', 'hit-sails', 'miss-water', 'fire', 'sink', 'boarding', 'turn-end', 'powder-hold'];
    for (const id of ids) expect(t.e.cue(id)).toBe(true);
    expect(t.e.stats().voices).toBe(MAX_VOICES);
    const all = t.started();
    expect(all).toHaveLength(ids.length);
    expect(all.slice(0, ids.length - MAX_VOICES).every((s) => s.stoppedAt !== null)).toBe(true);
    expect(all.slice(ids.length - MAX_VOICES).every((s) => s.stoppedAt === null)).toBe(true);
  });

  it('varies the frequent sounds: never the same variant twice in a row, pitch within ±3 %', async () => {
    const t = setup();
    t.e.apply(ON);
    t.e.unlock();
    await t.e.preload(['ui-tap']);
    const names: string[] = [];
    for (let i = 0; i < 30; i++) {
      t.tick(100);
      t.e.cue('ui-tap');
      const s = t.started().at(-1)!;
      names.push(s.buffer!.name);
      expect(Math.abs(s.playbackRate.value - 1)).toBeLessThanOrEqual(0.03 + 1e-9);
    }
    for (let i = 1; i < names.length; i++) expect(names[i]).not.toBe(names[i - 1]);
    expect(new Set(names).size).toBe(3);
  });

  it('plays the same cue once within 60 ms', async () => {
    const t = setup();
    t.e.apply(ON);
    t.e.unlock();
    await t.e.preload(['hit-hull']);
    expect(t.e.cue('hit-hull')).toBe(true);
    expect(t.e.cue('hit-hull')).toBe(false);
    t.tick(61);
    expect(t.e.cue('hit-hull')).toBe(true);
  });

  it('sets the channel volumes (square curve) and changes them when the settings change', async () => {
    const t = setup();
    t.e.apply(ON);
    t.e.unlock();
    const busOf = (i: number) => t.ctx().gains[1 + i]; // [master, fx, amb, music]
    expect(busOf(0).gain.value).toBeCloseTo(volumeGain(80));
    expect(busOf(1).gain.value).toBeCloseTo(volumeGain(50));
    t.e.apply({ ...ON, fx: 50, music: 0 });
    expect(busOf(0).gain.value).toBeCloseTo(0.25);
    expect(busOf(2).gain.value).toBe(0);
    expect(volumeGain(100)).toBe(1);
    expect(volumeGain(0)).toBe(0);
  });

  it('a muted channel plays nothing; the night mode is quieter and has no music', async () => {
    const t = setup();
    t.e.apply({ ...ON, fx: 0 });
    t.e.unlock();
    await t.e.preload(['ui-tap']);
    expect(t.e.cue('ui-tap')).toBe(false);
    t.e.apply({ ...ON, night: true });
    expect(t.ctx().gains[1].gain.value).toBeCloseTo(volumeGain(80) * 0.35);
    expect(t.ctx().gains[3].gain.value).toBe(0);
  });

  it('turning the sound off stops what plays and refuses new cues', async () => {
    const t = setup();
    t.e.apply(ON);
    t.e.unlock();
    await t.e.preload(['sink']);
    t.e.cue('sink');
    t.e.apply({ ...ON, on: false });
    expect(t.started()[0].stoppedAt).not.toBeNull();
    expect(t.e.stats().voices).toBe(0);
    t.tick(100);
    expect(t.e.cue('sink')).toBe(false);
    // the old «ваш ход» toggle plays even so
    await t.e.preload(['turn-yours']);
    expect(t.e.cue('turn-yours', { force: true })).toBe(true);
  });

  it('plays nothing in a hidden tab and suspends the audio', async () => {
    const t = setup();
    t.e.apply(ON);
    t.e.unlock();
    await t.e.preload(['ui-tap']);
    t.e.setHidden(true);
    expect(t.e.cue('ui-tap')).toBe(false);
    expect(t.ctx().suspended).toBe(1);
    t.e.setHidden(false);
    t.tick(100);
    expect(t.e.cue('ui-tap')).toBe(true);
  });

  it('a file that fails to load breaks nothing: the cue is skipped, the others play', async () => {
    const t = setup({ fail: (u) => u.includes('fire') });
    t.e.apply(ON);
    t.e.unlock();
    await t.e.preload(['fire', 'sink']);
    expect(t.e.stats().failed).toBe(1);
    expect(() => t.e.cue('fire')).not.toThrow();
    expect(t.e.cue('fire')).toBe(false);
    expect(t.e.cue('sink')).toBe(true);
  });

  it('a cue whose file is still loading waits up to PENDING_MS, then is dropped', async () => {
    const t = setup({ slow: true });
    t.e.apply(ON);
    t.e.unlock();
    expect(t.e.cue('sink', { delayMs: 200 })).toBe(true); // queued
    t.tick(100);
    t.waiting.splice(0).forEach((f) => f());
    await flush();
    const s = t.started().find((x) => x.buffer?.name.includes('sink'))!;
    expect(s).toBeTruthy();
    expect(s.startedAt).toBeCloseTo(10 + 0.1); // 200 ms asked, 100 ms already waited
    // a late file: dropped
    expect(t.e.cue('fire')).toBe(true);
    t.tick(PENDING_MS + 50);
    t.waiting.splice(0).forEach((f) => f());
    await flush();
    expect(t.started().some((x) => x.buffer?.name.includes('fire'))).toBe(false);
  });

  it('a skipped animation plays a short sound: faded out at shortMs, no tail', async () => {
    const t = setup();
    t.e.apply(ON);
    t.e.unlock();
    await t.e.preload(['sink']);
    t.e.cue('sink', { short: true });
    const s = t.started()[0];
    const shortMs = CUES.find((c) => c.id === 'sink')!.shortMs!;
    expect(s.stoppedAt).toBeCloseTo(10 + shortMs / 1000 + 0.02);
  });

  it('switches the background with the scene: the menu sea and music, then the table', async () => {
    const t = setup();
    t.e.apply(ON);
    t.e.unlock();
    await flush();
    expect(t.e.stats().loops.sort()).toEqual(['amb-menu', 'music-menu']);
    t.e.scene('table');
    await flush();
    expect(t.e.stats().loops).toEqual(['amb-table']);
    const loops = t.ctx().sources.filter((s) => s.loop);
    expect(loops.filter((s) => s.stoppedAt !== null).map((s) => s.buffer!.name).sort()).toEqual(['/sfx/amb-menu-1.mp3', '/sfx/music-menu-1.mp3']);
    t.e.apply({ ...ON, amb: 0 });
    expect(t.e.stats().loops).toEqual([]);
  });
});

describe('sound catalog', () => {
  it('every cue has its files and a Russian «where it plays»', () => {
    for (const c of CUES) {
      expect(c.variants).toBeGreaterThanOrEqual(1);
      expect(['fx', 'amb', 'music']).toContain(c.channel);
      expect(c.where).toMatch(/[а-яё]/i);
      if (!c.loop && c.group !== 'ui') expect(c.shortMs).toBeGreaterThan(0);
    }
  });
});

describe('sound settings', () => {
  beforeEach(() => {
    const mem = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    resetSoundSettingsCache();
  });

  it('is off by default and keeps its own key', () => {
    expect(getSoundSettings()).toEqual(DEFAULT_SOUND);
    expect(getSoundSettings().on).toBe(false);
    setSoundSettings({ on: true, fx: 30 });
    resetSoundSettingsCache();
    expect(getSoundSettings()).toMatchObject({ on: true, fx: 30, amb: 50 });
    expect(JSON.parse(localStorage.getItem(SOUND_KEY)!)).toMatchObject({ on: true, fx: 30 });
  });

  it('repairs a broken stored value', () => {
    expect(normalizeSound({ on: 'yes', fx: 250, amb: -3, music: 'x' })).toEqual({ ...DEFAULT_SOUND, fx: 100, amb: 0 });
    localStorage.setItem(SOUND_KEY, '{not json');
    resetSoundSettingsCache();
    expect(getSoundSettings()).toEqual(DEFAULT_SOUND);
  });
});

describe('sounds of the events', () => {
  const ctx: SoundCtx = { mine: ['Ж'], guns: (s) => ({ Ж: 2, И: 4, Г: 6 })[s] ?? 0, sails: (s) => (s === 'М' ? 0 : 3), cell: (z) => (z === 7 ? 'fog' : null), animated: true };
  const ids = (ev: GameEvent[], c = ctx) => cuesForEvents(ev, c).map((x) => x.id);

  it('the weight of a Volley follows the Guns', () => {
    expect(volleyCue(1)).toBe('volley-light');
    expect(volleyCue(3)).toBe('volley');
    expect(volleyCue(5)).toBe('volley-heavy');
  });

  it('a Volley: the shot, then the hit by track when the ball arrives, then the sinking', () => {
    const v = { type: 'volley', ship: 'Г', target: 'Ж', charge: null, chargeFrom: null, diagonal: false, joint: false, damage: 3, track: 'hull', terms: [] } as GameEvent;
    const out = cuesForEvents([v, { type: 'hit', ship: 'Г', target: 'Ж', damage: 3, track: 'sails', terms: [] }, { type: 'sunk', ship: 'Ж' }], ctx);
    expect(out.map((x) => x.id)).toEqual(['volley-heavy', 'hit-sails', 'sink']);
    expect(out[0].delayMs).toBe(0);
    expect(out[1].delayMs).toBeGreaterThan(out[0].delayMs);
    expect(out[2].delayMs).toBeGreaterThan(out[1].delayMs);
    expect(ids([{ ...v, ship: 'Ж' } as GameEvent, { type: 'hit', ship: 'Ж', target: 'Г', damage: 0, track: 'hull', terms: [] }])).toEqual(['volley-light', 'miss-water']);
    expect(ids([v, { type: 'hit', ship: 'Г', target: 'Ж', damage: 2, track: 'crew', terms: [] }])).toEqual(['volley-heavy', 'boarding']);
  });

  it('without animations the times are short', () => {
    const v = { type: 'volley', ship: 'И', target: 'Ж', charge: null, chargeFrom: null, diagonal: false, joint: false, damage: 3, track: 'hull', terms: [] } as GameEvent;
    const out = cuesForEvents([v, { type: 'hit', ship: 'И', target: 'Ж', damage: 3, track: 'hull', terms: [] }], { ...ctx, animated: false });
    expect(out[1].delayMs).toBeLessThanOrEqual(200);
  });

  it('the Legends have each their motif, by the card «<ship>-Л»', () => {
    expect(ids([{ type: 'legendPlayed', seat: 'Г', card: 'Г-Л', target: null }])).toEqual(['legend-kraken']);
    expect(ids([{ type: 'legendPlayed', seat: 'Ж', card: 'Ж-Л', target: null }])).toEqual(['legend-jack']);
    expect(ids([{ type: 'legendPlayed', seat: 'М', card: 'М-Л', target: null }])).toEqual(['legend-bottle']);
    expect(ids([{ type: 'legendPlayed', seat: 'И', card: 'И-Л', target: null }])).toEqual(['legend-armada']);
  });

  it('the cards, the Powder and the turn', () => {
    expect(ids([{ type: 'drew', seat: 'Ж', count: 2 }])).toEqual(['card-draw']);
    expect(ids([{ type: 'drew', seat: 'И', count: 2 }])).toEqual([]); // not this device's seat
    expect(ids([{ type: 'cardPlayed', seat: 'И', ship: 'И', card: 'x' }])).toEqual(['card-play']);
    expect(ids([{ type: 'powderGained', side: 'ПИРАТЫ', amount: 1, burned: 0, reason: 'hold' }])).toEqual(['powder-hold']);
    expect(ids([{ type: 'sold', seat: 'Ж', card: 'x' }, { type: 'powderGained', side: 'ПИРАТЫ', amount: 1, burned: 0, reason: 'sell' }])).toEqual(['coins']);
    expect(ids([{ type: 'turnEnded', side: 'ПИРАТЫ' }])).toEqual(['turn-end']);
  });

  it('the sea map: sail or oars, current, fog, reef, fort, wreckage', () => {
    const move = (ship: string, to: number, reason: 'move' | 'current' = 'move') => ({ type: 'seaMoved', side: 'ПИРАТЫ', ship, from: 1, to, reason }) as GameEvent;
    expect(ids([move('Ж', 3)])).toEqual(['sea-sail']);
    expect(ids([move('М', 3)])).toEqual(['sea-oars']);
    expect(ids([move('Ж', 3, 'current')])).toEqual(['sea-current']);
    expect(ids([move('Ж', 7)])).toEqual(['sea-fog', 'sea-sail']);
    expect(ids([move('Ж', 3), { type: 'damage', ship: 'Ж', track: 'hull', amount: 1, toHull: 0 }])).toEqual(['sea-sail', 'sea-reef']);
    expect(ids([{ type: 'seaEffect', key: 'fort' }])).toEqual(['sea-fort']);
    expect(ids([{ type: 'seaEffect', key: 'loot' }])).toEqual(['sea-loot']);
  });

  it('one sound of a kind per action', () => {
    const hit = { type: 'damage', ship: 'Ж', track: 'hull', amount: 1, toHull: 0 } as GameEvent;
    expect(ids([hit, hit, hit])).toEqual(['hit-hull']);
  });
});

describe('sounds of the animation clips (onCue of «Анимации»)', () => {
  // imported here: the clip module reads the timings of the animation layer
  it('a shot: the guns at the fuse, the hit when the ball lands, by the weight of the broadside', async () => {
    const { clipCues } = await import('../src/ui/sound/clips');
    const { T } = await import('../src/ui/game/fx/timing');
    const shot = (n: number, amount: number, track = 'hull', fire = 0) =>
      ({ kind: 'shot', ev: [], shooter: 'Г', declared: 'Ж', target: 'Ж', track, damage: amount, terms: [], charge: null, chargeCancelled: false, reactions: [], part: 0, amount, toHull: 0, souls: 0, fire, sea: null,
        shots: Array.from({ length: n }, () => ({ kind: 'core', out: 'hit', label: null, units: 1, to: 'track' })) }) as never;
    const ctx = { k: 1, mine: ['Ж'] };
    const a = clipCues(shot(6, 3, 'sails', 1), ctx);
    expect(a.map((x) => x.id)).toEqual(['volley-heavy', 'hit-sails', 'fire']);
    expect(a[0].delayMs).toBe(Math.round(T.volley.fuse));
    expect(a[1].delayMs).toBe(Math.round(T.volley.fuse + T.volley.flyHit));
    expect(clipCues(shot(1, 0), ctx).map((x) => x.id)).toEqual(['volley-light', 'miss-water']);
    // faster speed: earlier moments
    expect(clipCues(shot(3, 2), { ...ctx, k: 0.6 })[1].delayMs).toBe(Math.round((T.volley.fuse + T.volley.flyHit) * 0.6));
  });

  it('cards, Legends, sinking, the turn; nothing for clips without a sound', async () => {
    const { clipCues } = await import('../src/ui/sound/clips');
    const ctx = { k: 1, mine: ['Ж'] };
    const ids = (c: object) => clipCues(c as never, ctx).map((x) => x.id);
    expect(ids({ kind: 'legend', card: 'И-Л', ev: [] })).toEqual(['legend-armada']);
    expect(ids({ kind: 'card', card: 'x', ev: [] })).toEqual(['card-play']);
    expect(ids({ kind: 'sink', ship: 'Ж', ev: [] })).toEqual(['sink']);
    expect(ids({ kind: 'draw', seat: 'Ж', count: 1, cards: null, ev: [] })).toEqual(['card-draw']);
    expect(ids({ kind: 'draw', seat: 'Г', count: 1, cards: null, ev: [] })).toEqual([]);
    expect(ids({ kind: 'powder', n: 1, reason: 'hold', ev: [] })).toEqual(['powder-hold']);
    expect(ids({ kind: 'turnEnd', side: 'ПИРАТЫ', plans: null, ev: [] })).toEqual(['turn-end']);
    expect(ids({ kind: 'impact', ship: 'Ж', track: 'hull', amount: 1, toHull: 0, cause: 'fire', ev: [] })).toEqual(['fire']);
    expect(ids({ kind: 'announce', ev: [] })).toEqual([]);
    expect(ids({ kind: 'fallback', type: 'seaMoved', ev: [] })).toEqual([]);
  });
  it('wave 2: the sea map, «Последний бой» and the team Legend sound with their own clips, timed inside them', async () => {
    const { clipCues } = await import('../src/ui/sound/clips');
    const ctx = { k: 1, mine: ['Ж'], cell: (z: number) => (z === 5 ? 'fog' : null), sails: (s: string) => (s === 'М' ? 0 : 2) };
    const ids = (c: object, k = ctx) => clipCues(c as never, k).map((x) => x.id);
    const move = (ship: string, to: number, reason = 'move', hits: object[] = [], loot = 0) =>
      ({ kind: 'seaMove', side: 'ПИРАТЫ', moves: [{ ship, from: 1, to, reason }], hits, loot, cost: 0, ev: [] });
    expect(ids(move('Ж', 2))).toEqual(['sea-sail']);
    expect(ids(move('М', 2))).toEqual(['sea-oars']);
    expect(ids(move('Ж', 2, 'current'))).toEqual(['sea-current']);
    expect(ids(move('Ж', 5))).toEqual(['sea-sail', 'sea-fog']);
    expect(ids(move('Ж', 2, 'move', [{ ship: 'Ж', track: 'hull', amount: 1, toHull: 0 }]))).toEqual(['sea-sail', 'sea-reef']);
    expect(ids(move('Ж', 2, 'move', [], 2))).toEqual(['sea-sail', 'sea-loot']);
    // the sail sound starts with the token (780 ms into the clip, fx/seamap.ts), scaled by the speed
    expect(clipCues(move('Ж', 2) as never, { ...ctx, k: 0.5 })[0].delayMs).toBe(390);
    const hit = { ship: 'Ж', track: 'hull', amount: 1, toHull: 0 };
    expect(ids({ kind: 'fort', hits: [hit], ev: [] })).toEqual(['sea-fort', 'hit-hull']);
    // two ships hit: two shots 700 ms apart, each ball lands 700 ms after its flash
    expect(clipCues({ kind: 'fort', hits: [hit, { ...hit, ship: 'М' }], ev: [] } as never, ctx).map((x) => `${x.id}+${x.delayMs}`))
      .toEqual(['sea-fort+700', 'hit-hull+1400', 'sea-fort+1400', 'hit-hull+2100']);
    expect(ids({ kind: 'flag', side: 'ПИРАТЫ', ship: 'Ж', ev: [] })).toEqual(['sea-flag']);
    expect(ids({ kind: 'burning', ship: 'Ж', ev: [] })).toEqual(['fire']);
    expect(ids({ kind: 'stand', what: 'prize', ship: 'Ж', other: null, side: null, cost: 0, ev: [] })).toEqual(['coins']);
    expect(ids({ kind: 'stand', what: 'struck', ship: 'Ж', other: null, side: null, cost: 0, ev: [] })).toEqual(['stand-struck']);
    expect(ids({ kind: 'stand', what: 'towed', ship: 'Ж', other: 'М', side: null, cost: 0, ev: [] })).toEqual(['stand-tow']);
    const team = { kind: 'teamLegend', side: 'ПИРАТЫ', ship: 'Ж', full: true, target: 'Г', cards: 0, fx: [], ev: [] };
    expect(ids({ ...team, legend: 'boarding', hits: [] })).toEqual(['legend-team', 'boarding']);
    expect(clipCues({ ...team, legend: 'boarding', hits: [hit] } as never, ctx).map((x) => `${x.id}+${x.delayMs}`))
      .toEqual(['legend-team+0', 'boarding+1460', 'hit-hull+3080']);
    expect(ids({ ...team, legend: 'depth', hits: [hit] })).toEqual(['legend-team', 'miss-water', 'volley-light', 'hit-hull']);
    for (const c of [move('Ж', 5), { kind: 'fort', hits: [], ev: [] }, { kind: 'burning', ship: 'Ж', ev: [] }, { kind: 'flag', ev: [] }, { ...team, legend: 'depth', hits: [hit] }]) {
      for (const x of clipCues(c as never, ctx)) expect(catalog.cues.map((q) => q.id)).toContain(x.id);
    }
  });
});

describe('the signals to the ally (onOutsideCue of «Анимации»)', () => {
  it('«нет» goes down, every other signal goes up; other names are silent', async () => {
    const { outsideCueSound } = await import('../src/ui/sound/clips');
    for (const k of ['target', 'save', 'first', 'powder', 'regroup', 'reaction', 'wait', 'yes']) expect(outsideCueSound(`signal:${k}`)).toBe('signal-ping');
    expect(outsideCueSound('signal:no')).toBe('signal-no');
    expect(outsideCueSound('shot')).toBe(null);
    for (const id of ['signal-ping', 'signal-no']) expect(catalog.cues.map((q) => q.id)).toContain(id);
  });
});

describe('a burst of actions (bots at «мгновенно»)', () => {
  it('each sound once, the last ones of the turn, one after another', async () => {
    const { burstCues } = await import('../src/ui/sound/events');
    const c = (id: string) => ({ id, delayMs: 999 });
    const out = burstCues([c('card-draw'), c('card-play'), c('volley'), c('hit-hull'), c('card-play'), c('coins'), c('turn-end'), c('powder-hold')], 5, 160);
    expect(out.map((x) => x.id)).toEqual(['hit-hull', 'card-play', 'coins', 'turn-end', 'powder-hold']);
    expect(out.map((x) => x.delayMs)).toEqual([0, 160, 320, 480, 640]);
  });
});

describe('wave 4: the sounds of the look directions (?look=d1|d2|d3)', () => {
  it('the direction comes from the address, then from <html data-look>; another look is the common set', () => {
    expect(soundLookFromUrl('?look=d1', null)).toBe('d1');
    expect(soundLookFromUrl('?sound=on&look=d3', null)).toBe('d3');
    expect(soundLookFromUrl('?look=v3', 'd2')).toBeNull();
    expect(soundLookFromUrl('?look=d9', null)).toBeNull();
    expect(soundLookFromUrl('', 'd2')).toBe('d2');
    expect(soundLookFromUrl('', 'v3')).toBeNull();
    expect(soundLookFromUrl('', null)).toBeNull();
    expect(soundLookSet(null)).toBeNull();
    expect(soundLookSet('d2')?.name).toBe('Морская карта');
  });

  it('each direction: its own background and 5–8 own interface sounds, all in the catalog; the battle stays common', () => {
    const byId = new Map(CUES.map((c) => [c.id, c]));
    const common = new Set(CUES.filter((c) => !c.look).map((c) => c.id));
    for (const id of SOUND_LOOKS) {
      const l = soundLookSet(id)!;
      expect(byId.get(l.amb!)?.look).toBe(id);
      expect(byId.get(l.amb!)?.loop).toBe(true);
      const ui = CUES.filter((c) => c.look === id && c.group === 'ui');
      expect(ui.length).toBeGreaterThanOrEqual(5);
      expect(ui.length).toBeLessThanOrEqual(8);
      for (const [from, to] of Object.entries(l.alias)) {
        expect(byId.get(to)?.look).toBe(id);
        // a direction replaces interface sounds (and adds «storm»), never a sound of the battle
        if (common.has(from)) expect(byId.get(from)!.group).toBe('ui');
      }
      // every own sound is used: by an alias or as the background
      for (const c of CUES.filter((x) => x.look === id)) expect([...Object.values(l.alias), l.amb]).toContain(c.id);
    }
  });

  it('with ?look=d1: its background and interface sounds load and play, the common ones they replace do not; the battle is common', async () => {
    const t = setup({ look: 'd1' });
    t.e.apply(ON);
    t.e.unlock();
    await flush();
    expect(t.loads).toContain('/sfx/d1-amb-1.mp3');
    expect(t.loads).toContain('/sfx/d1-tap-1.mp3');
    expect(t.loads.some((u) => /\/(ui-tap|ui-open|amb-menu)-/.test(u))).toBe(false);
    expect(t.loads.some((u) => /\/d[23]-/.test(u))).toBe(false);
    expect(t.e.stats().loops.sort()).toEqual(['d1-amb', 'music-menu']);
    expect(t.e.cue('ui-tap')).toBe(true);
    expect(t.started().at(-1)!.buffer!.name).toMatch(/^\/sfx\/d1-tap-[12]\.mp3$/);
    // the table: the same background keeps playing (not restarted), the music stops
    const before = t.ctx().sources.filter((s) => s.loop && s.buffer!.name.includes('d1-amb'));
    t.e.scene('table');
    await flush();
    expect(t.e.stats().loops).toEqual(['d1-amb']);
    expect(before.every((s) => s.stoppedAt === null)).toBe(true);
    t.timers.forEach((f) => f());
    await flush();
    expect(t.loads).toContain('/sfx/volley-1.mp3');
    expect(t.loads).not.toContain('/sfx/card-draw-1.mp3');
    expect(t.e.cue('volley')).toBe(true);
    expect(t.started().at(-1)!.buffer!.name).toMatch(/^\/sfx\/volley-[12]\.mp3$/);
  });

  it('«storm» (the sea card «Буря») thunders only in d3; without a direction nothing loads for it', async () => {
    const plain = setup();
    plain.e.apply(ON);
    plain.e.unlock();
    plain.timers.forEach((f) => f());
    await flush();
    expect(plain.e.cue('storm')).toBe(false);
    expect(plain.loads.some((u) => /\/d[123]-/.test(u))).toBe(false);
    const d3 = setup({ look: 'd3' });
    d3.e.apply(ON);
    d3.e.unlock();
    d3.timers.forEach((f) => f());
    await flush();
    expect(d3.e.cue('storm')).toBe(true);
    expect(d3.started().at(-1)!.buffer!.name).toBe('/sfx/d3-thunder-1.mp3');
  });

  it('the events and the clip of the sea card «Буря» ask for «storm», with the flash of the board', async () => {
    const ctx: SoundCtx = { mine: [], guns: () => 0, sails: () => 1, cell: () => null, animated: false, seaKey: (c) => (c === 'С-03' ? 'storm' : 'calm') };
    expect(cuesForEvents([{ type: 'seaRevealed', card: 'С-03', reshuffled: false }], ctx).map((x) => x.id)).toEqual(['storm']);
    expect(cuesForEvents([{ type: 'seaRevealed', card: 'С-01', reshuffled: false }], ctx)).toEqual([]);
    expect(cuesForEvents([{ type: 'seaRevealed', card: 'С-03', reshuffled: false }], { ...ctx, seaKey: undefined })).toEqual([]);
    const { clipCues } = await import('../src/ui/sound/clips');
    const { T } = await import('../src/ui/game/fx/timing');
    const flash = T.round.cardWait + T.round.show + T.round.flyWait + T.round.after + 200 + 150;
    const sea = (key: string, round: number | null) => ({ kind: 'sea', round, card: 'С-03', key, reshuffled: false, effects: [], ev: [] }) as never;
    expect(clipCues(sea('storm', null), { k: 1, mine: [] })).toEqual([{ id: 'storm', delayMs: Math.round(flash) }]);
    expect(clipCues(sea('storm', 2), { k: 0.5, mine: [] })).toEqual([{ id: 'storm', delayMs: Math.round((T.round.bannerWait + flash) * 0.5) }]);
    expect(clipCues(sea('calm', 2), { k: 1, mine: [] })).toEqual([]);
  });
});
