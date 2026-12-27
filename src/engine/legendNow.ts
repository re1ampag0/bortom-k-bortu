// «Легенда рядом» (docs/tasks/fishki-sayta.md, item 3; proba «legenda-ryadom»): what the Legend of a ship is worth right now —
// its charge (the Powder of the team or the Souls) and what it would do to the ships on the table. Counted from the
// numbers of the card and the open tracks only, so it is the same for the enemy's ship and tells nothing hidden.
import { cardByCode, seaCardByCode, shipData, TRACK_MIN, TRACK_NAME, type GameState } from './state';
import { LEGENDY_TEXT } from './legendy';
import type { GameData, Side, Track } from './types';

export interface LegendNow {
  /** The ship's own Legend, or the one the team shares (rules under a flag). */
  kind: 'ship' | 'team';
  name: string;
  /** Null when it costs nothing to say: played, or its ship is on the bottom. */
  charge: { have: number; need: number; what: 'Порох' | 'Души' | 'Заряд' } | null;
  ready: boolean;
  /** «Готова», «Не хватает: Порох 1 из 3», «Уже сыграна». */
  status: string;
  /** What it does now, a line for each ship or one line why it does nothing. */
  now: string[];
}

type Op = (string | number)[];

/** The damage of an order's ops to one ship: the same way as dealDamage (what a track cannot take goes to the Hull). */
function hit(tracks: Record<Track, number>, ops: Op[], moon: number): Record<Track, number> {
  const t = { ...tracks };
  for (const [op, , track, n] of ops) {
    if (op !== 'dmg' || t.hull <= 0) continue;
    const key = track as Track;
    const dmg = Math.max(0, Number(n) - (key === 'crew' ? moon : 0));
    const take = Math.min(dmg, t[key] - TRACK_MIN[key]);
    t[key] -= take;
    if (key !== 'hull') t.hull = Math.max(0, t.hull - (dmg - take));
  }
  return t;
}

const TRACKS: Track[] = ['hull', 'sails', 'guns', 'crew'];

/** The Legend of the ship as things stand. Null — the game is played without Legends or the ship never had one. */
export function legendNow(s: GameState, data: GameData, code: string, played = false): LegendNow | null {
  const ship = s.ships[code];
  // with the Legends of the teams the ships have none of their own
  if (!data.legends[code] || s.leg) return null;
  const card = cardByCode(data, `${code}-Л`);
  const nick = (x: string) => `«${shipData(data, x).nick}»`;
  const base = { kind: 'ship' as const, name: card.name };
  if (ship.sunk && !ship.legend) return { ...base, charge: null, ready: false, status: played ? 'Уже сыграна' : 'Ушла на дно вместе с кораблём', now: [] };
  if (!ship.legend) return { ...base, charge: null, ready: false, status: played ? 'Уже сыграна' : 'Не в игре', now: [] };
  const soul = (card.soul ?? 0) > 0;
  const need = soul ? card.soul! : card.cost;
  const have = soul ? ship.souls : s.teams[ship.side].powder;
  const what = soul ? ('Души' as const) : ('Порох' as const);
  const charge = { have, need, what };
  const ready = have >= need;
  const status = ready ? (soul ? 'Душ хватает' : 'Пороха хватает') : `Не хватает: ${what} ${have} из ${need}`;
  if (card.fx.r === 'escape') {
    const now = ready
      ? [`Если сейчас потопят, ${nick(code)} уцелеет: Корпус станет ${data.rules.jackHull}, корабли команды поменяются местами`]
      : [`Если потопят сейчас, не спасёт: нужно ${need} Пороха в Трюме в этот миг`];
    return { ...base, charge, ready, status, now };
  }
  const ops = (card.fx.ops ?? []) as Op[];
  const enemies = Object.values(s.ships).filter((x) => x.side !== ship.side && !x.sunk && !x.submerged && !x.burning);
  const bottle = ops.find((op) => op[0] === 'bottle');
  const now: string[] = [];
  if (bottle) {
    const max = Number(bottle[1]);
    const weak = enemies.filter((x) => x.tracks.hull <= max);
    if (weak.length > 0) now.push(...weak.map((x) => `${nick(x.code)}: потопит сразу`));
    else now.push(`Пока некого: ${enemies.map((x) => `у ${genitive(data, x.code)} Корпус ${x.tracks.hull}`).join(', ') || 'целей нет'}, а нужно ${max} или меньше`);
  } else if (ops.length > 0 && ops.every((op) => op[0] === 'dmg')) {
    const moon = s.sea?.current && seaCardByCode(data, s.sea.current).key === 'moon' ? data.rules.seaMoon : 0;
    const one = ops.some((op) => op[1] === 'any');
    for (const x of enemies) {
      const t = hit(x.tracks, ops, moon);
      const parts = TRACKS.filter((k) => t[k] !== x.tracks[k]).map((k) => `${TRACK_NAME[k]} ${x.tracks[k]} → ${t[k]}`);
      now.push(`${nick(x.code)}: ${t.hull <= 0 ? 'потопит' : parts.join(', ') || 'без урона'}`);
    }
    if (one && enemies.length > 1) now.push('Одна цель на выбор');
    if (enemies.length === 0) now.push('Пока некого: целей нет');
  }
  return { ...base, charge, ready, status, now };
}

/** «Мести», «Индевора»: the genitive the data has not got (only the four ships of the game). */
function genitive(data: GameData, code: string): string {
  const nick = shipData(data, code).nick;
  const out = /ец$/.test(nick) ? nick.replace(/ец$/, 'ца') : /а$/.test(nick) ? nick.replace(/а$/, 'ы') : /ь$/.test(nick) ? nick.replace(/ь$/, 'и') : `${nick}а`;
  return `«${out}»`;
}

/**
 * The place of the Legend of the team (rules under a flag, Redesign.legend2): its charges and what they are enough for.
 * Null — the main game, where every ship has its own.
 */
export function teamLegendNow(s: GameState, side: Side): LegendNow | null {
  if (s.leg) {
    // the proba «Командные Легенды» (legendy.ts): one Legend of the team, its scale, what it does in one line
    const text = LEGENDY_TEXT[s.leg.pick[side]];
    const [n, need] = [s.leg.scale[side], s.leg.need[side]];
    return { kind: 'team', name: `Легенда команды «${text.name}»`, charge: { have: n, need, what: 'Заряд' }, ready: n >= need, status: 'Готова', now: [`${text.big}. ${text.who}`] };
  }
  const r = s.redesign?.legend2;
  if (!r) return null;
  const have = s.r2?.charges?.[side] ?? 0;
  const ready = have >= r.weak;
  const status = have >= r.full ? 'Заряжена полностью' : ready ? `Готова слабая, полная с ${r.full}` : `Копится: слабая с ${r.weak}, полная с ${r.full}`;
  return { kind: 'team', name: 'Легенда команды', charge: { have, need: ready ? r.full : r.weak, what: 'Заряд' }, ready, status, now: [] };
}
