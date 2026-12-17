// The sounds of the look directions (wave 4, window «Звук»): each direction of the look has its own background and
// a few interface sounds over the common set; the battle stays common. Which direction — by the address «?look=d1|d2|d3»
// (the looks themselves are drawn by the windows «Вид», not here), then by <html data-look>, if a «Вид» window marks it.
// The sets are in catalog.json («looks»): alias — a common cue → the direction's own cue; amb — its background.
import catalog from './catalog.json' with { type: 'json' };

export type SoundLookId = 'd1' | 'd2' | 'd3';
export const SOUND_LOOKS: readonly SoundLookId[] = ['d1', 'd2', 'd3'];

export interface SoundLook {
  id: SoundLookId;
  /** The name of the direction, in Russian (the listening page). */
  name: string;
  /** Its background, in place of the common sea of the menu and of the table. */
  amb?: string;
  /** A common cue → the direction's own cue. A cue with no common sound (e.g. «storm») sounds only in its direction. */
  alias: Readonly<Record<string, string>>;
}

const isLook = (v: string | null | undefined): v is SoundLookId => !!v && (SOUND_LOOKS as readonly string[]).includes(v);

/** The direction of the address «?look=…», or of <html data-look>; null — the common set. */
export function soundLookFromUrl(search?: string, htmlLook?: string | null): SoundLookId | null {
  let q: string | null = null;
  try {
    q = new URLSearchParams(search ?? (typeof location === 'undefined' ? '' : location.search)).get('look');
  } catch {
    q = null;
  }
  if (isLook(q)) return q;
  if (q) return null; // another look named in the address (v3, classic): the common set
  const h = htmlLook !== undefined ? htmlLook : typeof document === 'undefined' ? null : document.documentElement.getAttribute('data-look');
  return isLook(h) ? h : null;
}

/** The set of sounds of a direction (catalog.json «looks»), null for the common set. */
export function soundLookSet(id: SoundLookId | null): SoundLook | null {
  if (!id) return null;
  const l = (catalog as unknown as { looks?: Record<string, Omit<SoundLook, 'id'>> }).looks?.[id];
  return l ? { id, ...l } : null;
}
