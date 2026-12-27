// Window «Поле боя» (docs/rules-2/battlefield.md): how the site's bot moves on the field (bot games only).
// One rule of thumb: look at every Manoeuvre of the team (and «stay»), score the cells by «the best focused damage we
// deal this turn» minus «the worst focused damage the enemy may deal next turn after one move of its own», keep the
// best; the same for «Меч Тритона» (moves an enemy). Kills weigh more than damage.
import { untargetable } from '../survival';
import { ABILITY, cardByCode, hasAbility, seaKey, type Action, type Ctx, type GameState, type ShipState } from '../state';
import { fieldOf, COLS, hookRefusal, partner, rangeOf, rangeRefusal } from '../field';
import type { GameData, Side } from '../types';
import { seaBotMoves, seaBotSword } from './seaBot';

type Cols = Record<string, number>;
interface Step {
  ship: string;
  to: number;
  pearl?: boolean;
  price: number;
}

const KILL = 6;
const DEFENCE = 0.7;

let DATA: GameData | null = null;
function sea(s: GameState): string | null {
  return DATA ? seaKey({ s, data: DATA, events: [] } as unknown as Ctx) : null;
}

function alive(s: GameState, side: Side): ShipState[] {
  return Object.values(s.ships).filter((x) => x.side === side && !x.sunk);
}

/** Damage of `x` at `e` from the cells `cols` (0 when out of reach). */
function hit(s: GameState, data: GameData, x: ShipState, e: ShipState, cols: Cols, noDiag: boolean): number {
  const gap = Math.abs(cols[x.code] - cols[e.code]);
  if (gap > 1) return 0;
  const key = sea(s);
  if (key === 'fog' && gap > 0) return 0;
  let d = x.tracks.guns;
  if (gap === 1 && !noDiag && key !== 'maelstrom') d -= 1;
  if (gap === 0 && key === 'clear') d += data.rules.seaClear;
  if (key === 'storm') d -= data.rules.seaStorm;
  return Math.max(0, d);
}

/** The best focused damage the `shooters` deal at one of the `targets` (with the joint volley and a kill bonus). */
function focus(s: GameState, data: GameData, shooters: ShipState[], targets: ShipState[], cols: Cols, noDiag: boolean, joint: string | null): number {
  let best = 0;
  for (const e of targets) {
    const ds = shooters.map((x) => hit(s, data, x, e, cols, noDiag)).filter((d) => d > 0);
    let total = ds.reduce((a, b) => a + b, 0);
    if (ds.length >= 2 || (ds.length === 1 && joint === e.code)) total += data.rules.jointBonus;
    const v = total + (total >= e.tracks.hull ? KILL : 0);
    if (v > best) best = v;
  }
  return best;
}

/** Ships of `side` that can still fire this turn. */
function shooters(s: GameState, side: Side, fresh: boolean): ShipState[] {
  return alive(s, side).filter(
    (x) => x.tracks.guns > 0 && !x.submerged && !x.parley && !x.adrift && (!fresh || (s.turn.volleys[x.code] ?? 0) === 0),
  );
}

function targets(s: GameState, side: Side): ShipState[] {
  return alive(s, side).filter((x) => !x.submerged && !(x.burning && untargetable(s, x)));
}

/** Single moves of `side` from `cols`: to the next empty cell, a swap with the ally next to it, the Pearl's long move. */
function moves(s: GameState, data: GameData, side: Side, cols: Cols, pearlStep: boolean): Step[] {
  const f = fieldOf(s)!;
  const own = alive(s, side);
  const out: Step[] = [];
  for (const x of own) {
    if (x.blockaded) continue;
    const pearl = hasAbility(data, x, ABILITY.fasterThanWind);
    if (pearlStep && !pearl) continue;
    const reach = pearl && f.pearl === 'long' && !pearlStep ? 2 : 1;
    for (let to = 0; to < COLS; to++) {
      const far = Math.abs(to - cols[x.code]);
      if (far === 0 || far > reach) continue;
      const other = own.find((y) => y.code !== x.code && cols[y.code] === to);
      if (other && (far !== 1 || other.blockaded)) continue;
      const slow = [x, ...(other ? [other] : [])].some((y) => y.tracks.sails <= 0);
      if (slow && f.oars === undefined) continue;
      out.push({ ship: x.code, to, pearl: pearlStep || undefined, price: slow ? (f.oars ?? 0) : 0 });
    }
  }
  return out;
}

function apply(cols: Cols, side: Side, s: GameState, m: Step): Cols {
  const next = { ...cols };
  const other = alive(s, side).find((y) => y.code !== m.ship && cols[y.code] === m.to);
  if (other) next[other.code] = cols[m.ship];
  next[m.ship] = m.to;
  return next;
}

/** How dangerous `cols` are for `side`: the enemy's best focus after its best single move. */
function danger(s: GameState, data: GameData, side: Side, enemy: Side, cols: Cols): number {
  const theirs = shooters(s, enemy, false);
  const mine = targets(s, side);
  let worst = focus(s, data, theirs, mine, cols, false, null);
  if (sea(s) !== 'calm') {
    for (const m of moves(s, data, enemy, cols, false)) worst = Math.max(worst, focus(s, data, theirs, mine, apply(cols, enemy, s, m), false, null));
  }
  return worst;
}

function colsOf(s: GameState): Cols {
  return Object.fromEntries(Object.values(s.ships).map((x) => [x.code, x.pos]));
}

/**
 * The team's Manoeuvre(s) worth making now (before the Volleys, or between them when `mid`): an empty list keeps the
 * ships where they are. `powder` is what the team may spend on moves.
 */
export function fieldMoves(s: GameState, data: GameData, side: Side, enemy: Side, powder: number, mid: boolean): Action[] {
  DATA = data;
  const f = fieldOf(s);
  if (f?.kind === 'sea') return seaBotMoves(s, data, side, enemy, powder, mid);
  if (f?.kind === 'range') return rangeMoves(s, data, side, enemy, powder, mid);
  if (f?.kind === 'hook') return mid ? [] : hookMoves(s, data, side, enemy, powder);
  if (!f || f.kind !== 'grid3' || sea(s) === 'calm') return [];
  if (mid && f.beforeVolley) return [];
  const used = s.turn.bfMoves ?? 0;
  const teamLeft = used < (f.moves ?? 1) + (sea(s) === 'wind' ? 1 : 0);
  const pearlLeft = f.pearl === 'extra' && !s.turn.bfPearl && alive(s, side).some((x) => hasAbility(data, x, ABILITY.fasterThanWind));
  if (!teamLeft && !pearlLeft) return [];
  const cols0 = colsOf(s);
  const fresh = shooters(s, side, true);
  const joint = s.turn.firstTarget && !s.turn.jointUsed ? s.turn.firstTarget : null;
  const noDiag = s.turn.noDiag;
  const score = (cols: Cols, price: number) =>
    focus(s, data, fresh, targets(s, enemy), cols, noDiag, joint) - DEFENCE * danger(s, data, side, enemy, cols) - 0.5 * price;
  let best = { v: score(cols0, 0) + 0.3, plan: [] as Step[] };
  const firsts: Step[][] = [[]];
  if (teamLeft) for (const m of moves(s, data, side, cols0, false)) firsts.push([m]);
  for (const plan of firsts) {
    const cols1 = plan.reduce((c, m) => apply(c, side, s, m), cols0);
    const price1 = plan.reduce((n, m) => n + m.price, 0);
    const tails: Step[][] = [[]];
    if (pearlLeft) for (const m of moves(s, data, side, cols1, true)) tails.push([m]);
    for (const tail of tails) {
      const price = price1 + tail.reduce((n, m) => n + m.price, 0);
      if (price > powder) continue;
      const cols = tail.reduce((c, m) => apply(c, side, s, m), cols1);
      const v = score(cols, price);
      if (v > best.v) best = { v, plan: [...plan, ...tail] };
    }
  }
  return best.plan.map((m) => ({ type: 'bfMove', side, ship: m.ship, to: m.to, pearl: m.pearl }));
}

/** «Меч Тритона» on the field: move one enemy a cell when it raises our focus by at least `gain`. */
export function fieldSword(s: GameState, data: GameData, side: Side, enemy: Side, gain = 2): Action | null {
  DATA = data;
  const f = fieldOf(s);
  if (f?.kind === 'sea') return seaBotSword(s, data, side, enemy);
  if (!f || f.kind !== 'grid3') return null;
  const m = alive(s, side).find((x) => hasAbility(data, x, ABILITY.sword));
  if (!m || s.turn.swordUsed || m.tracks.guns === 0) return null;
  const cols0 = colsOf(s);
  const fresh = shooters(s, side, true);
  const joint = s.turn.firstTarget && !s.turn.jointUsed ? s.turn.firstTarget : null;
  const their = alive(s, enemy);
  const score = (cols: Cols) => focus(s, data, fresh, targets(s, enemy), cols, s.turn.noDiag, joint) - DEFENCE * danger(s, data, side, enemy, cols);
  const base = score(cols0);
  let best: { v: number; a: Action } | null = null;
  for (const e of their) {
    if (e.blockaded) continue;
    for (const to of [cols0[e.code] - 1, cols0[e.code] + 1]) {
      if (to < 0 || to >= COLS) continue;
      const other = their.find((y) => y.code !== e.code && cols0[y.code] === to);
      if (other && (!f.swordSwap || other.blockaded)) continue;
      const cols = { ...cols0, [e.code]: to, ...(other ? { [other.code]: cols0[e.code] } : {}) };
      const v = score(cols) - base;
      if (v >= gain && (!best || v > best.v)) best = { v, a: { type: 'sword', ship: m.code, target: e.code, to } };
    }
  }
  return best?.a ?? null;
}

// ---------------------------------------------------------------- «Дистанция» (concept В)

/** Damage of `x` at the distance `r` (the far −1, the close bonus, the sea). */
function rangeHit(s: GameState, data: GameData, x: ShipState, r: number, noFar: boolean): number {
  const key = sea(s);
  if (key === 'fog' && r === 0) return 0;
  let d = x.tracks.guns;
  const f = s.redesign?.field;
  if (r === 0 && !noFar && key !== 'maelstrom') d -= 1 - (f?.farExtra ?? 0);
  if (r === 1) d += f?.mid ?? 0;
  if (r === 2) d += f?.close ?? 1;
  if (r > 0 && key === 'clear') d += data.rules.seaClear;
  if (key === 'storm') d -= data.rules.seaStorm;
  return Math.max(0, d);
}

function rangeFocus(s: GameState, data: GameData, by: ShipState[], at: ShipState[], r: number, noFar: boolean, joint: string | null): number {
  let best = 0;
  for (const e of at) {
    const ds = by.map((x) => rangeHit(s, data, x, r, noFar)).filter((d) => d > 0);
    let total = ds.reduce((a, b) => a + b, 0);
    if (ds.length >= 2 || (ds.length === 1 && joint === e.code)) total += data.rules.jointBonus;
    best = Math.max(best, total + (total >= e.tracks.hull ? KILL : 0));
  }
  return best;
}

/** The team holds a boarding: a card «по кораблю напротив» in a hand, or the Legend 4 boarding. */
function canBoard(s: GameState, data: GameData, side: Side): boolean {
  if (s.redesign?.legend3?.p === 'boarding' && side === 'ПИРАТЫ') return true;
  return alive(s, side).some((x) => x.hand.some((c) => (cardByCode(data, c).fx?.ops ?? []).some((op) => op[0] === 'dmg' && op[1] === 'opposite')));
}

/**
 * The marker: score every distance the team may go to (stay, a shift, the Sword) by our focus now, minus the enemy's best
 * focus next turn after its own shift, minus the counter-fire, plus a boarding at «Борт к борту».
 */
function rangeMoves(s: GameState, data: GameData, side: Side, enemy: Side, powder: number, mid: boolean): Action[] {
  const f = fieldOf(s)!;
  if (mid && f.beforeVolley) return [];
  const ctx = { s, data, events: [] } as unknown as Ctx;
  const r0 = rangeOf(s);
  const fresh = shooters(s, side, true);
  const joint = s.turn.firstTarget && !s.turn.jointUsed ? s.turn.firstTarget : null;
  const theirs = shooters(s, enemy, false);
  const mine = targets(s, side);
  const board = canBoard(s, data, side) ? 2 : 0;
  const counterGuns = s.teams[enemy].powder >= 1 && f.counter ? Math.max(0, ...theirs.map((x) => x.tracks.guns)) : 0;
  const score = (r: number, counter: boolean, price: number) => {
    let danger = 0;
    for (const r2 of [r - 1, r, r + 1]) if (r2 >= 0 && r2 <= 2) danger = Math.max(danger, rangeFocus(s, data, theirs, mine, r2, false, null));
    return (
      rangeFocus(s, data, fresh, targets(s, enemy), r, s.turn.noDiag, joint) -
      DEFENCE * danger -
      (counter ? counterGuns : 0) +
      (r === 2 ? board : 0) -
      0.5 * price
    );
  };
  let best: { v: number; a: Action | null } = { v: score(r0, false, 0) + 0.3, a: null };
  const sword = alive(s, side).find((x) => hasAbility(data, x, ABILITY.sword) && !x.submerged);
  for (const to of [0, 1, 2]) {
    if (to === r0) continue;
    if (!rangeRefusal(ctx, side, to)) {
      const v = score(to, to === 2 && r0 < 2, 0);
      if (v > best.v) best = { v, a: { type: 'bfMove', side, ship: alive(s, side)[0].code, to } };
    }
    if (sword && !s.turn.swordUsed && powder >= data.rules.swordCost && !rangeRefusal(ctx, side, to, true)) {
      const v = score(to, false, data.rules.swordCost);
      if (v > best.v) best = { v, a: { type: 'sword', ship: sword.code, to } };
    }
  }
  return best.a ? [best.a] : [];
}

// ---------------------------------------------------------------- «Сцепка» (concept Е2)

/**
 * At the start of the turn: cut the ropes when a free Volley elsewhere sinks an enemy (the Pearl — whenever another
 * enemy is weaker than its holder, it cuts for free); then throw the hook — at the boarding target when the team holds a
 * boarding, or at the enemy with the most Guns when the enemy's two Volleys next turn sink our wounded ship.
 */
function hookMoves(s: GameState, data: GameData, side: Side, enemy: Side, powder: number): Action[] {
  const f = fieldOf(s)!;
  if (sea(s) === 'calm') return [];
  const ctx = { s, data, events: [] } as unknown as Ctx;
  const out: Action[] = [];
  const mine = alive(s, side).filter((x) => !x.submerged && !x.burning);
  const theirs = targets(s, enemy);
  const byPowder = (f.cut ?? 'volley') === 'powder';
  let spare = powder;
  for (const x of mine) {
    const p = partner(s, x);
    if (!p) continue;
    const others = theirs.filter((e) => e.code !== p.code);
    const pearl = hasAbility(data, x, ABILITY.fasterThanWind);
    const kill = others.some((e) => e.tracks.hull <= x.tracks.guns) && p.tracks.hull > x.tracks.guns;
    const better = pearl && others.some((e) => e.tracks.hull < p.tracks.hull);
    if ((kill || better) && (!byPowder || spare >= 1) && !hookRefusal(ctx, side, x.code)) {
      out.push({ type: 'bfHook', side, ship: x.code });
      if (byPowder) spare -= 1;
    }
  }
  const free = (x: ShipState) => !partner(s, x) || out.some((a) => a.type === 'bfHook' && a.ship === x.code);
  const can = (x: ShipState, e: ShipState) => spare >= (f.hookCost ?? 0) && !hookRefusal(ctx, side, x.code, e.code) && free(x) && free(e);
  const board = canBoard(s, data, side);
  if (board) {
    const e = [...theirs].filter((t) => !partner(s, t) && !t.hookBan).sort((a, b) => a.tracks.hull - b.tracks.hull)[0];
    const x = [...mine].filter((y) => free(y)).sort((a, b) => b.tracks.crew - a.tracks.crew)[0];
    if (e && x && can(x, e)) return [...out, { type: 'bfHook', side, ship: x.code, target: e.code }];
  }
  if (mine.length === 2 && theirs.length === 2) {
    const guns = theirs.reduce((n, e) => n + e.tracks.guns, 0) + data.rules.jointBonus;
    const wounded = mine.find((x) => x.tracks.hull <= guns);
    const healthy = mine.find((x) => x !== wounded);
    const big = [...theirs].sort((a, b) => b.tracks.guns - a.tracks.guns)[0];
    const rest = theirs.find((e) => e !== big)!;
    if (wounded && healthy && big && rest.tracks.guns < wounded.tracks.hull && can(healthy, big)) {
      return [...out, { type: 'bfHook', side, ship: healthy.code, target: big.code }];
    }
  }
  return out;
}

/** «Меч Тритона» in «Сцепка»: tear the hook of a Pirate ship held by a stronger enemy, or hook the boarding target. */
export function hookSwordMove(s: GameState, data: GameData, side: Side, enemy: Side): Action | null {
  DATA = data;
  if (fieldOf(s)?.kind !== 'hook') return null;
  const m = alive(s, side).find((x) => hasAbility(data, x, ABILITY.sword) && !x.submerged);
  if (!m || s.turn.swordUsed) return null;
  for (const x of alive(s, side)) {
    const p = partner(s, x);
    if (p && targets(s, enemy).some((e) => e.code !== p.code && e.tracks.hull <= x.tracks.guns)) return { type: 'sword', ship: m.code, target: p.code };
  }
  return null;
}
