// The new look of the table («Вид: стол», wave 2): the switch is src/ui/look/look.ts of «Вид: экраны» (?look=v3 or ⚙
// «Новый вид (проба)»; <html data-look="v3">). Not the variable `look` of Game.tsx (settings.view) — that one is the old
// choice of the deck and the hand.
//
// The variant of the new table: «&table=a» (default) or «&table=b» — the two variants shown to the art director. It is put
// on <html data-v3-table> once, when the module loads (not a state that changes while the game runs, docs/ui/RULES.md 9).
export { isLookV3, useLookV3 } from '../../look/look';

export type TableVariant = 'a' | 'b';

/** The variant of the new table (only meaningful in the new look); «&table=night» is variant B at night. */
export function tableVariant(): TableVariant {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).get('table') === 'a' ? 'a' : 'b';
}

/** ЗАПАС of «Вид: стол»: «&table=night» — the same table at night, lit by its lantern (off unless asked for in the URL). */
export const tableNight = (): boolean => typeof location !== 'undefined' && new URLSearchParams(location.search).get('table') === 'night';

/** The new look is on now: read from <html data-look> (cheap, no settings read) — for measures outside React. */
export const lookV3Now = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.look === 'v3';

if (typeof document !== 'undefined') document.documentElement.dataset.v3Table = tableVariant();
if (typeof document !== 'undefined' && tableNight()) document.documentElement.dataset.v3Night = '';
