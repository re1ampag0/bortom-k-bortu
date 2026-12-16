// Window «Поле и мир» (docs/rules-2/sea-map.md): the sea maps by id. A game keeps only the id of its map
// (Redesign.field.sea.map), not the file: the state goes over the network and into the game records on every change.
// Built-in maps come from data/maps/; «random-<n>» / «hexrandom-<n>» is the random zone / cell map of the seed n (seaRandom.ts); a map drawn in the
// editor is registered on its own device (the demo, the editor's runs), never on the server.
import archipelago from '../../data/maps/archipelago.json' with { type: 'json' };
import fortStrait from '../../data/maps/fort-strait.json' with { type: 'json' };
import hexWindward from '../../data/maps/hex-windward.json' with { type: 'json' };
import openSea from '../../data/maps/open-sea.json' with { type: 'json' };
import { createRng } from './rng';
import type { SeaMapFile } from './seaMap';
import { randomHexMap, randomSeaMap } from './seaRandom';

/** The maps of the game, in the order of the setup screen. */
export const SEA_MAPS: Record<string, SeaMapFile> = {
  'open-sea': openSea as SeaMapFile,
  archipelago: archipelago as SeaMapFile,
  'fort-strait': fortStrait as SeaMapFile,
  // «Клетки» (window «Поле и мир 2»): a grid of hexes, one hex — one zone; id «hex-<name>».
  'hex-windward': hexWindward as unknown as SeaMapFile,
};

/** Random maps that hold the norm in 1000 bot games (scripts/sea-map-random.ts, variant zK). */
export const GOOD_RANDOM = [15, 22, 23, 27, 30, 50, 51, 63, 70, 72];

/** Random maps on cells that hold the norm in 1000 bot games (scripts/sea-map-random.ts --hex, variant hK). */
export const GOOD_HEX_RANDOM: number[] = [14, 19, 33, 34, 35, 41, 44];

const drawn = new Map<string, SeaMapFile>();
const random = new Map<string, SeaMapFile>();

/** Puts a map drawn in the editor (or a draft of a run) under its id, on this device only. */
export function registerSeaMap(file: SeaMapFile): void {
  drawn.set(file.id, file);
}

/** A map every device has: built-in or random (the server and the room settings accept only these). */
export function isSharedSeaMap(id: unknown): id is string {
  return typeof id === 'string' && (Object.hasOwn(SEA_MAPS, id) || /^(hex)?random-\d{1,9}$/.test(id));
}

/** Whether a game may be started on the map on this device: shared, or drawn here. */
export function isKnownSeaMap(id: string): boolean {
  return Object.hasOwn(SEA_MAPS, id) || /^(hex)?random-\d{1,9}$/.test(id) || drawn.has(id);
}

export function seaMapFile(id: string): SeaMapFile {
  const built = (Object.hasOwn(SEA_MAPS, id) ? SEA_MAPS[id] : undefined) ?? drawn.get(id);
  if (built) return built;
  const m = /^(hex)?random-(\d{1,9})$/.exec(id);
  if (m) {
    let file = random.get(id);
    const n = Number(m[2]);
    if (!file) random.set(id, (file = m[1] ? randomHexMap(createRng(n), n) : randomSeaMap(createRng(n), n)));
    return file;
  }
  throw new Error(`No sea map «${id}»`);
}
