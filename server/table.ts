// A game in a room (docs/TZ.md, «Игровой сервер», «Одновременные ходы»): the real state, the record, the logs each
// team may read, «Ход окончен» of each seat, «Сдаться» votes and the bots. Players get only viewFor of the state.
import { botAnswer, botTurn, newBotMemory, type BotMemory } from '../src/engine/ai/bot';
import { allyOn, allyOpening, allyReply, type AllySay } from '../src/engine/ai/allyBot';
import { withWhy } from '../src/engine/ai/why';
import { applyAction, createGame, type GameOptions } from '../src/engine/engine';
import { decider } from '../src/engine/hints';
import { describe, rewind, type LogLine } from '../src/engine/log';
import { makeRecord, matchTotals, type MatchRecord, type MatchSetup, type SideTotals } from '../src/engine/match';
import { ABILITY, RuleError, seatShip, seatsOf, type Action, type GameEvent, type GameState } from '../src/engine/state';
import type { GameData, Side } from '../src/engine/types';
import { HIDDEN, eventsFor, viewFor, type Viewer } from '../src/engine/view';
import type { ChargeOffer, GameInfo, LastSeen, RoomSettings, Seat } from '../src/net/protocol';
import { probyData } from '../src/engine/proby';
import { SIGNALS_KEPT, signalsFor, type Signal, type SignalKind } from '../src/net/signals';
import { fallbackAnswer, refusedShipBot, seatAnswer, shipBotStep, type ShipBots } from '../src/engine/ai/shipBot';

/** Who reads a log: a team, the spectators, or everybody («Всё открыто»). */
/** `seat:Ж` — the log of one seat, when the allies' hands are hidden (allyHands off): an ally does not read it. */
export type LogKey = Side | 'spectator' | 'all' | `seat:${string}`;

const SIDES: Side[] = ['ПИРАТЫ', 'КОМПАНИЯ'];

export interface Delays {
  /** A bot's move: random between the two, ms (docs/TZ.md: 0.5–1 s). */
  bot: [number, number];
  /** «Противник может ответить…» when the defenders have no Reaction: random between the two, ms. */
  pause: [number, number];
  /** After this long without a connection a player counts as gone (Room), ms; AWAY_MS when absent. */
  away?: number;
}

export interface TableRecord {
  options: GameOptions;
  actions: Action[];
  bots: Seat[];
  ready: Seat[];
  plans: string[] | null;
  concede: Seat[];
  /** Absent in games saved before the captains' offers. */
  offers?: ChargeOffer[];
}

const randomIn = ([a, b]: [number, number]) => a + Math.random() * (b - a);

export class Table {
  state: GameState;
  readonly actions: Action[] = [];
  readonly logs: Partial<Record<LogKey, LogLine[]>> = {};
  readonly last: Partial<Record<LogKey, LastSeen>> = {};
  /**
   * The actions each reader knows of, by their index in the record. «Без Реакции» of the enemy is not among them: it
   * would tell which ship held a Reaction. A reader's numbers of the actions go by this list, without gaps.
   */
  private readonly shown: Partial<Record<LogKey, number[]>> = {};
  /** The length of the record when each seat was asked what it is asked now, and when the turn began (see seenBy). */
  private readonly askedAt: Partial<Record<Seat, number>> = {};
  private turnAt = 0;
  /** Failures in a row of what the timer does: the game must not stand because of a bot. */
  private failures = 0;
  /** The last actions of each viewer, for the show of each one (a message may carry several). */
  private readonly recent: Partial<Record<LogKey, (LastSeen & { n: number })[]>> = {};
  /** Seats played by bots now. */
  readonly bots = new Set<Seat>();
  /** Seats that pressed «Ход окончен» this turn. */
  readonly ready = new Set<Seat>();
  /** Plans of the Black Pearl given with her «Ход окончен». */
  plans: string[] | null = null;
  /** Seats whose players voted «Сдаться». */
  readonly concede = new Set<Seat>();
  /** Charges the captains offer for their allies' Volleys (outside the engine; seen only by the team). */
  offers: ChargeOffer[] = [];
  /** «Сигналы за столом»: the last few (outside the engine and the record; lost on a restart of the server). */
  signals: Signal[] = [];
  /**
   * The number of the last signal: the clock in ms, never less than the last + 1. After a restart of the server the
   * numbers go on above the old ones, so the clients' «new since» does not hide the first new signals (Ревизор R-07);
   * with «только своей команде» the numbers say nothing of how many signals the other team gave (R-08).
   */
  private signalN = 0;

  private mem: BotMemory;
  private teamGen: { key: string; gen: Generator<Action, void, { state: GameState; error?: string }>; error?: string } | null = null;
  private shipBots: ShipBots = {};
  /** The proba «Бот-союзник»: the turn it has opened, the target the person asked for, the one it named, the unanswered signal. */
  private opened = '';
  private asked: { turn: string; target: string } | null = null;
  private named: { turn: string; target: string } | null = null;
  private ask: { turn: string; from: Seat; kind: SignalKind; target: Seat | null } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** What the running timer waits for (driveKey): a message that changes none of it keeps the timer (Ревизор R-03). */
  private timerKey = '';
  private windowDeadline: { key: number; at: number } | null = null;
  private disposed = false;
  /** The room's data with the game's «Пробы» over it. */
  readonly data: GameData;
  private totals: Record<Side, SideTotals> | null = null;

  constructor(
    roomData: GameData,
    readonly options: GameOptions,
    readonly settings: RoomSettings,
    bots: Seat[],
    readonly delays: Delays,
    /** Called after every change: the room sends the new views and saves the game. */
    private readonly onChange: () => void,
    record?: Pick<TableRecord, 'actions' | 'ready' | 'plans' | 'concede' | 'offers'>,
  ) {
    this.data = probyData(roomData, options.proby);
    for (const seat of bots) this.bots.add(seat);
    const created = createGame(this.data, { ...options, pauseEmptyWindows: true });
    this.state = created.state;
    for (const key of this.logKeys()) {
      const evs = eventsFor(created.state, this.viewerOf(key), created.events, { allyHands: this.settings.allyHands });
      this.logs[key] = describe(this.data, rewind(created.state, created.events), null, evs, -1);
    }
    this.mem = newBotMemory(options.seed ^ 0x2545f491);
    for (const action of record?.actions ?? []) this.apply(action, this.playedByBot(action) ? 'bot' : 'human');
    for (const seat of record?.ready ?? []) this.ready.add(seat);
    for (const seat of record?.concede ?? []) this.concede.add(seat);
    this.plans = record?.plans ?? null;
    this.offers = liveOffers(this.state, record?.offers ?? [], this.bots);
    // The game starts moving by itself: bot Pirates make the first turn, a game restored after a restart of the
    // server goes on (before, the table waited for any message of a person).
    this.later(0, () => {});
  }

  /** An action of the record was a bot's (after a restart of the server the log keeps the reasons of the bots' moves). */
  private playedByBot(action: Action): boolean {
    if (action.type === 'concede') return false;
    const seat = 'seat' in action ? action.seat : 'ship' in action ? action.ship : null;
    if (seat) return this.bots.has(seat);
    const side = decider(this.state)?.side;
    return !!side && Object.values(this.state.ships).every((x) => x.side !== side || this.bots.has(x.code));
  }

  record(): TableRecord {
    return {
      options: this.options,
      actions: this.actions,
      bots: [...this.bots],
      ready: [...this.ready],
      plans: this.plans,
      concede: [...this.concede],
      offers: this.offers,
    };
  }

  /** The game as a record that replays it on one screen (as «Скачать партию» of a local game). */
  private matchSetup(): MatchSetup {
    return { game: { ...this.options, pauseEmptyWindows: true }, players: { ПИРАТЫ: 'human', КОМПАНИЯ: 'human' }, openHands: false };
  }

  /** «Скачать партию»: every card is in the record, so only after the end of the game; otherwise the refusal. */
  matchRecord(): MatchRecord | string {
    if (!this.state.winner) return 'Скачать партию можно после её конца: в записи все карты';
    return makeRecord(this.data, this.matchSetup(), this.actions);
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private logKeys(): LogKey[] {
    if (this.settings.allOpen) return ['all'];
    const seats: LogKey[] = this.settings.allyHands ? [] : this.data.ships.map((x) => `seat:${x.code}` as const);
    return [...SIDES, 'spectator', ...seats];
  }

  private viewerOf(key: LogKey): Viewer {
    if (key === 'all') return 'all';
    if (key === 'spectator') return [];
    if (key.startsWith('seat:')) return [key.slice('seat:'.length)];
    return Object.values(this.state.ships).filter((x) => x.side === key).map((x) => x.code);
  }

  /** The log a player with these seats reads. */
  keyOf(seats: readonly Seat[]): LogKey {
    if (this.settings.allOpen) return 'all';
    if (seats.length === 1 && !this.settings.allyHands) return `seat:${seats[0]}`;
    return seats.length > 0 ? this.state.ships[seats[0]].side : 'spectator';
  }

  /** What the player with `seats` gets: the view, the new log lines from `logFrom`, the last action. */
  infoFor(seats: readonly Seat[], logFrom: number): GameInfo {
    const key = this.keyOf(seats);
    const side = seats.length > 0 ? this.state.ships[seats[0]].side : null;
    const viewer: Viewer = this.settings.allOpen ? 'all' : seats;
    const log = this.logs[key] ?? [];
    return {
      view: viewFor(this.state, viewer, { allyHands: this.settings.allyHands }),
      actions: this.shown[key]?.length ?? 0,
      logFrom: Math.min(logFrom, log.length),
      log: log.slice(logFrom),
      last: this.last[key] ?? null,
      recent: this.recent[key] ?? [],
      bots: [...this.bots],
      ready: [...this.ready],
      concede: [...this.concede],
      // The captains' offers: only the team, even with «Всё открыто».
      offers: this.offers.filter((o) => this.state.ships[o.from].side === side),
      // Everyone at the table sees a signal (RULES.md 5.1, «вслух»), or only the team with «Сигналы только своей команде».
      signals: signalsFor(this.state, this.signals, side, this.settings.secretSignals),
      totals: this.state.winner ? (this.totals ??= matchTotals(this.data, this.matchSetup(), this.actions)) : null,
    };
  }

  // ——— Applying actions ———

  /** Applies an action to the game (the engine checks the rules: RuleError on a forbidden one). */
  private apply(action: Action, by: 'human' | 'bot'): GameEvent[] {
    const before = this.state;
    const turnBefore = `${before.round}:${before.active}`;
    const r = applyAction(before, action, this.data);
    const index = this.actions.length;
    const events = by === 'bot' ? withWhy(this.data, before, action, r.events) : r.events;
    this.state = r.state;
    this.actions.push(action);
    for (const key of this.logKeys()) {
      const viewer = this.viewerOf(key);
      const evs = eventsFor(r.state, viewer, events, { allyHands: this.settings.allyHands });
      const shown = (this.shown[key] ??= []);
      let item: LastSeen = { action: redact(action, viewer, before, this.settings.allyHands), by, events: evs };
      if (isWindowEnd(action) && before.pending?.kind === 'reactions' && !onSide(before, viewer, before.pending.side)) {
        // The attackers see one and the same end of a window, whether the defenders had a Reaction or not: a window that
        // still waits for the other seat is no news, and who closed it is not told.
        if (sameWindow(before, r.state, action)) continue;
        item = { action: { type: 'closeWindow' }, by: 'bot', events: evs.filter((e) => e.type !== 'botWhy') };
      }
      const n = shown.length;
      shown.push(index);
      (this.logs[key] ??= []).push(...describe(this.data, before, item.action, item.events, n));
      this.last[key] = item;
      this.recent[key] = [...(this.recent[key] ?? []).slice(-9), { n, ...item }];
    }
    this.markAsked(before, action);
    if (`${r.state.round}:${r.state.active}` !== turnBefore) {
      this.turnAt = this.actions.length;
      this.ready.clear();
      this.plans = null;
      this.shipBots = {};
      this.offers = [];
    }
    // An offer is for one Volley of the ally: it goes after that ship fired.
    if (action.type === 'volley') this.offers = this.offers.filter((o) => o.to !== action.ship);
    this.offers = liveOffers(r.state, this.offers, this.bots);
    if (r.state.winner) this.concede.clear();
    return r.events;
  }

  /** After an action: which seats are asked something new now. The same window still open is the same question. */
  private markAsked(before: GameState, action: Action): void {
    const p = this.state.pending;
    const waiting = p && 'waiting' in p ? (p.waiting as string[]) : [];
    const old = before.pending && 'waiting' in before.pending ? (before.pending.waiting as string[]) : [];
    const same = action.type === 'noReaction' ? sameWindow(before, this.state, action) : p?.kind === 'choice' && before.pending?.kind === 'choice' && before.pending.what === p.what && before.pending.seat === p.seat;
    for (const seat of Object.keys(this.askedAt)) if (!waiting.includes(seat)) delete this.askedAt[seat];
    for (const seat of waiting) if (!same || !old.includes(seat)) this.askedAt[seat] = this.actions.length;
  }

  /**
   * How far in the record the player had seen when they pressed: `at` — GameInfo.actions their screen showed. A press
   * may come late (a second click, a button pressed without a connection) and must not answer another question.
   */
  seenBy(seats: readonly Seat[], at: number): number {
    const shown = this.shown[this.keyOf(seats)] ?? [];
    // More than there was to see: the number is of another game. Before everything, the first turn (turnAt 0) too.
    return at > shown.length ? -1 : (shown[at] ?? this.actions.length);
  }

  /** Why an action pressed when the player had seen `seen` actions is out of date, or null. */
  outdated(action: Action, seen: number): string | null {
    const seat = 'seat' in action ? action.seat : null;
    if (action.type === 'react' || action.type === 'noReaction' || action.type === 'cover' || action.type === 'choose' || action.type === 'legendyAnswer') {
      return seen < (this.askedAt[seat!] ?? 0) ? 'Пока вы нажимали, спросили уже о другом: ответьте ещё раз' : null;
    }
    if (action.type === 'jack' || action.type === 'tortuga') return null;
    return seen < this.turnAt ? LATE : null;
  }

  /** «Ход окончен» pressed in an earlier turn: it must not end this one. */
  oldTurn(seen: number): boolean {
    return seen < this.turnAt;
  }

  /** A player's action. Returns the refusal of the engine, or null. */
  act(action: Action): string | null {
    try {
      this.apply(action, 'human');
    } catch (e) {
      if (e instanceof RuleError) return e.message;
      throw e;
    }
    this.changed();
    return null;
  }

  /** A signal of `from` (checked by the room): kept with the last few and sent to everybody. */
  addSignal(from: Seat, kind: SignalKind, target: Seat | null): void {
    this.keepSignal(from, kind, target);
    // Only the bot's own team speaks to it: a signal of the enemy does not cancel the person's request.
    if (allyOn(this.state) && !this.bots.has(from) && this.state.ships[from].side === this.state.active) {
      this.ask = { turn: this.turnKey(), from, kind, target };
      if (kind === 'target' && target) this.asked = { turn: this.turnKey(), target };
    }
    this.changed();
  }

  private turnKey(): string {
    return `${this.state.round}:${this.state.active}`;
  }

  private keepSignal(from: Seat, kind: SignalKind, target: Seat | null): void {
    this.signals = [...this.signals, { n: (this.signalN = Math.max(Date.now(), this.signalN + 1)), from, kind, target, round: this.state.round }].slice(-SIGNALS_KEPT);
  }

  /** The captain of `seat` offers the Charge `card` for the ally's Volley (null — withdraws); checked by the room. */
  setOffer(seat: Seat, card: string | null): string | null {
    this.offers = this.offers.filter((o) => o.from !== seat);
    const ally = seatShip(this.state, seat);
    if (card && ally) this.offers.push({ from: seat, to: ally.code, card });
    this.changed();
    return null;
  }

  // ——— «Ход окончен» of each seat ———

  setReady(seats: readonly Seat[], on: boolean, plans?: string[]): string | null {
    const s = this.state;
    if (s.winner) return 'Партия окончена';
    const side = s.ships[seats[0]].side;
    if (s.active !== side) return 'Сейчас ход противника';
    for (const seat of seats) {
      if (on) this.ready.add(seat);
      else this.ready.delete(seat);
    }
    // The player of the Black Pearl (afloat or not): the Plans of this press, or none — not the Plans of an earlier one.
    const pearl = this.data.ships.find((x) => x.abilities.some((a) => a.name === ABILITY.madPlan))?.code;
    if (pearl && seats.includes(pearl)) this.plans = on ? cleanPlans(plans) : null;
    this.changed();
    return null;
  }

  /** «Сдаться»: the team gives up when every human seat of it voted. */
  setConcede(seats: readonly Seat[], on: boolean): string | null {
    if (this.state.winner) return 'Партия окончена';
    for (const seat of seats) {
      if (on) this.concede.add(seat);
      else this.concede.delete(seat);
    }
    const side = this.state.ships[seats[0]].side;
    const humans = Object.values(this.state.ships).filter((x) => x.side === side && !this.bots.has(x.code)).map((x) => x.code);
    if (on && humans.every((x) => this.concede.has(x))) {
      this.apply({ type: 'concede', side }, 'human');
    }
    this.changed();
    return null;
  }

  // ——— Bots ———

  setBot(seat: Seat, on: boolean): void {
    if (on) this.bots.add(seat);
    else this.bots.delete(seat);
    delete this.shipBots[seat];
    this.teamGen = null;
    this.offers = liveOffers(this.state, this.offers, this.bots);
    this.changed();
  }

  /** Both teams have people: only then the empty Reaction window pauses (bots do not read hands). */
  private peopleOnBothSides(): boolean {
    return SIDES.every((side) => Object.values(this.state.ships).some((x) => x.side === side && !this.bots.has(x.code)));
  }

  private teamSeats(side: Side): Seat[] {
    return seatsOf(this.state, side).map((x) => x.code);
  }

  private changed(): void {
    if (this.disposed) return;
    this.drive();
    this.onChange();
  }

  private later(ms: number, fn: () => void): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.disposed) return;
      // An exception here would escape the timer and stop the whole server, every room with it: it is logged instead.
      try {
        try {
          fn();
          this.failures = 0;
        } catch (e) {
          if (!(e instanceof RuleError)) logError(e);
          // Once may be chance (the window has just closed); again on the same place — the bot is stuck.
          if (++this.failures > 1 || !(e instanceof RuleError)) this.rescue();
        }
        this.changed();
      } catch (e) {
        logError(e);
      }
    }, ms);
  }

  /** The bot failed on this place: the plainest legal move instead of it, so that the people can play on. */
  private rescue(): void {
    const s = this.state;
    if (s.winner) return;
    const p = s.pending;
    const seat = decider(s)?.seats.find((x) => this.bots.has(x));
    try {
      if (p) {
        const safe = seat ? fallbackAnswer(s, seat) : p.kind === 'reactions' ? ({ type: 'closeWindow' } as const) : null;
        if (safe) this.apply(safe, 'bot');
      } else if (this.teamSeats(s.active).every((x) => this.bots.has(x))) {
        this.teamGen = null;
        this.apply({ type: 'endTurn', side: s.active }, 'bot');
      } else {
        this.ask = null;
        this.opened = this.turnKey();
        for (const x of this.teamSeats(s.active)) if (this.bots.has(x) && this.humansReady()) this.shipBots[x] = { gen: noMoves(), done: true };
      }
    } catch (e) {
      logError(e);
    }
  }

  private humansReady(): boolean {
    return this.teamSeats(this.state.active).every((x) => this.bots.has(x) || this.ready.has(x));
  }

  /**
   * Everything drive() decides by: the moves, who is awaited, «Ход окончен», the bots. A message that changes none of
   * it — «Сдаться» toggled, a signal, a chat line — must not restart the bots' timer: sent every 100 ms it froze them.
   */
  private driveKey(): string {
    const ships = Object.entries(this.shipBots).map(([seat, r]) => `${seat}${r?.done ? '+' : '-'}`);
    return [this.actions.length, JSON.stringify(this.state.pending ?? null), [...this.ready].sort(), [...this.bots].sort(), ships.sort(), this.opened, this.ask ? 'ask' : ''].join('|');
  }

  /** What the game waits for next: a bot's move, the end of a pause, the end of the turn. */
  private drive(): void {
    const key = this.driveKey();
    if (this.timer && this.timerKey === key) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.timerKey = key;
    const s = this.state;
    if (s.winner) return;
    const p = s.pending;
    const d = decider(s)!;
    if (p?.kind === 'reactions') {
      if (p.waiting.length === 0) {
        const ms = this.peopleOnBothSides() ? randomIn(this.delays.pause) : 0;
        if (ms === 0) this.closeNow();
        else this.later(ms, () => this.apply({ type: 'closeWindow' }, 'bot'));
        return;
      }
      const bots = p.waiting.filter((x) => this.bots.has(x));
      if (bots.length > 0) {
        // A team of two bots answers as in the simulator; a bot next to a person answers for its own seat.
        const team = this.teamSeats(p.side).every((x) => this.bots.has(x));
        this.later(randomIn(this.delays.bot), () => this.answer(bots[0], team));
        return;
      }
      if (this.settings.reactionTimer > 0) {
        const key = this.actions.length;
        if (this.windowDeadline?.key !== key) this.windowDeadline = { key, at: Date.now() + this.settings.reactionTimer * 1000 };
        this.later(Math.max(0, this.windowDeadline.at - Date.now()), () => this.apply({ type: 'closeWindow' }, 'bot'));
      }
      return;
    }
    if (p) {
      // A choice — by its seat; «Джек ускользает» — by the Pearl's seat; «Тортуга» — by a team without people.
      const seat = p.kind === 'choice' ? p.waiting.find((x) => this.bots.has(x)) : d.seats.every((x) => this.bots.has(x)) ? d.seats[0] : undefined;
      if (seat) this.later(randomIn(this.delays.bot), () => this.answer(seat, p.kind !== 'choice'));
      return;
    }
    // The turn: people move at once; it ends when every person pressed «Ход окончен» (docs/TZ.md).
    const side = s.active;
    const seats = this.teamSeats(side);
    const humans = seats.filter((x) => !this.bots.has(x));
    if (humans.length === 0) {
      this.later(randomIn(this.delays.bot), () => this.teamBotStep());
      return;
    }
    const mate = allyOn(s) && humans.length > 0 ? seats.find((x) => this.bots.has(x)) : undefined;
    if (mate && this.allyMove(mate)) return;
    if (!humans.every((x) => this.ready.has(x))) return;
    // A bot playing one ship moves after its human ally pressed «Ход окончен».
    const bot = seats.find((x) => this.bots.has(x) && !this.shipBots[x]?.done);
    if (bot) {
      this.later(randomIn(this.delays.bot), () => {
        const action = shipBotStep(this.shipBots, this.state, this.data, this.mem.rng, bot, allyOn(this.state) ? { asked: this.ofTurn(this.asked), said: this.ofTurn(this.named) } : undefined);
        if (!action) return;
        try {
          this.apply(action, 'bot');
        } catch (e) {
          if (!(e instanceof RuleError)) throw e;
          // A move sim.py allows and RULES.md does not: the bot skips it (RULES.md 21).
          refusedShipBot(this.shipBots, bot, e.message);
        }
      });
      return;
    }
    const plans = this.plans ?? Object.values(this.shipBots).find((r) => r.plans)?.plans;
    try {
      this.apply({ type: 'endTurn', side, plans }, 'human');
    } catch (e) {
      // Plans chosen earlier may be impossible now (the Pearl sank, a card left the hand): the turn ends without them.
      if (!(e instanceof RuleError) || !plans?.length) throw e;
      this.apply({ type: 'endTurn', side }, 'human');
    }
    this.drive();
  }

  /**
   * «Бот-союзник» before the person ends their turn: once a turn it says where it will fire and passes a card; then it
   * answers the person's signals. Returns whether it has something to do now (the timer is set).
   */
  private allyMove(bot: Seat): boolean {
    const key = this.turnKey();
    if (this.opened !== key) {
      this.later(randomIn(this.delays.bot), () => {
        this.opened = key;
        const { say, pass } = allyOpening(this.state, this.data, bot, this.settings.allyHands);
        // The person has already asked for a target: theirs stands.
        if (this.asked?.turn !== key) {
          this.say(bot, say);
          this.named = say?.target ? { turn: key, target: say.target } : null;
        }
        if (pass) this.apply(pass, 'bot');
      });
      return true;
    }
    if (!this.ask) return false;
    if (this.ask.turn !== key) {
      this.ask = null;
      return false;
    }
    this.later(randomIn(this.delays.bot), () => {
      // The last signal: a newer one does not start the pause anew (driveKey, Ревизор R-03).
      const ask = this.ask;
      this.ask = null;
      const r = ask && allyReply(this.state, this.data, bot, ask);
      if (!r) return;
      this.say(bot, r.say);
      if (r.act) this.apply(r.act, 'bot');
    });
    return true;
  }

  private ofTurn(x: { turn: string; target: string } | null): string | null {
    return x?.turn === this.turnKey() ? x.target : null;
  }

  private say(bot: Seat, say: AllySay | null): void {
    if (say) this.keepSignal(bot, say.kind, say.target);
  }

  /** A bot's answer to the pending decision for its seat; a refused answer is replaced by a safe one. */
  private answer(seat: Seat, team: boolean): void {
    const action = team ? botAnswer(this.state, this.data, this.mem) : seatAnswer(this.state, this.data, this.mem, seat);
    try {
      this.apply(action, 'bot');
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      const safe = fallbackAnswer(this.state, seat);
      if (!safe) throw e;
      this.apply(safe, 'bot');
    }
  }

  /** Closes an empty window at once (a game without people on one side): no pause, nothing to hide. */
  private closeNow(): void {
    this.apply({ type: 'closeWindow' }, 'bot');
    this.drive();
  }

  /** One move of a bot playing a whole team (the sim.py bot, as in LocalGame.botStep). */
  private teamBotStep(): void {
    const key = `${this.state.round}:${this.state.active}`;
    let next: IteratorResult<Action, void>;
    if (!this.teamGen || this.teamGen.key !== key) {
      this.teamGen = { key, gen: botTurn(this.state, this.data, this.mem.rng) };
      next = this.teamGen.gen.next();
    } else {
      next = this.teamGen.gen.next({ state: this.state, error: this.teamGen.error });
    }
    const gen = this.teamGen;
    gen.error = undefined;
    const action: Action = next.done ? { type: 'endTurn', side: this.state.active } : next.value;
    if (next.done) this.teamGen = null;
    try {
      this.apply(action, 'bot');
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      gen.error = e.message;
    }
  }
}

const LATE = 'Пока вы нажимали, ход сменился: посмотрите на стол и выберите ещё раз';

const logError = (e: unknown) => console.error(`Ошибка стола: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);

function* noMoves(): Generator<Action, void, { state: GameState; error?: string }> {}

const isWindowEnd = (a: Action) => a.type === 'noReaction' || a.type === 'closeWindow';

const onSide = (s: GameState, viewer: Viewer, side: Side) => viewer === 'all' || viewer.some((v) => s.ships[v]?.side === side);

/** After an answer the same window still waits for the rest of the team. */
function sameWindow(before: GameState, after: GameState, action: Action): boolean {
  if (action.type !== 'noReaction') return false;
  const [a, b] = [before.pending, after.pending];
  return a?.kind === 'reactions' && b?.kind === 'reactions' && a.window === b.window && a.subject === b.subject && b.waiting.length > 0 && b.waiting.length === a.waiting.length - 1 && b.waiting.every((x) => a.waiting.includes(x));
}

/** Plans from a client's «Ход окончен»: a list of card codes, at most 2 (the engine checks the rest), or null. */
function cleanPlans(plans: unknown): string[] | null {
  if (!Array.isArray(plans) || plans.length === 0) return null;
  return plans.filter((x): x is string => typeof x === 'string').slice(0, 2);
}

/**
 * The offers still valid: the card is in the captain's hand or Plans, the captain has not played a card this turn,
 * the ally's ship is afloat and played by a person.
 */
export function liveOffers(s: GameState, offers: readonly ChargeOffer[], bots: ReadonlySet<Seat>): ChargeOffer[] {
  return offers.filter((o) => {
    const from = s.ships[o.from];
    if (!from?.sunk || s.winner || seatShip(s, o.from)?.code !== o.to || bots.has(o.to)) return false;
    return !s.turn.captainPlayed.includes(o.from) && [...from.hand, ...from.plans].includes(o.card);
  });
}

/** The action as a viewer may see it: cards passed, chosen or put into Plans are hidden from the enemy. */
function redact(action: Action, viewer: Viewer, before: GameState, allyHands: boolean): Action {
  if (viewer === 'all') return action;
  const ally = (side: Side) => viewer.some((v) => before.ships[v]?.side === side);
  const sees = (seat: string) => ally(before.ships[seat].side);
  switch (action.type) {
    case 'pass':
      return sees(action.seat) ? action : { ...action, card: HIDDEN };
    case 'choose': {
      // What a seat chooses is seen as its hand is (allyHands off: by the seat only); the order of the sea cards of
      // «Тиа Дальма» — by the seat that looked only, as viewFor shows them.
      const tia = before.pending?.kind === 'choice' && before.pending.what === 'tia';
      const open = viewer.includes(action.seat) || (sees(action.seat) && allyHands && !tia);
      return open ? action : { ...action, cards: action.cards.map(() => HIDDEN) };
    }
    case 'endTurn':
      return action.plans && !ally(action.side) ? { ...action, plans: action.plans.map(() => HIDDEN) } : action;
    case 'legendy': {
      // «Ложный флаг»: under which ship it lies is the secret of its team.
      if (before.leg?.pick[before.ships[action.seat].side] !== 'flag' || (action.power ?? 'flag') !== 'flag' || sees(action.seat)) return action;
      const { target: _, ...open } = action;
      return open;
    }
    case 'mehanika':
      // «Безбилетник»: the card given away is seen by the one who gives and, in the hand, by the one who gets it.
      return action.what === 'swap' && action.card && !sees(action.seat) ? { ...action, card: HIDDEN } : action;
    default:
      return action;
  }
}
