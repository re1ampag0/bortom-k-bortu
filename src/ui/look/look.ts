// The switch of the new look «Каюта капитана» (wave 2, owner: window «Вид: экраны»).
// On: the address «?look=v3» or ⚙ «Новый вид (проба)». «?look=classic» forces the current look (checks of the old view).
// Off by default: without both the site is as it was.
// The look is also marked on <html data-look="v3">, so CSS of the new look is written under [data-look="v3"] and the
// old CSS is not touched. The attribute changes only when the switch does (once), not on every press (RULES.md, 9).
import { useSyncExternalStore } from 'react';
import { loadSettings, subscribeSettings } from '../storage';
import './tokens.css';
import './screens-v3.css';
import './helper-v3.css';
import './d2/d2.css';
import './d2/menu-d2.css';
import './d2/place-d2.css';
import './d2/phone-d2.css';

// Wave 4 (CONTRACTS §8.1): each direction adds only its own key; this branch — «d2» «Морская карта» (Свод рисунка).
export type Look = 'classic' | 'v3' | 'd2';

/** What the address says: 'v3', 'classic' or nothing (then the setting decides). */
export function lookFromUrl(search: string = typeof location === 'undefined' ? '' : location.search): Look | null {
  const v = new URLSearchParams(search).get('look');
  return v === 'v3' ? 'v3' : v === 'd2' ? 'd2' : v === 'classic' || v === 'old' ? 'classic' : null;
}

/** The look now: the address first, then ⚙ «Новый вид (проба)». */
export function currentLook(): Look {
  return lookFromUrl() ?? (loadSettings().lookV3 ? 'v3' : 'classic');
}

/** True when the new look «Каюта капитана» is on. */
export function isLookV3(): boolean {
  return currentLook() === 'v3';
}

/** True when the direction d2 «Морская карта» is on (only by the address ?look=d2). */
export function isLookD2(): boolean {
  return lookFromUrl() === 'd2';
}

/** Marks <html data-look>; called on import and when the settings change. */
function mark(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const s = loadSettings();
  const set = (name: string, value: string | null) => {
    if (value === null) root.removeAttribute(name);
    else if (root.getAttribute(name) !== value) root.setAttribute(name, value);
  };
  set('data-look', currentLook());
  // tokens.css: ⚙ «Размер текста», «Контраст», «Меньше движения».
  set('data-v3-text', s.textSize === 'lg' || s.textSize === 'xl' ? s.textSize : null);
  set('data-v3-contrast', s.contrast === 'high' ? 'high' : null);
  set('data-v3-motion', s.lessMotion ? 'less' : null);
}

const listeners = new Set<() => void>();
if (typeof document !== 'undefined') {
  mark();
  subscribeSettings(() => {
    mark();
    listeners.forEach((fn) => fn());
  });
}

/** React: the component re-renders when ⚙ «Новый вид (проба)» is switched. */
export function useLookV3(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    isLookV3,
    () => false,
  );
}
