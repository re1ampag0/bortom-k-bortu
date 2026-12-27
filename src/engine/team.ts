// Window «Механики и командная игра» (docs/rules-2/team-ideas.md): new team mechanics, each replacing an old rule.
// Bot games only, behind Redesign.team (off by default); the main game is untouched.
import { dealDamage, restore } from './damage';
import {
  RuleError,
  seaKey,
  aliveShips,
  getShip,
  shipData,
  type Ctx,
  type GameState,
  type ShipState,
  type VolleyState,
} from './state';
import type { Side } from './types';
import { inReach } from './field';
import { isSea, seaRulesOf } from './seaPlay';

export interface TeamRules {
  /** И1 «Плотники союзнику» (instead of Перестроение): instead of its Volley a ship repairs the ally this much Hull, once a turn. */
  aid?: number;
  /** И1: the Powder the carpenters cost (0 — free). */
  aidCost?: number;
  /** И1: the Crew the helping ship loses (its carpenters stay on the ally). */
  aidCrew?: number;
  /** И1 after the critic: the ally gets the helper's Guns − 1 (at least 1) instead of `aid`. */
  aidByGuns?: boolean;
  /** И3 after the critic: one ship plays at most its own limit + this (undefined — no cap). */
  sharedCap?: number;
  /** И2 «Сигнал цели» (instead of 10.7 and Q9): every later Volley of the team at the target of its first declared Volley +1. */
  signal?: boolean;
  /** И3 «Одна команда на двоих»: the card limit is the team's — the sum of the Crew of its ships afloat, shared freely. */
  sharedCrew?: boolean;
  /** И4 «Залп эскадры» (instead of 10.7): both ships fire one Volley — Guns of both (each with its diagonal), one Charge, one Powder. */
  squadron?: boolean;
  /** И4 as the proba «Залп эскадры»: the Powder of the whole Volley (undefined — of one Volley); no diagonal for both ships. */
  squadCost?: number;
  squadFlat?: boolean;
  /** И5 «Подносчики» (instead of the +1 of 10.7): the second ship's Volley at the first target costs no Powder. */
  freeSecond?: boolean;
}

/** What the team did in this turn (kept in GameState.turn.tm). */
export interface TeamTurn {
  aided?: boolean;
  /** The ship that sent its carpenters / joined a squadron Volley: no «Сердце Джонса» for the Dutchman after it. */
  aidBy?: string;
  squad?: boolean;
  signal?: string;
  declared?: number;
}

const rules = (s: GameState): TeamRules | undefined => s.redesign?.team;

function tm(s: GameState): TeamTurn {
  return (s.turn.tm ??= {});
}

function allyOf(s: GameState, ship: ShipState): ShipState | undefined {
  return aliveShips(s, ship.side).find((x) => x.code !== ship.code);
}

function volleyed(s: GameState, ctx: Ctx, ship: ShipState): boolean {
  return (s.turn.volleys[ship.code] ?? 0) >= shipData(ctx.data, ship.code).volleysPerTurn || s.turn.dived.includes(ship.code);
}

// ---------- И1 «Плотники союзнику»

export function aidRefusal(ctx: Ctx, code: string): string | null {
  const { s } = ctx;
  const n = rules(s)?.aid;
  if (!n) return 'В этом варианте плотников нет';
  const ship = getShip(s, code);
  if (ship.side !== s.active || ship.sunk || ship.submerged || ship.adrift) return 'Корабль не может помочь';
  if (volleyed(s, ctx, ship)) return 'Плотники — вместо Залпа этого корабля';
  // The critic: the helper must be able to fire (its Volley is the price), and «Блокада» forbids the repair.
  if (ship.tracks.guns <= 0 || ship.parley) return 'Плотники — вместо Залпа, а этот корабль стрелять не может';
  if (s.teams[ship.side].powder < shipData(ctx.data, code).volleyCost) return 'Плотники — вместо Залпа, а на Залп нет Пороха';
  if (tm(s).aided) return 'Плотники — раз за ход';
  const ally = allyOf(s, ship);
  if (!ally || ally.submerged) return 'Нужен союзник на плаву';
  if (ally.blockaded) return 'Союзник под «Блокадой»: Ремонта нет';
  if (s.teams[ship.side].powder < (rules(s)!.aidCost ?? 0)) return 'Не хватает Пороха';
  return null;
}

export function aid(ctx: Ctx, code: string): void {
  const { s, data } = ctx;
  const refusal = aidRefusal(ctx, code);
  if (refusal) throw new RuleError(refusal);
  const ship = getShip(s, code);
  const ally = allyOf(s, ship)!;
  s.turn.volleys[code] = shipData(data, code).volleysPerTurn;
  tm(s).aided = true;
  tm(s).aidBy = code;
  const cost = rules(s)!.aidCost ?? 0;
  if (cost > 0) {
    s.teams[ship.side].powder -= cost;
    ctx.events.push({ type: 'powderSpent', side: ship.side, amount: cost, reason: 'ability' });
  }
  restore(ctx, ally.code, 'hull', rules(s)!.aidByGuns ? Math.max(1, ship.tracks.guns - 1) : rules(s)!.aid!);
  const crew = rules(s)!.aidCrew ?? 0;
  if (crew > 0) dealDamage(ctx, code, 'crew', crew);
  ctx.events.push({ type: 'teamFx', side: ship.side, what: 'aid', ship: ally.code });
}

// ---------- И2 «Сигнал цели», И4, И5: at the declaration of a Volley

/** The joint bonus of the variants, or undefined when 10.7 applies as written. */
export function teamJoint(s: GameState, v: VolleyState): boolean | undefined {
  const r = rules(s);
  if (!r) return undefined;
  if (r.squadron || r.freeSecond) return false;
  if (r.signal) return !v.both && s.turn.tm?.signal === v.target && (v as VolleyState & { signalFirst?: boolean }).signalFirst !== true;
  return undefined;
}

/**
 * The Volley is being declared (before its Powder is paid): «Сигнал цели» marks the target of the team's first declared
 * Volley; «Подносчики» — the cost of the Volley (0 for the second ship at the first target).
 */
export function teamDeclare(ctx: Ctx, shooter: ShipState, target: string, cost: number, extra: boolean): { cost: number; signalFirst: boolean } {
  const { s } = ctx;
  const r = rules(s);
  if (!r) return { cost, signalFirst: false };
  const t = tm(s);
  let signalFirst = false;
  if (r.signal && !extra) {
    t.declared = (t.declared ?? 0) + 1;
    if (!t.signal) {
      t.signal = target;
      signalFirst = true;
    }
  }
  if (r.freeSecond && !extra && s.turn.firstTarget === target && s.turn.firstShooter !== shooter.code && !s.turn.jointUsed) {
    s.turn.jointUsed = true;
    ctx.events.push({ type: 'teamFx', side: shooter.side, what: 'freeSecond', ship: shooter.code });
    return { cost: 0, signalFirst };
  }
  return { cost, signalFirst };
}

/** И4 «Залп эскадры»: the ally that joins the Volley; refusal text or the ally's added damage. */
export function squadRefusal(ctx: Ctx, shooter: ShipState, target: string): string | null {
  const { s } = ctx;
  if (!rules(s)?.squadron) return 'В этом варианте залпа эскадры нет';
  const ally = allyOf(s, shooter);
  if (!ally || ally.submerged || ally.burning || ally.adrift || ally.parley || ally.tracks.guns <= 0) return 'Союзник не может стрелять';
  if (volleyed(s, ctx, ally)) return 'Союзник уже дал Залп';
  if (!inReach(s, ally, getShip(s, target))) return 'Цель вне выстрела союзника';
  if (seaKey(ctx) === 'fog' && ally.pos !== getShip(s, target).pos) return 'Туман: союзник по диагонали не стреляет';
  if (shooter.surfaced) return 'Первый Залп после всплытия — не эскадрой';
  return null;
}

/** The ally's part of the squadron Volley: its Guns with its own diagonal (no Charge of its own). */
export function squadDamage(ctx: Ctx, shooter: ShipState, target: string): number {
  const { s, data } = ctx;
  const ally = allyOf(s, shooter)!;
  const t = getShip(s, target);
  const params = shipData(data, ally.code);
  let n = ally.tracks.guns;
  if (ally.pos !== t.pos && !rules(s)?.squadFlat) n += 'fixed' in params.diagDamage ? params.diagDamage.fixed - ally.tracks.guns : params.diagDamage.offset;
  // Sea zones: an ally that came point-blank this turn fires «с хода», as its own Volley would (volley.ts).
  const sea = isSea(s) ? seaRulesOf(s)! : undefined;
  if (sea?.moveFire && (s.turn.seaMoved ?? []).includes(ally.code) && !(sea.moveFireClose && ally.pos !== t.pos)) n -= sea.moveFire;
  return Math.max(0, n);
}

export function joinSquad(ctx: Ctx, shooter: ShipState, target: string): number {
  const refusal = squadRefusal(ctx, shooter, target);
  if (refusal) throw new RuleError(refusal);
  const ally = allyOf(ctx.s, shooter)!;
  const n = squadDamage(ctx, shooter, target);
  ctx.s.turn.volleys[ally.code] = shipData(ctx.data, ally.code).volleysPerTurn;
  tm(ctx.s).squad = true;
  ctx.events.push({ type: 'teamFx', side: shooter.side, what: 'squadron', ship: ally.code });
  return n;
}

// ---------- И3 «Одна команда на двоих»

/** The team's card plays left (sharedCrew), or null when the limit is per ship. */
export function sharedLeft(s: GameState, side: Side): number | null {
  if (!rules(s)?.sharedCrew) return null;
  const ships = aliveShips(s, side);
  const limit = ships.reduce((n, x) => n + (s.turn.limit[x.code] ?? 0), 0);
  const played = ships.reduce((n, x) => n + (s.turn.played[x.code] ?? 0), 0);
  return limit - played;
}

/** И3 after the critic: the plays left of one ship under the shared limit (the team's, capped at its own limit + sharedCap). */
export function sharedShipLeft(s: GameState, ship: ShipState): number | null {
  const team = sharedLeft(s, ship.side);
  if (team === null) return null;
  const cap = rules(s)?.sharedCap;
  if (cap === undefined) return team;
  return Math.min(team, (s.turn.limit[ship.code] ?? 0) + cap - (s.turn.played[ship.code] ?? 0));
}

/** «Сердце Джонса» is not given after the Dutchman's carpenters or a squadron Volley (the critic). */
export function heartRefusal(s: GameState, shooter: string): string | null {
  const t = s.turn.tm;
  if (!rules(s) || !t) return null;
  if (t.aidBy === shooter) return 'Плотники ушли вместо Залпа: «Сердца Джонса» нет';
  if (t.squad) return 'После Залпа эскадры «Сердца Джонса» нет';
  return null;
}
