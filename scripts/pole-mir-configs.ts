// Window «Поле и мир» (docs/rules-2/sea-map.md): the variants of the sea map for scripts/sea-map-sim.ts and the demo
// `?seaMap`. Bot games only; the main game is untouched. All on top of the set of 09.12 + Legend 4 + «Последний бой»
// (FULL of the window «Поле боя»), as the field Д was measured.
import archipelago from '../data/maps/archipelago.json';
import fortStrait from '../data/maps/fort-strait.json';
import openSea from '../data/maps/open-sea.json';
import type { SeaMapFile, SeaRules } from '../src/engine/seaMap';
import type { Redesign } from '../src/engine/state';
import { FULL } from './battlefield-configs';

export const MAPS: Record<string, SeaMapFile> = {
  'open-sea': openSea as SeaMapFile,
  archipelago: archipelago as SeaMapFile,
  'fort-strait': fortStrait as SeaMapFile,
};

export interface SeaConfig {
  name: string;
  off?: string[];
  redesign: Redesign;
}

/** The rules of the variant (without the map). */
export const SEA_VARIANTS: Record<string, { name: string; rules: Omit<SeaRules, 'map'> }> = {
  zA: { name: 'Зоны: каждый корабль на 1 зону («Жемчужина» на 2)', rules: { fortIdleOwner: true } },
  zB: { name: 'Зоны + «с хода» −1', rules: { fortIdleOwner: true, moveFire: 1 } },
  zC: { name: 'Зоны: ходит один корабль команды', rules: { fortIdleOwner: true, teamMoves: 1 } },
  zE: { name: 'Зоны: своя зона — в упор, соседняя и через одну — на дистанции (−1)', rules: { fortIdleOwner: true, far: 2 } },
  zF: { name: 'Зоны: дальность 2 + «с хода» −1', rules: { fortIdleOwner: true, far: 2, moveFire: 1 } },
  zG: { name: 'Зоны: своя и соседняя — в упор, через одну — −1', rules: { fortIdleOwner: true, near: 1, far: 2 } },
  zH: { name: 'Зоны: дальность 2, ходит один корабль команды', rules: { fortIdleOwner: true, far: 2, teamMoves: 1 } },
  zI: { name: 'Зоны: дальность 2, один корабль команды + «с хода» −1', rules: { fortIdleOwner: true, far: 2, teamMoves: 1, moveFire: 1 } },
  zJ: { name: 'Зоны: дальность 2 + «подошёл в упор — с хода −1»', rules: { fortIdleOwner: true, far: 2, moveFire: 1, moveFireClose: true } },
  zJ0: { name: 'zJ до финального Критика (флаг с 1-го раунда, «Меч» тянет к своим)', rules: { fortIdleOwner: true, far: 2, moveFire: 1, moveFireClose: true, fortFrom: 1, swordToOwn: true } },
  zJ2: { name: 'zJ + флаг над фортом со 2-го раунда (правка Критика, не взята)', rules: { fortIdleOwner: true, far: 2, moveFire: 1, moveFireClose: true, fortFrom: 2 } },
  zK: { name: 'zJ + мягкий туман: в туман и из тумана — в упор и из соседней зоны (−1)', rules: { fortIdleOwner: true, far: 2, moveFire: 1, moveFireClose: true, fogReach: 1 } },
  zD: { name: 'Зоны: один корабль команды + «с хода» −1', rules: { fortIdleOwner: true, teamMoves: 1, moveFire: 1 } },
};

export function seaRedesign(variant: string, map: string, base: Redesign = FULL): Redesign {
  const v = SEA_VARIANTS[variant];
  if (!v) throw new Error(`No sea variant ${variant}: ${Object.keys(SEA_VARIANTS).join(', ')}`);
  const m = MAPS[map];
  if (!m) throw new Error(`No map ${map}: ${Object.keys(MAPS).join(', ')}`);
  return { ...base, field: { kind: 'sea', oars: 1, beforeVolley: true, sea: { ...v.rules, map: m } } };
}
