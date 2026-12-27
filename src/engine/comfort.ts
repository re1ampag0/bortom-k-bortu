// «Фичи онлайн 2», item 7: conveniences of the player chosen by the player and the newbie (docs/ideas/online-features.md,
// № 28, 29, 33). Pure: read on the player's own view (viewFor), so nothing hidden is guessed; the numbers come from dry
// runs (tryAction) and from data, never from the code. Each one has a switch for the settings screen (src/net/comfort.ts).
import { damageResult, tryAction, unfiredShips } from './hints';
import { createRng } from './rng';
import { aliveShips, shipData, type Action, type GameState } from './state';
import type { Reminder } from './turnSteps';
import type { GameData, Side, Track } from './types';
import { volleyDamage } from './volley';

const nick = (data: GameData, code: string) => `«${shipData(data, code).nick}»`;
const powderWord = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'Порох' : 'Пороха'}`;

/**
 * № 29 «Сгорит Порох»: before «Ход окончен» — the Hold of the next turn of the team overflows the cap and the rest
 * burns (RULES.md 6.2). «до N»: the team may still pay in the other team's turn (Reactions), so N is the most.
 */
export function burnReminder(s: GameState, data: GameData, side: Side): Reminder | null {
  if (s.active !== side || s.winner || s.pending) return null;
  const burn = s.teams[side].powder + data.econ.income - data.econ.cap;
  if (burn <= 0) return null;
  return {
    key: 'burn',
    level: 'warn',
    text: `В начале следующего хода сгорит до ${powderWord(burn)}: в Трюме ${s.teams[side].powder}, придёт ${data.econ.income}, предел ${data.econ.cap}. Потратьте сейчас`,
    ships: [],
  };
}

/**
 * № 28 «Последний Порох»: the action leaves the Hold short of the Volley of an ally ship that has not fired yet.
 * Null when it does not, when the action is refused (the refusal says why) or when nobody else is left to fire.
 */
export function lastPowderWarning(s: GameState, data: GameData, side: Side, action: Action): string | null {
  // the shooter spends its own Volley now; a card's player still has its own ship's Volley to keep
  const actor = action.type === 'volley' ? action.ship : null;
  const waiting = unfiredShips(s, data, side).filter((x) => x !== actor);
  if (waiting.length === 0) return null;
  const r = tryAction(s, action, data);
  if (!r.ok) return null;
  const left = r.state.teams[side].powder;
  const short = waiting.filter((x) => !r.state.ships[x].sunk && left < shipData(data, x).volleyCost);
  if (short.length === 0) return null;
  const names = short.map((x) => nick(data, x)).join(' и ');
  return `После этого в Трюме ${left}: ${names} не хватит Пороха на Залп`;
}

/** What the Volley being answered does: its target, damage and track; null — no Volley of the window or cancelled. */
interface Strike {
  target: string;
  damage: number;
  track: Track;
}

/**
 * № 33 «Что даст Реакция»: the fate of the target of the Volley — «„Месть“ уцелеет: Корпус 5 → 2» or «„Месть“
 * утонет» — without a Reaction (card null) or after this one. The Volley's numbers are those of previewReaction.
 * Null outside a Volley's window «before», for a refused Reaction, or when the Reaction changes something else.
 */
export function reactionFate(s: GameState, data: GameData, seat: string, card: string | null): string | null {
  const p = s.pending;
  const v = s.volley;
  if (p?.kind !== 'reactions' || p.subject !== 'volley' || p.window === 'after' || !v || v.cancelled) return null;
  const ctx = (st: GameState) => ({
    s: st,
    data,
    rng: createRng(st.rng),
    events: [],
  });
  let strike: Strike | 'cancelled' | null;
  if (card === null) {
    strike = {
      target: v.target,
      damage: volleyDamage(ctx(s), v),
      track: v.track,
    };
  } else {
    const r = tryAction(s, { type: 'react', seat, card }, data);
    if (!r.ok) return null;
    const v2 = r.state.volley;
    strike = null;
    if (v2 && v2.shooter === v.shooter && r.state.pending?.kind === 'reactions') {
      strike = v2.cancelled
        ? 'cancelled'
        : {
            target: v2.target,
            damage: volleyDamage(ctx(r.state), v2),
            track: v2.track,
          };
    } else {
      for (const e of r.events) {
        if (e.type === 'volleyCancelled') strike = 'cancelled';
        else if (e.type === 'hit') strike = { target: e.target, damage: e.damage, track: e.track };
        if (strike) break;
      }
    }
  }
  if (strike === 'cancelled') return `Залп отменён: ${nick(data, v.target)} цел`;
  if (!strike) return null;
  const ship = s.ships[strike.target];
  if (!ship || !aliveShips(s, ship.side).some((x) => x.code === ship.code)) return null;
  const ch = damageResult(ship, strike.track, strike.damage);
  if (ch.hullTo <= 0) return `${nick(data, strike.target)} утонет`;
  return `${nick(data, strike.target)} уцелеет: Корпус ${ch.hullFrom} → ${ch.hullTo}`;
}
