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
import './d1/d1.css';
import './d1/placement-d1.css';

// Wave 4: the directions of the look, each behind its own key and only by the address — «?look=d1» «Ночная палуба»
// (this branch). A direction is built over the current look's components (isLookV3() is false there) with its own CSS
// under [data-look="d1"] and its own pieces (src/ui/look/d1/); the author chooses one, until then nothing else changes.
export type Look = 'classic' | 'v3' | 'd1';

/** What the address says: 'v3', 'd1', 'classic' or nothing (then the setting decides). */
export function lookFromUrl(search: string = typeof location === 'undefined' ? '' : location.search): Look | null {
  const v = new URLSearchParams(search).get('look');
  return v === 'v3' ? 'v3' : v === 'd1' ? 'd1' : v === 'classic' || v === 'old' ? 'classic' : null;
}

/** The look now: the address first, then ⚙ «Новый вид (проба)». */
export function currentLook(): Look {
  return lookFromUrl() ?? (loadSettings().lookV3 ? 'v3' : 'classic');
}

/** True when the new look «Каюта капитана» is on. */
export function isLookV3(): boolean {
  return currentLook() === 'v3';
}

/** True when the direction d1 «Ночная палуба» is on (only by the address «?look=d1»). */
export function isLookD1(): boolean {
  return currentLook() === 'd1';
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

/** React: the look now ('classic' | 'v3' | 'd1'); re-renders when ⚙ «Новый вид (проба)» is switched. */
export function useLook(): Look {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    currentLook,
    () => 'classic' as Look,
  );
}
