// Window «Поле и мир» (docs/rules-2/sea-map.md): the variants of the sea map for scripts/sea-map-sim.ts and the demo
// `?seaMap`. Bot games only; the main game is untouched. All on top of the set of 09.12 + Legend 4 + «Последний бой»
// (FULL of the window «Поле боя»), as the field Д was measured.
import { SEA_MECHS, type SeaMech, type SeaRules } from '../src/engine/seaMap';
import { isKnownSeaMap, SEA_MAPS } from '../src/engine/seaMaps';
import { HEX_GAME_RULES, SEA_GAME_RULES } from '../src/engine/seaPlay';
import type { Redesign } from '../src/engine/state';
import { FULL } from './battlefield-configs';

/** The built-in maps (src/engine/seaMaps.ts); a draft map is put there with registerSeaMap. */
export const MAPS = SEA_MAPS;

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
  zK: { name: 'zJ + мягкий туман: в туман и из тумана — в упор и из соседней зоны (−1)', rules: SEA_GAME_RULES },
  zD: { name: 'Зоны: один корабль команды + «с хода» −1', rules: { fortIdleOwner: true, teamMoves: 1, moveFire: 1 } },
  // «Клетки» (window «Поле и мир 2»): one hex — one zone, «в упор» — the same cell; the move and the reach in cells.
  hA: { name: 'Клетки: ход 1, дистанция 1–2', rules: { ...SEA_GAME_RULES, steps: 1, far: 2 } },
  hB: { name: 'Клетки: ход 2, дистанция 1–2', rules: { ...SEA_GAME_RULES, steps: 2, far: 2 } },
  hC: { name: 'Клетки: ход 2, дистанция 1–3', rules: { ...SEA_GAME_RULES, steps: 2, far: 3 } },
  hD: { name: 'Клетки: ход 1, дистанция 1–3', rules: { ...SEA_GAME_RULES, steps: 1, far: 3 } },
  hE: { name: 'Клетки: ход 3, дистанция 1–2', rules: { ...SEA_GAME_RULES, steps: 3, far: 2 } },
  hK: { name: 'Клетки: правила настоящей партии (HEX_GAME_RULES)', rules: HEX_GAME_RULES },
};

export function seaRedesign(variant: string, map: string, base: Redesign = FULL): Redesign {
  const v = SEA_VARIANTS[variant];
  if (!v) throw new Error(`No sea variant ${variant}: ${Object.keys(SEA_VARIANTS).join(', ')}`);
  if (!isKnownSeaMap(map)) throw new Error(`No map ${map}: ${Object.keys(MAPS).join(', ')}`);
  return { ...base, field: { kind: 'sea', oars: 1, beforeVolley: true, sea: { ...v.rules, map } } };
}

/**
 * A sea variant with new mechanics of wave 3 on (`SeaRules.mech`, places from the map file), for the Bots' strong runs:
 * `--config "pole-mir:seaMech(zK,open-sea,wind)"` (several: `wind+storm`).
 */
export function seaMech(variant: string, map: string, mech: string): Redesign {
  const list = mech.split('+').filter(Boolean) as SeaMech[];
  for (const m of list) if (!SEA_MECHS.includes(m)) throw new Error(`No mechanic ${m}: ${SEA_MECHS.join(', ')}`);
  const r = seaRedesign(variant, map);
  return { ...r, field: { ...r.field!, sea: { ...r.field!.sea!, mech: list } } };
}
