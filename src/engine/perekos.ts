// Window «Механики», wave 3 (docs/rules-2/perekos-pravki.md): with strong play on both sides the Company wins more and
// more; the Dutchman's «Погружение» (RULES 14.8) weighs most. Candidate edits of 14.8 for the author, one line each.
// Behind Redesign.perekos, off by default; bot games only.
import type { GameState } from './state';

export interface PerekosRules {
  /** П1 «Погружение стоит Порох»: going under water costs so much Powder. */
  diveCost?: number;
  /** П2 «Всплытие без бонуса»: the first Volley after surfacing is an ordinary Volley (no +1, Reactions allowed). */
  surfaceFlat?: boolean;
  /** П2а: after surfacing no +1, the Volley still goes without Reactions. */
  surfaceNoBonus?: boolean;
  /** П2б: after surfacing +1 as before, but the Volley may be answered with Reactions. */
  surfaceReact?: boolean;
  /** П3 «Пожары под водой не гаснут»: diving does not put out the Fires. */
  diveKeepsFires?: boolean;
}

export const perekos = (s: GameState): PerekosRules | undefined => s.redesign?.perekos;

/** The bonus of the first Volley after surfacing (RULES 14.8): `bonus` unless П2. */
export function surfaceBonus(s: GameState, bonus: number): number {
  const p = perekos(s);
  return p?.surfaceFlat || p?.surfaceNoBonus ? 0 : bonus;
}

/** Powder the dive costs (П1), 0 by the rules. */
export function diveCost(s: GameState): number {
  return perekos(s)?.diveCost ?? 0;
}

/** The first Volley after surfacing goes without Reactions (14.8) unless П2 / П2б. */
export function surfaceNoReact(s: GameState): boolean {
  const p = perekos(s);
  return !(p?.surfaceFlat || p?.surfaceReact);
}
