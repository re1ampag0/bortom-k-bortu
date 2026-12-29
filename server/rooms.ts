// Rooms (docs/TZ.md, «Мультиплеер»): a code of 5 characters, players with tokens, seats (ships), bots, the coin,
// the secret placement and the game. A room is saved after every change and removed after 24 hours without one.
import type { MatchRecord } from '../src/engine/match';
import type { GameOptions } from '../src/engine/engine';
import { decider } from '../src/engine/hints';
import { cleanProby } from '../src/engine/proby';
import { legKindOf } from '../src/engine/legendy';
import { isSharedSeaMap } from '../src/engine/seaMaps';
import type { Rng } from '../src/engine/rng';
import type { GameData, Side } from '../src/engine/types';
import {
  CODE_CHARS,
  CODE_LENGTH,
  DEFAULT_ROOM_SETTINGS,
  type ClientMsg,
  type Phase,
  type RoomInfo,
  type RoomSettings,
  type Seat,
} from '../src/net/protocol';
import { SIGNAL_MS, signalRefusal } from '../src/net/signals';
import { offerRefusal, refusal } from './permissions';
import { Table, type Delays, type TableRecord } from './table';

const SIDES: Side[] = ['ПИРАТЫ', 'КОМПАНИЯ'];
const SIDE_ACC: Record<Side, string> = { ПИРАТЫ: 'Пиратов', КОМПАНИЯ: 'Компанию' };
/** «Напомнить» — not more often than this. */
const REMIND_MS = 10_000;
/** How long a player without a connection still counts as being here: for «Реванш» and for a seat no ally answers for. */
const AWAY_MS = 30_000;
export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

export interface Player {
  id: string;
  name: string;
  token: string;
  /** Open connections of the player; 0 — offline. */
  conns: number;
  lastRemind: number;
  /** When the last connection was lost (not saved). */
  awayAt?: number;
}

interface SeatState {
  player: string | null;
  bot: boolean;
  /** A bot plays for the player who left; they take the seat back when they return. */
  replaced: boolean;
  /** The name of the player who left the room in the middle of the game. */
  left?: string;
  /** Who sat here before the seat went to another device (claim): they may take it back without asking. */
  was?: string;
  /** The rights of the creator went with the seat, and come back with it. */
  wasCreator?: boolean;
}

export interface RoomRecord {
  format: 'bortom-k-bortu/room';
  version: 1;
  code: string;
  created: number;
  updated: number;
  creator: string;
  /** Who typed «Номер партии» (absent in older rooms: the creator). */
  seedBy?: string;
  settings: RoomSettings;
  phase: Phase;
  players: Omit<Player, 'conns' | 'lastRemind' | 'awayAt'>[];
  seats: Record<Seat, SeatState>;
  placement: Partial<Record<Side, [string, string]>>;
  coin: string | null;
  game: TableRecord | null;
  /** The number of the game in the room (absent in rooms saved before «Реванш»). */
  match?: number;
  /** The server's preset the room plays on, with its data (absent — the main data). */
  preset?: RoomPreset;
}

/** A preset of the server kept in the room: the game goes on on it even if the preset is changed or deleted later. */
export interface RoomPreset {
  name: string;
  hash: string;
  data: Record<string, unknown>;
}

/** What the room tells the server: something changed (save and send), a reminder for players. */
export interface RoomHooks {
  changed(room: Room): void;
  remind(room: Room, players: string[], by: string): void;
}

export class Room {
  updated: number;
  readonly players = new Map<string, Player>();
  /** When each player sent the last signal (not saved: a restart lets everyone speak again). */
  private readonly signalAt = new Map<string, number>();
  readonly seats: Record<Seat, SeatState> = {};
  placement: Partial<Record<Side, [string, string]>> = {};
  coin: string | null = null;
  phase: Phase = 'lobby';
  table: Table | null = null;
  /** The number of the game in the room: «Реванш» starts the next one. */
  match = 1;
  /** People who agreed to «Реванш» after the end of the game. */
  private rematch = new Set<string>();
  /** «Это я, с другого устройства»: who asks — whose seats. */
  private readonly claims = new Map<string, string>();
  /** The last action of each player that the game took, to tell a second click from a second action. */
  private readonly pressed = new Map<string, { text: string; at: number }>();
  /** The person who typed «Номер партии»: all the decks follow from it, so nobody else learns it, the next creator neither. */
  seedBy = '';
  private rematchTimer: ReturnType<typeof setTimeout> | null = null;
  /** «Реванш»: a new seed even if the room fixed one. */
  private freshSeed = false;
  /** The server's preset of the room; null — the main data. `data` of the room is its data. */
  preset: RoomPreset | null = null;

  constructor(
    readonly data: GameData,
    readonly code: string,
    public creator: string,
    public settings: RoomSettings,
    readonly created: number,
    private readonly rng: Rng,
    private readonly delays: Delays,
    private readonly hooks: RoomHooks,
  ) {
    this.updated = created;
    for (const ship of data.ships) this.seats[ship.code] = { player: null, bot: false, replaced: false };
  }

  // ——— Saving ———

  toRecord(): RoomRecord {
    return {
      format: 'bortom-k-bortu/room',
      version: 1,
      code: this.code,
      created: this.created,
      updated: this.updated,
      creator: this.creator,
      seedBy: this.seedBy,
      settings: this.settings,
      phase: this.phase,
      players: [...this.players.values()].map(({ id, name, token }) => ({ id, name, token })),
      seats: this.seats,
      placement: this.placement,
      coin: this.coin,
      game: this.table?.record() ?? null,
      match: this.match,
      ...(this.preset ? { preset: this.preset } : {}),
    };
  }

  static fromRecord(data: GameData, r: RoomRecord, rng: Rng, delays: Delays, hooks: RoomHooks): Room {
    const room = new Room(data, r.code, r.creator, { ...DEFAULT_ROOM_SETTINGS, ...r.settings }, r.created, rng, delays, hooks);
    room.updated = r.updated;
    room.seedBy = r.seedBy ?? r.creator;
    for (const p of r.players) room.players.set(p.id, { ...p, conns: 0, lastRemind: 0, awayAt: Date.now() });
    Object.assign(room.seats, r.seats);
    room.placement = r.placement ?? {};
    room.coin = r.coin;
    room.phase = r.phase;
    room.match = r.match ?? 1;
    room.preset = r.preset ?? null;
    if (r.game) room.table = room.newTable(r.game.options, r.game);
    return room;
  }

  dispose(): void {
    if (this.rematchTimer) clearTimeout(this.rematchTimer);
    this.table?.dispose();
  }

  private newTable(options: GameOptions, record?: TableRecord): Table {
    const bots = Object.keys(this.seats).filter((x) => this.seats[x].bot);
    return new Table(this.data, options, this.settings, bots, this.delays, () => this.changed(), record);
  }

  private changed(): void {
    this.updated = Date.now();
    this.hooks.changed(this);
  }

  /** The seat of a ship code from a client; undefined for anything else («__proto__» is not a seat). */
  private seat(code: unknown): SeatState | undefined {
    return typeof code === 'string' && Object.hasOwn(this.seats, code) ? this.seats[code] : undefined;
  }

  // ——— What a player sees ———

  seatsOf(playerId: string): Seat[] {
    return Object.keys(this.seats).filter((x) => this.seats[x].player === playerId);
  }

  /** Seats the player plays now (not given to a bot). */
  playing(playerId: string): Seat[] {
    return this.seatsOf(playerId).filter((x) => !this.seats[x].bot);
  }

  private online(playerId: string | null): boolean {
    return !!playerId && (this.players.get(playerId)?.conns ?? 0) > 0;
  }

  /** Who acts for the creator now: the creator, or, while they are away, the first person at the table who is here. */
  private host(): string {
    if (this.online(this.creator)) return this.creator;
    const here = [...this.players.values()].filter((p) => p.conns > 0);
    return (here.find((p) => this.seatsOf(p.id).length > 0) ?? here[0])?.id ?? this.creator;
  }

  sideOf(seat: Seat): Side {
    return this.data.ships.find((x) => x.code === seat)!.side;
  }

  info(playerId: string): RoomInfo {
    const me = this.players.get(playerId)!;
    const seats: RoomInfo['seats'] = {};
    for (const [code, x] of Object.entries(this.seats)) {
      const p = x.player ? this.players.get(x.player) : undefined;
      seats[code] = { player: x.player, name: p?.name ?? x.left ?? null, bot: x.bot, online: !!p && p.conns > 0, replaced: x.replaced };
    }
    const seated = new Set(Object.values(this.seats).map((x) => x.player));
    return {
      code: this.code,
      phase: this.phase,
      creator: this.creator,
      creatorOnline: (this.players.get(this.creator)?.conns ?? 0) > 0,
      settings: this.settings.seed && this.seedBy !== playerId ? { ...this.settings, seed: 0 } : this.settings,
      seats,
      // A page closed or opened anew leaves its spectator behind: only those who are here watch.
      spectators: [...this.players.values()].filter((p) => !seated.has(p.id) && (p.conns > 0 || p.id === playerId)).map((p) => p.name),
      you: { id: me.id, name: me.name, seats: this.seatsOf(playerId), creator: this.host() === playerId },
      claims: [...this.claims].filter(([, owner]) => this.judges(owner).includes(playerId)).map(([id, owner]) => ({ id, name: this.players.get(id)?.name ?? 'Игрок', seats: this.seatsOf(owner) })),
      claimed: this.claims.has(playerId) ? this.seatsOf(this.claims.get(playerId)!) : null,
      yours: Object.keys(this.seats).filter((x) => this.seats[x].was === playerId),
      coin: this.coin,
      placed: SIDES.filter((side) => this.placement[side]),
      match: this.match,
      rematch: this.rematchOpen() ? { agreed: this.rematchPeople().filter((p) => this.rematch.has(p)).length, need: this.rematchPeople().length, you: this.rematch.has(playerId) } : null,
      preset: this.preset ? { name: this.preset.name, hash: this.preset.hash } : null,
    };
  }

  // ——— Players come and go ———

  addPlayer(player: Player): void {
    this.players.set(player.id, player);
    this.changed();
  }

  /** A player connected: they take back seats a bot played for them. */
  connected(playerId: string): void {
    const p = this.players.get(playerId);
    if (!p) return;
    p.conns++;
    for (const [id, owner] of this.claims) if (owner === playerId) this.claims.delete(id);
    for (const seat of this.seatsOf(playerId)) {
      if (!this.seats[seat].replaced) continue;
      this.seats[seat].bot = false;
      this.seats[seat].replaced = false;
      this.table?.setBot(seat, false);
    }
    this.changed();
  }

  disconnected(playerId: string): void {
    const p = this.players.get(playerId);
    if (!p) return;
    p.conns = Math.max(0, p.conns - 1);
    if (p.conns === 0) {
      this.claims.delete(playerId);
      p.awayAt = Date.now();
      // Those who stayed may have agreed to «Реванш» already: nobody waits for a player who does not come back.
      if (this.rematchTimer) clearTimeout(this.rematchTimer);
      this.rematchTimer = setTimeout(() => {
        if (!this.rematchOpen()) return;
        this.tryRematch();
        this.changed();
      }, this.awayMs + 5);
      this.rematchTimer.unref?.();
    }
    this.changed();
  }

  // ——— Messages ———

  /** Handles a message of a player in the room. Returns the refusal in Russian, or null. */
  handle(playerId: string, msg: ClientMsg): string | null {
    if (!this.players.has(playerId)) return 'Вы вышли из комнаты';
    const creator = this.host() === playerId;
    const lobby = this.phase === 'lobby';
    switch (msg.t) {
      case 'sit': {
        if (!lobby) return 'Партия уже началась: можно только смотреть';
        const seat = this.seat(msg.seat);
        if (!seat) return 'Нет такого корабля';
        if (seat.player === playerId) return null;
        if (seat.player || seat.bot) return 'Место занято';
        const mine = this.seatsOf(playerId);
        if (mine.some((x) => this.sideOf(x) !== this.sideOf(msg.seat))) return 'Можно сесть только на корабли одной команды';
        seat.player = playerId;
        delete seat.was;
        delete seat.wasCreator;
        this.claims.delete(playerId);
        break;
      }
      case 'stand': {
        if (!lobby) return 'Партия уже началась';
        const seat = this.seat(msg.seat);
        if (!seat || seat.player !== playerId) return 'Это не ваше место';
        seat.player = null;
        break;
      }
      case 'bot': {
        if (!lobby) return 'Партия уже началась';
        if (!creator) return 'Ботов сажает создатель комнаты';
        const seat = this.seat(msg.seat);
        if (!seat) return 'Нет такого корабля';
        if (msg.on && seat.player) return 'Место занято';
        seat.bot = msg.on;
        break;
      }
      case 'settings': {
        if (!lobby) return 'Партия уже началась';
        if (!creator) return 'Настройки меняет создатель комнаты';
        const { seed } = this.settings;
        this.settings = cleanSettings({ ...this.settings, ...msg.settings });
        if (this.settings.seed !== seed) this.seedBy = playerId;
        break;
      }
      case 'coin':
        if (!lobby) return 'Партия уже началась';
        if (!creator) return 'Жребий бросает создатель комнаты';
        this.tossCoin();
        break;
      case 'start':
        if (!lobby) return 'Партия уже началась';
        if (!creator) return 'Начинает создатель комнаты';
        this.start();
        break;
      case 'place':
        return this.place(playerId, msg.side, msg.positions);
      case 'act':
      case 'ready':
      case 'unready':
      case 'concede':
      case 'offer':
      case 'unoffer':
        return this.gameMessage(playerId, msg);
      case 'remind':
        return this.remind(playerId);
      case 'signal':
        return this.signal(playerId, msg);
      case 'replace':
        return this.replace(playerId, msg.seat);
      case 'claim':
        return this.claim(playerId, msg.seat);
      case 'answerClaim':
        return this.answerClaim(playerId, msg.player, msg.ok);
      case 'rematch':
        return this.voteRematch(playerId, msg.on);
      default:
        return 'Неизвестная команда';
    }
    this.changed();
    return null;
  }

  /** The coin decides which people play which team: the seats of the two teams are swapped or not. */
  private tossCoin(): void {
    const pirates = this.data.ships.filter((x) => x.side === 'ПИРАТЫ').map((x) => x.code);
    const company = this.data.ships.filter((x) => x.side === 'КОМПАНИЯ').map((x) => x.code);
    if (this.rng.int(2) === 1) {
      pirates.forEach((p, i) => {
        const c = company[i];
        [this.seats[p], this.seats[c]] = [this.seats[c], this.seats[p]];
      });
    }
    const names = (side: Side) =>
      [...new Set(Object.entries(this.seats).filter(([code, x]) => this.sideOf(code) === side && x.player).map(([, x]) => this.players.get(x.player!)!.name))];
    const parts = SIDES.filter((side) => names(side).length > 0).map((side) => `${names(side).join(' и ')} — за ${SIDE_ACC[side]}`);
    this.coin = parts.length > 0 ? `Жребий: ${parts.join(', ')}. Первыми ходят Пираты.` : 'Жребий: за столом пока никого нет.';
  }

  private needsPlacement(side: Side): boolean {
    return Object.entries(this.seats).some(([code, x]) => this.sideOf(code) === side && !x.bot);
  }

  private start(): void {
    for (const seat of Object.values(this.seats)) if (!seat.player) seat.bot = true;
    this.phase = 'placement';
    this.placement = {};
    this.startIfPlaced();
  }

  private place(playerId: string, side: Side, positions: [string, string]): string | null {
    if (this.phase !== 'placement') return 'Сейчас не расстановка';
    if (!this.playing(playerId).some((x) => this.sideOf(x) === side)) return 'Это расстановка другой команды';
    if (this.placement[side]) return 'Расстановку уже выбрал союзник';
    const codes = this.data.ships.filter((x) => x.side === side).map((x) => x.code);
    if (!Array.isArray(positions) || positions.length !== 2 || !codes.every((c) => positions.includes(c))) return 'Неверная расстановка';
    this.placement[side] = [positions[0], positions[1]];
    this.startIfPlaced();
    this.changed();
    return null;
  }

  private startIfPlaced(): void {
    if (!SIDES.every((side) => this.placement[side] || !this.needsPlacement(side))) return;
    const random = this.rng.int(2 ** 31 - 1) + 1;
    const seed = this.freshSeed ? random : (this.settings.seed ?? random);
    this.freshSeed = false;
    const { variant, sea, legends, seaMap, proby, legendy } = this.settings;
    this.table = this.newTable({ seed, variant, sea, legends, positions: this.placement, ...(seaMap ? { seaMap } : {}), ...(proby.length > 0 ? { proby } : {}), ...(proby.includes('legendy') ? { legendy } : {}) });
    this.phase = 'game';
  }

  private gameMessage(playerId: string, msg: Extract<ClientMsg, { t: 'act' | 'ready' | 'unready' | 'concede' | 'offer' | 'unoffer' }>): string | null {
    const t = this.table;
    if (!t || this.phase !== 'game') return 'Партия ещё не началась';
    const seats = this.playing(playerId);
    if (seats.length === 0) return 'Вы зритель: в этой партии у вас нет корабля';
    // What the player had seen when they pressed; without `at` (an old page) — everything.
    const seen = (msg.t === 'act' || msg.t === 'ready') && Number.isInteger(msg.at) ? t.seenBy(seats, msg.at!) : t.actions.length;
    // Pressed without a connection in the last game, before «Реванш».
    const old = (msg.t === 'act' || msg.t === 'ready') && Number.isInteger(msg.match) && msg.match !== this.match;
    if (old) return msg.t === 'ready' ? null : 'Это была прошлая партия: началась новая';
    if (msg.t === 'ready' && t.oldTurn(seen)) return null;
    if (msg.t === 'ready' || msg.t === 'unready') return t.setReady(seats, msg.t === 'ready', msg.t === 'ready' ? msg.plans : undefined);
    if (msg.t === 'concede') return t.setConcede(seats, msg.on);
    const s = t.state;
    if (s.winner) return 'Партия окончена';
    const done = s.active === t.state.ships[seats[0]].side && seats.every((x) => t.ready.has(x));
    const ctx = { bots: t.bots, offers: t.offers };
    if (msg.t === 'unoffer') return seats.includes(msg.seat) ? t.setOffer(msg.seat, null) : 'Это не ваш корабль';
    if (msg.t === 'offer') return offerRefusal(s, t.data, seats, msg.seat, msg.card, done, ctx) ?? t.setOffer(msg.seat, msg.card);
    // The same button pressed again before the answer to the first press came: one action, not two.
    const text = JSON.stringify(msg.action);
    const before = this.pressed.get(playerId);
    if (before && before.text === text && seen < before.at) return null;
    const why = refusal(s, t.data, seats, msg.action, done, ctx) ?? t.outdated(msg.action, seen) ?? t.act(msg.action);
    if (!why) this.pressed.set(playerId, { text, at: t.actions.length });
    return why;
  }

  // ——— «Это я, с другого устройства» ———

  /**
   * Who decides whether the seats of `owner` go to a newcomer: the ally, who sees that hand anyway; without one — the
   * creator or the one who acts for them. Nobody at the table is here — nobody to ask.
   */
  private judges(owner: string): string[] {
    const seats = this.seatsOf(owner);
    const people = [...new Set(Object.values(this.seats).map((x) => x.player))].filter((p): p is string => p !== owner && this.online(p));
    if (seats.length === 0 || people.length === 0) return [];
    const allies = people.filter((p) => this.seatsOf(p).some((x) => this.sideOf(x) === this.sideOf(seats[0])));
    return allies.length > 0 ? allies : people.includes(this.host()) ? [this.host()] : [people[0]];
  }

  private claim(playerId: string, code: Seat): string | null {
    const seat = this.seat(code);
    if (!seat?.player) return 'На этом месте нет игрока';
    if (this.seatsOf(playerId).length > 0) return 'У вас уже есть корабль';
    // The first owner of the seat, by the token of their page: nobody to ask.
    if (seat.was === playerId) {
      this.giveSeats(seat.player, playerId, true);
      this.changed();
      return null;
    }
    if (this.online(seat.player)) return 'Этот игрок в сети';
    const p = this.players.get(playerId)!;
    const judges = this.judges(seat.player);
    // An ally sees that hand anyway. An enemy, or nobody at all, must not hand it over because of a blink of the network.
    const side = this.sideOf(code);
    const ally = judges.some((x) => this.seatsOf(x).some((y) => this.sideOf(y) === side));
    if (!ally && !this.gone(seat.player)) return 'Связь пропала только что: подождите полминуты, игрок может вернуться сам';
    if (judges.length === 0) {
      this.giveSeats(seat.player, playerId);
    } else {
      if (this.claims.get(playerId) === seat.player) return null;
      const now = Date.now();
      if (now - p.lastRemind < REMIND_MS) return 'Попросить можно раз в 10 секунд';
      p.lastRemind = now;
      this.claims.set(playerId, seat.player);
    }
    this.changed();
    return null;
  }

  private answerClaim(playerId: string, asker: string, ok: boolean): string | null {
    const owner = this.claims.get(asker);
    if (!owner) return 'Этой просьбы уже нет';
    if (!this.judges(owner).includes(playerId)) return 'Решает союзник этого игрока или создатель комнаты';
    if (ok === true && this.seatsOf(asker).length > 0) this.claims.delete(asker);
    else if (ok === true) this.giveSeats(owner, asker);
    else this.claims.delete(asker);
    this.changed();
    return null;
  }

  /**
   * The seats of a player who is gone go to the newcomer. The seat remembers its first owner: if the old device comes
   * back, it watches and takes its seats back by a press (`back`) — a wrong «Пустить» does not cost the game.
   */
  private giveSeats(owner: string, to: string, back = false): void {
    let creator = this.creator === owner;
    const codes = this.seatsOf(owner).filter((x) => !back || this.seats[x].was === to);
    if (back) creator &&= codes.some((x) => this.seats[x].wasCreator);
    for (const code of codes) {
      const { bot, was, wasCreator } = this.seats[code];
      this.seats[code] = { player: to, bot: false, replaced: false, ...(back ? {} : { was: was ?? owner, wasCreator: creator || wasCreator }) };
      if (bot) this.table?.setBot(code, false);
    }
    if (creator) this.creator = to;
    this.rematch.delete(owner);
    this.pressed.delete(owner);
    for (const [id, x] of this.claims) if (x === owner || id === to) this.claims.delete(id);
  }

  // ——— «Реванш» ———

  private rematchOpen(): boolean {
    return this.phase === 'game' && !!this.table?.state.winner;
  }

  private get awayMs(): number {
    return this.delays.away ?? AWAY_MS;
  }

  /** The player left the room, or has had no connection for so long that nobody waits for them. */
  private gone(playerId: string): boolean {
    const p = this.players.get(playerId);
    return !p || (p.conns === 0 && Date.now() - (p.awayAt ?? 0) >= this.awayMs);
  }

  /** The people at the table: they all must agree to «Реванш» (bots stay, spectators and those who are gone do not vote). */
  private rematchPeople(): string[] {
    return [...new Set(Object.values(this.seats).filter((x) => x.player && !x.bot).map((x) => x.player!))].filter((p) => !this.gone(p));
  }

  private voteRematch(playerId: string, on: boolean): string | null {
    if (!this.rematchOpen()) return 'Реванш — после конца партии';
    const people = this.rematchPeople();
    if (!people.includes(playerId)) return 'Реванш решают игроки за столом';
    if (on) this.rematch.add(playerId);
    else this.rematch.delete(playerId);
    this.tryRematch();
    this.changed();
    return null;
  }

  /** Everybody who is here agreed: the same room, seats and bots; a new seed; the secret placement again. */
  private tryRematch(): void {
    const people = this.rematchPeople();
    if (!this.rematchOpen() || people.length === 0 || !people.every((p) => this.rematch.has(p))) return;
    // A bot plays for those who are gone, as after «Заменить ботом»: they take the seat back when they return.
    for (const x of Object.values(this.seats)) if (x.player && !x.bot && this.gone(x.player)) x.bot = x.replaced = true;
    this.rematch.clear();
    this.table?.dispose();
    this.table = null;
    this.pressed.clear();
    this.match++;
    this.freshSeed = true;
    this.phase = 'placement';
    this.placement = {};
    this.startIfPlaced();
  }

  /** «Скачать партию»: the record after the end of the game, or the refusal. */
  matchRecord(): MatchRecord | string {
    return this.table && this.phase === 'game' ? this.table.matchRecord() : 'Партии ещё нет';
  }

  /** People the game waits for now (bots and the asker aside). */
  awaited(by: string): string[] {
    const t = this.table;
    if (!t || t.state.winner) return [];
    const d = decider(t.state);
    if (!d) return [];
    let seats = d.seats;
    if (d.kind === 'turn') seats = seats.filter((x) => !t.ready.has(x));
    const players = seats.filter((x) => !this.seats[x].bot).map((x) => this.seats[x].player).filter((p): p is string => !!p && p !== by);
    return [...new Set(players)];
  }

  /** «Сигналы за столом»: a phrase of the player's seat; not more often than every SIGNAL_MS. */
  private signal(playerId: string, msg: Extract<ClientMsg, { t: 'signal' }>): string | null {
    const t = this.table;
    if (!t || this.phase !== 'game') return 'Партия ещё не началась';
    const seats = this.playing(playerId);
    if (seats.length === 0) return 'Вы зритель: сигналы подают игроки';
    const why = signalRefusal(t.state, seats, msg.seat, msg.kind, msg.target ?? null);
    if (why) return why;
    const now = Date.now();
    if (now - (this.signalAt.get(playerId) ?? -Infinity) < SIGNAL_MS) return 'Не так часто: сигнал — раз в полторы секунды';
    this.signalAt.set(playerId, now);
    t.addSignal(msg.seat, msg.kind, msg.target ?? null);
    return null;
  }

  private remind(playerId: string): string | null {
    const p = this.players.get(playerId)!;
    const now = Date.now();
    if (now - p.lastRemind < REMIND_MS) return 'Напомнить можно раз в 10 секунд';
    const to = this.awaited(playerId);
    // An empty window of the enemy answers as a full one: otherwise the refusal says that nobody there has a Reaction.
    const s = this.table?.state;
    const mine = this.seatsOf(playerId)[0];
    const enemyWindow = s?.pending?.kind === 'reactions' && !s.winner && (!mine || s.ships[mine].side !== s.pending.side);
    if (to.length === 0 && !enemyWindow) return 'Сейчас ждут не людей';
    p.lastRemind = now;
    this.hooks.remind(this, to, p.name);
    return null;
  }

  /**
   * «Заменить ботом» a player who left; the creator decides, or anybody seated when the creator left too. In the secret
   * placement too: a player who left there hung the room (Ревизор R-04) — the bot's team needs no placement.
   */
  private replace(playerId: string, seat: Seat): string | null {
    const placing = this.phase === 'placement';
    if (!placing && (this.phase !== 'game' || !this.table)) return 'Заменить ботом можно во время партии';
    const x = this.seat(seat);
    if (!x || !x.player || x.bot) return 'На этом месте нет игрока';
    const owner = this.players.get(x.player);
    if (x.player === playerId) return 'Себя заменить нельзя';
    if (owner && owner.conns > 0) return 'Этот игрок в сети';
    const allowed = this.host() === playerId || (!this.online(this.creator) && this.seatsOf(playerId).length > 0);
    if (!allowed) return 'Заменить ботом может создатель комнаты';
    // Both seats of the player go to the bot: they come back together.
    for (const code of this.seatsOf(x.player)) {
      this.seats[code].bot = true;
      this.seats[code].replaced = true;
      this.table?.setBot(code, true);
    }
    if (placing) this.startIfPlaced();
    else this.tryRematch();
    this.changed();
    return null;
  }

  /** The player leaves the room for good: in the lobby the seats are freed, in a game they wait for a bot. */
  leave(playerId: string): void {
    if (this.phase === 'lobby') for (const seat of this.seatsOf(playerId)) this.seats[seat].player = null;
    else for (const seat of this.seatsOf(playerId)) this.seats[seat].left = this.players.get(playerId)?.name;
    this.players.delete(playerId);
    this.claims.delete(playerId);
    if (this.creator === playerId) {
      const next = [...this.players.values()].find((p) => this.seatsOf(p.id).length > 0) ?? [...this.players.values()][0];
      if (next) this.creator = next.id;
    }
    this.rematch.delete(playerId);
    this.tryRematch();
    this.changed();
  }
}

/** Settings from a client, checked: unknown values fall back to the defaults. */
export function cleanSettings(s: Partial<RoomSettings>): RoomSettings {
  const d = DEFAULT_ROOM_SETTINGS;
  const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
  const timer = Number(s.reactionTimer);
  const seed = Number(s.seed);
  return {
    variant: s.variant === 'first' || s.variant === 'quick' || s.variant === 'standard' ? s.variant : d.variant,
    sea: bool(s.sea, d.sea),
    legends: bool(s.legends, d.legends),
    allyHands: bool(s.allyHands, d.allyHands),
    allOpen: bool(s.allOpen, d.allOpen),
    hints: bool(s.hints, d.hints),
    reactionTimer: Number.isFinite(timer) ? Math.max(0, Math.min(300, Math.round(timer))) : 0,
    seed: s.seed !== null && Number.isInteger(seed) && seed > 0 ? seed : null,
    secretSignals: bool(s.secretSignals, d.secretSignals),
    // Only maps every device has: a map drawn in someone's editor is not on the server.
    seaMap: isSharedSeaMap(s.seaMap) ? s.seaMap : d.seaMap,
    proby: cleanProby(s.proby),
    legendy: { ПИРАТЫ: legKindOf('ПИРАТЫ', s.legendy?.ПИРАТЫ), КОМПАНИЯ: legKindOf('КОМПАНИЯ', s.legendy?.КОМПАНИЯ) },
  };
}

export function newCode(rng: Rng, taken: (code: string) => boolean): string {
  for (;;) {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) code += CODE_CHARS[rng.int(CODE_CHARS.length)];
    if (!taken(code)) return code;
  }
}
