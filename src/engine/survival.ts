// The window «Живучесть» (docs/rules-2/survival.md): ships sink too early. Variants for bot games only — each works
// only when GameState.redesign.survival has it; the main game and the site have no `redesign` at all.
import { discard } from './turn';
import { cardByCode, getShip, aliveShips, otherSide, shipData, teamShips, type Ctx, type GameState, type ShipState, type Term } from './state';
import type { GameData, Side } from './types';

export interface SurvivalRules {
  /**
   * «Сближение»: in rounds 1…`rounds` the fleets are still far apart: every Volley deals `volley` less; with `noJoint`
   * there is no joint volley; Legends that are Orders may be played from round `legendFrom`.
   */
  approach?: { rounds: number; volley: number; noJoint?: boolean; legendFrom?: number };
  /**
   * «Взять на буксир»: when a ship must sink and its ally is afloat, the team may save it (`per` — once a game for the
   * team or for each ship): the ship keeps Hull `hull`; the ally loses `allyHull` Hull (and must keep at least 1), the
   * team pays `powder`, the ally's player discards `cards` cards. In bot games the team always saves when it can.
   */
  tow?: { hull: number; allyHull: number; powder: number; cards: number; per: 'team' | 'ship' };
  /**
   * «Последний бой»: a ship at Hull 0 does not sink at once — it burns until the end of its team's next turn (its own turn
   * if the Hull went to 0 in it): it acts as usual, takes no more damage, cannot be repaired or chosen as a target. Then
   * it sinks. With `volley` its Volleys in that turn deal so much more.
   */
  lastStand?: { volley: number };
  /** «Раненый зверь»: a ship with Hull ≤ `hull`: Volleys at it −`guard` while its ally is afloat; its own Volleys +`fury`. */
  wounded?: { hull: number; guard: number; fury: number };
  /**
   * «Перекрёстный огонь»: no joint volley. The second ship of the team (once a turn) deals +`split` if it fires at the
   * other enemy than the team's first target, and −`focus` if at the same one.
   */
  crossfire?: { split: number; focus: number };
  /** «Спустить флаг»: at the end of each turn a team whose ships afloat have Hull `strike` or less together surrenders. */
  strike?: number;
  /** «Две команды у пушек»: a lone ship with the captain of the sunk ally on board fires `volleys` Volleys a turn. */
  twoCrews?: { volleys: number };
  /** «Добыча»: each enemy ship that takes Hull damage from the team's Volleys in a turn gives the team `prize` Powder (once per ship a turn). */
  prize?: number;
}

const rules = (s: GameState) => s.redesign?.survival;

/** «Сближение» is on in this round. */
function approachNow(s: GameState): boolean {
  const a = rules(s)?.approach;
  return !!a && s.round <= a.rounds;
}

/** The joint volley (10.7) exists now: not in «Перекрёстный огонь», not in «Сближение» with `noJoint`. */
export function jointAllowed(s: GameState): boolean {
  const r = rules(s);
  if (!r) return true;
  if (r.crossfire) return false;
  if (r.approach?.noJoint && approachNow(s)) return false;
  return true;
}

/**
 * The window's addends of a Volley of `shooter` at `target` as the engine counts them when the Volley is declared;
 * the bots read the same numbers. `both` — «Залп с обоих бортов» (it takes no crossfire).
 */
export function survTerms(s: GameState, shooter: ShipState, target: ShipState, both = false): Term[] {
  const r = rules(s);
  if (!r) return [];
  const out: Term[] = [];
  const flag = (what: string, n: number) => out.push({ what, n, src: { kind: 'flags' } });
  if (r.approach && approachNow(s) && r.approach.volley) flag('Сближение', -r.approach.volley);
  if (r.wounded) {
    const allyAfloat = aliveShips(s, target.side).some((x) => x.code !== target.code && !x.burning);
    if (r.wounded.guard && target.tracks.hull <= r.wounded.hull && allyAfloat) flag('Раненый зверь', -r.wounded.guard);
    if (r.wounded.fury && shooter.tracks.hull <= r.wounded.hull) flag('Раненый зверь', r.wounded.fury);
  }
  if (r.lastStand?.volley && shooter.burning) flag('Последний бой', r.lastStand.volley);
  const t = s.turn;
  if (r.crossfire && !both && t.firstTarget !== null && t.firstShooter !== shooter.code && !t.surv?.crossUsed) {
    if (target.code !== t.firstTarget && r.crossfire.split) flag('Перекрёстный огонь', r.crossfire.split);
    if (target.code === t.firstTarget && r.crossfire.focus) flag('Перекрёстный огонь', -r.crossfire.focus);
  }
  return out;
}

/** Marks the crossfire used when the second ship's Volley is declared. */
export function survAimed(s: GameState, shooter: string, both: boolean): void {
  const r = rules(s);
  const t = s.turn;
  if (r?.crossfire && !both && t.firstTarget !== null && t.firstShooter !== shooter) (t.surv ??= {}).crossUsed = true;
}

/** Why a Legend (an Order) may not be played now, or null. */
export function legendRefusal(s: GameState): string | null {
  const from = rules(s)?.approach?.legendFrom;
  if (from && s.round < from) return `Сближение: Легенды — с ${from}-го раунда`;
  return null;
}

/** How many Volleys the ship gives in a turn («Две команды у пушек»). */
export function volleysAllowed(s: GameState, data: GameData, code: string): number {
  const base = shipData(data, code).volleysPerTurn;
  const two = rules(s)?.twoCrews;
  if (!two) return base;
  const ship = getShip(s, code);
  const allySunk = teamShips(s, ship.side).some((x) => x.code !== code && x.sunk);
  return allySunk ? Math.max(base, two.volleys) : base;
}

/** A ship that cannot be chosen as a target: it burns in «Последний бой». */
export function untargetable(ship: ShipState): boolean {
  return !!ship.burning;
}

/**
 * The ship must sink (after «Джек ускользает» was not played). Returns true if the window's rules keep it afloat:
 * «Взять на буксир» first, then «Последний бой».
 */
export function survSink(ctx: Ctx, code: string): boolean {
  const { s } = ctx;
  const r = rules(s);
  if (!r) return false;
  const ship = getShip(s, code);
  if (ship.sunk) return false;
  if (r.tow && !ship.burning && tow(ctx, ship)) return true;
  if (r.lastStand && !ship.burning) {
    ship.burning = true;
    ship.tracks.hull = 0;
    ship.fires = 0;
    ctx.events.push({ type: 'burning', ship: code });
    return true;
  }
  return false;
}

function tow(ctx: Ctx, ship: ShipState): boolean {
  const { s, data } = ctx;
  const rule = rules(s)!.tow!;
  const sv = (s.surv ??= {});
  const key = rule.per === 'team' ? ship.side : ship.code;
  if ((sv.towed ?? []).includes(key)) return false;
  const ally = aliveShips(s, ship.side).find((x) => x.code !== ship.code && !x.burning && x.tracks.hull > rule.allyHull);
  if (!ally) return false;
  if (s.teams[ship.side].powder < rule.powder) return false;
  if (ally.hand.length < rule.cards) return false;
  if (rule.powder) {
    s.teams[ship.side].powder -= rule.powder;
    ctx.events.push({ type: 'powderSpent', side: ship.side, amount: rule.powder, reason: 'reaction' });
  }
  // Bot games: the cheapest cards by Powder cost go.
  for (let i = 0; i < rule.cards; i++) {
    const c = [...ally.hand].sort((a, b) => cardByCode(data, a).cost - cardByCode(data, b).cost)[0];
    ally.hand.splice(ally.hand.indexOf(c), 1);
    discard(ctx, c);
  }
  if (rule.allyHull) {
    ally.tracks.hull -= rule.allyHull;
    ctx.events.push({ type: 'damage', ship: ally.code, track: 'hull', amount: rule.allyHull, toHull: 0 });
  }
  ship.tracks.hull = Math.min(rule.hull, shipData(data, ship.code).hull);
  sv.towed = [...(sv.towed ?? []), key];
  ctx.events.push({ type: 'towed', ship: ship.code, by: ally.code });
  return true;
}

/** At the end of the team's turn: its burning ships sink; then «Спустить флаг». */
export function survEndTurn(ctx: Ctx, side: Side, sink: (code: string) => void): void {
  const { s } = ctx;
  const r = rules(s);
  if (!r) return;
  for (const x of teamShips(s, side)) if (x.burning && !x.sunk) sink(x.code);
  if (r.strike !== undefined && !s.winner) {
    const sides: Side[] = [side, otherSide(side)];
    const gone = sides.filter((x) => {
      const ships = aliveShips(s, x).filter((y) => !y.burning);
      return ships.length > 0 && ships.reduce((sum, y) => sum + y.tracks.hull, 0) <= r.strike!;
    });
    if (gone.length > 0) {
      s.winner = gone.length === 2 ? 'НИЧЬЯ' : otherSide(gone[0]);
      ctx.events.push({ type: 'struck', side: gone.length === 2 ? side : gone[0] });
      ctx.events.push({ type: 'gameOver', winner: s.winner, reason: 'rounds' });
    }
  }
}

/** «Добыча»: Powder for each enemy ship first hit on the Hull by the team's Volleys this turn. */
export function survPrize(ctx: Ctx, shooter: string, target: string, hullLost: number, add: (side: Side, n: number) => void): void {
  const { s } = ctx;
  const prize = rules(s)?.prize;
  if (!prize || hullLost <= 0) return;
  const side = getShip(s, shooter).side;
  if (side !== s.active) return;
  const t = (s.turn.surv ??= {});
  if ((t.prized ?? []).includes(target)) return;
  t.prized = [...(t.prized ?? []), target];
  ctx.events.push({ type: 'prize', side, target });
  add(side, prize);
}
