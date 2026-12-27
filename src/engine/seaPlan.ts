// «Видно до хода» (docs/tasks/pole.md, 2): what a move on the sea map brings, before it is made — the damage of each Volley
// from the new place, what the move itself costs or gives, where the ship ends the turn (a current, a whirlpool) and what
// the enemy answers if it stays where it is. Every number is a dry run of the engine (tryAction, previewVolley) on the
// open numbers: no card of any hand is read, so it works on a player's view.
import { previewVolley, tryAction, type VolleyPreview } from './hints';
import { runQueue } from './queue';
import { createRng } from './rng';
import { fortFor, galleonFor, seaEndTurn } from './seaPlay';
import { aliveShips, firstSide, newTurn, otherSide, type Action, type GameEvent, type GameState } from './state';
import type { GameData, Side } from './types';

/** Enough Powder to declare any Volley: the preview tells what the Guns do from here, the button tells whether it can be paid. */
const POWDER = 8;

/** The state as if `side` were on turn with nothing decided; its own turn keeps what was done in it. */
function onTurn(s: GameState, side: Side): GameState {
  const t = structuredClone(s);
  if (t.active !== side) {
    t.active = side;
    t.turn = newTurn();
    for (const x of aliveShips(t, side)) if (x.submerged) Object.assign(x, { submerged: false, surfaced: true });
  }
  t.pending = null;
  t.volley = null;
  t.card = null;
  t.queue = [];
  t.teams[side].powder = Math.max(POWDER, t.teams[side].powder);
  return t;
}

/** The Volleys `code` has from where it stands, by target; a target out of reach is left out. */
export function seaShots(s: GameState, data: GameData, code: string): Map<string, VolleyPreview> {
  const out = new Map<string, VolleyPreview>();
  const ship = s.ships[code];
  if (!ship || ship.sunk) return out;
  const t = onTurn(s, ship.side);
  for (const e of aliveShips(t, otherSide(ship.side))) {
    const p = previewVolley(t, data, { ship: code, target: e.code });
    if (p.ok && p.target === e.code) out.set(e.code, p);
  }
  return out;
}

export type SeaStep = Extract<Action, { type: 'bfMove' | 'seaTurn' }>;

/** What the sea does with the ship when its team ends the turn. */
export interface SeaEnd {
  /** Where the ship ends the turn, when the sea carries it on, or null. */
  to: number | null;
  /** The whirlpool takes it (it did not sail), not a current. */
  whirl: boolean;
  /** What it loses there. */
  hull: number;
  sails: number;
}

export interface SeaPlan {
  action: SeaStep;
  /** The state right after the move (reefs and wreckage counted). */
  after: GameState;
  from: number;
  to: number;
  end: SeaEnd;
  /** What the way costs or gives. */
  hull: number;
  sails: number;
  powder: number;
  shots: Map<string, VolleyPreview>;
  /** The enemy's Volleys at this ship in their turn, if they do not move. */
  answers: Map<string, number>;
  /** From here it may raise the flag instead of its Volley. */
  flag: 'fort' | 'galleon' | null;
}

/** The state after the sea has moved the ships at the end of the turn of `side`, with what it cost them. */
function endOfTurn(s: GameState, data: GameData, side: Side): { state: GameState; whirled: Set<string> } {
  const state = structuredClone(s);
  state.queue = [];
  state.pending = null;
  const ctx = { s: state, data, rng: createRng(1), events: [] as GameEvent[] };
  seaEndTurn(ctx, side);
  runQueue(ctx);
  return { state, whirled: new Set(ctx.events.flatMap((e) => (e.type === 'seaMoved' && e.reason === 'whirl' ? [e.ship] : []))) };
}

const endOf = (from: GameState, end: ReturnType<typeof endOfTurn>, code: string): SeaEnd => {
  const [a, b] = [from.ships[code], end.state.ships[code]];
  return { to: a.pos === b.pos ? null : b.pos, whirl: end.whirled.has(code), hull: b.tracks.hull - a.tracks.hull, sails: b.tracks.sails - a.tracks.sails };
};

/** What waits for a ship at the end of this turn, if it stays as it is now. */
export function seaStay(s: GameState, data: GameData, code: string): SeaEnd {
  return endOf(s, endOfTurn(s, data, s.ships[code].side), code);
}

/** The plan of one move (or a turn on the spot), or null when the rules do not allow it now. */
export function seaPlan(s: GameState, data: GameData, action: SeaStep): SeaPlan | null {
  const r = tryAction(s, action, data);
  if (!r.ok || r.state === s) return null;
  const was = s.ships[action.ship];
  const ship = r.state.ships[action.ship];
  const side = was.side;
  const end = endOfTurn(r.state, data, side);
  const later = structuredClone(end.state);
  // The team that moves second is answered in the next round: its sea card is not known yet.
  if (side !== firstSide(s) && later.sea) later.sea.current = null;
  const answers = new Map<string, number>();
  for (const e of aliveShips(later, otherSide(side))) {
    const p = seaShots(later, data, e.code).get(action.ship);
    if (p) answers.set(e.code, p.damage);
  }
  return {
    action,
    after: r.state,
    from: was.pos,
    to: ship.pos,
    end: endOf(r.state, end, action.ship),
    hull: ship.tracks.hull - was.tracks.hull,
    sails: ship.tracks.sails - was.tracks.sails,
    powder: r.state.teams[side].powder - s.teams[side].powder,
    shots: seaShots(r.state, data, action.ship),
    answers,
    flag: galleonFor(r.state, ship) ? 'galleon' : fortFor(r.state, ship) !== null ? 'fort' : null,
  };
}
