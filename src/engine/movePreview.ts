// «Что даст Манёвр» (docs/ideas/online-features.md, feature 4, round 1 of the fleet): the Regroup goes away (window
// «Механики», docs/rules-2/itog.md) — the manoeuvre of the set 09.12 covers it, and on a field the ship moves by cells
// (field Д, kind 'grid3') or by zones (the sea map, kind 'sea'). This preview tells, for each move a ship of the team on
// turn may make now: its best Volley this turn before and after, the strongest enemy Volley at each own ship in the
// enemy's next turn before and after (the enemy may also move first — its best move is counted), and what the move
// itself costs or gives (oars, a reef, wreckage). Every number is a dry run of the engine (tryAction), so the rules and
// the flags of Redesign are the engine's; the cards in the hands are not read, so it works on a player's view.
//
// Without a field the manoeuvre of 09.12 is still the action `regroup` (free between Volleys): regroupPreview.ts tells
// it, and `manoeuvreName` gives the word for the screen.
import { fieldOf } from './field';
import { tryAction, previewVolley } from './hints';
import { createRng } from './rng';
import { isSea, seaEndTurn, seaMapOf } from './seaPlay';
import { aliveShips, newTurn, otherSide, shipData, type Action, type GameState } from './state';
import type { GameData, Side } from './types';
import type { Shot, ShipChange } from './regroupPreview';

/** One move of one ship and what it changes. */
export interface MoveOption {
  ship: string;
  to: number;
  /** The Pearl's own step on the field Д (`pearl: true` of the action). */
  pearl: boolean;
  /** Where to, for the screen: «зона Бухта Тортуги», «колонка 3». */
  place: string;
  /** Powder of the team: negative — paid (oars), positive — taken (wreckage). */
  powder: number;
  /** Hull the moving ship loses on the way (a reef), 0 — none. */
  hull: number;
  ours: ShipChange[];
  theirs: ShipChange[];
  /** Our best Volleys this turn minus the strongest enemy Volleys next turn, minus the Hull lost; higher is better. */
  score: number;
  lines: string[];
}

export type MovePreview =
  | {
      ok: true;
      /** The numbers if no ship moves (the score to beat). */
      stay: { ours: (Shot | null)[]; theirs: (Shot | null)[]; score: number };
      /** Every move the rules allow now, the best first. */
      moves: MoveOption[];
    }
  | { ok: false; reason: string };

/** The word for the change of places: «Манёвр» on a field and in the set 09.12, «Перестроение» in the main game. */
export function manoeuvreName(s: GameState): 'Манёвр' | 'Перестроение' {
  return fieldOf(s) || s.redesign?.maneuver || s.redesign?.noRegroup ? 'Манёвр' : 'Перестроение';
}

const best = (shots: Shot[]): Shot | null => shots.reduce<Shot | null>((m, x) => (!m || x.damage > m.damage ? x : m), null);
const sum = (shots: (Shot | null)[]) => shots.reduce((n, x) => n + (x?.damage ?? 0), 0);

/** Kinds of field where a ship moves by cells (the others — a marker or a hook — have no per-ship move). */
function movesByCells(s: GameState): boolean {
  const k = fieldOf(s)?.kind;
  return k === 'grid3' || k === 'sea';
}

/** The cells a move may go to (the engine tells which are allowed). */
function cellsOf(s: GameState): number[] {
  const n = isSea(s) ? seaMapOf(s).cells.length : 3;
  return Array.from({ length: n }, (_, i) => i);
}

/** The candidate move actions of one side now: each cell for each ship (and the Pearl's own step on the field Д). */
function candidates(s: GameState, side: Side): Extract<Action, { type: 'bfMove' }>[] {
  const out: Extract<Action, { type: 'bfMove' }>[] = [];
  const pearlStep = fieldOf(s)?.kind === 'grid3' && fieldOf(s)?.pearl === 'extra';
  for (const ship of aliveShips(s, side)) {
    for (const to of cellsOf(s)) {
      if (to === ship.pos) continue;
      out.push({ type: 'bfMove', side, ship: ship.code, to });
      if (pearlStep) out.push({ type: 'bfMove', side, ship: ship.code, to, pearl: true });
    }
  }
  return out;
}

/** The legal moves of the side now with the state after each (dry runs). */
function legalMoves(s: GameState, data: GameData, side: Side): { action: Extract<Action, { type: 'bfMove' }>; after: GameState }[] {
  const out: { action: Extract<Action, { type: 'bfMove' }>; after: GameState }[] = [];
  for (const action of candidates(s, side)) {
    const r = tryAction(s, action, data);
    if (r.ok && r.state !== s) out.push({ action, after: r.state });
  }
  return out;
}

/** The best Volley each ship of the side may give now, without a Charge (ships that fired this turn: none). */
function ownShots(s: GameState, data: GameData, side: Side): Map<string, Shot | null> {
  const out = new Map<string, Shot | null>();
  for (const ship of aliveShips(s, side)) {
    const shots: Shot[] = [];
    if ((s.turn.volleys[ship.code] ?? 0) === 0) {
      for (const enemy of aliveShips(s, otherSide(side))) {
        const p = previewVolley(s, data, { ship: ship.code, target: enemy.code });
        if (p.ok && p.target === enemy.code) shots.push({ shooter: ship.code, target: enemy.code, damage: p.damage, diagonal: p.diagonal });
      }
    }
    out.set(ship.code, best(shots));
  }
  return out;
}

/**
 * The enemy's next turn as far as the open numbers tell: our turn ends (on the sea map the currents carry our ships),
 * the enemy is on turn, nothing done yet, a Powder for a Volley, a Dutchman under water surfaces (RULES.md 14.8).
 */
function enemyTurn(s: GameState, data: GameData, side: Side): GameState {
  const t = structuredClone(s);
  if (isSea(t)) seaEndTurn({ s: t, data, rng: createRng(1), events: [] }, side);
  const enemy = otherSide(side);
  t.active = enemy;
  t.turn = newTurn();
  t.pending = null;
  t.volley = null;
  t.card = null;
  t.queue = [];
  t.teams[enemy].powder = Math.max(1, t.teams[enemy].powder);
  for (const ship of aliveShips(t, enemy)) {
    if (ship.submerged) Object.assign(ship, { submerged: false, surfaced: true });
  }
  return t;
}

/** The strongest Volley at each own ship in the enemy's next turn: from where the enemy stands or after its best move. */
function threats(s: GameState, data: GameData, side: Side): Map<string, Shot | null> {
  const t = enemyTurn(s, data, side);
  const enemy = otherSide(side);
  const states = [t, ...legalMoves(t, data, enemy).map((m) => m.after)];
  const out = new Map<string, Shot | null>();
  for (const own of aliveShips(s, side)) {
    const shots: Shot[] = [];
    for (const st of states) {
      for (const e of aliveShips(st, enemy)) {
        const p = previewVolley(st, data, { ship: e.code, target: own.code });
        if (p.ok && p.target === own.code) shots.push({ shooter: e.code, target: own.code, damage: p.damage, diagonal: p.diagonal });
      }
    }
    out.set(own.code, best(shots));
  }
  return out;
}

function place(s: GameState, to: number): string {
  if (!isSea(s)) return `колонка ${to + 1}`;
  const c = seaMapOf(s).cells[to];
  return c.label ? `зона «${c.label}»` : `зона ${c.id}`;
}

const nick = (data: GameData, code: string) => `«${shipData(data, code).nick}»`;
const dative = (data: GameData, code: string) => `«${shipData(data, code).nickDative}»`;
const genitive = (data: GameData, code: string) => `«${shipData(data, code).nickGenitive}»`;

function shotWords(data: GameData, x: Shot | null, by: 'target' | 'shooter'): string {
  if (!x) return 'нет';
  const who = by === 'target' ? `по ${dative(data, x.target)}` : `от ${genitive(data, x.shooter)}`;
  return `${x.damage} ${who}${x.diagonal ? ', на дистанции' : ''}`;
}

/**
 * What each move of the team on turn changes now (field Д and the sea map), the best first; or why no ship may move.
 * Without a field the manoeuvre is the Regroup: use regroupPreview.
 */
export function movePreview(s: GameState, data: GameData, side: Side): MovePreview {
  if (!movesByCells(s)) return { ok: false, reason: fieldOf(s) ? 'На этом поле корабли не ходят по клеткам' : 'Без поля Манёвр — это смена мест (regroupPreview)' };
  if (s.active !== side) return { ok: false, reason: 'Манёвр — только в свой ход' };
  const legal = legalMoves(s, data, side);
  if (legal.length === 0) {
    const first = candidates(s, side)[0];
    const r = first ? tryAction(s, first, data) : null;
    return { ok: false, reason: r && !r.ok ? r.reason : 'Ходить некуда' };
  }
  const ships = aliveShips(s, side).map((x) => x.code);
  const ob = ownShots(s, data, side);
  const tb = threats(s, data, side);
  const stayOurs = ships.map((x) => ob.get(x) ?? null);
  const stayTheirs = ships.map((x) => tb.get(x) ?? null);
  const moves: MoveOption[] = legal.map(({ action, after }) => {
    const oa = ownShots(after, data, side);
    const ta = threats(after, data, side);
    const hull = Math.max(0, s.ships[action.ship].tracks.hull - after.ships[action.ship].tracks.hull);
    const powder = after.teams[side].powder - s.teams[side].powder;
    const ours = ships.map((ship) => ({ ship, before: ob.get(ship) ?? null, after: oa.get(ship) ?? null }));
    const theirs = ships.map((ship) => ({ ship, before: tb.get(ship) ?? null, after: ta.get(ship) ?? null }));
    const score = sum(ours.map((x) => x.after)) - sum(theirs.map((x) => x.after)) - hull;
    const lines = [`${nick(data, action.ship)} → ${place(s, action.to)}${action.pearl ? ' (шаг «Жемчужины»)' : ''}`];
    if (powder < 0) lines.push(`Порох −${-powder} (вёсла)`);
    if (powder > 0) lines.push(`Порох +${powder} (обломки)`);
    if (hull > 0) lines.push(`Корпус −${hull} (риф)`);
    for (const x of ours) {
      if ((s.turn.volleys[x.ship] ?? 0) > 0) continue;
      lines.push(`${nick(data, x.ship)} стреляет: сейчас ${shotWords(data, x.before, 'target')} → после ${shotWords(data, x.after, 'target')}`);
    }
    for (const x of theirs) {
      lines.push(`По ${dative(data, x.ship)} в ход противника: сейчас до ${shotWords(data, x.before, 'shooter')} → после до ${shotWords(data, x.after, 'shooter')}`);
    }
    return { ship: action.ship, to: action.to, pearl: !!action.pearl, place: place(s, action.to), powder, hull, ours, theirs, score, lines };
  });
  moves.sort((a, b) => b.score - a.score);
  return { ok: true, stay: { ours: stayOurs, theirs: stayTheirs, score: sum(stayOurs) - sum(stayTheirs) }, moves };
}

/** Whether the ships of this field move by cells (field Д, the sea map): the Manoeuvre is a move, not a swap. */
export function fieldMoves(s: GameState): boolean {
  return movesByCells(s);
}

/** The ships of the side that may move now (each has at least one legal move; dry runs, stops at the first). */
export function movableShips(s: GameState, data: GameData, side: Side): string[] {
  if (!movesByCells(s) || s.active !== side) return [];
  const out: string[] = [];
  for (const ship of aliveShips(s, side)) {
    for (const to of cellsOf(s)) {
      if (to === ship.pos) continue;
      const r = tryAction(s, { type: 'bfMove', side, ship: ship.code, to }, data);
      if (r.ok && r.state !== s) {
        out.push(ship.code);
        break;
      }
    }
  }
  return out;
}

/** Whether a ship of the team on turn moved on the field this turn. */
export function hasMoved(s: GameState): boolean {
  return (s.turn.seaMoved?.length ?? 0) > 0 || (s.turn.bfMoves ?? 0) > 0;
}

/**
 * Short lines for one ship (the demo `?seaMap`, a tip next to the ship): its best moves against staying — its own best
 * Volley this turn and the strongest enemy Volley at it next turn. At most `limit` moves, the best first; `placeName` —
 * the screen's own names of the cells (by default «Зона «Бухта»» or «Зона k»).
 */
export function shipMoveLines(p: MovePreview, ship: string, limit = 3, placeName?: (cell: number) => string): string[] {
  if (!p.ok) return [];
  const mine = p.moves.filter((m) => m.ship === ship).slice(0, limit);
  if (mine.length === 0) return [];
  const words = (m: { ours: ShipChange[]; theirs: ShipChange[] }, when: 'before' | 'after') => {
    const o = m.ours.find((x) => x.ship === ship)?.[when];
    const t = m.theirs.find((x) => x.ship === ship)?.[when];
    return `Залп ${o ? `до ${o.damage}` : 'нет'}, по нему до ${t?.damage ?? 0}`;
  };
  const lines = [`Остаться: ${words(mine[0], 'before')}.`];
  for (const m of mine) {
    const extra = [m.hull > 0 ? `риф −${m.hull} Корпуса` : '', m.powder < 0 ? `вёсла −${-m.powder} Пороха` : '', m.powder > 0 ? `обломки +${m.powder} Пороха` : ''].filter(Boolean);
    const where = placeName ? placeName(m.to) : `${m.place[0].toUpperCase()}${m.place.slice(1)}`;
    lines.push(`${where}: ${words(m, 'after')}${extra.length ? `; ${extra.join(', ')}` : ''}.`);
  }
  return lines;
}
