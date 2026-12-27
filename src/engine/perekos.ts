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
  /**
   * П2б: after surfacing +1 as before, but the Volley may be answered with Reactions. 'swap' (the proba «Баланс») — no
   * Reactions as before, but «Подставить борт» (Redesign.sideCover), which is not a Reaction, is allowed.
   */
  surfaceReact?: boolean | 'swap';
  /** П3 «Пожары под водой не гаснут»: diving does not put out the Fires. */
  diveKeepsFires?: boolean;
  // ---- Wave 4, «Второй рычаг»: what else gives the strong Company its edge (docs/rules-2/perekos-pravki.md).
  /** Р1 «Плата за второй ход»: the Powder of the second team at the start (RULES 2.6; 4 by the rules). */
  secondStart?: number;
  /** Р4 «Без исключения первого хода»: the Powder the first team puts in the Hold in the very first turn (5.2; 2 by the rules). */
  firstIncome?: number;
  /** Р2 «Сердце дороже»: the Powder of the extra Volley by «Сердце Дейви Джонса» (14.6; 1, as any Volley, by the rules). */
  heartCost?: number;
  /** Р2а «Сердце без Заряда»: no Charge card (nor a paid Charge) on the extra Volley by «Сердце Дейви Джонса». */
  heartNoCharge?: boolean;
  /** Р2б «Сердце рвётся»: the Crew the Dutchman loses for «Сердце Дейви Джонса» (14.6; 1 by the rules). */
  heartCrew?: number;
  /** Р3 «Казна дороже»: the Powder of «Казна Компании» (14.5; 2 by the rules). */
  treasuryCost?: number;
  /** Р5 «Продают бедные»: a card may be sold (8.1) only while the Hold has fewer than this Powder. */
  sellBelow?: number;
  /** Р7 «Легенды позже»: a Legend-Order (15) may be played only from this round on. */
  legendFrom?: number;
  /** Р9 «Души — только Команда»: Souls restore only the Crew of the Dutchman, not the Hull (14.7). */
  soulsCrewOnly?: boolean;
  /** Р8 «Легенды дороже»: extra cost of a ship's Legend, by ship code (Powder or, for a Legend paid in Souls, Souls). */
  legendExtra?: Partial<Record<string, number>>;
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
  return !(p?.surfaceFlat || p?.surfaceReact === true);
}

/** What the first Volley after surfacing gets now, in words: «первый Залп +1 и без Реакций». */
export function surfaceText(s: GameState, bonus: number): string {
  const n = surfaceBonus(s, bonus);
  const quiet = surfaceNoReact(s);
  if (!n && !quiet) return 'первый Залп — обычный';
  return `первый Залп${n ? ` +${n}` : ''}${n && quiet ? ' и' : ''}${quiet ? ' без Реакций' : ''}`;
}

/** Powder of the second team at the start (2.6), unless Р1. */
export function secondStart(redesign: { perekos?: PerekosRules } | undefined, rulesValue: number): number {
  return redesign?.perekos?.secondStart ?? rulesValue;
}

/** Powder of the extra Volley by «Сердце Дейви Джонса» (14.6): the Volley's own cost unless Р2. */
export function heartCost(s: GameState, volleyCost: number): number {
  return perekos(s)?.heartCost ?? volleyCost;
}

/** Powder of «Казна Компании» (14.5), unless Р3. */
export function treasuryCost(s: GameState, rulesValue: number): number {
  return perekos(s)?.treasuryCost ?? rulesValue;
}

/** Powder of the Hold in the very first turn of the game (5.2), unless Р4. */
export function firstIncome(s: GameState, rulesValue: number): number {
  return perekos(s)?.firstIncome ?? rulesValue;
}

/** No Charge on the extra Volley by «Сердце Дейви Джонса» (Р2а). */
export function heartNoCharge(s: GameState): boolean {
  return !!perekos(s)?.heartNoCharge;
}

/** Crew the Dutchman loses for «Сердце Дейви Джонса» (14.6), unless Р2б. */
export function heartCrew(s: GameState, rulesValue: number): number {
  return perekos(s)?.heartCrew ?? rulesValue;
}

/** Why the seat's team cannot sell now under Р5, or null. */
export function sellRefusal(s: GameState, side: 'ПИРАТЫ' | 'КОМПАНИЯ'): string | null {
  const n = perekos(s)?.sellBelow;
  return n !== undefined && s.teams[side].powder >= n ? `Продать карту можно, только если в Трюме меньше ${n} Пороха` : null;
}

/** Why a Legend-Order may not be played now under Р7, or null. */
export function legendTooEarly(s: GameState): string | null {
  const from = perekos(s)?.legendFrom;
  return from && s.round < from ? `Легенду-Приказ можно разыграть не раньше ${from}-го раунда` : null;
}

/** Extra cost of the ship's Legend under Р8: Souls for a Legend paid in Souls, else Powder. */
export function legendExtra(s: GameState, ship: string): number {
  return perekos(s)?.legendExtra?.[ship] ?? 0;
}

/** Souls restore only the Crew (Р9). */
export function soulsCrewOnly(s: GameState): boolean {
  return !!perekos(s)?.soulsCrewOnly;
}
