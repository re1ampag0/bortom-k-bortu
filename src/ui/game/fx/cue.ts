// Window «Анимации», wave 2: the point for the sound (window «Звук»). The show calls `cueAt` at the start of every clip,
// before the clip draws its first frame; whoever listens (`onCue`) gets the name of the cue (cueName of planFx.ts) and
// the time since the show began. The call never waits for a listener and a listener that throws is only logged: the
// timings of the show do not change (tests/fx-cue.test.ts). Listeners must be cheap (start a sound, nothing more).
import { cueName, type FxClip } from './planFx';

/** A cue: `name` — the cue name, `atMs` — ms since the show (one run of the queue) began, `clip` — the clip (read only). */
export interface FxCue {
  name: string;
  atMs: number;
  clip: Readonly<FxClip>;
}
export type CueListener = (name: string, atMs: number, cue: FxCue) => void;

const listeners = new Set<CueListener>();

/** Listen to the cues of the animation layer; returns the unsubscribe. */
export function onCue(fn: CueListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The show: a clip starts now (`showStart` — performance.now() when the run of the queue began). Synchronous. */
export function cueAt(clip: FxClip, showStart: number, now: number = performance.now()): FxCue | null {
  if (listeners.size === 0) return null;
  const cue: FxCue = { name: cueName(clip), atMs: Math.max(0, Math.round(now - showStart)), clip };
  for (const fn of listeners) {
    try {
      fn(cue.name, cue.atMs, cue);
    } catch (err) {
      console.error(err);
    }
  }
  return cue;
}

/**
 * Wave 3: effects outside the queue of clips (the signals to the ally, fx/signalFx.ts) have no clip; their cue goes to
 * its own listeners by name only (`signal:<kind>`), so a listener of `onCue` that reads `cue.clip` never gets them.
 */
export type OutsideCueListener = (name: string) => void;
const outside = new Set<OutsideCueListener>();
export function onOutsideCue(fn: OutsideCueListener): () => void {
  outside.add(fn);
  return () => {
    outside.delete(fn);
  };
}
/** An effect outside the queue starts now. Synchronous; a listener that throws is only logged. */
export function cueOutside(name: string): void {
  for (const fn of outside) {
    try {
      fn(name);
    } catch (err) {
      console.error(err);
    }
  }
}

/**
 * The start of a clip in the show: the cue, then the player. Its own function so that the test plays it with a fake
 * clock: the clip ends at the same moment with a listener, without one and with one that throws.
 */
export function startClip<C extends FxClip, X>(clip: C, ctx: X, play: (c: C, ctx: X) => Promise<void>, showStart: number): Promise<void> {
  cueAt(clip, showStart);
  return play(clip, ctx);
}

// «?cueLog=1»: the cues of the page go into window.__fxCues (checks of the windows «Анимации» and «Звук»).
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('cueLog') === '1') {
  const log: [string, number][] = [];
  (window as unknown as { __fxCues: [string, number][] }).__fxCues = log;
  onCue((name, at) => log.push([name, at]));
  onOutsideCue((name) => log.push([name, -1]));
}
