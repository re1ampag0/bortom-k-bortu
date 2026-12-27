// «Сигналы за столом» (docs/ideas/online-features.md, idea 1): what players say aloud at a real table — «бью сюда»,
// «нужен Порох», «перестроимся?» — as quick phrases and marks on the ships for a game by network. RULES.md 5.1: the
// team discusses its plans aloud, so by default everyone at the table sees a signal, the enemy too; the room setting
// «Сигналы только своей команде» (off by default) keeps them within the team — that changes 5.1 and waits for the
// author. A signal is outside the engine and the game record: it changes nothing in the game.
// Shared by the client and the server; no Node or browser API here.
import { shipData, type GameState } from '../engine/state';
import type { GameData, Side } from '../engine/types';

export type SignalKind = 'target' | 'save' | 'powder' | 'regroup' | 'first' | 'wait' | 'yes' | 'no' | 'reaction';

export interface SignalDef {
  /** The phrase as the player says it. */
  text: string;
  /** What the signal points at: an enemy ship, a ship of the own team, nothing. */
  target: 'enemy' | 'own' | null;
}

/** The phrases, in the order of the menu. */
export const SIGNALS: Record<SignalKind, SignalDef> = {
  target: { text: 'Бью сюда', target: 'enemy' },
  save: { text: 'Спасаем', target: 'own' },
  first: { text: 'Стреляю первым', target: null },
  powder: { text: 'Нужен Порох', target: null },
  regroup: { text: 'Перестроимся?', target: null },
  reaction: { text: 'Держу Реакцию', target: null },
  wait: { text: 'Подожди, думаю', target: null },
  yes: { text: 'Согласен', target: null },
  no: { text: 'Давай иначе', target: null },
};

export const SIGNAL_KINDS = Object.keys(SIGNALS) as SignalKind[];

/** Signals kept by the table and sent to the players: the last few. */
export const SIGNALS_KEPT = 6;

/** A player may send a signal not more often than this. */
export const SIGNAL_MS = 1500;

export interface Signal {
  /** Number of the signal in the game: the client shows each one once. */
  n: number;
  /** The seat that speaks (a ship code). */
  from: string;
  kind: SignalKind;
  /** The ship the signal points at, or null. */
  target: string | null;
  round: number;
}

/** Why the seats may not send this signal now, or null. `seats` are the seats of the person. */
export function signalRefusal(s: GameState, seats: readonly string[], from: unknown, kind: unknown, target: unknown): string | null {
  if (typeof from !== 'string' || !seats.includes(from) || !Object.hasOwn(s.ships, from)) return 'Это не ваш корабль';
  if (typeof kind !== 'string' || !Object.hasOwn(SIGNALS, kind)) return 'Нет такого сигнала';
  if (s.winner) return 'Партия окончена';
  const def = SIGNALS[kind as SignalKind];
  if (!def.target) return target == null ? null : 'Этот сигнал без цели';
  if (typeof target !== 'string' || !Object.hasOwn(s.ships, target)) return 'Выберите корабль';
  const side: Side = s.ships[from].side;
  const ship = s.ships[target];
  if (ship.sunk) return 'Этот корабль утонул';
  if (def.target === 'enemy' && ship.side === side) return 'Выберите вражеский корабль';
  if (def.target === 'own' && ship.side !== side) return 'Выберите корабль своей команды';
  return null;
}

/** The signal in words: «„Месть“: Бью сюда → „Индевор“». */
export function signalText(data: GameData, signal: Signal): string {
  const nick = (code: string) => `«${shipData(data, code).nick}»`;
  const def = SIGNALS[signal.kind];
  return `${nick(signal.from)}: ${def.text}${signal.target ? ` → ${nick(signal.target)}` : ''}`;
}

/** The signals one viewer gets: all of them, or with «только своей команде» only those of the viewer's team. */
export function signalsFor(s: GameState, signals: readonly Signal[], viewerSide: Side | null, secret: boolean): Signal[] {
  if (!secret) return [...signals];
  if (!viewerSide) return [];
  return signals.filter((x) => s.ships[x.from]?.side === viewerSide);
}
