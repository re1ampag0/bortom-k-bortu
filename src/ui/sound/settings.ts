// The sound settings of the site (window «Звук»): their own localStorage key, apart from the other settings.
// Off by default (docs/TZ.md, п. 10). The screen of these settings is drawn by «Вид: экраны» with this API.
export interface SoundSettings {
  /** «Звук включён»: off — nothing plays, no audio is loaded (except the old «ваш ход» chime, its own toggle). */
  on: boolean;
  /** Volumes 0–100 of the three channels. */
  fx: number;
  amb: number;
  music: number;
  /** «Тихий режим (ночь)»: everything quieter and softer, no music. */
  night: boolean;
}

export const SOUND_KEY = 'bkb-sound';
export const DEFAULT_SOUND: SoundSettings = { on: false, fx: 80, amb: 50, music: 40, night: false };

type Listener = (s: SoundSettings) => void;
const listeners = new Set<Listener>();
let cache: SoundSettings | null = null;

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const vol = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : d);

/** Any stored value made valid: unknown fields dropped, numbers clamped to 0–100. */
export function normalizeSound(raw: unknown): SoundSettings {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    on: typeof o.on === 'boolean' ? o.on : DEFAULT_SOUND.on,
    fx: vol(o.fx, DEFAULT_SOUND.fx),
    amb: vol(o.amb, DEFAULT_SOUND.amb),
    music: vol(o.music, DEFAULT_SOUND.music),
    night: typeof o.night === 'boolean' ? o.night : DEFAULT_SOUND.night,
  };
}

export function getSoundSettings(): SoundSettings {
  if (cache) return cache;
  let raw: unknown = null;
  try {
    raw = JSON.parse(storage()?.getItem(SOUND_KEY) ?? 'null');
  } catch {
    raw = null;
  }
  cache = normalizeSound(raw);
  return cache;
}

/** Changes some fields, saves them and tells the listeners (the sound engine, the settings screen). */
export function setSoundSettings(patch: Partial<SoundSettings>): SoundSettings {
  const next = normalizeSound({ ...getSoundSettings(), ...patch });
  cache = next;
  try {
    storage()?.setItem(SOUND_KEY, JSON.stringify(next));
  } catch {
    // a full or blocked storage: the setting lives until the page is closed
  }
  for (const l of listeners) l(next);
  return next;
}

export function subscribeSoundSettings(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For the tests: forget the cached value (as after a reload). */
export function resetSoundSettingsCache(): void {
  cache = null;
}
