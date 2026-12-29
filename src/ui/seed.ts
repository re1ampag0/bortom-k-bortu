// Seeds of new games: random, or fixed by «?seed=N» in the address (tests, repeating a game).
import { parseNabor, probyFromSearch } from '../engine/proby';
import { createRng } from '../engine/rng';
import { isSharedSeaMap } from '../engine/seaMaps';

let calls = 0;
/** A random seed; the counter keeps two calls in the same millisecond apart. */
export const newSeed = () => createRng((Date.now() ^ (performance.now() * 1000) ^ Math.imul(++calls, 0x9e3779b9)) >>> 0).int(2 ** 31 - 1) + 1;

/** A seed typed in the field or given in the address: a positive integer. */
export function isFixedSeed(text: string | null): text is string {
  const n = Number(text);
  return !!text && text.trim() !== '' && Number.isInteger(n) && n > 0;
}

/** The seed from the text of a field or of the address; random if empty or not a positive integer. */
export function seedFrom(text: string | null): number {
  return isFixedSeed(text) ? Number(text) : newSeed();
}

/** The seed of a coin toss: a fixed seed stays (the same side, the game can be repeated), otherwise a new one each time. */
export const tossSeed = (text: string, current: number) => (isFixedSeed(text) ? current : newSeed());

export const urlSeedText = () => new URLSearchParams(location.search).get('seed') ?? '';

/**
 * Window «Поле и мир»: «?seaGame=<map>» starts the games of this device on the sea map (archipelago, fort-strait,
 * open-sea, random-<n>; «?seaGame» alone — open-sea). A stand-in for the setup toggle «Морская карта», which the window
 * «Удобство» draws (RoomSettings.seaMap, GameOptions.seaMap); off when absent.
 */
export function urlSeaMap(): string | null {
  const v = new URLSearchParams(location.search).get('seaGame');
  if (v === null) return null;
  const id = v.trim() || 'open-sea';
  return isSharedSeaMap(id) ? id : null;
}

/** «?proby=<id>,<id>», «?nabor=<id>,<id>» — the «Пробы» ticked by the address; null without the keys (then the block is not shown at all). */
export const urlProby = (): string[] | null => probyFromSearch(location.search);

/** «?nabor»: the block shows single mechanics; the words of the address nobody knows (a slip in a list typed by hand). Null without the key. */
export function urlNabor(): { unknown: string[] } | null {
  const v = new URLSearchParams(location.search).get('nabor');
  return v === null ? null : { unknown: parseNabor(v).unknown };
}
