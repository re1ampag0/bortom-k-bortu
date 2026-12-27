// Window «Поле и мир» (docs/rules-2/sea-map.md): how the site's bot moves on the sea map (bot games, `?seaMap`).
// The rule of thumb of the field Д, on a graph: look at every move of the team (each ship: stay or one of its cells),
// score the places by «the best focused damage we deal this turn» minus «the worst focused damage the enemy may deal
// next turn after its own moves», plus the cells (a reef hurts, wreckage pays, a fort fires, a current carries the
// ship before the enemy's turn), minus a little for the distance to the nearest enemy (no endless standing apart).
import { untargetable } from '../survival';
import { canEnter, fireReach, galleonZone, hasMech, lineOf, reachable, seaNumbers, type SeaAxis, type SeaMap, type SeaRules } from '../seaMap';
import { axisOf, fortFor, seaMapOf, seaMoves, seaRulesOf, seaTurnRefusal, swordCellOk } from '../seaPlay';
import { ABILITY, hasAbility, seaKey, type Action, type Ctx, type GameState, type ShipState } from '../state';
import type { GameData, Side } from '../types';

type Where = Record<string, number>;

const KILL = 6;
/**
 * The weights of the plan: the enemy's answer, the distance to it, a ship left with nobody to fire at (only with
 * «Борт и нос»). By side, so that
 * scripts/pole-sim.ts can play one tuning against another.
 */
export interface SeaTune {
  defence: number;
  close: number;
  idle: number;
}
export const SEA_TUNE: Record<Side, SeaTune> = { ПИРАТЫ: { defence: 0.7, close: 1, idle: 2 }, КОМПАНИЯ: { defence: 0.7, close: 1, idle: 2 } };
/** What a point of Sails and of Powder is worth in damage (the proba «pole»). */
const SAIL = 0.7;
const POWDER = 0.7;

interface View {
  s: GameState;
  data: GameData;
  map: SeaMap;
  r: SeaRules;
  key: string | null;
  ctx: Ctx;
}

function viewOf(s: GameState, data: GameData): View {
  const ctx = { s, data, events: [] } as unknown as Ctx;
  return { s, data, map: seaMapOf(s), r: seaRulesOf(s)!, key: seaKey(ctx), ctx };
}

function alive(s: GameState, side: Side): ShipState[] {
  return Object.values(s.ships).filter((x) => x.side === side && !x.sunk);
}

function shooters(v: View, side: Side, fresh: boolean): ShipState[] {
  return alive(v.s, side).filter(
    (x) => x.tracks.guns > 0 && !x.submerged && !x.parley && !x.adrift && (!fresh || (v.s.turn.volleys[x.code] ?? 0) === 0),
  );
}

function targets(v: View, side: Side): ShipState[] {
  return alive(v.s, side).filter((x) => !x.submerged && !(x.burning && untargetable(v.s, x)));
}

/** «Борт и нос»: how each ship lies, or null without the rule. */
type Axes = Record<string, SeaAxis> | null;

/** Damage of `x` at `e` from the places `w` (0 out of reach); `moved` — `x` moves first («с хода»). */
function hitAt(v: View, x: ShipState, from: number, to: number, moved: boolean, noDiag: boolean, xAxis: SeaAxis | null, eAxis: SeaAxis | null): number {
  const reach = fireReach(v.map, v.r, from, to);
  if (reach === 2 || (v.key === 'fog' && reach > 0)) return 0;
  let d = x.tracks.guns;
  if (xAxis && eAxis && from !== to) {
    const line = lineOf(v.map, from, to);
    if (xAxis === line) {
      if (v.r.bow!.chase === undefined) return 0;
      d = Math.min(d, v.r.bow!.chase);
    }
    if (eAxis === line) d += v.r.bow!.rake;
  }
  if (reach === 1 && !noDiag && v.key !== 'maelstrom') d -= 1;
  if (reach === 0 && v.key === 'clear') d += v.data.rules.seaClear;
  if (v.key === 'storm') d -= v.data.rules.seaStorm;
  if (moved && !(v.r.moveFireClose && reach > 0)) d -= v.r.moveFire ?? 0;
  return Math.max(0, d);
}

function hit(v: View, x: ShipState, e: ShipState, w: Where, moved: boolean, noDiag: boolean, ax: Axes): number {
  return hitAt(v, x, w[x.code], w[e.code], moved, noDiag, ax && ax[x.code], ax && ax[e.code]);
}

function focus(v: View, shooters: ShipState[], targets: ShipState[], w: Where, moved: Set<string>, noDiag: boolean, joint: string | null, ax: Axes): number {
  let best = 0;
  for (const e of targets) best = Math.max(best, worth(v, e, shooters.map((x) => hit(v, x, e, w, moved.has(x.code), noDiag, ax)), joint));
  return best;
}

/** What the damages `ds` of the team at one target are worth: their sum, the joint volley, a sinking. */
function worth(v: View, e: ShipState, ds: number[], joint: string | null): number {
  let total = 0;
  let n = 0;
  for (const d of ds) if (d > 0) (total += d), n++;
  if (n >= 2 || (n === 1 && joint === e.code)) total += v.data.rules.jointBonus;
  return total + (total >= e.tracks.hull ? KILL : 0);
}

function stepsOf(v: View, x: ShipState, from: number): number {
  const n = seaNumbers(v.r);
  if (x.tracks.sails <= 0 || v.key === 'calm') return v.s.redesign!.field!.oars === undefined ? 0 : 1;
  const tailwind = v.map.cells[from]?.type === 'wind' ? 1 : 0;
  return n.steps + (v.key === 'wind' ? 1 : 0) + (hasAbility(v.data, x, ABILITY.fasterThanWind) ? n.pearlSteps : 0) + tailwind;
}

/** Where a ship may be and how it may lie when it fires in its turn. */
interface Stand {
  at: number;
  axis: SeaAxis | null;
  moved: boolean;
}

/** The stands of an enemy ship in its next turn: as it is, turned on the spot, after each of its moves. */
function standsOf(v: View, x: ShipState, at: number, ax: Axes): Stand[] {
  const now = ax && ax[x.code];
  const out: Stand[] = [{ at, axis: now, moved: false }];
  if (now && !x.blockaded) out.push({ at, axis: now === 'h' ? 'v' : 'h', moved: false });
  if (v.key === 'calm' && !v.r.calmOars) return out;
  for (const c of reachable(v.map, v.r, at, stepsOf(v, x, at), x.tracks.sails).keys()) if (c !== at) out.push({ at: c, axis: ax && lineOf(v.map, at, c), moved: true });
  return out;
}

/**
 * The worst focus of the enemy next turn. Each enemy ship picks its own best stand against one target, so the ships are
 * counted apart (the joint volley needs only two of them that reach it); only «one ship of the team moves» ties them.
 */
function danger(v: View, side: Side, theirs: { x: ShipState; stands: Stand[] }[], w: Where, ax: Axes): number {
  const one = v.r.teamMoves === 1;
  let worst = 0;
  for (const e of targets(v, side)) {
    const best = (list: { x: ShipState; stands: Stand[] }, still: boolean) =>
      list.stands.reduce((n, st) => (still && st.moved ? n : Math.max(n, hitAt(v, list.x, st.at, w[e.code], st.moved, false, st.axis, ax && ax[e.code]))), 0);
    if (!one || v.key === 'calm') worst = Math.max(worst, worth(v, e, theirs.map((t) => best(t, false)), null));
    else for (const mover of theirs) worst = Math.max(worst, worth(v, e, theirs.map((t) => best(t, t !== mover)), null));
  }
  return worst;
}

/** Where the currents and the whirlpool carry the side's ships at the end of its turn. */
function drifted(v: View, side: Side, w: Where, moved: ReadonlySet<string>): Where {
  const out = { ...w };
  const pools = hasMech(v.r, 'maelpool') ? (v.map.mech.maelpool ?? []) : [];
  if (v.key === 'calm') return out;
  for (const x of alive(v.s, side)) {
    if (x.submerged) continue;
    const to = v.map.cells[w[x.code]].to;
    if (!x.blockaded && to !== null && !pools.includes(w[x.code]) && canEnter(v.map, v.r, to, x.tracks.sails)) out[x.code] = to;
    if (moved.has(x.code) || pools.includes(out[x.code])) continue;
    const pool = pools.find((p) => v.map.adj[p].includes(out[x.code]));
    if (pool !== undefined) out[x.code] = pool;
  }
  return out;
}

function placesOf(s: GameState): Where {
  return Object.fromEntries(Object.values(s.ships).map((x) => [x.code, x.pos]));
}

function axesOf(v: View): Axes {
  return v.r.bow ? Object.fromEntries(Object.keys(v.s.ships).map((c) => [c, axisOf(v.s, c)])) : null;
}

/** The cells: reefs on the way, loot at the end, forts that fire at the ship at the start of the next round. */
function terrain(v: View, side: Side, w: Where, reefs: number, loots: number): number {
  const n = seaNumbers(v.r);
  let val = loots * n.loot * 0.6 - reefs * n.reefDamage * 1.1;
  v.map.cells.forEach((c, i) => {
    if (c.type !== 'fort') return;
    const owner = v.s.seaCells?.fort[i];
    if (owner === side) return;
    if (v.r.fortIdleOwner && !owner) return;
    for (const x of alive(v.s, side)) if (!x.submerged && v.map.dist[i][w[x.code]] <= n.near) val -= n.fortDamage * 0.8;
  });
  // «Водоворот» of the proba: Sails lost by whoever gets into it.
  if (hasMech(v.r, 'maelpool')) for (const x of alive(v.s, side)) if (v.map.mech.maelpool?.includes(w[x.code]) && x.pos !== w[x.code]) val -= n.maelpool * SAIL;
  return val;
}

/** What a flag over the galleon now is worth: its pay in the rounds left on the chart, a part of them lost to the enemy. */
function galleonWorth(v: View): number {
  const left = (v.map.mech.galleon?.length ?? 0) - v.s.round;
  if (left <= 0) return 0;
  return seaNumbers(v.r).galleon * POWDER * (1 + 0.5 * (Math.min(left, 3) - 1)) + (v.s.seaCells?.prize ? seaNumbers(v.r).galleon * POWDER : 0);
}

/** The distance from the side's ships to the nearest enemy (keeps the ships coming when nothing else differs). */
function apart(v: View, side: Side, enemy: Side, w: Where): number {
  const es = targets(v, enemy);
  if (es.length === 0) return 0;
  return alive(v.s, side).reduce((n, x) => n + Math.min(...es.map((e) => v.map.dist[w[x.code]][w[e.code]])), 0);
}

/**
 * The moves of the team worth making now: an empty list keeps the ships where they are. Before the Volleys only (the
 * move of the sea map); then the forts the ships may take instead of a Volley that would give little.
 */
export function seaBotMoves(s: GameState, data: GameData, side: Side, enemy: Side, powder: number, mid: boolean): Action[] {
  const v = viewOf(s, data);
  const f = s.redesign!.field!;
  if (mid && f.beforeVolley) return [];
  if (mid) return [];
  const own = alive(s, side).filter((x) => !x.submerged && !x.blockaded && !(s.turn.seaMoved ?? []).includes(x.code) && !(s.turn.seaTurned ?? []).includes(x.code));
  const w0 = placesOf(s);
  const ax0 = axesOf(v);
  const fresh = shooters(v, side, true);
  const joint = s.turn.firstTarget && !s.turn.jointUsed ? s.turn.firstTarget : null;
  const enemies = targets(v, enemy);
  const theirs = shooters(v, enemy, false).map((x) => ({ x, stands: standsOf(v, x, w0[x.code], ax0) }));
  const loot = new Set(s.seaCells?.loot ?? []);
  const prizeAt = s.seaCells?.prize === side ? null : galleonZone(v.map, v.r, s.round);
  const prize = prizeAt === null ? 0 : galleonWorth(v);
  type Option = { to: number; reefs: number; price: number; turn?: boolean };
  const options = own.map((x): Option[] => {
    const stay: Option = { to: w0[x.code], reefs: 0, price: 0 };
    if (f.beforeVolley && Object.values(s.turn.volleys).some((n) => n > 0)) return [stay];
    const turn: Option[] = ax0 && seaTurnRefusal(v.ctx, side, x.code) === null ? [{ ...stay, turn: true }] : [];
    if (v.key === 'calm' && !v.r.calmOars) return [stay, ...turn];
    return [stay, ...turn, ...[...seaMoves(v.ctx, x.code)].map(([to, m]) => ({ to, reefs: m.reefs, price: m.price }))];
  });
  const tune = SEA_TUNE[side];
  const idle = (w: Where, ax: Axes) => fresh.filter((x) => !enemies.some((e) => hit(v, x, e, w, false, true, ax) > 0)).length;
  const one = v.r.teamMoves !== undefined ? v.r.teamMoves - (s.turn.seaMoved ?? []).length : Infinity;
  /** How a ship lies after its move or its turn on the spot. */
  const laid = (now: SeaAxis, code: string, to: number, turn?: boolean): SeaAxis => (turn ? (now === 'h' ? 'v' : 'h') : lineOf(v.map, w0[code], to));
  type Move = { ship: string; to: number; turn?: boolean };
  let best = { val: -Infinity, plan: [] as Move[], flag: null as string | null };
  const walk = (i: number, w: Where, ax: Axes, moved: Set<string>, reefs: number, loots: number, price: number, plan: Move[]) => {
    if (i === own.length) {
      if (price > powder) return;
      const after = drifted(v, side, w, moved);
      let fire = focus(v, fresh, enemies, w, moved, s.turn.noDiag, joint, ax);
      let flag: string | null = null;
      // «Галеон»: one of the ships in its zone raises the flag instead of its Volley.
      if (prize > 0) {
        for (const x of fresh) {
          if (w[x.code] !== prizeAt) continue;
          const val = focus(v, fresh.filter((y) => y !== x), enemies, w, moved, s.turn.noDiag, joint, ax) + prize;
          if (val > fire) (fire = val), (flag = x.code);
        }
      }
      const val =
        fire -
        tune.defence * danger(v, side, theirs, after, ax) -
        (v.r.bow && tune.idle ? tune.idle * idle(w, ax) : 0) +
        terrain(v, side, after, reefs, loots) -
        tune.close * apart(v, side, enemy, after) -
        0.5 * price +
        (plan.length === 0 ? 0.2 : 0);
      if (val > best.val) best = { val, plan, flag };
      return;
    }
    const x = own[i];
    for (const o of options[i]) {
      const go = o.to !== w0[x.code];
      if (go && moved.size >= one) continue;
      walk(
        i + 1,
        go ? { ...w, [x.code]: o.to } : w,
        ax && (go || o.turn) ? { ...ax, [x.code]: laid(ax[x.code], x.code, o.to, o.turn) } : ax,
        go ? new Set([...moved, x.code]) : moved,
        reefs + o.reefs,
        loots + (go && loot.has(o.to) ? 1 : 0),
        price + o.price,
        go || o.turn ? [...plan, { ship: x.code, to: o.to, turn: o.turn }] : plan,
      );
    }
  };
  walk(0, w0, ax0, new Set(), 0, 0, 0, []);
  const out: Action[] = best.plan.map((m) => (m.turn ? { type: 'seaTurn', side, ship: m.ship } : { type: 'bfMove', side, ship: m.ship, to: m.to }));
  if (best.flag) out.push({ type: 'seaFort', side, ship: best.flag });
  // Forts: a ship next to one raises the flag when its own Volley would give little (after the moves above).
  const w = { ...w0, ...Object.fromEntries(best.plan.map((m) => [m.ship, m.to])) };
  const ax = ax0 && { ...ax0, ...Object.fromEntries(best.plan.map((m) => [m.ship, laid(ax0[m.ship], m.ship, m.to, m.turn)])) } as Axes;
  for (const x of fresh) {
    const moved = best.plan.some((m) => m.ship === x.code && !m.turn);
    const there = { ...x, pos: w[x.code] } as ShipState;
    if (fortFor(s, there) === null) continue;
    const gain = Math.max(0, ...enemies.map((e) => hit(v, x, e, w, moved, s.turn.noDiag, ax)));
    if (gain <= 1) out.push({ type: 'seaFort', side, ship: x.code });
  }
  return out;
}

/** «Меч Тритона» on the sea map: push one enemy a cell when it raises our score by at least `gain` (a reef counts). */
export function seaBotSword(s: GameState, data: GameData, side: Side, enemy: Side, gain = 1.5): Action | null {
  const v = viewOf(s, data);
  const m = alive(s, side).find((x) => hasAbility(data, x, ABILITY.sword));
  if (!m || s.turn.swordUsed || m.tracks.guns === 0) return null;
  const w0 = placesOf(s);
  const fresh = shooters(v, side, true);
  const joint = s.turn.firstTarget && !s.turn.jointUsed ? s.turn.firstTarget : null;
  const moved = new Set(s.turn.seaMoved ?? []);
  const enemies = targets(v, enemy);
  const ax = axesOf(v);
  const theirs = shooters(v, enemy, false);
  const score = (w: Where) =>
    focus(v, fresh, enemies, w, moved, s.turn.noDiag, joint, ax) -
    SEA_TUNE[side].defence * danger(v, side, theirs.map((x) => ({ x, stands: standsOf(v, x, w[x.code], ax) })), drifted(v, side, w, moved), ax);
  const base = score(w0);
  let best: { val: number; a: Action } | null = null;
  for (const e of alive(s, enemy)) {
    if (e.blockaded || e.submerged) continue;
    for (const to of v.map.adj[e.pos]) {
      if (!canEnter(v.map, v.r, to, e.tracks.sails) || !swordCellOk(s, side, to)) continue;
      const w = { ...w0, [e.code]: to };
      const reef = v.map.cells[to].type === 'reef' && s.seaCells?.reefHit?.[e.code] !== s.round ? seaNumbers(v.r).reefDamage : 0;
      const pool = hasMech(v.r, 'maelpool') && v.map.mech.maelpool?.includes(to) && e.tracks.sails > 0 ? seaNumbers(v.r).maelpool : 0;
      const val = score(w) - base + reef * 1.2 + pool * SAIL;
      if (val >= gain && (!best || val > best.val)) best = { val, a: { type: 'sword', ship: m.code, target: e.code, to } };
    }
  }
  return best?.a ?? null;
}
