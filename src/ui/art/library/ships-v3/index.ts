// Ships v3 of the drawing library (window «Свод рисунка», wave 3): the table and menu ships (src/ui/game/art/bigships.json,
// generator docs/mockups/a5/art/shipgen3.py) with more detail — ratlines on the near shrouds, heavy stays, yards with their
// shadow, sails with a lit belly and shaded edges, strakes and grain, carved stern in brass with glints, pennants, the
// reflection, the bow wave and the wake. Written by scripts/art-ships-v3.py — rebuild, do not edit by hand.
// viewBox 0 0 120 78, the bow to the left, the waterline at y ≈ 71 (as bigships.json). Nothing here is used by the game
// until a window that owns a screen imports it.

// The art director (blind, 3 rounds, 16.12) accepted «Месть» and «Голландец». «Жемчужина» and «Индевор» did not pass —
// at 64 px their silhouettes are the same — so for them the current ships stay (bigships.json); their v3 files are kept here
// only as the record of the try and are not exported (journal docs/progress/svod.md, wave 3).
export type ShipV3 = 'revenge' | 'dutch';
export const SHIPS_V3_ACCEPTED: readonly ShipV3[] = ['revenge', 'dutch'];
const FILES = import.meta.glob<string>(['./revenge.svg', './dutch.svg'], { eager: true, query: '?url', import: 'default' });
/** The URL of an accepted v3 ship picture. */
export const shipV3 = (kind: ShipV3): string => FILES[`./${kind}.svg`];
/** The inline SVG text (for drawing inside another SVG, as bigShip does: the origin is the frame's corner, not the waterline). */
const RAW = import.meta.glob<string>(['./revenge.svg', './dutch.svg'], { eager: true, query: '?raw', import: 'default' });
export const shipV3Svg = (kind: ShipV3): string => RAW[`./${kind}.svg`];
