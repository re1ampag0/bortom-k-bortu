// The sound engine (window «Звук»): plain WebAudio, no library. Three channels (effects, ambience, music) under a
// master; loads mp3 files of public/sfx lazily; at most MAX_VOICES effects at once; variants and ±3 % pitch for the
// frequent sounds; nothing plays in a hidden tab; a file that fails to load is skipped, never thrown.
// Everything the browser gives is passed in (deps), so the tests run it in node with a fake AudioContext.
import type { SoundLook } from './looks';
import type { SoundSettings } from './settings';

export type Channel = 'fx' | 'amb' | 'music';
export type Scene = 'menu' | 'table' | 'none';

export interface CueDef {
  id: string;
  group: string;
  channel: Channel;
  variants: number;
  dur: number;
  load: 'menu' | 'game';
  where?: string;
  shortMs?: number;
  loop?: boolean;
  stereo?: boolean;
  /** A sound of one look direction (looks.ts): loaded only when that direction is on. */
  look?: string;
}

export interface PlayOpts {
  /** The animation was skipped: play only the start (shortMs of the cue), then a quick fade — no tail. */
  short?: boolean;
  /** Start later, in ms (WebAudio time, exact). */
  delayMs?: number;
  /** Plays even when the sound is off (the old «ваш ход» chime has its own toggle). */
  force?: boolean;
}

export interface EngineDeps {
  createContext: () => AudioContext | null;
  load: (url: string) => Promise<ArrayBuffer>;
  url: (file: string) => string;
  random: () => number;
  /** ms */
  now: () => number;
  setTimer: (fn: () => void, ms: number) => void;
}

export const MAX_VOICES = 8;
/** A cue whose file is still loading waits this long, then is dropped: a late sound is worse than none. */
export const PENDING_MS = 300;
export const FORCE_PENDING_MS = 1500;
/** The same cue twice within this time plays once. */
export const DEDUPE_MS = 60;
export const PITCH = 0.03;
const LOOPS: Record<Scene, string[]> = { menu: ['amb-menu', 'music-menu'], table: ['amb-table'], none: [] };

/** Volume 0–100 → gain: a square curve, so 50 is about −12 dB and the slider feels even. */
export const volumeGain = (v: number) => Math.pow(Math.max(0, Math.min(100, v)) / 100, 2);

interface Voice {
  id: string;
  src: AudioBufferSourceNode;
  gain: GainNode;
  at: number;
}

interface Pending {
  id: string;
  opts: PlayOpts;
  at: number;
}

export interface SoundEngine {
  /** Plays a cue now (or when its file arrives, within PENDING_MS). false if it will not play. */
  cue: (id: string, opts?: PlayOpts) => boolean;
  scene: (s: Scene) => void;
  apply: (s: SoundSettings) => void;
  /** Inside a touch or click: opens the audio (iPhone), then loads the menu sounds. */
  unlock: () => boolean;
  preload: (load: 'menu' | 'game' | string[]) => Promise<void>;
  setHidden: (hidden: boolean) => void;
  stats: () => { voices: number; loops: string[]; loaded: number; failed: number; context: string | null };
}

export function createSoundEngine(cues: readonly CueDef[], deps: EngineDeps, look: SoundLook | null = null): SoundEngine {
  const defs = new Map(cues.map((c) => [c.id, c]));
  // the look direction: its own cues over the common ones, its background in place of the sea
  const alias = new Map(Object.entries(look?.alias ?? {}).filter(([, to]) => defs.has(to)));
  const own = (id: string) => alias.get(id) ?? id;
  const ambOf = (id: string) => (look?.amb && defs.has(look.amb) && (id === 'amb-menu' || id === 'amb-table') ? look.amb : id);
  const loopsOf = (s: Scene) => [...new Set(LOOPS[s].map(ambOf))];
  /** Loaded with the menu or the game: the common set without what the direction replaces, plus the direction's own. */
  const inSet = (c: CueDef) => (c.look ? c.look === look?.id : !alias.has(c.id) && ambOf(c.id) === c.id);
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  const bus: Partial<Record<Channel, GainNode>> = {};
  let settings: SoundSettings = { on: false, fx: 80, amb: 50, music: 40, night: false };
  let hidden = false;
  let scene: Scene = 'menu';
  const buffers = new Map<string, AudioBuffer | 'failed' | Promise<void>>();
  const voices: Voice[] = [];
  const loops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode }>();
  const pending: Pending[] = [];
  const lastAt = new Map<string, number>();
  const lastVariant = new Map<string, number>();

  const fileOf = (id: string, n: number) => `${id}-${n}.mp3`;
  const channelGain = (c: Channel) => {
    if (settings.night) return c === 'music' ? 0 : volumeGain(settings[c]) * 0.35;
    return volumeGain(settings[c]);
  };

  function context(): AudioContext | null {
    if (ctx) return ctx;
    try {
      ctx = deps.createContext();
    } catch {
      ctx = null;
    }
    if (!ctx) return null;
    master = ctx.createGain();
    master.connect(ctx.destination);
    for (const c of ['fx', 'amb', 'music'] as Channel[]) {
      const g = ctx.createGain();
      g.gain.value = channelGain(c);
      g.connect(master);
      bus[c] = g;
    }
    return ctx;
  }

  function loadFile(file: string): Promise<void> {
    const have = buffers.get(file);
    if (have instanceof Promise) return have;
    if (have) return Promise.resolve();
    const c = context();
    if (!c) return Promise.resolve();
    const p = deps
      .load(deps.url(file))
      .then((data) => c.decodeAudioData(data))
      .then((b) => {
        buffers.set(file, b);
      })
      .catch(() => {
        buffers.set(file, 'failed');
      })
      .then(() => {
        flushPending();
        syncLoops();
      });
    buffers.set(file, p);
    return p;
  }

  function loadCue(id: string): Promise<void> {
    const d = defs.get(id);
    if (!d) return Promise.resolve();
    return Promise.all(Array.from({ length: d.variants }, (_, i) => loadFile(fileOf(id, i + 1)))).then(() => {});
  }

  function pickVariant(d: CueDef): number {
    if (d.variants <= 1) return 1;
    const last = lastVariant.get(d.id) ?? 0;
    // never the same variant twice in a row
    let n = last ? 1 + Math.floor(deps.random() * (d.variants - 1)) : 1 + Math.floor(deps.random() * d.variants);
    if (last && n >= last) n += 1;
    n = Math.min(d.variants, Math.max(1, n));
    lastVariant.set(d.id, n);
    return n;
  }

  function stopVoice(v: Voice, fadeS = 0.03) {
    if (!ctx) return;
    const t = ctx.currentTime;
    try {
      v.gain.gain.cancelScheduledValues(t);
      v.gain.gain.setValueAtTime(v.gain.gain.value, t);
      v.gain.gain.linearRampToValueAtTime(0, t + fadeS);
      v.src.stop(t + fadeS + 0.01);
    } catch {
      // already stopped
    }
    const i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
  }

  function start(d: CueDef, opts: PlayOpts): boolean {
    const c = ctx;
    if (!c || !bus[d.channel]) return false;
    const n = pickVariant(d);
    const buf = buffers.get(fileOf(d.id, n));
    const ready = buf && buf !== 'failed' && !(buf instanceof Promise) ? buf : null;
    // the chosen variant failed: any other loaded variant
    let b = ready;
    if (!b) {
      for (let i = 1; i <= d.variants && !b; i++) {
        const x = buffers.get(fileOf(d.id, i));
        if (x && x !== 'failed' && !(x instanceof Promise)) b = x;
      }
    }
    if (!b) return false;
    while (voices.length >= MAX_VOICES) stopVoice(voices[0]);
    const src = c.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = 1 + (deps.random() * 2 - 1) * PITCH;
    const g = c.createGain();
    src.connect(g);
    g.connect(bus[d.channel]!);
    const t = c.currentTime + Math.max(0, opts.delayMs ?? 0) / 1000;
    if (opts.short && d.shortMs) {
      const end = t + d.shortMs / 1000;
      g.gain.setValueAtTime(1, t);
      g.gain.setValueAtTime(1, Math.max(t, end - 0.08));
      g.gain.linearRampToValueAtTime(0, end);
      src.start(t);
      src.stop(end + 0.02);
    } else {
      src.start(t);
    }
    const v: Voice = { id: d.id, src, gain: g, at: deps.now() };
    voices.push(v);
    src.onended = () => {
      const i = voices.indexOf(v);
      if (i >= 0) voices.splice(i, 1);
      try {
        g.disconnect();
      } catch {
        // gone
      }
    };
    return true;
  }

  function flushPending() {
    const now = deps.now();
    for (const p of pending.splice(0)) {
      const d = defs.get(p.id)!;
      const wait = p.opts.force ? FORCE_PENDING_MS : PENDING_MS;
      if (now - p.at > wait) continue;
      const files = Array.from({ length: d.variants }, (_, i) => buffers.get(fileOf(d.id, i + 1)));
      if (files.some((x) => x instanceof Promise) && !files.some((x) => x && x !== 'failed' && !(x instanceof Promise))) {
        pending.push(p);
        continue;
      }
      // the time spent waiting is taken off its delay
      start(d, { ...p.opts, delayMs: Math.max(0, (p.opts.delayMs ?? 0) - (now - p.at)) });
    }
  }

  function cue(asked: string, opts: PlayOpts = {}): boolean {
    const id = own(asked);
    const d = defs.get(id);
    if (!d || d.loop) return false;
    if (hidden) return false;
    if (!settings.on && !opts.force) return false;
    if (channelGain(d.channel) <= 0) return false;
    const now = deps.now();
    const last = lastAt.get(id);
    if (last !== undefined && now - last < DEDUPE_MS) return false;
    lastAt.set(id, now);
    if (!context()) return false;
    if (start(d, opts)) return true;
    const states = Array.from({ length: d.variants }, (_, i) => buffers.get(fileOf(id, i + 1)));
    if (states.every((x) => x === 'failed')) return false;
    pending.push({ id, opts, at: now });
    void loadCue(id);
    return true;
  }

  function stopLoop(id: string, fadeS = 1) {
    const l = loops.get(id);
    if (!l || !ctx) return;
    loops.delete(id);
    const t = ctx.currentTime;
    try {
      l.gain.gain.cancelScheduledValues(t);
      l.gain.gain.setValueAtTime(l.gain.gain.value, t);
      l.gain.gain.linearRampToValueAtTime(0, t + fadeS);
      l.src.stop(t + fadeS + 0.05);
    } catch {
      // already stopped
    }
  }

  function syncLoops() {
    const want = settings.on && !hidden ? loopsOf(scene).filter((id) => defs.has(id) && channelGain(defs.get(id)!.channel) > 0) : [];
    for (const id of [...loops.keys()]) if (!want.includes(id)) stopLoop(id);
    if (!want.length || !context()) return;
    for (const id of want) {
      if (loops.has(id)) continue;
      const d = defs.get(id)!;
      const b = buffers.get(fileOf(id, 1));
      if (b === undefined) {
        void loadCue(id);
        continue;
      }
      if (b === 'failed' || b instanceof Promise) continue;
      const c = ctx!;
      const src = c.createBufferSource();
      src.buffer = b;
      src.loop = true;
      const g = c.createGain();
      g.gain.setValueAtTime(0, c.currentTime);
      g.gain.linearRampToValueAtTime(1, c.currentTime + 1.5);
      src.connect(g);
      g.connect(bus[d.channel]!);
      src.start();
      loops.set(id, { src, gain: g });
    }
  }

  function applyGains() {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const c of ['fx', 'amb', 'music'] as Channel[]) {
      const g = bus[c];
      if (!g) continue;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(channelGain(c), t + 0.15);
    }
  }

  function apply(s: SoundSettings) {
    const wasOn = settings.on;
    settings = { ...s };
    applyGains();
    if (!s.on) {
      for (const v of [...voices]) stopVoice(v, 0.1);
      pending.length = 0;
    }
    if (s.on && !wasOn && ctx) {
      ctx.resume().catch(() => {});
      void preload('menu');
    }
    syncLoops();
  }

  function unlock(): boolean {
    const c = context();
    if (!c) return false;
    c.resume().catch(() => {});
    // A silent blip: Safari opens the audio only for a sound started inside the touch.
    try {
      const g = c.createGain();
      g.gain.value = 0;
      const o = c.createOscillator();
      o.connect(g);
      g.connect(c.destination);
      o.start();
      o.stop(c.currentTime + 0.01);
    } catch {
      // no oscillator: nothing to open
    }
    if (settings.on) {
      void preload('menu');
      // the battle sounds lazily, after the menu
      deps.setTimer(() => void preload('game'), 4000);
    }
    syncLoops();
    return true;
  }

  function preload(what: 'menu' | 'game' | string[]): Promise<void> {
    const ids = Array.isArray(what) ? what : cues.filter((c) => c.load === what && inSet(c)).map((c) => c.id);
    // two at a time: the network stays free for the page
    let i = 0;
    const next = (): Promise<void> => (i < ids.length ? loadCue(ids[i++]).then(next) : Promise.resolve());
    return Promise.all([next(), next()]).then(() => {});
  }

  function setScene(s: Scene) {
    if (s === scene) return;
    scene = s;
    if (s === 'table' && settings.on && ctx) void preload('game');
    syncLoops();
  }

  function setHidden(h: boolean) {
    hidden = h;
    if (!ctx) return;
    if (h) {
      for (const v of [...voices]) stopVoice(v, 0.02);
      pending.length = 0;
      ctx.suspend().catch(() => {});
    } else if (settings.on) ctx.resume().catch(() => {});
  }

  return {
    cue,
    scene: setScene,
    apply,
    unlock,
    preload,
    setHidden,
    stats: () => ({
      voices: voices.length,
      loops: [...loops.keys()],
      loaded: [...buffers.values()].filter((b) => b && b !== 'failed' && !(b instanceof Promise)).length,
      failed: [...buffers.values()].filter((b) => b === 'failed').length,
      context: ctx ? ctx.state : null,
    }),
  };
}
