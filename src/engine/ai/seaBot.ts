// Window «Поле и мир» (docs/rules-2/sea-map.md): how the site's bot moves on the sea map (bot games, `?seaMap`).
// The rule of thumb of the field Д, on a graph: look at every move of the team (each ship: stay or one of its cells),
// score the places by «the best focused damage we deal this turn» minus «the worst focused damage the enemy may deal
// next turn after its own moves», plus the cells (a reef hurts, wreckage pays, a fort fires, a current carries the
// ship before the enemy's turn), minus a little for the distance to the nearest enemy (no endless standing apart).
import { untargetable } from '../survival';
import { fireReach, reachable, seaNumbers, canEnter, type SeaMap, type SeaRules } from '../seaMap';
import { fortFor, seaMapOf, seaMoves, seaRulesOf, swordCellOk } from '../seaPlay';
import { ABILITY, hasAbility, seaKey, type Action, type Ctx, type GameState, type ShipState } from '../state';
import type { GameData, Side } from '../types';

type Where = Record<string, number>;

const KILL = 6;
const DEFENCE = 0.7;
const CLOSE = 1;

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

/** Damage of `x` at `e` from the places `w` (0 out of reach); `moved` — `x` moves first («с хода»). */
function hit(v: View, x: ShipState, e: ShipState, w: Where, moved: boolean, noDiag: boolean): number {
  const reach = fireReach(v.map, v.r, w[x.code], w[e.code]);
  if (reach === 2 || (v.key === 'fog' && reach > 0)) return 0;
  let d = x.tracks.guns;
  if (reach === 1 && !noDiag && v.key !== 'maelstrom') d -= 1;
  if (reach === 0 && v.key === 'clear') d += v.data.rules.seaClear;
  if (v.key === 'storm') d -= v.data.rules.seaStorm;
  if (moved && !(v.r.moveFireClose && reach > 0)) d -= v.r.moveFire ?? 0;
  return Math.max(0, d);
}

function focus(v: View, shooters: ShipState[], targets: ShipState[], w: Where, moved: Set<string>, noDiag: boolean, joint: string | null): number {
  let best = 0;
  for (const e of targets) {
    const ds = shooters.map((x) => hit(v, x, e, w, moved.has(x.code), noDiag)).filter((d) => d > 0);
    let total = ds.reduce((a, b) => a + b, 0);
    if (ds.length >= 2 || (ds.length === 1 && joint === e.code)) total += v.data.rules.jointBonus;
    const val = total + (total >= e.tracks.hull ? KILL : 0);
    if (val > best) best = val;
  }
  return best;
}

function stepsOf(v: View, x: ShipState, from: number): number {
  const n = seaNumbers(v.r);
  if (x.tracks.sails <= 0) return v.s.redesign!.field!.oars === undefined ? 0 : 1;
  const tailwind = v.map.cells[from]?.type === 'wind' ? 1 : 0;
  return n.steps + (v.key === 'wind' ? 1 : 0) + (hasAbility(v.data, x, ABILITY.fasterThanWind) ? n.pearlSteps : 0) + tailwind;
}

/** The worst focus of the enemy next turn: each enemy ship stays or moves (one ship, if the team moves one). */
function danger(v: View, side: Side, enemy: Side, w: Where): number {
  const theirs = shooters(v, enemy, false);
  const mine = targets(v, side);
  let worst = focus(v, theirs, mine, w, new Set(), false, null);
  if (v.key === 'calm') return worst;
  const one = v.r.teamMoves === 1;
  const options = theirs.map((x) => [w[x.code], ...[...reachable(v.map, v.r, w[x.code], stepsOf(v, x, w[x.code]), x.tracks.sails).keys()].filter((c) => c !== w[x.code])]);
  const walk = (i: number, cur: Where, moved: Set<string>) => {
    if (i === theirs.length) {
      worst = Math.max(worst, focus(v, theirs, mine, cur, moved, false, null));
      return;
    }
    const x = theirs[i];
    for (const c of options[i]) {
      const go = c !== w[x.code];
      if (go && one && moved.size > 0) continue;
      walk(i + 1, go ? { ...cur, [x.code]: c } : cur, go ? new Set([...moved, x.code]) : moved);
    }
  };
  walk(0, w, new Set());
  return worst;
}

/** Where the currents carry the side's ships at the end of its turn. */
function drifted(v: View, side: Side, w: Where): Where {
  if (v.key === 'calm') return w;
  const out = { ...w };
  for (const x of alive(v.s, side)) {
    const to = v.map.cells[w[x.code]].to;
    if (!x.submerged && !x.blockaded && to !== null && canEnter(v.map, v.r, to, x.tracks.sails)) out[x.code] = to;
  }
  return out;
}

function placesOf(s: GameState): Where {
  return Object.fromEntries(Object.values(s.ships).map((x) => [x.code, x.pos]));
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
  return val;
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
  const own = alive(s, side).filter((x) => !x.submerged && !x.blockaded && !(s.turn.seaMoved ?? []).includes(x.code));
  const w0 = placesOf(s);
  const fresh = shooters(v, side, true);
  const joint = s.turn.firstTarget && !s.turn.jointUsed ? s.turn.firstTarget : null;
  const enemies = targets(v, enemy);
  const loot = new Set(s.seaCells?.loot ?? []);
  const options = own.map((x) =>
    v.key === 'calm' || (f.beforeVolley && Object.values(s.turn.volleys).some((n) => n > 0))
      ? [{ to: w0[x.code], reefs: 0, price: 0 }]
      : [{ to: w0[x.code], reefs: 0, price: 0 }, ...[...seaMoves(v.ctx, x.code)].map(([to, m]) => ({ to, reefs: m.reefs, price: m.price }))],
  );
  const one = v.r.teamMoves !== undefined ? v.r.teamMoves - (s.turn.seaMoved ?? []).length : Infinity;
  let best = { val: -Infinity, plan: [] as { ship: string; to: number }[] };
  const walk = (i: number, w: Where, moved: Set<string>, reefs: number, loots: number, price: number, plan: { ship: string; to: number }[]) => {
    if (i === own.length) {
      if (price > powder) return;
      const after = drifted(v, side, w);
      const val =
        focus(v, fresh, enemies, w, moved, s.turn.noDiag, joint) -
        DEFENCE * danger(v, side, enemy, after) +
        terrain(v, side, after, reefs, loots) -
        CLOSE * apart(v, side, enemy, after) -
        0.5 * price +
        (plan.length === 0 ? 0.2 : 0);
      if (val > best.val) best = { val, plan };
      return;
    }
    const x = own[i];
    for (const o of options[i]) {
      const go = o.to !== w0[x.code];
      if (go && moved.size >= one) continue;
      walk(
        i + 1,
        go ? { ...w, [x.code]: o.to } : w,
        go ? new Set([...moved, x.code]) : moved,
        reefs + o.reefs,
        loots + (go && loot.has(o.to) ? 1 : 0),
        price + o.price,
        go ? [...plan, { ship: x.code, to: o.to }] : plan,
      );
    }
  };
  walk(0, w0, new Set(), 0, 0, 0, []);
  const out: Action[] = best.plan.map((m) => ({ type: 'bfMove', side, ship: m.ship, to: m.to }));
  // Forts: a ship next to one raises the flag when its own Volley would give little (after the moves above).
  const w = { ...w0, ...Object.fromEntries(best.plan.map((m) => [m.ship, m.to])) };
  for (const x of fresh) {
    const moved = best.plan.some((m) => m.ship === x.code);
    const there = { ...x, pos: w[x.code] } as ShipState;
    if (fortFor(s, there) === null) continue;
    const gain = Math.max(0, ...enemies.map((e) => hit(v, x, e, w, moved, s.turn.noDiag)));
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
  const score = (w: Where) => focus(v, fresh, enemies, w, moved, s.turn.noDiag, joint) - DEFENCE * danger(v, side, enemy, drifted(v, side, w));
  const base = score(w0);
  let best: { val: number; a: Action } | null = null;
  for (const e of alive(s, enemy)) {
    if (e.blockaded || e.submerged) continue;
    for (const to of v.map.adj[e.pos]) {
      if (!canEnter(v.map, v.r, to, e.tracks.sails) || !swordCellOk(s, side, to)) continue;
      const w = { ...w0, [e.code]: to };
      const reef = v.map.cells[to].type === 'reef' && s.seaCells?.reefHit?.[e.code] !== s.round ? seaNumbers(v.r).reefDamage : 0;
      const val = score(w) - base + reef * 1.2;
      if (val >= gain && (!best || val > best.val)) best = { val, a: { type: 'sword', ship: m.code, target: e.code, to } };
    }
  }
  return best?.a ?? null;
}
