// Window «Боты и баланс» (docs/rules-2/smart-bots-2.md, «Найденные дыры»): configs of the holes' checks.
//   npm run sim:smart2 -- --config boty:HOLES.sellTeam --pirates strong --company strong --games 400 --jobs 4
// Bot games only; the main game is untouched.
import { readFileSync } from 'node:fs';
import { registerSeaMap } from '../src/engine/seaMaps';
import type { SeaMapFile } from '../src/engine/seaMap';
import type { Redesign } from '../src/engine/state';
import { seaRedesign } from './pole-mir-configs';
import { FULL } from './battlefield-configs';

export const HOLES: Record<string, Redesign> = {
  /** FULL + «продать карту — раз в ход на команду». */
  sellTeam: { ...FULL, holes: { sellPerTeam: true } },
};

/** The main game + «продать карту — раз в ход на команду» (the base bot with all its tricks, as `main`). */
export const MAIN_SELL_TEAM = { redesign: { holes: { sellPerTeam: true } } as Redesign, off: [] as string[] };

/**
 * A sea map draft from a .json file (not in data/maps — drafts of the window «Боты и баланс» for «Поле и мир 2»), with the
 * sea variant of the window «Поле и мир»: `--config "boty:seaDraft(zK,C-b-sea)"` reads report/boty/maps/C-b-sea.json.
 */
export function seaDraft(variant: string, name: string): Redesign {
  const file = `report/boty/maps/${name}.json`;
  const map = JSON.parse(readFileSync(file, 'utf8')) as SeaMapFile;
  registerSeaMap({ ...map, id: file });
  return seaRedesign(variant, file);
}
