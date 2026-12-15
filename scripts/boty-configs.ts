// Window «Боты и баланс» (docs/rules-2/smart-bots-2.md, «Найденные дыры»): configs of the holes' checks.
//   npm run sim:smart2 -- --config boty:HOLES.sellTeam --pirates strong --company strong --games 400 --jobs 4
// Bot games only; the main game is untouched.
import type { Redesign } from '../src/engine/state';
import { FULL } from './battlefield-configs';

export const HOLES: Record<string, Redesign> = {
  /** FULL + «продать карту — раз в ход на команду». */
  sellTeam: { ...FULL, holes: { sellPerTeam: true } },
};

/** The main game + «продать карту — раз в ход на команду» (the base bot with all its tricks, as `main`). */
export const MAIN_SELL_TEAM = { redesign: { holes: { sellPerTeam: true } } as Redesign, off: [] as string[] };
