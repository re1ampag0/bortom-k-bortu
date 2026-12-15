// The new look of the table («Вид: стол», wave 2): only with «?look=v3» in the address. A temporary flag until the window
// «Вид: экраны» puts src/ui/look/look.ts (then this file imports isLookV3 from there). Not the variable `look` of Game.tsx
// (settings.view) — that one is the old choice of the deck and the hand.
//
// The variant of the table: «&table=a» (default) or «&table=b» — the two variants shown to the art director.
// The class `v3-table` and the attribute `data-v3-table` are put on <html> once, when the module loads: it is not a state of
// the table (docs/ui/RULES.md 9 is about states that change), so nothing is restyled while the game runs.

export type TableVariant = 'a' | 'b';

const params = () => (typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search));

/** «?look=v3»: the new look is on. */
export function isLookV3(): boolean {
  return params().get('look') === 'v3';
}

/** The variant of the new table (only meaningful when isLookV3()). */
export function tableVariant(): TableVariant {
  return params().get('table') === 'b' ? 'b' : 'a';
}

/** Marks <html> for the CSS of the new table; called once by the module that loads the new look. */
export function markLookV3(): void {
  if (typeof document === 'undefined' || !isLookV3()) return;
  const root = document.documentElement;
  root.classList.add('v3-table');
  root.dataset.v3Table = tableVariant();
}
