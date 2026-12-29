// Game state, actions and events. The state is plain JSON: cards are stored by their codes ("Ж-07", "С-03").
import { deckCards, legendCards, seaCards } from './data';
import type { Rng } from './rng';
import type { FieldRules } from './field';
import type { TeamRules, TeamTurn } from './team';
import type { PerekosRules } from './perekos';
import type { BalansRules, LegendSignal } from './balans';
import type { MehState } from './mehaniki';
import type { HoleRules } from './holes';
import type { SurvivalRules } from './survival';
import type { CardInstance, Fx, GameData, SeaCardInstance, Ship, Side, Track } from './types';

/** "first" — «Первая партия», "quick" — «Быстрый бой» (RULES.md 20). */
export type Variant = 'standard' | 'first' | 'quick';

/**
 * Rules of the redesign proposal (docs/ideas/redesign.md): bot games only, not the site. Each rule is off when absent;
 * the main game has no `redesign` at all.
 */
export interface Redesign {
  /** The proba «pole» (27.12): on the sea map — «Борт и нос» and the map's own mechanic (seaPlay.ts, withPole); an object — only its parts. */
  pole?: boolean | { bow?: boolean; galleon?: boolean; maelpool?: boolean };
  /** What the bots do not do under these rules (BotOff of ai/bot.ts), added to their own `off`. */
  botOff?: string[];
  /** No «Перестроение» at all (the base game, «Прикрыть союзника»). */
  noRegroup?: boolean;
  /**
   * «Прикрыть союзника» instead of «Перестроение»: once in each enemy turn, when a Volley at the ally is declared, the
   * other ship of the team takes it, `reduce` less, for `cost` Powder (free for the Pirates with the Pearl afloat if
   * `pearlFree` — «Быстрее ветра»).
   */
  cover?: { cost: number; reduce: number; pearlFree: boolean };
  /**
   * «Карта союзнику» instead of «Передать карту»: a ship may play its card for the ally (an Order or a Repair on the ally's
   * board, a Charge to the ally's Volley) against its own Crew limit.
   */
  allyCards?: boolean;
  /**
   * «Командная Легенда» instead of four: each team keeps the Legend of one ship (by side), played by both ships together —
   * both afloat, each spends one card play of its Crew.
   */
  teamLegend?: Partial<Record<Side, string>>;
  // ---- «Правила 2.0» (docs/rules-2/, scripts/sim-rules2.ts): bot games only.
  /** «Меч Тритона» 2.0: for 1 Powder the team's Volleys have no diagonal penalty this turn (no change of places). */
  sword2?: boolean;
  /**
   * «Флаг эскадры»: one team move a round. The flag is raised when the team's turn starts and spent on one of: «Прикрыть
   * союзника» in the enemy turn (no Powder), a card played for the ally, or the signal — the joint volley +`jointExtra`.
   */
  flag?: { jointExtra: number; pearlTwice?: boolean };
  /** «Плечом к плечу»: the cover costs a Reaction of the covering ship (against its Sails), no Powder, not once a turn. */
  coverBySails?: boolean;
  /** «Наводка»: instead of its Volley a ship marks a target; the ally's Volleys at it — no diagonal penalty, no Reactions. */
  spot?: boolean;
  /** The Pearl covers with this reduce instead of `cover.reduce` («Быстрее ветра» 2.0). */
  pearlCover?: number;
  /**
   * «Слава эскадры»: a team track 0…max; +1 for a joint volley, a cover, a card for the ally. At `need` or more the team
   * plays its team Legend (each ship afloat spends a card play); at `max` it is stronger. The track goes back to 0.
   */
  glory?: { need: number; max: number; ult: Partial<Record<Side, TeamUlt>>; blackFlagStrong?: number; blackFlagNoReact?: boolean };
  /** «Армада Компании» 2.0: its Hull damage is the number of the round, at most this (2 as printed now). */
  armadaRound?: number;
  // ---- Runs of December 2026 (docs/rules-2/runs-2026-12.md): bot games only.
  /** A: «Перестроение — только до первого Залпа команды в этот ход». */
  regroupBeforeVolley?: boolean;
  /** B1 «Бой до первого потопления»: the team that sinks the first ship wins. */
  firstSink?: boolean;
  /** B1: a ship loses at most this much Hull in one enemy turn. */
  hullCap?: number;
  /** B2 «Финальный раунд»: after the first sinking the game ends with the next round; fewer losses wins, then Hull %. */
  finalRound?: boolean;
  /** B3 «Пробоина»: at Hull 0 a ship drifts and sinks at the start of its team's turn unless the ally pumps the water. */
  breach?: boolean;
  /** B4 «Двойной экипаж»: the captain on the ally's board plays one more card and one more Reaction. */
  doubleCrew?: boolean;
  /**
   * C «Подставить борт»: no Regroup in the own turn; after a Volley at your ship is declared the team swaps places and the
   * ship now in the target's place takes it, for `cost` Powder (0 for the Pirates with the Pearl afloat if `pearlFree`)
   * and a Reaction of that ship; a lone ship moves to the empty place for `lone` Powder, the Volley deals 1 less.
   */
  sideCover?: {
    cost: number;
    pearlFree: boolean;
    lone: number;
    /** How much weaker the Volley at a lone ship gets (1 by default). */
    loneCut?: number;
    /** The flow «Баланс»: only this side has it (and has no Regroup in its own turn); the other side regroups as printed. */
    side?: Side;
    /** The flow «Баланс»: it takes no Reaction of the ship's Sails; «без Реакций» still forbids it. */
    free?: boolean;
    /** Only while the team has two ships (`pair`), only for its last one (`alone`); both or neither — always. */
    pair?: boolean;
    alone?: boolean;
  };
  /** C «Перебросить матросов» instead of «Передать карту»; extra card plays do not stack above the starting Crew + 1. */
  crewMove?: boolean;
  /** C «Наводка» 2: the ship opposite the target does not fire; one ally Volley at it — no diagonal penalty, +1. */
  spot2?: boolean;
  /** C «Держать залп»: a ship with Sails 2+ keeps 1 Powder and fires back in the enemy turn as a Reaction. */
  holdFire?: boolean;
  /** C «Меч режет пары»: after the team's first Volley, swap the enemies for 1 Powder; one Reaction less next enemy turn. */
  swordPairs?: boolean;
  /** D «Стойки» of the team after the draw: attack, defence, manoeuvre. */
  stances?: boolean;
  // ---- Runs 2 of December 2026 (docs/rules-2/runs-2026-12-2.md): bot games only.
  /**
   * 1 «Командная Легенда» (the author's decision of 09.12): +1 charge at the start of each turn of the team and +1 for
   * every 3 Hull a ship of the team loses; at `weak` charges the weak version, at `full` the full one (no more charges
   * than `full`). One ship of the team plays it (a card play of that ship), the charges go back to 0. The Pirates: this
   * turn the ship's Volleys +boost and no Reactions to them; the Company: until its next turn Volleys at the ship −shield.
   * The pairs are [weak, full].
   */
  legend2?: { weak: number; full: number; boost: [number, number]; shield: [number, number] };
  /**
   * 2 the manoeuvre «перестроиться между Залпами» (the Regroup after the team's first Volley, once a turn as any Regroup):
   * 'free' — free for both; 'asNow' — 1 Powder, the Pirates free with the Pearl afloat; 'always' — 1 Powder for both.
   */
  maneuver?: 'free' | 'asNow' | 'always' | 'anytime';
  /** 3a «Меч Тритона» in the enemy turn: for 1 Powder the enemy may not change places until the end of its turn. */
  swordBlock?: boolean;
  /** 3b after an enemy Regroup «Месть» fires one shot at once: its Guns at the enemy on the diagonal, no penalty, 1 Powder. */
  revengeShot?: boolean;
  // ---- Runs 3, the window «Прогоны правил 3», item A (docs/rules-2/legend-ideas.md): bot games only.
  /**
   * New effects of the team Legend: the charges and their thresholds stay those of `legend2` (which must be set); the
   * effect is `p` for the Pirates and `c` for the Company. `n` overrides the numbers of L3_NUMBERS (src/engine/legend3.ts).
   */
  legend3?: { p: L3Pirates; c: L3Company; n?: Record<string, number> };
  // ---- The window «Живучесть» (docs/rules-2/survival.md, src/engine/survival.ts): bot games only.
  survival?: SurvivalRules;
  // ---- The window «Поле боя» (docs/rules-2/battlefield.md, src/engine/field.ts): bot games only.
  field?: FieldRules;
  team?: TeamRules; // mehaniki — new team mechanics (docs/rules-2/team-ideas.md), bot games only
  perekos?: PerekosRules; // mehaniki, wave 3 — edits of «Погружение» 14.8 (docs/rules-2/perekos-pravki.md), bot games only
  holes?: HoleRules; // boty
  balans?: BalansRules; // the flow «Баланс», 27.12 (docs/rules-2/balans-27-12.md)
  // ---- Proba «Командные Легенды» (src/engine/legendy.ts, ?proby=legendy): playable on the site.
  /** Each team has one Legend of three instead of the Legends of its ships; `n` overrides LEGENDY_N (runs). */
  legendy?: { n?: Partial<Record<string, number>> };
  // ---- Proby of «Новые механики» (src/engine/mehaniki.ts): «Грабёж», «Приказ на завтра», «Безбилетник», «Починка всей командой».
  loot?: boolean;
  morrow?: boolean;
  stowaway?: boolean;
  mend?: boolean;
}
/** The team Legends of the proba: the Pirates' three, the Company's three. */
export type LegendyKind = 'boarding' | 'flag' | 'boat' | 'depth' | 'order' | 'deal';
/** The powers of a team Legend: three each, every one with its own price; the kind itself is the main one. */
export type LegendyPower = LegendyKind | 'hooks' | 'raid' | 'lights' | 'white' | 'spy' | 'fireboat' | 'vanish' | 'raise' | 'disarm' | 'sweep' | 'toll' | 'threat';
/** What a seat does by the mechanics of the proby (src/engine/mehaniki.ts); the event has some more. */
export type MehanikaDo = 'morrow' | 'mend' | 'board' | 'home' | 'swap' | 'wet' | 'catch';
export type MehanikaWhat = MehanikaDo | 'loot' | 'ready' | 'broken';
/** What happened with a team Legend (the event `legendy`). */
export type LegendyWhat =
  | 'played' | 'won' | 'lost' | 'draw' | 'opened' | 'unused' | 'caught' | 'endured' | 'struck' | 'broken' | 'taken' | 'refused' | 'paid' | 'inspected' | 'thrown' | 'raised';
export interface LegState {
  pick: Record<Side, LegendyKind>;
  /** How long the scale is (the price of the dearest power); the scales. */
  need: Record<Side, number>;
  scale: Record<Side, number>;
  /** Hull lost by each ship that has not given a division yet. */
  lost: Record<string, number>;
  played: Record<Side, number>;
  /** «На абордаж»: who boards whom while the fists are filled; cards each seat draws less next time. */
  board?: { from: string; to: string; raid?: boolean };
  /** «Крючья»: until the Pirates' next turn the Volleys of `to` go at `from` only. «Белый флаг»: no Volleys at this ship. */
  hooks?: { from: string; to: string };
  white?: string;
  less?: Record<string, number>;
  /** «Ложный флаг»: the ship it lies under — secret (viewFor). */
  flag?: string;
  flagDead?: boolean;
  /** «Шлюпка»: the captain and the ship; the ship that chases it; the hand it takes from. */
  boat?: { from: string; to: string; fire?: boolean };
  caught?: string;
  robbed?: string;
  /** How many cards are taken from `robbed`. */
  take?: number;
  /** «Удар из глубины»: the ship under water. */
  depth?: string;
  /** «Сигнал»: the place and the Hull the Endeavour has lost since. */
  order?: { by: string; pos: Pos; lost: number; power?: 'disarm' | 'sweep' };
  deal?: { by: string; to: string; power?: 'toll' | 'threat' };
}
/** Runs 3, item A: the Pirates' team Legends of the variants (docs/rules-2/legend-ideas.md). */
export type L3Pirates = 'barrel' | 'wager' | 'hook' | 'fireship' | 'byShip' | 'ambush' | 'relay' | 'boarding' | 'ransom';
/** Runs 3, item A: the Company's team Legends of the variants. */
export type L3Company = 'reserve' | 'ranks' | 'line' | 'frigate' | 'byShip' | 'crossfire' | 'flagship' | 'flagfire' | 'deal' | 'depth' | 'smoke';
/** Runs 3, item A: what the team Legends of the variants leave on the table beyond the turn. */
export interface L3State {
  /** «Резерв флота»: cards under the Legend, −1 each to a Volley at the Company, until its next turn. */
  reserve?: number;
  /** «Сомкнуть строй»: the Company splits the Hull damage of Volleys between its ships until its next turn. */
  ranks?: { full: boolean };
  /** «Линия баталии»: the Pirates do not change places; diagonal −2 (full: no diagonal Volleys) until the Company's turn. */
  line?: { full: boolean };
  /** «Фрегат Компании»: a third ship next to `ship` takes the Volleys at it until its Hull is gone. */
  frigate?: { ship: string; hull: number };
  /** «Засада» / «Встречный огонь»: armed until the team's next turn. */
  trap?: { side: Side; full: boolean; flag?: string; uses?: number };
  /** «Абордажный крюк»: the hooked enemy hits back +1 at the hooking ship until the Pirates' next turn. */
  hookBack?: { from: string; to: string };
  /** «Флагман принимает огонь»: until the Company's next turn the Pirates' Volleys may target only this ship, −n. */
  flag?: { ship: string; n: number };
  /** Tuning: the barrel's Volley allows Reactions (the boost alone). */
  barrelReact?: string;
  /** «Удар из глубины»: the ship under water may surface once in the Pirates' turn and fire at the shooter (+n). */
  depth?: { ship: string; n: number; round: number; used?: boolean };
  /** «Дымовая завеса»: the Pirates' Volleys at the Company go to a hidden place (weak: the first one only). */
  smoke?: { full: boolean; used?: boolean };
  /** «Абордажный крюк» 2: the hooking ship plays no Reactions until the Pirates' next turn. */
  hookRisk?: string;
  /** «На абордаж» with boardDrawCost: cards each seat put in a fist — it draws that many fewer at its next Draw. */
  drawLess?: Record<string, number>;
  /** «Всё или ничего» 2: the side gets no charge at the start of its next turn (the lost wager). */
  skipCharge?: Side;
  /** «Флагман принимает огонь» 2: the round of the last flagship (not two Company turns in a row). */
  flagRound?: number;
  /** Window «Легенда 4»: how many times each side played its team Legend (scripts/legend-impact.ts). */
  played?: Record<string, number>;
}
/** Runs 3, item A: the team Legends of the variants that last this turn only. */
export interface L3Turn {
  /** «Всё или ничего»: the named enemy and the version. */
  wager?: { target: string; full: boolean; used?: boolean; stake?: number };
  /** «Выкуп по Кодексу»: the named Company ship paid (no Pirate Volleys at it) or chose the fight (no Reactions). */
  ransom?: { target: string; paid: boolean; full: boolean };
  /** «Абордажный крюк»: the hooked enemy, the hooking ship (empty: any) and the bonus of the other Volleys at it. */
  hook?: { target: string; ship: string; n: number; first?: boolean; used?: boolean; plusUsed?: boolean };
  /** «Флагман ведёт»: the next Volley of `ship` gets +n, no diagonal penalty (and no Reactions in full). */
  relay?: { ship: string; n: number; noReact: boolean; used?: boolean };
  /** «Греческий огонь»: every Volley of the team sets 1 Fire. */
  fireAll?: boolean;
  /** «Лихой манёвр» in full: the joint volley +n more. */
  jointPlus?: number;
}
/** D «Стойки». */
export type Stance = 'attack' | 'defence' | 'manoeuvre';
/** State of the December 2026 run rules (bot games only). */
export interface R2State {
  /** Round of the first ship sunk (B2). */
  sinkRound?: number;
  /** The ship that used «Меч режет пары»: one Reaction less in the next enemy turn. */
  swordTired?: string | null;
  /** Window «Поле боя», «Дистанция»: counter-fires at the team that came «Борт к борту». */
  bfCounter?: number;
  bfCut?: number;
  stance?: Partial<Record<Side, Stance>>;
  /** Ships keeping «Держать залп». */
  holding?: string[];
  /** Ships that were pumped once (B3). */
  pumped?: string[];
  /** Runs 2, «Командная Легенда»: charges of the teams; Hull lost by each ship since its last charge; the Company's shield. */
  charges?: Partial<Record<Side, number>>;
  hullAcc?: Record<string, number>;
  shield?: { side: Side; ship: string; n: number } | null;
  /** Runs 3, item A: the variants of the team Legend. */
  l3?: L3State;
}
/** Team Legends of «Слава эскадры»: «Чёрный флаг» (Volleys +1; at max also no Reactions), «Сомкнуть строй» (shield). */
export type TeamUlt = 'blackFlag' | 'closeRanks';
export type Winner = Side | 'НИЧЬЯ';
/** Left or right place of a team's row (RULES.md 2.1). */
/** Window «Поле боя», «Поле в три колонки»: the column 0–2 of the field (bot games only). */
/** A place: 0/1 in the main game, a column 0–2 on the field Д, a cell index on the sea map (window «Поле и мир»). */
export type Pos = number;

/** Lowest value of each track (RULES.md 3.2–3.5). */
export const TRACK_MIN: Record<Track, number> = { hull: 0, sails: 0, guns: 0, crew: 1 };
/** Names of the tracks in the engine's messages and the interface. */
export const TRACK_NAME: Record<Track, string> = { hull: 'Корпус', sails: 'Паруса', guns: 'Пушки', crew: 'Команда' };

/** Ship abilities the engine looks up by name. */
export const ABILITY = {
  madPlan: 'Безумный план',
  fasterThanWind: 'Быстрее ветра',
  sword: 'Меч Тритона',
  treasury: 'Казна Компании',
  heart: 'Сердце Дейви Джонса',
  eternalService: 'Вечная служба',
  dive: 'Погружение',
} as const;

/**
 * A ship and its seat: the player's hand, deck and discard belong to the seat
 * and stay with the captain after the ship sinks (RULES.md 1.4, 17.2).
 */
export interface ShipState {
  code: string;
  side: Side;
  pos: Pos;
  /** Window «Поле боя», «Сцепка» (bot games only): the enemy ship this one is grappled with; no hook back after a cut. */
  hook?: string;
  hookBan?: boolean;
  tracks: Record<Track, number>;
  souls: number;
  fires: number;
  sunk: boolean;
  submerged: boolean;
  /** The Legend still lies next to the board. */
  legend: boolean;
  /** Top of the deck is index 0. */
  deck: string[];
  hand: string[];
  discard: string[];
  /** Plans of the Black Pearl (RULES.md 14.1). */
  plans: string[];
  /** Round of the last dive (RULES.md 14.8: not two own turns in a row). */
  lastDive: number | null;
  /** Surfaced this turn: the first Volley gets +1 and no Reactions (14.8). */
  surfaced: boolean;
  /** Under «Блокада» until the end of its next turn: no Repair, no change of places (RULES.md 18.10, Q20, Q21). */
  blockaded: boolean;
  /** «Право на переговоры»: no Volleys in its next turn (18.15). */
  parley: boolean;
  /** «Кукла вуду»: the ship that played it; in its next turn the ship loses 1 Crew for each card played (Q44). */
  voodoo: string | null;
  /** B3 «Пробоина» (bot games only): Hull 0, the ship drifts. */
  adrift?: boolean;
  /** «Живучесть», «Последний бой» (bot games only): Hull 0, the ship fights until the end of its team's turn. */
  burning?: boolean;
}

export interface TeamState {
  powder: number;
  /** «Правила 2.0»: the «Флаг эскадры» is raised; «Слава эскадры»; «Сомкнуть строй» until the team's next turn. */
  flag?: boolean;
  glory?: number;
  shield?: number;
}

/** Counters of the current turn; reset when a turn starts. Keys are ship codes. */
export interface TurnState {
  /** Card limit fixed at the start of the turn (RULES.md 7.3). */
  limit: Record<string, number>;
  played: Record<string, number>;
  volleys: Record<string, number>;
  /** Captains of sunk ships that already played their card for the ally (RULES.md 17.3). */
  captainPlayed: string[];
  sold: string[];
  passed: string[];
  regrouped: boolean;
  /** Ship that actually took the team's first volley this turn and who fired it (RULES.md 10.7). */
  firstTarget: string | null;
  firstShooter: string | null;
  jointUsed: boolean;
  /** Window «Механики»: the team mechanics of this turn (src/engine/team.ts). */
  tm?: TeamTurn;
  /** Ships that took damage this turn. */
  damaged: string[];
  /** Reactions played by each defending ship against the Sails limit (RULES.md 7.2). */
  reactions: Record<string, number>;
  /** Captains of sunk ships that already played their Reaction for the ally (17.3). */
  captainReacted: string[];
  /** Ships that may not play Reactions this turn («Ужас Карибского моря»). */
  noReact: string[];
  /** The defending team may not play Reactions this turn («Подкуп»). */
  noReactTeam: boolean;
  /** «Водоворот»: every Volley this turn deals less (one term per card played). */
  reduceAll: Term[];
  swordUsed: boolean;
  treasuryUsed: boolean;
  /** «Сердце Дейви Джонса» was ordered this turn. */
  heartUsed: boolean;
  /** Ships that dived instead of their Volley this turn. */
  dived: string[];
  /** Ships that gave any Volley this turn, extra ones from cards too: they do not dive (14.8). Absent in old saves. */
  fired?: string[];
  /** «Поднять флаги!»: extra damage of the team's Volleys this turn. */
  volleyBonus: number;
  /** «Строй линии»: the team's Volleys have no diagonal penalty this turn. */
  noDiag: boolean;
  /** «Чёрная метка»: extra damage of each Volley at the ship this turn. */
  marks: Record<string, number>;
  /** Redesign «Прикрыть союзника»: the defending team covered an ally this turn. */
  covered?: boolean;
  /** «Правила 2.0»: the signal of «Флаг эскадры» was given; «Наводка»: the marked target and the ship that marked it. */
  signal?: boolean;
  spot?: string | null;
  spotter?: string | null;
  /** Runs of December 2026: «Наводка» 2 used, «Подставить борт» used, «Перебросить матросов» done, Hull lost by ship (B1). */
  spotUsed?: boolean;
  sideCovered?: boolean;
  crewMoved?: boolean;
  hullLost?: Record<string, number>;
  /** D «Манёвр»: the free change of places used. */
  maneuverUsed?: boolean;
  /** B3: allies that spent a card play of this turn on pumping out water. */
  pumpPlayed?: string[];
  /** Runs 2: the Pirates' «Командная Легенда» of this turn; «Меч Тритона» forbade the change of places this turn. */
  boost?: { ship: string; n: number };
  swapBlocked?: boolean;
  /** Runs 3, item A: the variants of the team Legend, this turn. */
  l3?: L3Turn;
  /** «Живучесть»: the crossfire used, the enemy ships that gave «Добыча» this turn. */
  surv?: { crossUsed?: boolean; prized?: string[] };
  /** «Поле боя»: the team's moves made this turn, the Pearl's own step made. */
  bfMoves?: number;
  bfPearl?: boolean;
  /** Proby of «Новые механики»: «Грабёж», «Приказ на завтра» used this turn. */
  looted?: boolean;
  morrow?: boolean;
  boarded?: boolean;
  /** Window «Поле и мир»: the ships that moved on the sea map this turn. */
  seaMoved?: string[];
  /** «Борт и нос» (the proba «pole»): ships that turned on the spot this turn instead of sailing. */
  seaTurned?: string[];
  /** «Сцепка»: ships grappled this turn. */
  bfHooked?: string[];
}

/** One addend of a Volley's damage, e.g. { what: 'Пушки', n: 3, src: { kind: 'guns' } }. */
export interface Term {
  what: string;
  n: number;
  /** Where the addend comes from (for the animations); missing in terms saved before it was added. */
  src?: TermSrc;
}

/** The source of a Volley's addend: `card` — card code, `ally` — the ship that fired first at the target. */
export type TermSrc =
  | { kind: 'guns' }
  | { kind: 'diag' }
  /** Window «Поле боя» (bot games only): a term of the battlefield variant — distance, wind, rank, grapple. */
  | { kind: 'field' }
  | { kind: 'charge'; card: string | null }
  | { kind: 'sea'; card: string }
  | { kind: 'reaction'; card: string }
  | { kind: 'joint'; ally: string }
  | { kind: 'surface' }
  | { kind: 'flags' }
  | { kind: 'mark' }
  | { kind: 'paid' }
  | { kind: 'clear' }
  | { kind: 'extra'; card: string };

/** A Volley being resolved (RULES.md 10.1). */
export interface VolleyState {
  shooter: string;
  /** Ship the Volley hits now (after «Прикрыть бортом» — the covering ship). */
  target: string;
  /** «Залп с обоих бортов»: targets still to hit. */
  rest: string[];
  both: boolean;
  charge: string | null;
  chargeFrom: string | null;
  /** The Charge's fx with the «План:» bonus applied; {} when there is no Charge. */
  fx: Fx;
  fromPlan: boolean;
  paid: number;
  chargeCancelled: boolean;
  /** Fixed when the Volley is declared and not recalculated later (RULES.md 18.1, Q40). */
  guns: number;
  diagonal: boolean;
  /** «Мальстрём»: no diagonal penalty. */
/** «Борт и нос» (the proba «pole»): how much stronger the Volley is along the deck. */
  rake?: number;
  /** «Борт и нос»: over the bow or the stern the Volley has so many Guns at most. */
  chase?: number;
  seaNoDiag: boolean;
  joint: boolean;
  storm: number;
  clear: number;
  surfaced: number;
  reduceAll: Term[];
  ifFire: boolean;
  ifDamaged: boolean;
  /** «Калёные ядра» of the proba «Баланс» (Fx.burst): the Fires on the ship the Volley hits now. */
  fires?: number;
  /** A Reaction («Прикрыть бортом») already gave the Volley to the ally: no «Подставить борт» after it. */
  redirected?: boolean;
  /** Changes made by Reactions. */
  adjust: Term[];
  track: Track;
  noReact: boolean;
  /** No Reactions, but the defenders may still change places (PerekosRules.surfaceReact 'swap'). */
  swapOnly?: boolean;
  cancelled: boolean;
  crewCancelled: boolean;
  heart: boolean;
  /** «Поднять флаги!» and «Чёрная метка», fixed when the Volley is declared (18.1). */
  bonus: number;
  mark: number;
  /** «Строй линии»: no diagonal penalty. */
  lineNoDiag: boolean;
  /** Window «Механики»: «Сигнал цели» — the first declared Volley of the team; «Залп эскадры» — the ally's part. */
  signalFirst?: boolean;
  squad?: number;
  /** Proba «Грабёж»: what the Pirates take for 2 less damage. */
  loot?: 'card' | 'powder';
  /** «Залп эскадры» without the diagonal (TeamRules.squadFlat). */
  squadFlat?: boolean;
  /** The bonus of an extra Volley given by a card («Всплытие»). */
  extra: Term | null;
}

/** Choices a player makes when playing an Order or a Repair. */
export interface CardParams {
  /** An enemy ship, or an enemy seat for cards that take from a player («Обезьянка Джек», «Шпион Мерсер», «Игра в кости лжеца»). */
  target?: string;
  /** Own ship or the ally's: «Живые снасти», «Фонтан молодости», «Подкрепление флота». */
  ship?: string;
  /** How to split «N клеток на любых шкалах». Without it the cells go to the tracks in the order Пушки, Корпус, Команда, Паруса. */
  repair?: Partial<Record<Track, number>>;
  /** «Сердце бьётся»: Souls to spend. */
  souls?: number;
  /** «Строй линии»: make the free Regroup (Q46). */
  regroup?: boolean;
  /** Redesign «Карта союзнику»: the card is played for the ally's ship. */
  forAlly?: boolean;
}

/** An Order, a Repair or a Legend being resolved (RULES.md 9.7, 12.2). */
export interface CardResolution {
  card: string;
  seat: string;
  /** The ship the card is played for. */
  ship: string;
  /** Ships (seats) the card chose or affects, for Reactions against it. */
  targets: string[];
  /** The ship or seat the card chose; for «Только по кораблю напротив» — the ship opposite. */
  target: string | null;
  /** The card deals damage to the Crew. */
  crew: boolean;
  cancelled: boolean;
  crewCancelled: boolean;
  /** The card goes from the table: a Legend leaves the game (15.1). */
  legend: boolean;
  fromPlan: boolean;
  params: CardParams;
  /** «Ловкость рук»: after the card is played it goes to this seat's hand (18.4). */
  stolenBy: string | null;
  /** «Кукла вуду» sank the ship when the card was played: no effect, the card goes to the discard (18.19, Q47). */
  lost: boolean;
}

/**
 * What a player chooses after a card has shown something: «Компас Джека» (a card to the hand, a card to a Plan),
 * «Безумный план» (a card to a Plan), «Анжелика» (a card to the ally), «Шпион Мерсер» (an enemy Reaction),
 * «Тиа Дальма» (the order of the sea cards), «Колокол» (each enemy discards), «Игра в кости лжеца» (both pick a card).
 */
export type ChoiceWhat = 'compass' | 'toPlan' | 'pass' | 'spy' | 'tia' | 'bell' | 'dice' | 'stowTake' | LegChoiceWhat;
/** Proba «Командные Легенды»: the fists of «На абордаж» (secret), «ловить / терпеть», the two cards, «взять / отказаться». */
export type LegChoiceWhat = 'fist' | 'boat' | 'boatTake' | 'deal' | 'raise';

export type ReactionWindow = 'before' | 'after';

/** A decision the engine waits for. Only answering actions are allowed meanwhile. */
export type Pending =
  | { kind: 'reactions'; window: ReactionWindow; subject: 'volley' | 'card'; side: Side; waiting: string[] }
  | { kind: 'jack'; ship: string }
  | { kind: 'tortuga'; waiting: Side[] }
  | {
      kind: 'choice';
      what: ChoiceWhat;
      /** The seat that played the card. */
      seat: string;
      /** Seats that still have to choose. */
      waiting: string[];
      /** Cards to choose from when they are not in the chooser's hand (top of a deck, the enemy's Reactions). */
      options: string[];
      /** «Игра в кости лжеца», «На абордаж»: the cards picked so far (joined by «,»), secret until all have picked. */
      picks: Record<string, string>;
      /** Proba «Безбилетник»: the card the captain leaves instead (his own secret, viewFor). */
      give?: string;
    };

export type SwapReason = 'regroup' | 'sword' | 'jack' | 'current' | 'maelstrom' | 'lights';
export type SeaMoveReason = 'move' | 'sword' | 'jack' | 'current' | 'whirl';

/**
 * A piece of work left to do. A step deals damage at most once, as its last action, so «Джек ускользает» can pause
 * after it. `same` marks a step of the same effect as the step before: the end of the game is checked after the
 * whole effect, so the last ships of both teams sunk by one effect make a draw (RULES.md 19.2).
 */
export type Step = StepKind & { same?: boolean };

type StepKind =
  | { k: 'startRound' }
  | { k: 'startTurn'; side: Side }
  | { k: 'fire'; ship: string }
  | { k: 'surface'; side: Side }
  /** «Сигнал» (balans.ts): the announced Legends act. */
  | { k: 'signal'; side: Side }
  | { k: 'turnReady'; side: Side }
  /** B3 «Пробоина»: ships adrift sink unless the ally pumps the water out. */
  | { k: 'breach'; side: Side }
  | { k: 'damage'; ship: string; track: Track; n: number; src: string | null }
  | { k: 'addFire'; ship: string; n: number }
  | { k: 'sink'; ship: string }
  | { k: 'swap'; side: Side; reason: SwapReason }
  | { k: 'tortuga' }
  /** Only reports a «весь раунд» sea effect as it acts («Девятый вал» before its damage). */
  | { k: 'seaEffect'; key: string }
  | { k: 'window'; window: ReactionWindow; subject: 'volley' | 'card' }
  | { k: 'volleyPaid' }
  | { k: 'volleyHit' }
  | { k: 'volleyFire' }
  | { k: 'volleyEnd' }
  | { k: 'cardEffect' }
  | { k: 'cardOp'; i: number }
  | { k: 'cardPaid' }
  | { k: 'cardEnd' }
  /** Proba «Командные Легенды»: «Сигнал» hits, the boat is answered. */
  | { k: 'legendy'; at: 'order' | 'boat' }
  /** Proba «Приказ на завтра»: the laid Order after the draw. */
  | { k: 'mehReady'; side: Side };

export interface SeaState {
  deck: string[];
  discard: string[];
  current: string | null;
  /** «Тиа Дальма»: the top `n` cards of the sea deck are known to the seat that looked (docs/TZ.md, «Кто что видит»). */
  peek?: { seat: string; n: number };
}

export interface GameState {
  seed: number;
  /** Generator state, see rng.ts. */
  rng: number;
  variant: Variant;
  round: number;
  active: Side;
  ships: Record<string, ShipState>;
  teams: Record<Side, TeamState>;
  /** null when the variant plays without the sea deck. */
  sea: SeaState | null;
  /** Rules of the redesign proposal; absent in the main game. */
  redesign?: Redesign;
  /** The «Пробы» of the game (src/engine/proby.ts), open to everybody; absent in the main game. */
  proby?: string[];
  /** Legends announced by «Сигнал» (src/engine/balans.ts), waiting for the start of their team's turn. */
  signals?: LegendSignal[];
  /** Window «Поле боя», «Дистанция»: the marker of the battle (0 «Далеко» … 2 «Борт к борту»). */
  bfRange?: 0 | 1 | 2;
  /** Window «Поле и мир» (bot games, `?seaMap`): who holds each fort (by cell), the loot tokens left, the round a reef last hurt a ship. */
  seaCells?: {
    fort: Record<number, Side>;
    loot: number[];
    reefHit?: Record<string, number>;
    /** «Борт и нос» (the proba «pole»): how each ship lies — along the chart ('h') or across it ('v'). */
    axis?: Record<string, 'h' | 'v'>;
    /** «Галеон»: the team whose flag it carries. */
    prize?: Side;
    /** «Водоворот» of the proba: the round it last took Sails of a ship. */
    poolHit?: Record<string, number>;
  };
  r2?: R2State;
  /** Proba «Командные Легенды» (src/engine/legendy.ts). */
  leg?: LegState;
  /** Proby of «Новые механики» (src/engine/mehaniki.ts). */
  mk?: MehState;
  /** «Живучесть» (bot games only): who was taken in tow (a side or a ship code, by the rule). */
  surv?: { towed?: string[] };
  turn: TurnState;
  winner: Winner | null;
  /** Work left to do, see queue.ts. */
  queue: Step[];
  pending: Pending | null;
  volley: VolleyState | null;
  card: CardResolution | null;
  /**
   * Network games: a Reaction window opens even when the defenders have no Reaction to play, so a pause does not
   * give their hands away (`waiting` is empty; the server closes it with `closeWindow`).
   */
  pauseEmptyWindows?: boolean;
  /** The team that moves first, when it is not the Pirates (the balance lab, GameOptions.first). */
  first?: Side;
}

/** The team that moves first in each round. */
export const firstSide = (s: GameState): Side => s.first ?? 'ПИРАТЫ';

export type Action =
  | {
      type: 'volley';
      ship: string;
      target: string;
      /** Charge card from the hand of `chargeFrom` (by default the shooting ship's seat). */
      charge?: string;
      chargeFrom?: string;
      /** Extra Powder for a paid Charge. */
      paid?: number;
      /** The extra Volley of the Flying Dutchman by «Сердце Дейви Джонса» (RULES.md 14.6). */
      heart?: boolean;
      /** Window «Механики» (bot games only): «Залп эскадры» — the ally joins the Volley. */
      squad?: boolean;
      /** Proba «Грабёж»: 2 damage less, the Pirates take a card or 1 Powder. */
      loot?: 'card' | 'powder';
    }
  | ({ type: 'playCard'; seat: string; card: string } & CardParams)
  /** An answer to a `choice` decision; see ChoiceWhat for what the cards mean. */
  | { type: 'choose'; seat: string; cards: string[] }
  | { type: 'playLegend'; seat: string; target?: string }
  | { type: 'sell'; seat: string; card: string }
  | { type: 'pass'; seat: string; card: string }
  | { type: 'regroup'; side: Side }
  /** Redesign «Прикрыть союзника» in the Reaction window before a Volley's damage. */
  | { type: 'cover'; seat: string }
  | { type: 'signal'; side: Side }
  | { type: 'spot'; ship: string; target: string }
  | { type: 'teamUlt'; side: Side }
  /** Runs of December 2026 (bot games only): «Перебросить матросов», «Держать залп» and its shot, the team's stance. */
  | { type: 'crewMove'; from: string; to: string }
  | { type: 'hold'; ship: string }
  | { type: 'holdShot'; seat: string }
  | { type: 'stance'; side: Side; stance: Stance }
  /** Runs 2 (bot games only): «Командная Легенда» played by the seat's ship. */
  | { type: 'legend2'; seat: string; full: boolean }
  /**
   * Runs 3, item A (bot games only): a variant of the team Legend played by the seat's ship; `target` — the enemy or own
   * ship it names, `cards` — the cards the team gives for it (from the hands of its ships).
   */
  | { type: 'legend3'; seat: string; full: boolean; target?: string; cards?: string[]; n?: number }
  /** Proba «Командные Легенды»: play the team Legend; answer a declared Volley with it (open the flag, surface). */
  /** `power` left out — the main power of the team's Legend. */
  | { type: 'legendy'; seat: string; target?: string; power?: LegendyPower }
  /** `aim`: «Засада» of the Dutchman — at the Guns of the shooter instead of its Hull. */
  | { type: 'legendyAnswer'; seat: string; aim?: 'guns' }
  /** Proby of «Новые механики» (src/engine/mehaniki.ts). */
  | { type: 'mehanika'; what: MehanikaDo; seat: string; card?: string; target?: string; tracks?: Track[] }
  | { type: 'extinguish'; seat: string; card: string }
  | { type: 'dive'; ship: string }
  | { type: 'sword'; ship: string; target?: string; to?: number }
  /** Window «Поле боя» (bot games only): the Manoeuvre on the field — the ship goes to the cell `to`. */
  | { type: 'bfMove'; side: Side; ship: string; to: number; pearl?: boolean }
  | { type: 'bfHook'; side: Side; ship: string; target?: string }
  /** Window «Поле и мир» (bot games, `?seaMap`): the ship raises its team's flag over a fort next to it instead of its Volley. */
  | { type: 'seaFort'; side: Side; ship: string }
  /** «Борт и нос» (the proba «pole»): the ship turns on the spot instead of its move. */
  | { type: 'seaTurn'; side: Side; ship: string }
  | { type: 'treasury'; ship: string }
  | { type: 'souls'; ship: string; track: Track }
  /** At the end of the turn the Black Pearl may put cards from her hand into Plans (RULES.md 14.1). */
  | { type: 'endTurn'; side: Side; plans?: string[] }
  | { type: 'react'; seat: string; card: string }
  | { type: 'noReaction'; seat: string }
  /** Window «Механики» (bot games only): «Ложный флаг» 3 — the Pirates open the flag before the damage. */
  | { type: 'openFlag'; seat: string }
  /** Window «Механики» (bot games only): «Плотники союзнику» — instead of its Volley the ship repairs the ally. */
  | { type: 'aid'; ship: string }
  /** The Reaction window closes: every seat still deciding plays no Reaction (the server: an empty window, a timer). */
  | { type: 'closeWindow' }
  | { type: 'jack'; play: boolean }
  /** «Тортуга»: how many cards each seat of the team takes (RULES.md 16.2). */
  | { type: 'tortuga'; side: Side; draws: Record<string, number> }
  /** The team gives up (docs/TZ.md, «Интерфейс → Детали», п. 4); allowed at any moment, also while the engine waits. */
  | { type: 'concede'; side: Side };

export type PowderReason = 'hold' | 'sell' | 'sea' | 'galleon' | 'card';
export type SpendReason = 'volley' | 'card' | 'regroup' | 'reaction' | 'ability' | 'sea';

export type GameEvent =
  | { type: 'roundStarted'; round: number }
  | { type: 'seaRevealed'; card: string; reshuffled: boolean }
  | { type: 'turnStarted'; side: Side }
  | { type: 'turnEnded'; side: Side }
  | { type: 'powderGained'; side: Side; amount: number; burned: number; reason: PowderReason }
  | { type: 'powderSpent'; side: Side; amount: number; reason: SpendReason }
  | { type: 'soulsSpent'; ship: string; amount: number }
  | { type: 'fireDamage'; ship: string; fires: number }
  | { type: 'fireAdded'; ship: string; fires: number }
  | { type: 'fireOut'; seat: string; card: string; fires: number }
  /** `cards` — the cards drawn; eventFor leaves them only to those who see the hand. */
  | { type: 'drew'; seat: string; count: number; cards?: string[] }
  | { type: 'deckReshuffled'; seat: string }
  | { type: 'damage'; ship: string; track: Track; amount: number; toHull: number }
  | { type: 'sunk'; ship: string }
  | {
      type: 'volley';
      ship: string;
      target: string;
      charge: string | null;
      chargeFrom: string | null;
      diagonal: boolean;
      joint: boolean;
      damage: number;
      track: Track;
      /** The breakdown of `damage` when the Volley is declared, before Reactions. */
      terms: Term[];
    }
  | { type: 'cardPlayed'; seat: string; ship: string; card: string }
  | { type: 'sold'; seat: string; card: string }
  | { type: 'passed'; seat: string; to: string; card: string }
  | { type: 'regrouped'; side: Side; ships: string[] }
  | { type: 'covered'; seat: string; target: string }
  | { type: 'signal'; side: Side }
  | { type: 'spotted'; ship: string; target: string }
  | { type: 'teamUlt'; side: Side; ult: TeamUlt; strong: boolean }
  | { type: 'glory'; side: Side; glory: number }
  | { type: 'sideCovered'; seat: string; target: string; lone: boolean }
  | { type: 'crewMoved'; from: string; to: string }
  | { type: 'held'; ship: string }
  | { type: 'holdFired'; ship: string; target: string; damage: number }
  | { type: 'stanceSet'; side: Side; stance: Stance }
  | { type: 'adrift'; ship: string }
  | { type: 'pumped'; ship: string; by: 'card' | 'powder' }
  | { type: 'legend2'; side: Side; ship: string; full: boolean; round: number }
  | { type: 'legend3'; side: Side; ship: string; kind: string; full: boolean; round: number; cards: number; target: string | null }
  | { type: 'legend3fx'; side: Side; what: string; n: number }
  /** Proba «Командные Легенды»; `cards` — the opened fists by seat; the target of «Ложный флаг» is secret (eventFor). */
  | { type: 'legendy'; side: Side; kind: LegendyKind; power: LegendyPower; ship: string; what: LegendyWhat; target: string | null; n: number; cards?: Record<string, string[]> }
  /** Proby of «Новые механики»: `card` — only the Order laid in the open. */
  | { type: 'mehanika'; side: Side; what: MehanikaWhat; ship: string; target: string | null; n: number; card?: string }
  | { type: 'teamFx'; side: Side; what: string; ship: string }
  | { type: 'swordBlock'; ship: string }
  | { type: 'revengeShot'; ship: string; target: string; damage: number }
  | { type: 'swapped'; side: Side; reason: SwapReason; ships: string[] }
  /** Window «Поле и мир»: a ship goes from zone to zone of the sea map (its move, a current, the Sword, Jack). */
  | { type: 'seaMoved'; side: Side; ship: string; from: number; to: number; reason: SeaMoveReason }
  /** «Борт и нос» (the proba «pole»): the ship turned on the spot. */
  | { type: 'seaTurned'; side: Side; ship: string; at: number; axis: 'h' | 'v' }
  | { type: 'hit'; ship: string; target: string; damage: number; track: Track; terms: Term[] }
  | { type: 'volleyCancelled'; ship: string; target: string }
  | { type: 'windowOpened'; window: ReactionWindow; side: Side; seats: string[] }
  | { type: 'reaction'; seat: string; ship: string; card: string; fromPlan: boolean }
  | { type: 'noReaction'; seat: string }
  | { type: 'jackEscaped'; ship: string }
  | { type: 'legendPlayed'; seat: string; card: string; target: string | null }
  /** «Сигнал» (balans.ts): a Legend announced for the team's next turn; lost — its ship or target sank before. */
  | { type: 'legendSignal'; seat: string; card: string; target: string | null }
  | { type: 'signalLost'; seat: string; card: string }
  | { type: 'fireBurst'; ship: string; n: number }
  | { type: 'cardCancelled'; card: string }
  | { type: 'cardLost'; card: string }
  | { type: 'planned'; seat: string; count: number }
  | { type: 'dived'; ship: string }
  /** `strike` — «Удар из глубины» (team Legend): it comes up without the +1 of «Погружение». */
  | { type: 'surfaced'; ship: string; strike?: boolean; reactable?: true }
  | { type: 'sword'; ship: string }
  | { type: 'treasury'; ship: string }
  | { type: 'heart'; ship: string }
  | { type: 'jonesFree'; ship: string }
  | { type: 'soulsGained'; ship: string; amount: number }
  | { type: 'soulsUsed'; ship: string; track: Track }
  /** `ship` — the ship that raised the flag (keys fortTaken, galleonTaken). */
  | { type: 'seaEffect'; key: string; ship?: string }
  | { type: 'powderLost'; side: Side; amount: number }
  | { type: 'restored'; ship: string; track: Track; amount: number }
  | { type: 'cardResolved'; card: string; to: 'discard' | 'stolen' | 'gone'; seat: string | null }
  /** `chosen` — the thief looked at the hand and chose (the proby); absent — a random card. */
  | { type: 'stolen'; seat: string; from: string; card: string; chosen?: boolean }
  | { type: 'discarded'; seat: string; card: string }
  | { type: 'shown'; seat: string; to: string }
  | { type: 'seaLooked'; seat: string }
  | { type: 'dice'; cards: Record<string, string>; winner: string | null }
  | { type: 'flagSet'; ship: string; flag: 'parley' | 'voodoo' | 'blockade' | 'mark' | 'noReact' }
  | { type: 'turnFlag'; side: Side; flag: 'volleyBonus' | 'noDiag' | 'noReactTeam'; n: number }
  | { type: 'limitRaised'; ship: string; n: number }
  | { type: 'conceded'; side: Side }
  | { type: 'gameOver'; winner: Winner; reason: 'sunk' | 'rounds' | 'concede' }
  | { type: 'burning'; ship: string }
  | { type: 'towed'; ship: string; by: string }
  | { type: 'struck'; side: Side }
  | { type: 'prize'; side: Side; target: string }
  | { type: 'guarded'; ship: string; target: string }
  /** Stream «Боты»: why the bot moved so (ai/why.ts), added after the engine by the game that drives the bot; no hidden card in it. */
  | { type: 'botWhy'; text: string };

/** A move the rules forbid. The message is shown to the player. */
export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RuleError';
  }
}

/** Everything a rule handler needs; handlers change `s` in place (applyAction works on a copy). */
export interface Ctx {
  s: GameState;
  data: GameData;
  rng: Rng;
  events: GameEvent[];
}

const cardIndex = new WeakMap<GameData, Map<string, CardInstance>>();
const seaIndex = new WeakMap<GameData, Map<string, SeaCardInstance>>();

export function cardByCode(data: GameData, code: string): CardInstance {
  let index = cardIndex.get(data);
  if (!index) {
    index = new Map([...deckCards(data), ...legendCards(data)].map((c) => [c.code, c]));
    cardIndex.set(data, index);
  }
  const card = index.get(code);
  if (!card) throw new Error(`Unknown card code ${code}`);
  return card;
}

export function seaCardByCode(data: GameData, code: string): SeaCardInstance {
  let index = seaIndex.get(data);
  if (!index) {
    index = new Map(seaCards(data).map((c) => [c.code, c]));
    seaIndex.set(data, index);
  }
  const card = index.get(code);
  if (!card) throw new Error(`Unknown sea card code ${code}`);
  return card;
}

export function shipData(data: GameData, code: string): Ship {
  const ship = data.ships.find((s) => s.code === code);
  if (!ship) throw new Error(`Unknown ship ${code}`);
  return ship;
}

/** Seat whose discard the card goes to (RULES.md 9.3, 9.4). */
export function ownerOf(data: GameData, card: string): string {
  return cardByCode(data, card).deck;
}

export const otherSide = (side: Side): Side => (side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ');

export function teamShips(s: GameState, side: Side): ShipState[] {
  return Object.values(s.ships).filter((x) => x.side === side);
}

export function aliveShips(s: GameState, side: Side): ShipState[] {
  return teamShips(s, side).filter((x) => !x.sunk);
}

export function allyOf(s: GameState, code: string): ShipState {
  const ship = getShip(s, code);
  const ally = teamShips(s, ship.side).find((x) => x.code !== code);
  if (!ally) throw new Error(`Ship ${code} has no ally`);
  return ally;
}

export function getShip(s: GameState, code: string): ShipState {
  // Own properties only: «__proto__» or «constructor» from a client is not a ship (bug hunt №3).
  const ship = typeof code === 'string' && Object.hasOwn(s.ships, code) ? s.ships[code] : undefined;
  if (!ship) throw new RuleError(`Нет корабля «${code}»`);
  return ship;
}

/** Name of a ship for messages. */
export const shipName = (data: GameData, code: string) => shipData(data, code).name;

/** Seats that still play: all seats of a team with at least one ship afloat (RULES.md 17.2). */
export function seatsOf(s: GameState, side: Side): ShipState[] {
  return aliveShips(s, side).length > 0 ? teamShips(s, side) : [];
}

/** The ship a seat plays for: its own, or the ally's when the seat is a captain of a sunk ship. */
export function seatShip(s: GameState, seat: string): ShipState | null {
  const own = getShip(s, seat);
  if (!own.sunk) return own;
  const ally = allyOf(s, seat);
  return ally.sunk ? null : ally;
}

export const isCaptain = (s: GameState, seat: string) => getShip(s, seat).sunk && seatShip(s, seat) !== null;

export function hasAbility(data: GameData, ship: ShipState, name: string): boolean {
  return !ship.sunk && shipData(data, ship.code).abilities.some((a) => a.name === name);
}

export function startValue(data: GameData, code: string, track: Track): number {
  return shipData(data, code)[track];
}

export function newTurn(): TurnState {
  return {
    limit: {},
    played: {},
    volleys: {},
    captainPlayed: [],
    sold: [],
    passed: [],
    regrouped: false,
    firstTarget: null,
    firstShooter: null,
    jointUsed: false,
    damaged: [],
    reactions: {},
    captainReacted: [],
    noReact: [],
    noReactTeam: false,
    reduceAll: [],
    swordUsed: false,
    treasuryUsed: false,
    heartUsed: false,
    dived: [],
    fired: [],
    volleyBonus: 0,
    noDiag: false,
    marks: {},
  };
}

/** Marks the steps as one effect (see Step.same). */
export function oneEffect(steps: Step[]): Step[] {
  return steps.map((step, i) => (i === 0 ? step : { ...step, same: true }));
}

/** Puts steps at the front of the queue, keeping their order: they run before the work already queued. */
export function pushSteps(s: GameState, ...steps: Step[]): void {
  s.queue.unshift(...steps);
}

/** Key of the current sea card («calm», «storm» …) or null. */
export function seaKey(ctx: Ctx): string | null {
  const current = ctx.s.sea?.current;
  return current ? seaCardByCode(ctx.data, current).key : null;
}

/** The current pending decision or a RuleError if the engine waits for something else. */
export function requirePending<K extends Pending['kind']>(s: GameState, kind: K): Extract<Pending, { kind: K }> {
  if (s.pending?.kind !== kind) throw new RuleError('Сейчас нечего решать');
  return s.pending as Extract<Pending, { kind: K }>;
}

/**
 * The ship a card names («Залп по «Жемчужине»», «„Месть" даёт Залп», «Голландец»): the named ship while it is afloat;
 * when it sank — the ship the card is played for, where the captain is (Q7, Q43). A card that names an enemy ship
 * (stolen by «Ловкость рук» or «Обезьянка Джек») means the ship that plays it (Q43).
 */
export function namedShip(ctx: Ctx, card: string, ship: string): string {
  const named = ctx.s.ships[cardByCode(ctx.data, card).deck];
  if (!named || named.side !== getShip(ctx.s, ship).side || named.sunk) return ship;
  return named.code;
}

/** The card's fx with its «План:» bonus when it is played from a Plan (9.5): numbers are replaced, ops are added. */
export function planFx(fx: Fx, fromPlan: boolean): Fx {
  if (!fromPlan || !fx.plan) return fx;
  const { plan, ...rest } = fx;
  const out: Fx = { ...rest, ...plan };
  if (fx.ops || plan.ops) out.ops = [...(fx.ops ?? []), ...(plan.ops ?? [])];
  return out;
}

/** Removes a card from a list or throws a RuleError with the given message. */
export function takeCard(list: string[], card: string, message: string): void {
  const i = list.indexOf(card);
  if (i < 0) throw new RuleError(message);
  list.splice(i, 1);
}
