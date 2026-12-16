// The sound of the site, wired to the browser (window «Звук»): one engine for the page, the settings, the hidden
// tab, the first touch (iPhone), the clicks of buttons and the sheets. Nothing is created or loaded while the
// sound is off (the default) — then this module costs a few listeners and nothing else.
import { loadSettings } from '../storage';
import catalog from './catalog.json' with { type: 'json' };
import { createSoundEngine, type CueDef, type PlayOpts, type Scene, type SoundEngine } from './engine';
import { soundLookFromUrl, soundLookSet } from './looks';
import { getSoundSettings, setSoundSettings, subscribeSoundSettings } from './settings';

export const CUES: readonly CueDef[] = catalog.cues as CueDef[];

let engine: SoundEngine | null = null;
let wired = false;

function browser(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

/** `?sound=on|off` in the address: turns the sound on or off and keeps it (a way to try it before the settings). */
function readUrl(): void {
  try {
    const v = new URLSearchParams(window.location.search).get('sound');
    if (v === 'on' || v === 'off') setSoundSettings({ on: v === 'on' });
  } catch {
    // no location
  }
}

function make(): SoundEngine | null {
  if (engine || !browser()) return engine;
  engine = createSoundEngine(CUES, {
    createContext: () => {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      return C ? new C() : null;
    },
    load: (url) => fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${url}`)))),
    url: (file) => `${import.meta.env.BASE_URL}sfx/${file}`,
    random: Math.random,
    now: () => performance.now(),
    setTimer: (fn, ms) => void window.setTimeout(fn, ms),
  }, soundLookSet(soundLookFromUrl()));
  engine.apply(getSoundSettings());
  engine.scene(currentScene);
  engine.setHidden(document.hidden);
  subscribeSoundSettings((s) => engine?.apply(s));
  document.addEventListener('visibilitychange', () => engine?.setHidden(document.hidden));
  return engine;
}

/** The sound is wanted at all: the new switch, or the old «ваш ход» toggle of the settings. */
function wanted(): boolean {
  return getSoundSettings().on || loadSettings().sound;
}

// ---- the interface: a click on a button, a sheet opened or closed (counted around the click, no observer) ----
const dialogs = () => document.querySelectorAll('[role="dialog"]').length;
let before = 0;
function onPointer(): void {
  if (getSoundSettings().on) before = dialogs();
}
function onClick(e: MouseEvent): void {
  if (!getSoundSettings().on) return;
  const t = e.target instanceof Element ? e.target.closest('button, [role="button"], a[href], input, select, summary, label') : null;
  const was = before;
  window.setTimeout(() => {
    const now = dialogs();
    if (now > was) soundCue('ui-open');
    else if (now < was) soundCue('ui-close');
    else if (t && !(t as HTMLButtonElement).disabled) soundCue('ui-tap');
  }, 60);
}

/** Listens for the first touch of the page: from then on the sound may play (iPhone). Called once by main.tsx. */
export function armSound(): void {
  if (wired || !browser()) return;
  wired = true;
  readUrl();
  const unlock = () => {
    if (!wanted()) return; // later: the touch that turns the sound on unlocks it
    if (!make()?.unlock()) return;
    for (const t of ['pointerdown', 'touchend', 'keydown']) window.removeEventListener(t, unlock, true);
  };
  for (const t of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(t, unlock, true);
  window.addEventListener('pointerdown', onPointer, true);
  window.addEventListener('click', onClick, true);
  // turned on in the settings (a click): open the audio at once
  subscribeSoundSettings((s) => {
    if (s.on) make()?.unlock();
  });
}

/** Plays a sound of the catalog (src/ui/sound/catalog.json). Does nothing when the sound is off. */
export function soundCue(id: string, opts?: PlayOpts): boolean {
  if (!getSoundSettings().on && !opts?.force) return false;
  const ok = make()?.cue(id, opts) ?? false;
  if (ok && soundLog) soundLog.push([id, Math.round(performance.now()), opts?.delayMs ?? 0, !!opts?.short]);
  return ok;
}

// «?soundLog=1»: the cues that played go into window.__soundLog (checks of the window «Звук»; e2e/sound.spec.ts)
let soundLog: [string, number, number, boolean][] | null = null;
if (browser() && new URLSearchParams(window.location.search).get('soundLog') === '1') {
  soundLog = [];
  (window as unknown as { __soundLog: typeof soundLog }).__soundLog = soundLog;
}

/** The background: 'menu' (sea and music), 'table' (sea, wind, deck) or 'none'. Kept until the sound is on. */
export function soundScene(scene: Scene): void {
  currentScene = scene;
  engine?.scene(scene);
}
let currentScene: Scene = 'menu';

/** The short sound «ваш ход» (docs/TZ.md, п. 10): its own toggle in the settings, so it plays even with the rest off. */
export function playTurnSound(): void {
  if (!browser()) return;
  if (make()?.cue('turn-yours', { force: true })) return;
  fallbackChime();
}

/** The old two soft notes, made on the spot: if the bell file cannot be played. */
function fallbackChime(): void {
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!C) return;
  let c: AudioContext;
  try {
    c = (chime ??= new C());
  } catch {
    return;
  }
  if (c.state !== 'running') return;
  const now = c.currentTime;
  for (const [i, freq] of [660, 880].entries()) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    const t = now + i * 0.14;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.18);
  }
}
let chime: AudioContext | null = null;

/** For the listening page and the checks: what the engine holds now. */
export function soundStats() {
  return engine?.stats() ?? null;
}
