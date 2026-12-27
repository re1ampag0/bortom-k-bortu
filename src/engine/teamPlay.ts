// «Вклад в команду» and «Ключевые моменты» (docs/ideas/online-features.md, ideas 18 and 19): after the game, what the
// allies did for each other and how the battle turned. Pure functions over the record (setup + actions, replayed): the
// events say who did what, the same record gives the same sheet everywhere. Shown after the end, when every card is open;
// nothing is read that the end of the game does not show anyway.
import { replay, type MatchSetup } from './match';
import { cardByCode, shipData, type Action, type GameState } from './state';
import type { GameData, Side } from './types';

export interface TeamPlay {
  /** Cards given to the ally («Передать карту», RULES.md 8.2). */
  passed: number;
  /** Joint Volleys: the second ship fired at the first one's target (+1, RULES.md 10.7). */
  joint: number;
  /** Reactions a ship played while the enemy's Volley or card aimed at its ally. */
  guarded: number;
  /** Cards and Charges the captain of a sunk ship played for the ally's ship (RULES.md 17.3). */
  captain: number;
  /** Regroups of the team (RULES.md 8.3). */
  regroups: number;
}

export type MomentKind = 'first' | 'best' | 'sunk' | 'legend' | 'jack' | 'lead';

export interface Moment {
  kind: MomentKind;
  round: number;
  /** The team the moment is good for. */
  side: Side;
  /** Index of the action in the record (for a replay); -1 — the start. */
  action: number;
  text: string;
}

export interface CurvePoint {
  round: number;
  /** The team whose turn just ended. */
  turn: Side;
  /** The Hull of each team as a share of its starting Hull, 0..1 (sunk ships count 0). */
  hull: Record<Side, number>;
}

export interface TeamReport {
  team: Record<Side, TeamPlay>;
  moments: Moment[];
  /** After each turn: who was ahead by the Hull. */
  curve: CurvePoint[];
}

const other = (side: Side): Side => (side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ');
const empty = (): TeamPlay => ({ passed: 0, joint: 0, guarded: 0, captain: 0, regroups: 0 });

function hullShare(data: GameData, s: GameState): Record<Side, number> {
  const out = { ПИРАТЫ: 0, КОМПАНИЯ: 0 } as Record<Side, number>;
  for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]) {
    const ships = Object.values(s.ships).filter((x) => x.side === side);
    const start = ships.reduce((n, x) => n + shipData(data, x.code).hull, 0);
    const now = ships.reduce((n, x) => n + (x.sunk ? 0 : x.tracks.hull), 0);
    out[side] = start > 0 ? now / start : 0;
  }
  return out;
}

/** The team play and the key moments of a finished (or any) game. */
export function teamReport(data: GameData, setup: MatchSetup, actions: Action[]): TeamReport {
  const team: Record<Side, TeamPlay> = { ПИРАТЫ: empty(), КОМПАНИЯ: empty() };
  const moments: Moment[] = [];
  const curve: CurvePoint[] = [];
  const nick = (code: string) => `«${shipData(data, code).nick}»`;
  const dative = (code: string) => `«${shipData(data, code).nickDative}»`;
  let firstDone = false;
  let best: Moment & { damage: number } = { kind: 'best', round: 0, side: 'ПИРАТЫ', action: -1, text: '', damage: 0 };
  let leader: Side | null = null;
  // Who hit a ship last (for «потоплен…»): the shooter of the Volley or the ship of the card.
  const lastBy: Record<string, string | null> = {};
  let source: string | null = null;

  replay(data, setup, actions, ({ before, after, events }, index) => {
    const round = after.round;
    for (const e of events) {
      switch (e.type) {
        case 'passed':
          team[before.ships[e.seat].side].passed++;
          break;
        case 'regrouped':
          team[e.side].regroups++;
          break;
        case 'volley':
          source = e.ship;
          if (e.joint) team[after.ships[e.ship].side].joint++;
          break;
        case 'cardPlayed':
          source = e.ship;
          if (e.seat !== e.ship && after.ships[e.seat]?.sunk) team[after.ships[e.seat].side].captain++;
          break;
        case 'legendPlayed': {
          source = e.seat;
          const side = after.ships[e.seat].side;
          moments.push({ kind: 'legend', round, side, action: index, text: `Раунд ${round}: ${nick(e.seat)} — Легенда «${cardByCode(data, e.card).name}»` });
          break;
        }
        case 'reaction': {
          // The Volley or card being answered aims at the ally of the ship that reacts: it guards the ally.
          const aim = before.volley?.target ?? before.card?.target ?? null;
          if (aim && aim !== e.ship && before.ships[aim]?.side === before.ships[e.ship].side) team[before.ships[e.ship].side].guarded++;
          break;
        }
        case 'hit': {
          lastBy[e.target] = e.ship;
          const side = after.ships[e.ship].side;
          if (!firstDone && e.damage > 0) {
            firstDone = true;
            moments.push({ kind: 'first', round, side, action: index, text: `Раунд ${round}: первый урон — ${nick(e.ship)} по ${dative(e.target)}, ${e.damage}` });
          }
          if (e.damage > best.damage) {
            best = { kind: 'best', round, side, action: index, damage: e.damage, text: `Раунд ${round}: самый сильный Залп — ${nick(e.ship)} по ${dative(e.target)}, ${e.damage}` };
          }
          break;
        }
        case 'damage':
          // Damage of the enemy's Volley or card; a Fire at the start of a turn or the sea has no enemy ship behind it.
          lastBy[e.ship] = source && after.ships[source] && after.ships[source].side !== after.ships[e.ship].side ? source : null;
          break;
        case 'turnStarted':
          source = null;
          break;
        case 'jackEscaped':
          moments.push({ kind: 'jack', round, side: after.ships[e.ship].side, action: index, text: `Раунд ${round}: ${nick(e.ship)} ускользнула от гибели — «Джек ускользает»` });
          break;
        case 'sunk': {
          const by = lastBy[e.ship];
          const side = other(after.ships[e.ship].side);
          moments.push({ kind: 'sunk', round, side, action: index, text: `Раунд ${round}: корабль ${nick(e.ship)} потоплен${by ? `, последний удар: ${nick(by)}` : ''}` });
          break;
        }
        case 'turnEnded': {
          const hull = hullShare(data, after);
          curve.push({ round: before.round, turn: e.side, hull });
          // A team is ahead when its share of the Hull is greater by LEAD_GAP: small swings are not a turn of the battle.
          const gap = hull.ПИРАТЫ - hull.КОМПАНИЯ;
          const ahead: Side | null = gap >= LEAD_GAP ? 'ПИРАТЫ' : -gap >= LEAD_GAP ? 'КОМПАНИЯ' : null;
          if (ahead && leader && ahead !== leader) {
            moments.push({ kind: 'lead', round: before.round, side: ahead, action: index, text: `Раунд ${before.round}: перелом — по Корпусу ${ahead === 'ПИРАТЫ' ? 'впереди Пираты' : 'впереди Компания'}` });
          }
          if (ahead) leader = ahead;
          source = null;
          break;
        }
      }
    }
  });
  if (best.damage > 0) moments.push(best);
  moments.sort((a, b) => a.action - b.action || order(a.kind) - order(b.kind));
  return { team, moments, curve };
}

/** The share of the starting Hull a team must be ahead by for «перелом». */
export const LEAD_GAP = 0.1;

const ORDER: MomentKind[] = ['first', 'best', 'legend', 'jack', 'sunk', 'lead'];
const order = (k: MomentKind) => ORDER.indexOf(k);

/** «Вклад в команду» of a side in words, without the zeros: «2 карты союзнику · 1 совместный Залп». */
export function teamPlayLine(p: TeamPlay): string {
  const parts: string[] = [];
  const word = (n: number, one: string, few: string, many: string) => {
    const m10 = n % 10;
    const m100 = n % 100;
    return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
  };
  if (p.passed) parts.push(`${p.passed} ${word(p.passed, 'карта', 'карты', 'карт')} союзнику`);
  if (p.joint) parts.push(`${p.joint} ${word(p.joint, 'совместный Залп', 'совместных Залпа', 'совместных Залпов')}`);
  if (p.guarded) parts.push(`${p.guarded} ${word(p.guarded, 'Реакция', 'Реакции', 'Реакций')} за союзника`);
  if (p.captain) parts.push(`${p.captain} ${word(p.captain, 'карта', 'карты', 'карт')} капитана за союзника`);
  if (p.regroups) parts.push(`${p.regroups} ${word(p.regroups, 'Перестроение', 'Перестроения', 'Перестроений')}`);
  return parts.length > 0 ? parts.join(' · ') : 'каждый сражался сам';
}

export interface DemoScore {
  score: number;
  /** Why: the parts of the score in words. */
  parts: string[];
}

/**
 * How good a game is to show (the demo video, the exam): turns of the battle, Legends, «Джек ускользает», a ship lost
 * by each team, a close end, a length of 4–7 rounds. For choosing the seed of «Матч ботов» (scripts/fichi-demo-seeds.ts);
 * the weights are a taste, not a rule.
 */
export function demoScore(report: TeamReport, rounds: number): DemoScore {
  const parts: string[] = [];
  let score = 0;
  const add = (n: number, why: string) => {
    if (n === 0) return;
    score += n;
    parts.push(`${why} ${n > 0 ? '+' : ''}${n}`);
  };
  const count = (k: MomentKind) => report.moments.filter((m) => m.kind === k).length;
  add(3 * count('lead'), 'переломы');
  add(3 * count('legend'), 'Легенды');
  add(4 * count('jack'), 'Джек ускользает');
  const lost = new Set(report.moments.filter((m) => m.kind === 'sunk').map((m) => m.side));
  add(lost.size === 2 ? 3 : 0, 'обе команды топили');
  const end = report.curve.at(-1);
  if (end) add(Math.round(5 * (1 - Math.abs(end.hull.ПИРАТЫ - end.hull.КОМПАНИЯ))), 'близкий конец');
  add(rounds >= 4 && rounds <= 7 ? 3 : rounds > 8 ? -2 * (rounds - 8) : 0, `раундов ${rounds}`);
  return { score, parts };
}
