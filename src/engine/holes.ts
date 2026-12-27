// Window «Боты и баланс» (docs/rules-2/smart-bots-2.md, «Найденные дыры»): closing the holes the strong bot found.
// Proposals behind the flag `Redesign.holes`, off by default; bot games only. Pure functions, no React and Node API.
import type { GameState } from './state';

export interface HoleRules {
  /** «Продать карту» — once a turn per team, not per ship (the strong bot sells with both ships almost every turn). */
  sellPerTeam?: boolean;
}

/** Why the seat's team cannot sell now under the holes' rules, or null. */
export function holesSellRefusal(s: GameState, seat: string): string | null {
  const h = s.redesign?.holes;
  if (!h?.sellPerTeam) return null;
  const side = s.ships[seat]?.side;
  return s.turn.sold.some((x) => s.ships[x]?.side === side) ? 'Продать карту можно один раз за ход на команду' : null;
}
