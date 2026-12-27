// «Что даст Перестроение» (docs/ideas/online-features.md, idea 6): nobody used the Regroup at the living games — it
// was not seen what it gives. The preview compares, before and after the swap: the best Volley of each own ship now,
// and the strongest Volley each enemy ship may give at each own ship in the enemy's next turn. Every number is a dry
// run of the engine (tryAction), so the rules and the flags of Redesign are the engine's. Volleys are counted without
// Charges and Reactions — the cards in the hands are not read, so the preview works on a player's view and tells the
// enemy nothing it does not know.
import { previewVolley, tryAction } from './hints';
import { aliveShips, newTurn, otherSide, shipData, TRACK_NAME, type GameState } from './state';
import type { GameData, Side } from './types';
import { manoeuvreName } from './movePreview';

export interface Shot {
  /** The ship that fires and its target. */
  shooter: string;
  target: string;
  damage: number;
  diagonal: boolean;
}

export interface ShipChange {
  ship: string;
  before: Shot | null;
  after: Shot | null;
}

export type RegroupPreview =
  | {
      ok: true;
      /** Powder the swap costs (0 — free). */
      cost: number;
      /** The best Volley of each own ship this turn: before and after the swap (the swap's Powder is paid). */
      ours: ShipChange[];
      /** The strongest enemy Volley at each own ship in the enemy's next turn: before and after the swap. */
      theirs: ShipChange[];
      /** The preview in words, one line a ship. */
      lines: string[];
    }
  | { ok: false; reason: string };

const best = (shots: Shot[]): Shot | null => shots.reduce<Shot | null>((m, x) => (!m || x.damage > m.damage ? x : m), null);

/** The best Volley each ship of the team on turn may give now, without a Charge. */
function ownShots(s: GameState, data: GameData, side: Side): Map<string, Shot | null> {
  const out = new Map<string, Shot | null>();
  for (const ship of aliveShips(s, side)) {
    const shots: Shot[] = [];
    if ((s.turn.volleys[ship.code] ?? 0) === 0) {
      for (const enemy of aliveShips(s, otherSide(side))) {
        const p = previewVolley(s, data, { ship: ship.code, target: enemy.code });
        if (p.ok) shots.push({ shooter: ship.code, target: p.target, damage: p.damage, diagonal: p.diagonal });
      }
    }
    out.set(ship.code, best(shots));
  }
  return out;
}

/**
 * The enemy's next turn as far as the open numbers tell: the enemy is on turn, nothing done yet, a Powder for a Volley,
 * a Dutchman under water surfaces (RULES.md 14.8). The sea card stays the current one.
 */
function enemyTurn(s: GameState, side: Side): GameState {
  const t = structuredClone(s);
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

/** The strongest Volley of any enemy ship at each own ship in the enemy's next turn, without a Charge. */
function threats(s: GameState, data: GameData, side: Side): Map<string, Shot | null> {
  const t = enemyTurn(s, side);
  const out = new Map<string, Shot | null>();
  for (const own of aliveShips(s, side)) {
    const shots: Shot[] = [];
    for (const enemy of aliveShips(t, otherSide(side))) {
      const p = previewVolley(t, data, { ship: enemy.code, target: own.code });
      if (p.ok && p.target === own.code) shots.push({ shooter: enemy.code, target: own.code, damage: p.damage, diagonal: p.diagonal });
    }
    out.set(own.code, best(shots));
  }
  return out;
}

const nick = (data: GameData, code: string) => `«${shipData(data, code).nick}»`;
const dative = (data: GameData, code: string) => `«${shipData(data, code).nickDative}»`;
const genitive = (data: GameData, code: string) => `«${shipData(data, code).nickGenitive}»`;

function shotWords(data: GameData, x: Shot | null, by: 'target' | 'shooter'): string {
  if (!x) return 'нет';
  const who = by === 'target' ? `по ${dative(data, x.target)}` : `от ${genitive(data, x.shooter)}`;
  return `${x.damage} ${who}${x.diagonal ? ', диагональ' : ''}`;
}

/** What the Regroup of the team on turn changes, or why it is not possible now. */
export function regroupPreview(s: GameState, data: GameData, side: Side): RegroupPreview {
  // In the set 09.12 the same swap is the manoeuvre («Манёвр», free between Volleys); on a field — movePreview.
  if (s.active !== side) return { ok: false, reason: `${manoeuvreName(s)} — только в свой ход` };
  const r = tryAction(s, { type: 'regroup', side }, data);
  if (!r.ok) return r;
  if (r.state === s) return { ok: false, reason: `${manoeuvreName(s)} нельзя посчитать заранее` };
  const after = r.state;
  const cost = Math.max(0, s.teams[side].powder - after.teams[side].powder);
  const [ob, oa] = [ownShots(s, data, side), ownShots(after, data, side)];
  const [tb, ta] = [threats(s, data, side), threats(after, data, side)];
  const ships = aliveShips(s, side).map((x) => x.code);
  const ours = ships.map((ship) => ({ ship, before: ob.get(ship) ?? null, after: oa.get(ship) ?? null }));
  const theirs = ships.map((ship) => ({ ship, before: tb.get(ship) ?? null, after: ta.get(ship) ?? null }));
  const lines: string[] = [];
  // What the swap itself costs the ships («Рифы»): the first thing to know.
  for (const code of ships) {
    const [b, a] = [s.ships[code].tracks, after.ships[code].tracks];
    const lost = (['hull', 'sails', 'guns', 'crew'] as const).filter((k) => a[k] !== b[k]).map((k) => `${TRACK_NAME[k]} ${b[k]} → ${a[k]}`);
    if (lost.length > 0) lines.push(`${nick(data, code)} при смене мест: ${lost.join(', ')}${after.ships[code].sunk ? ', утонет' : ''}`);
  }
  for (const x of ours) {
    if ((s.turn.volleys[x.ship] ?? 0) > 0) continue;
    lines.push(`${nick(data, x.ship)} стреляет: сейчас ${shotWords(data, x.before, 'target')} → после ${shotWords(data, x.after, 'target')}`);
  }
  for (const x of theirs) {
    lines.push(`По ${dative(data, x.ship)} в ход противника: сейчас до ${shotWords(data, x.before, 'shooter')} → после до ${shotWords(data, x.after, 'shooter')}`);
  }
  return { ok: true, cost, ours, theirs, lines };
}
