// Ships v3 of the drawing library (window «Свод рисунка», wave 3): the table and menu ships (src/ui/game/art/bigships.json,
// generator docs/mockups/a5/art/shipgen3.py) with more detail — ratlines on the near shrouds, heavy stays, yards with their
// shadow, sails with a lit belly and shaded edges, strakes and grain, carved stern in brass with glints, pennants, the
// reflection, the bow wave and the wake. Written by scripts/art-ships-v3.py — rebuild, do not edit by hand.
// viewBox 0 0 120 78, the bow to the left, the waterline at y ≈ 71 (as bigships.json). Nothing here is used by the game
// until a window that owns a screen imports it.

export type ShipV3 = 'pearl' | 'revenge' | 'endeavour' | 'dutch';
const FILES = import.meta.glob<string>('./*.svg', { eager: true, query: '?url', import: 'default' });
/** The URL of a v3 ship picture. */
export const shipV3 = (kind: ShipV3): string => FILES[`./${kind}.svg`];
/** The inline SVG text (for drawing inside another SVG, as bigShip does). */
const RAW = import.meta.glob<string>('./*.svg', { eager: true, query: '?raw', import: 'default' });
export const shipV3Svg = (kind: ShipV3): string => RAW[`./${kind}.svg`];
