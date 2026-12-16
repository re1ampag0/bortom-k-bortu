// «Как играть карту» (wave 4, vid-stol): how a card of the hand is played — dragged onto its target, tapped and then its
// target tapped, or through the window of the card (as before). The field belongs to the ⚙ of «Вид: экраны»; until it is
// there the choice lives under its own key and in the window of the card. `?play=drag|tap|window` wins (the e2e runs all three).
import { useSyncExternalStore } from 'react';

export type PlayHow = 'drag' | 'tap' | 'window';
export const PLAY_HOW: readonly { v: PlayHow; label: string; short: string }[] = [
  { v: 'drag', label: 'Перетащить на цель', short: 'Перетащить' },
  { v: 'tap', label: 'Коснуться и выбрать цель', short: 'Коснуться' },
  { v: 'window', label: 'С окном подтверждения', short: 'С окном' },
];
export const PLAY_HOW_KEY = 'bkb.cardPlay';
// The author's default is «Коснуться». The browser of the e2e (navigator.webdriver) keeps the window, as the older specs of
// other windows expect (a tap on a card opens it); e2e/card-play.spec.ts runs all three modes by ?play=.
const DEFAULT: PlayHow = typeof navigator !== 'undefined' && navigator.webdriver ? 'window' : 'tap';
const valid = (v: unknown): v is PlayHow => v === 'drag' || v === 'tap' || v === 'window';

function fromUrl(): PlayHow | null {
  if (typeof location === 'undefined') return null;
  const v = new URLSearchParams(location.search).get('play');
  return valid(v) ? v : null;
}
function read(): PlayHow {
  const u = fromUrl();
  if (u) return u;
  try {
    const v = typeof localStorage === 'undefined' ? null : localStorage.getItem(PLAY_HOW_KEY);
    return valid(v) ? v : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

let current: PlayHow | null = null;
const subs = new Set<() => void>();
export function playHow(): PlayHow {
  return (current ??= read());
}
export function setPlayHow(v: PlayHow): void {
  current = v;
  try {
    localStorage.setItem(PLAY_HOW_KEY, v);
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
  subs.forEach((f) => f());
}
export function usePlayHow(): PlayHow {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    playHow,
    () => DEFAULT,
  );
}
