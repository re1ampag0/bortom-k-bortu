// d1 «Ночная палуба»: the kit renders of the ships (tools/look-d1/render.mjs → src/ui/art/d1/ship-<kind>-<row>-<sails>.webp).
// A module of its own, so the menus (the placement) take the pictures without the table's ship component.
const ART = import.meta.glob('../../art/d1/ship-*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const KIND: Record<string, string> = { Ж: 'pearl', М: 'revenge', И: 'endeavour', Г: 'dutch' };

/** The render of a ship: the near row (bow left) or the far one (bow right), with all / fewer / no sails set. */
export function d1ShipUrl(code: string, row: 'near' | 'far', set: 'full' | 'reefed' | 'furled' = 'full'): string | undefined {
  const kind = KIND[code];
  return kind ? ART[`../../art/d1/ship-${kind}-${row}-${set}.webp`] : undefined;
}
