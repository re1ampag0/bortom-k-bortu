// «Фичи онлайн 2», ЗАПАС: «Только главное» for a newbie — the table hides what a turn does not need: the names of the
// captains on the planks, the long text of the cards in the hand (the short effect stays, the whole card is one press
// away). The log stays whole: the newbie reviewer asked to keep its lines about the Powder of the Hold. Nothing of the
// rules is hidden: the Hold, the tracks, the sea, the Legends, the Souls, the captain on board, the reasons all stay. A switch of the
// settings (src/net/comfort.ts, off by default) or «?main=1» in the address to try it.
import { loadComfort, onComfort } from '../../net/comfort';
import './only-main.css';

function urlOn(): boolean | null {
  const v = new URLSearchParams(location.search).get('main');
  return v === '1' ? true : v === '0' ? false : null;
}

/** Puts `data-only-main` on <html> by the switch (the address wins) and follows the switch. */
export function applyOnlyMain(): void {
  const set = (on: boolean) => document.documentElement.toggleAttribute('data-only-main', urlOn() ?? on);
  set(loadComfort().onlyMain);
  onComfort((c) => set(c.onlyMain));
}
