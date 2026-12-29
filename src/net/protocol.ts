// Messages between the browser and the game server (docs/TZ.md, «Мультиплеер»). JSON over a WebSocket at /ws.
// Shared by the client (src/net/ws.ts) and the server (server/); no Node or browser API here.
import type { LogLine } from '../engine/log';
import type { MatchRecord, SideTotals } from '../engine/match';
import type { Action, GameEvent, GameState, LegendyKind, Variant } from '../engine/state';
import type { Side } from '../engine/types';
import type { Signal, SignalKind } from './signals';

/** A seat is a ship code: «Ж», «М», «И», «Г». */
export type Seat = string;

export interface RoomSettings {
  variant: Variant;
  sea: boolean;
  legends: boolean;
  /** «Союзники видят руки друг друга» (on by default). */
  allyHands: boolean;
  /** «Всё открыто» — for tests: every hand is seen by everybody. */
  allOpen: boolean;
  /** «Разрешить подсказки»: each player turns them on or off for themselves. */
  hints: boolean;
  /** Seconds the Reaction window waits at most; 0 — no timer (the default). */
  reactionTimer: number;
  /** A fixed seed (tests, repeating a game); null — random. Others than the creator get 0: all the decks follow from it. */
  seed: number | null;
  /**
   * «Сигналы только своей команде»: the enemy does not see the signals. Off by default — at a table the team talks
   * aloud (RULES.md 5.1); on changes that rule and waits for the author (src/net/signals.ts).
   */
  secretSignals: boolean;
  /**
   * «Морская карта» (window «Поле и мир», docs/rules-2/sea-map.md): the id of the sea map the game is played on —
   * «open-sea», «archipelago», «fort-strait» or «random-<n>»; null — the ordinary table with places (the default).
   */
  seaMap: string | null;
  /** Ids of the «Пробы» the game is played with (src/engine/proby.ts); [] — the main game (the default). */
  proby: string[];
  /** Proba «Командные Легенды»: the Legend each team has taken; {} — the first of its list. */
  legendy: Partial<Record<Side, LegendyKind>>;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  variant: 'standard',
  sea: true,
  legends: true,
  allyHands: true,
  allOpen: false,
  hints: true,
  reactionTimer: 0,
  seed: null,
  secretSignals: false,
  seaMap: null,
  proby: [],
  legendy: {},
};

export interface SeatInfo {
  /** The player sitting there, or null. */
  player: string | null;
  name: string | null;
  /** A bot plays the seat (from the start, or replacing a player who left). */
  bot: boolean;
  /** The player is connected. */
  online: boolean;
  /** A bot plays for a player who left; the player takes the seat back when they return. */
  replaced: boolean;
}

export type Phase = 'lobby' | 'placement' | 'game';

export interface RoomInfo {
  code: string;
  phase: Phase;
  creator: string;
  creatorOnline: boolean;
  settings: RoomSettings;
  seats: Record<Seat, SeatInfo>;
  /** Names of the players without a seat. */
  spectators: string[];
  you: { id: string; name: string; seats: Seat[]; creator: boolean };
  /** The coin's verdict in words. */
  coin: string | null;
  /** Teams that finished the secret placement. */
  placed: Side[];
  /**
   * People who ask to take the seats of a player who is gone — the same player on another device: only for those who
   * decide it. Absent from old servers.
   */
  claims?: { id: string; name: string; seats: Seat[] }[];
  /** The seats this player asked for and waits; null — none. */
  claimed?: Seat[] | null;
  /** Seats that were this player's until another device took them: the player takes them back without asking. */
  yours?: Seat[];
  /** The number of the game in the room: «Реванш» starts the next one. */
  match: number;
  /** «Реванш» after the end of the game: how many people agreed of how many, and whether you did; null — no vote now. */
  rematch: { agreed: number; need: number; you: boolean } | null;
  /**
   * The preset of the server the room plays on (chosen at its creation); null — the main data. The client loads its data
   * by GET /presets/:name and keeps it by the hash.
   */
  preset: { name: string; hash: string } | null;
}

/**
 * A Charge the captain of a sunk ship offers for the Volley of the ally's ship played by another person (RULES.md
 * 17.3): the ally fires and decides whether to take it. Kept by the server outside the engine; seen only by the team.
 */
export interface ChargeOffer {
  /** The captain's seat (the sunk ship). */
  from: Seat;
  /** The ally's ship that fires. */
  to: Seat;
  card: string;
}

/** The last action as the player may see it: for the toast «Ход Пиратов: …» and the highlights. */
export interface LastSeen {
  action: Action;
  by: 'human' | 'bot';
  events: GameEvent[];
}

export interface GameInfo {
  view: GameState;
  /** Number of actions the player knows of: sent back as `at` with a press, so a late one is told from a timely one. */
  actions: number;
  /** New log lines start at this index of the player's log. */
  logFrom: number;
  log: LogLine[];
  last: LastSeen | null;
  /** The last few actions with their numbers (the table shows each one; a message may carry several). */
  recent: (LastSeen & { n: number })[];
  /** Seats played by bots now. */
  bots: Seat[];
  /** Seats that pressed «Ход окончен» this turn. */
  ready: Seat[];
  /** Seats whose players voted «Сдаться». */
  concede: Seat[];
  /** The captains' offers of a Charge for the ally's Volley: only the player's team (others get []). */
  offers: ChargeOffer[];
  /** Damage and Powder of each team, when the game is over. */
  totals: Record<Side, SideTotals> | null;
  /** «Сигналы за столом»: the last few, as the player may see them (src/net/signals.ts). Absent from old servers. */
  signals?: Signal[];
}

export type ClientMsg = { id?: number } & (
  | { t: 'hello'; token: string }
  | { t: 'create'; name: string; settings?: Partial<RoomSettings>; preset?: string }
  | { t: 'join'; code: string; name: string }
  | { t: 'sit'; seat: Seat }
  | { t: 'stand'; seat: Seat }
  | { t: 'bot'; seat: Seat; on: boolean }
  | { t: 'settings'; settings: Partial<RoomSettings> }
  | { t: 'coin' }
  | { t: 'start' }
  | { t: 'place'; side: Side; positions: [string, string] }
  /** `at` — GameInfo.actions of the screen the player pressed on (absent from old clients). */
  | { t: 'act'; action: Action; at?: number; match?: number }
  | { t: 'ready'; plans?: string[]; at?: number; match?: number }
  | { t: 'unready' }
  | { t: 'concede'; on: boolean }
  /** The captain of a sunk ship offers a Charge for the ally's Volley (the ally fires); a new offer replaces the old. */
  | { t: 'offer'; seat: Seat; card: string }
  /** The captain withdraws the offer. */
  | { t: 'unoffer'; seat: Seat }
  | { t: 'remind' }
  /** «Сигналы за столом»: a phrase of `seat`, pointing at the ship `target` when the phrase needs one. */
  | { t: 'signal'; seat: Seat; kind: SignalKind; target?: Seat | null }
  | { t: 'replace'; seat: Seat }
  /** «Это я, с другого устройства»: the seats of the player of `seat`, who is not connected. */
  | { t: 'claim'; seat: Seat }
  /** The answer to a claim (RoomInfo.claims). */
  | { t: 'answerClaim'; player: string; ok: boolean }
  /** «Реванш» after the end: the same room, seats and bots, a new seed; starts when all the people agreed. */
  | { t: 'rematch'; on: boolean }
  /** «Скачать партию»: the record with every card — only after the end of the game. */
  | { t: 'record' }
  | { t: 'leave' }
  | { t: 'ping' }
);

export type ServerMsg =
  | { t: 'welcome'; token: string; player: string }
  | { t: 'room'; room: RoomInfo }
  | { t: 'game'; game: GameInfo }
  | { t: 'refused'; id?: number; reason: string }
  | { t: 'reminded'; by: string }
  | { t: 'record'; record: MatchRecord }
  | { t: 'left' }
  | { t: 'error'; id?: number; message: string }
  | { t: 'pong' };

/** Room codes: 5 characters without the look-alikes 0/O and 1/I. */
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;

export function normalizeCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}
