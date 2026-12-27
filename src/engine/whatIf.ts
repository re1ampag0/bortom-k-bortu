// «А если бы?» (docs/ideas/fishki-sayta-27-12.md, idea 1; proba «sayt»): a finished game played on from any of its
// steps. The fork is an ordinary game whose record starts with the first `n` actions of the old one; what was then is
// kept in the setup (MatchSetup.fork), so the victory sheet can tell «Тогда» and «Теперь». Pure functions.
import { replay, type MatchRecord, type MatchSetup } from './match';
import type { Action, GameState, Winner } from './state';
import type { GameData, Side } from './types';

/** The game a fork was taken from. */
export interface Fork {
  /** Actions of the old game before the fork. */
  n: number;
  /** The round and the team of the fork. */
  round: number;
  turn: Side;
  /** How the old game ended. */
  winner: Winner;
  endRound: number;
}

/** Who plays the fork: a team against the bots, or both teams on one device. */
export type ForkSeat = Side | 'both';

export type Source = { setup: MatchSetup; actions: Action[] };

/**
 * The record of the fork after the first `n` actions of a finished game. Null — nothing to play there: the game was
 * over by then or has not ended at all. A fork of a fork keeps the first game's end: «Тогда» is what really happened.
 */
export function forkRecord(data: GameData, source: Source, n: number, seat: ForkSeat): MatchRecord | null {
  if (!Number.isInteger(n) || n < 0 || n >= source.actions.length) return null;
  let at: GameState | null = null;
  const end = replay(data, source.setup, source.actions, ({ after }, i) => {
    if (i === n - 1) at = after;
  });
  const start = at as GameState | null;
  if (!start || start.winner || !end.winner) return null;
  const fork: Fork = { n, round: start.round, turn: start.active, winner: source.setup.fork?.winner ?? end.winner, endRound: source.setup.fork?.endRound ?? end.round };
  const human = (side: Side) => (seat === 'both' || seat === side ? ('human' as const) : ('bot' as const));
  const { game, hints, bots, preset } = source.setup;
  // The server's pauses are for a network game only; the state itself does not depend on them.
  const { pauseEmptyWindows: _net, ...options } = game;
  void _net;
  return {
    format: 'bortom-k-bortu/match',
    version: 1,
    dataVersion: data.version,
    setup: { game: options, players: { ПИРАТЫ: human('ПИРАТЫ'), КОМПАНИЯ: human('КОМПАНИЯ') }, openHands: false, ...(hints ? { hints } : {}), ...(bots ? { bots } : {}), ...(preset ? { preset } : {}), fork },
    actions: source.actions.slice(0, n),
  };
}

const GEN: Record<Side, string> = { ПИРАТЫ: 'Пиратов', КОМПАНИЯ: 'Компании' };
const won = (w: Winner) => (w === 'НИЧЬЯ' ? 'ничья' : `победа ${GEN[w]}`);

/** «Развилка: раунд 3, ход Пиратов», «Тогда: победа Компании, раунд 5», «Теперь: …» (without `now` while it is played). */
export function forkLines(fork: Fork, now?: { winner: Winner; round: number }): string[] {
  const out = [`Развилка: раунд ${fork.round}, ход ${GEN[fork.turn]}`, `Тогда: ${won(fork.winner)}, раунд ${fork.endRound}`];
  if (now) out.push(`Теперь: ${won(now.winner)}, раунд ${now.round}`);
  return out;
}

/** «Судьба переписана» or not: the end of the fork beside the end of the old game. */
export function forkVerdict(fork: Fork, winner: Winner): string {
  if (winner !== fork.winner) return 'Судьба переписана';
  return winner === 'НИЧЬЯ' ? 'Снова ничья' : 'Вышло так же';
}

/** The state the fork starts from in one line for the challenge: «Пираты: «Месть» 4 · Компания: «Индевор» 7, «Голландец» 3». */
export function forkBoard(data: GameData, s: GameState): string {
  const side = (x: Side, name: string) => {
    const alive = Object.values(s.ships).filter((y) => y.side === x && !y.sunk);
    return `${name}: ${alive.map((y) => `«${data.ships.find((d) => d.code === y.code)!.nick}» Корпус ${y.tracks.hull}`).join(', ')}`;
  };
  return `${side('ПИРАТЫ', 'Пираты')} · ${side('КОМПАНИЯ', 'Компания')}`;
}
