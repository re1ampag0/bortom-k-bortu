// The game server in one process (docs/TZ.md, «Проверки», «Сервер»): the server and 2–4 clients over ws play a
// game to the end, a client reconnects in the middle, and no client ever gets an enemy hand, the Plans or the order
// of the decks. Also: whose actions are refused, «Сдаться» by the whole team, a restart of the server, «Заменить
// ботом», the ship bot and the limits of the server.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { choiceFor } from '../src/engine/cards';
import { applyAction, createGame } from '../src/engine/engine';
import { decider, playOptions, tryAction, volleyTargets } from '../src/engine/hints';
import { seaMapOf } from '../src/engine/seaPlay';
import type { MatchRecord } from '../src/engine/match';
import { replay } from '../src/engine/match';
import { cardByCode, type Action, type GameState } from '../src/engine/state';
import { HIDDEN } from '../src/engine/view';
import type { ClientMsg, GameInfo, RoomInfo, RoomSettings, ServerMsg } from '../src/net/protocol';
import { startServer, type GameServer } from '../server/index';
import { refusal as permissionRefusal } from '../server/permissions';
import { Table, liveOffers } from '../server/table';
import { cleanSettings } from '../server/rooms';
import { seaCards } from '../src/engine/data';
import { DEFAULT_ROOM_SETTINGS } from '../src/net/protocol';
import { SIGNAL_MS, signalText } from '../src/net/signals';
import raw from './fixtures/game-data.v0.3.json';
import { codesOf, data } from './helpers';
import { soakGame } from '../scripts/net-soak';

const DELAYS = { bot: [0, 0] as [number, number], pause: [5, 5] as [number, number] };
const dirs: string[] = [];
const servers: GameServer[] = [];
const clients: Client[] = [];

afterEach(async () => {
  for (const c of clients.splice(0)) c.close();
  for (const s of servers.splice(0)) await s.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function server(dir?: string, extra: Partial<Parameters<typeof startServer>[0]> = {}): Promise<{ srv: GameServer; dir: string }> {
  const d = dir ?? mkdtempSync(join(tmpdir(), 'bortom-'));
  if (!dir) dirs.push(d);
  const srv = await startServer({ port: 0, host: '127.0.0.1', dataDir: d, staticDir: null, delays: DELAYS, data, ...extra });
  servers.push(srv);
  return { srv, dir: d };
}

/** Seats the client's views may see the hands of: its own team. */
function checkView(info: GameInfo, room: RoomInfo, problems: string[]): void {
  const v = info.view;
  const mine = room.you.seats;
  const side = mine.length > 0 ? v.ships[mine[0]].side : null;
  const where = `${room.you.name}, действие ${info.actions}`;
  if (v.seed !== 0 || v.rng !== 0) problems.push(`${where}: seed`);
  for (const ship of Object.values(v.ships)) {
    if (ship.deck.some((c) => c !== HIDDEN)) problems.push(`${where}: колода ${ship.code}`);
    if (ship.side !== side && ship.hand.some((c) => c !== HIDDEN)) problems.push(`${where}: рука ${ship.code}`);
    if (ship.side !== side && ship.plans.some((c) => c !== HIDDEN)) problems.push(`${where}: Планы ${ship.code}`);
  }
  const peek = v.sea?.peek;
  const known = peek && mine.includes(peek.seat) ? peek.n : 0;
  if (v.sea && v.sea.deck.slice(known).some((c) => c !== HIDDEN)) problems.push(`${where}: колода моря`);
  const p = v.pending;
  if (p?.kind === 'choice') {
    if (!mine.includes(p.seat) && p.what !== 'bell' && p.what !== 'dice' && p.options.some((c) => c !== HIDDEN)) problems.push(`${where}: выбор`);
    for (const [seat, card] of Object.entries(p.picks)) if (!mine.includes(seat) && card !== HIDDEN) problems.push(`${where}: Кости`);
  }
  if (p?.kind === 'reactions' && p.side !== side) {
    const defenders = Object.values(v.ships).filter((x) => x.side === p.side).map((x) => x.code);
    if (p.waiting.length !== defenders.length) problems.push(`${where}: кто решает о Реакции`);
  }
  // The captains' offers of a Charge: only the team sees them (P6).
  for (const o of info.offers ?? []) if (!side || v.ships[o.from].side !== side) problems.push(`${where}: предложение Заряда`);
  const last = info.last;
  if (last && side) {
    const a = last.action;
    const enemySeat = (seat: string) => v.ships[seat].side !== side;
    if (a.type === 'pass' && enemySeat(a.seat) && a.card !== HIDDEN) problems.push(`${where}: переданная карта`);
    if (a.type === 'choose' && enemySeat(a.seat) && a.cards.some((c) => c !== HIDDEN)) problems.push(`${where}: выбранные карты`);
    for (const e of last.events) {
      if (e.type === 'noReaction' && enemySeat(e.seat)) problems.push(`${where}: «без Реакции» противника`);
      if (e.type === 'passed' && enemySeat(e.seat) && e.card !== HIDDEN) problems.push(`${where}: событие передачи`);
    }
  }
  if (last) {
    // Hands the client sees: its own seats and, by default, its allies' (spectators — none).
    const sees = (seat: string) => mine.includes(seat) || (side !== null && v.ships[seat].side === side);
    for (const e of last.events) {
      if (e.type === 'drew' && e.cards && !sees(e.seat)) problems.push(`${where}: добранные карты ${e.seat}`);
      if (e.type === 'stolen' && e.card !== HIDDEN && !sees(e.seat) && !sees(e.from)) problems.push(`${where}: украденная карта`);
    }
  }
}

const CARD_CODE = /^[ЖМИГ]-(\d\d|Л)$/;

/** Codes of the cards anywhere in a value (a view, the last actions with their events). */
function cardCodes(value: unknown, out: Set<string>): void {
  if (typeof value === 'string') {
    if (CARD_CODE.test(value)) out.add(value);
  } else if (Array.isArray(value)) {
    for (const x of value) cardCodes(x, out);
  } else if (value && typeof value === 'object') {
    for (const x of Object.values(value)) cardCodes(x, out);
  }
}

/**
 * The log names no card the client has not got otherwise (P3): every code in a new line's `cards` came in the views
 * and the last actions, which checkView checks — so the log tells nothing of enemy Plans, passed, stolen or drawn cards.
 */
function checkLog(info: GameInfo, known: Set<string>, who: string, problems: string[]): void {
  const { log: _log, ...rest } = info;
  cardCodes(rest, known);
  for (const line of info.log) {
    if (line.cards.includes(HIDDEN)) problems.push(`${who}, действие ${info.actions}: «?» в журнале — ${line.text}`);
    if (info.logFrom === 0) continue;
    const unknown = line.cards.filter((c) => !known.has(c));
    if (unknown.length > 0) problems.push(`${who}, действие ${info.actions}: журнал называет ${unknown.join(', ')} — ${line.text}`);
  }
}

/** A player in a browser, as a test sees it: messages, the room, the game and a simple way to play. */
class Client {
  ws!: WebSocket;
  token = '';
  room: RoomInfo | null = null;
  game: GameInfo | null = null;
  log: string[] = [];
  /** Codes of the cards the client got outside the log (see checkLog). */
  known = new Set<string>();
  errors: string[] = [];
  refused: string[] = [];
  reminded: string[] = [];
  problems: string[] = [];
  record: MatchRecord | null = null;
  messages = 0;
  private waiters: (() => void)[] = [];
  /** Plays by itself after every message (see autoplay). */
  auto = false;
  private tried = new Set<string>();
  private busy = false;

  constructor(
    private readonly url: string,
    readonly name: string,
  ) {
    clients.push(this);
  }

  async open(): Promise<this> {
    this.ws = new WebSocket(this.url);
    this.ws.on('message', (raw) => this.receive(JSON.parse(raw.toString()) as ServerMsg));
    await new Promise<void>((ok, fail) => {
      this.ws.once('open', () => ok());
      this.ws.once('error', fail);
    });
    return this;
  }

  close(): void {
    this.ws?.terminate();
  }

  send(msg: ClientMsg): void {
    this.ws.send(JSON.stringify(msg));
  }

  private receive(msg: ServerMsg): void {
    this.messages++;
    switch (msg.t) {
      case 'welcome':
        this.token = msg.token;
        break;
      case 'room':
        this.room = msg.room;
        break;
      case 'game':
        if (msg.game.logFrom === 0) this.log = [];
        expect(msg.game.logFrom).toBe(this.log.length);
        this.log.push(...msg.game.log.map((l) => l.text));
        this.game = msg.game;
        if (this.room) checkView(msg.game, this.room, this.problems);
        checkLog(msg.game, this.known, this.name, this.problems);
        this.busy = false;
        break;
      case 'refused':
        this.refused.push(msg.reason);
        this.busy = false;
        break;
      case 'error':
        this.errors.push(msg.message);
        this.busy = false;
        break;
      case 'reminded':
        this.reminded.push(msg.by);
        break;
      case 'record':
        this.record = msg.record;
        break;
    }
    for (const w of this.waiters.splice(0)) w();
    if (this.auto) setTimeout(() => this.autoplay(), 0);
  }

  /** Waits until the condition holds after some message. */
  async until(cond: () => boolean, what: string, ms = 20_000): Promise<void> {
    const end = Date.now() + ms;
    while (!cond()) {
      if (Date.now() > end) throw new Error(`${this.name}: не дождались — ${what}`);
      await new Promise<void>((ok) => {
        this.waiters.push(ok);
        setTimeout(ok, 50);
      });
    }
  }

  get view(): GameState {
    return this.game!.view;
  }

  act(action: Action): void {
    this.busy = true;
    this.send({ t: 'act', action });
  }

  /**
   * A simple player: a Volley of each own ship at the first target, then «Ход окончен»; the first Reaction that can
   * be played; the first cards of a choice; «Джек ускользает» — yes; «Тортуга» — no cards.
   */
  autoplay(): void {
    if (!this.game || !this.room || this.busy || this.view.winner) return;
    const s = this.view;
    const mine = this.room.you.seats.filter((x) => !this.game!.bots.includes(x));
    if (mine.length === 0) return;
    const side = s.ships[mine[0]].side;
    const d = decider(s);
    if (!d || d.side !== side && d.kind !== 'choice') return;
    const p = s.pending;
    const key = (x: string) => `${this.game!.actions}:${x}`;
    if (p?.kind === 'reactions') {
      for (const seat of p.waiting.filter((x) => mine.includes(x))) {
        if (this.tried.has(key(seat))) continue;
        this.tried.add(key(seat));
        const card = [...s.ships[seat].hand, ...s.ships[seat].plans].find((c) => !playOptions(s, data, seat, c).reason);
        return this.act(card ? { type: 'react', seat, card } : { type: 'noReaction', seat });
      }
      return;
    }
    if (p?.kind === 'choice') {
      const seat = p.waiting.find((x) => mine.includes(x) && !this.tried.has(key(x)));
      if (!seat) return;
      this.tried.add(key(seat));
      const c = choiceFor(s, seat)!;
      return this.act({ type: 'choose', seat, cards: c.from.slice(0, c.count) });
    }
    if (p?.kind === 'jack') {
      if (mine.includes(p.ship) && !this.tried.has(key('jack'))) {
        this.tried.add(key('jack'));
        this.act({ type: 'jack', play: true });
      }
      return;
    }
    if (p?.kind === 'tortuga') {
      if (p.waiting[0] === side && !this.tried.has(key('tortuga'))) {
        this.tried.add(key('tortuga'));
        this.act({ type: 'tortuga', side, draws: {} });
      }
      return;
    }
    if (s.active !== side || mine.every((x) => this.game!.ready.includes(x))) return;
    const turn = `${s.round}:${s.active}`;
    for (const seat of mine) {
      if (s.ships[seat].sunk || this.tried.has(`${turn}:${seat}`)) continue;
      this.tried.add(`${turn}:${seat}`);
      const t = volleyTargets(s, data, { ship: seat }).targets[0];
      if (t) return this.act({ type: 'volley', ship: seat, target: t.target });
    }
    this.busy = true;
    this.send({ t: 'ready' });
  }
}

async function enter(srv: GameServer, name: string, code?: string, settings: Partial<RoomSettings> = {}): Promise<Client> {
  const c = await new Client(`ws://127.0.0.1:${srv.port}/ws`, name).open();
  c.send(code ? { t: 'join', code, name } : { t: 'create', name, settings });
  await c.until(() => !!c.room, 'комната');
  return c;
}

/** A room where each client sits on the given seats; empty seats get bots; the creator starts. */
async function table(srv: GameServer, seating: Record<string, string[]>, settings: Partial<RoomSettings> = { seed: 7 }) {
  const names = Object.keys(seating);
  const host = await enter(srv, names[0], undefined, settings);
  const code = host.room!.code;
  const all = [host];
  for (const name of names.slice(1)) all.push(await enter(srv, name, code));
  for (const c of all) for (const seat of seating[c.name]) c.send({ t: 'sit', seat });
  await host.until(() => Object.values(seating).flat().every((seat) => host.room!.seats[seat].player), 'все сели');
  host.send({ t: 'start' });
  await host.until(() => host.room!.phase !== 'lobby', 'старт');
  // Secret placement: one person of each team.
  for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as const) {
    const placer = all.find((c) => c.room!.you.seats.some((x) => data.ships.find((d) => d.code === x)!.side === side));
    const codes = data.ships.filter((x) => x.side === side).map((x) => x.code) as [string, string];
    placer?.send({ t: 'place', side, positions: codes });
  }
  for (const c of all) await c.until(() => !!c.game, 'партия');
  return { code, all };
}

const finished = (c: Client) => !!c.game?.view.winner;

describe('game server', () => {
  it('/health answers', async () => {
    const { srv } = await server();
    const r = await fetch(`http://127.0.0.1:${srv.port}/health`);
    expect(await r.json()).toMatchObject({ ok: true, rooms: 0 });
  });

  it('a broken address or Origin does not stop the server', async () => {
    const site = mkdtempSync(join(tmpdir(), 'bortom-site-'));
    dirs.push(site);
    writeFileSync(join(site, 'index.html'), '<!doctype html>');
    const { srv } = await server(undefined, { staticDir: site });
    const base = `http://127.0.0.1:${srv.port}`;
    // a broken percent escape in the path (decodeURIComponent throws URIError)
    expect((await fetch(`${base}/bortom-k-bortu/%E0%A4%A`)).status).toBe(400);
    // a request target that is not a path at all
    const raw = await new Promise<number>((done, fail) => {
      const req = httpRequest({ host: '127.0.0.1', port: srv.port, path: '//', method: 'GET' }, (r) => { r.resume(); done(r.statusCode ?? 0); });
      req.on('error', fail);
      req.end();
    });
    expect(raw).toBe(400);
    // a page opened from a file sends «Origin: null» (new URL('null') throws)
    const opened = await new Promise<boolean>((done) => {
      const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, { origin: 'null' });
      ws.on('open', () => { ws.close(); done(true); });
      ws.on('error', () => done(false));
    });
    expect(opened).toBe(true);
    const r = await fetch(`${base}/health`);
    expect(await r.json()).toMatchObject({ ok: true });
  });

  it('2 на 2: four clients play a game to the end; one reconnects in the middle; nobody sees enemy cards', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж'], Боря: ['М'], Вера: ['И'], Гоша: ['Г'] });
    const [a, b, v, g] = all;
    for (const c of all) c.auto = true;
    for (const c of all) c.autoplay();
    // A few rounds, then Вера's phone loses the connection and comes back with her token.
    await v.until(() => v.view.round >= 3 || finished(v), 'третий раунд', 60_000);
    const token = v.token;
    const seenLog = v.log.length;
    v.close();
    const v2 = await new Client(`ws://127.0.0.1:${srv.port}/ws`, 'Вера').open();
    v2.send({ t: 'hello', token });
    await v2.until(() => !!v2.game, 'возвращение');
    expect(v2.room!.you.seats).toEqual(['И']);
    expect(v2.log.length).toBeGreaterThanOrEqual(seenLog);
    v2.auto = true;
    v2.autoplay();
    for (const c of [a, b, v2, g]) await c.until(() => finished(c), 'конец партии', 120_000);
    expect(new Set([a, b, v2, g].map((c) => c.view.winner)).size).toBe(1);
    // Every log line of the end is the same for the two teams up to «без Реакции» lines, which the enemy does not get.
    expect(a.log.at(-1)).toBe(v2.log.at(-1));
    for (const c of [a, b, v, v2, g]) expect(c.problems).toEqual([]);
    // Both allies pressed «Ход окончен»: the server ended every turn only then (the game went on, it did not hang).
    expect(a.view.round).toBeGreaterThan(1);
    // The game had Volleys and Reactions.
    expect(a.log.some((l) => l.includes('Залп по'))).toBe(true);
    expect(a.log.some((l) => l.includes('Реакция'))).toBe(true);
  }, 180_000);

  it('1 на 1 with two seats each, and a spectator: the spectator sees no hand', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] });
    const watcher = await enter(srv, 'Зритель', code);
    await watcher.until(() => !!watcher.game, 'вид зрителя');
    for (const c of all) {
      c.auto = true;
      c.autoplay();
    }
    for (const c of all) await c.until(() => finished(c), 'конец партии', 120_000);
    await watcher.until(() => finished(watcher), 'конец у зрителя');
    for (const c of [...all, watcher]) expect(c.problems).toEqual([]);
    expect(watcher.view.ships['Ж'].hand.every((x) => x === HIDDEN)).toBe(true);
    watcher.act({ type: 'concede', side: 'ПИРАТЫ' });
    await watcher.until(() => watcher.refused.length > 0, 'отказ зрителю');
  }, 180_000);

  it('a person and a ship bot against two people: the bot plays only its ship, the game ends', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж'], Вера: ['И'], Гоша: ['Г'] });
    const [a] = all;
    expect(a.game!.bots).toEqual(['М']);
    for (const c of all) {
      c.auto = true;
      c.autoplay();
    }
    for (const c of all) await c.until(() => finished(c), 'конец партии', 120_000);
    // The bot moved: lines of «Месть» appear in the log of its team.
    expect(a.log.some((l) => l.startsWith('«Месть»'))).toBe(true);
    for (const c of all) expect(c.problems).toEqual([]);
  }, 180_000);

  it('«Морская карта»: a room with seaMap plays on that map; a map drawn on a device is not accepted', async () => {
    expect(cleanSettings({ seaMap: 'archipelago' }).seaMap).toBe('archipelago');
    expect(cleanSettings({ seaMap: 'random-22' }).seaMap).toBe('random-22');
    expect(cleanSettings({ seaMap: 'my-drawn-map' }).seaMap).toBeNull();
    expect(cleanSettings({ seaMap: 7 as unknown as string }).seaMap).toBeNull();
    // Names of Object.prototype are not maps (a room with «toString» did not start: reviewer 2, 15.12).
    for (const name of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) expect(cleanSettings({ seaMap: name }).seaMap).toBeNull();
    expect(cleanSettings({}).seaMap).toBeNull();
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж'], Вера: ['И'] }, { seed: 7, seaMap: 'fort-strait' });
    const [a, b] = all;
    expect(a.room!.settings.seaMap).toBe('fort-strait');
    expect(a.view.redesign?.field?.sea?.map).toBe('fort-strait');
    // The player of the Pearl moves her on the map; the enemy sees her new zone.
    const to = seaMapOf(a.view).cells.findIndex((_, z) => tryAction(a.view, { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: z }, data).ok);
    expect(to).toBeGreaterThanOrEqual(0);
    a.act({ type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to });
    await b.until(() => b.view.ships['Ж'].pos === to, 'ход по карте у противника');
    expect(a.refused).toEqual([]);
    for (const c of all) {
      c.auto = true;
      c.autoplay();
    }
    for (const c of all) await c.until(() => finished(c), 'конец партии', 120_000);
    for (const c of all) expect(c.problems).toEqual([]);
    // Both teams read the moves on the map in their logs.
    for (const c of [a, b]) expect(c.log.some((l) => l.includes('→'))).toBe(true);
  }, 180_000);

  it('«Пробы»: a room with «balans» plays its rules to the end; the enemy sees only what the rules show', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж'], Вера: ['Г'] }, { seed: 7, proby: ['balans'] });
    expect(all[0].room!.settings.proby).toEqual(['balans']);
    const [a, b] = all;
    expect(b.view.proby).toEqual(['balans']);
    // The Pirates change places in the enemy's turn only: the server refuses the Regroup of their own turn.
    a.act({ type: 'regroup', side: 'ПИРАТЫ' });
    await a.until(() => a.refused.length === 1, 'отказ');
    expect(a.refused[0]).toContain('в ход врага');
    for (const c of all) {
      c.auto = true;
      c.autoplay();
    }
    for (const c of all) await c.until(() => finished(c), 'конец партии', 120_000);
    for (const c of all) expect(c.problems).toEqual([]);
  }, 180_000);

  it('actions of another seat, after «Ход окончен» and «Ход окончен» of the enemy are refused', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж'], Боря: ['М'], Вера: ['И', 'Г'] });
    const [a, b, v] = all;
    const card = a.view.ships['Ж'].hand[0];
    v.act({ type: 'sell', seat: 'Ж', card: '?' });
    await v.until(() => v.refused.length === 1, 'отказ');
    expect(v.refused[0]).toBe('Это не ваш корабль');
    b.act({ type: 'sell', seat: 'Ж', card });
    await b.until(() => b.refused.length === 1, 'отказ союзнику');
    v.send({ t: 'ready' });
    await v.until(() => v.errors.length === 1, 'не ваш ход');
    expect(v.errors[0]).toBe('Сейчас ход противника');
    a.send({ t: 'ready' });
    await a.until(() => a.game!.ready.includes('Ж'), 'готов');
    a.act({ type: 'sell', seat: 'Ж', card });
    await a.until(() => a.refused.length === 1, 'отказ после «Ход окончен»');
    expect(a.refused[0]).toContain('Вернуться к ходу');
    a.send({ t: 'unready' });
    await a.until(() => !a.game!.ready.includes('Ж'), 'вернулся к ходу');
    a.act({ type: 'sell', seat: 'Ж', card });
    await a.until(() => a.view.ships['Ж'].hand.length === 4, 'продал');
    // The turn passes only when both allies pressed «Ход окончен».
    a.send({ t: 'ready' });
    await a.until(() => a.game!.ready.includes('Ж'), 'готов снова');
    expect(a.view.active).toBe('ПИРАТЫ');
    b.send({ t: 'ready' });
    await a.until(() => a.view.active === 'КОМПАНИЯ', 'ход перешёл');
  });

  it('«Сдаться»: the team gives up only when both of its people pressed it', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж'], Боря: ['М'], Вера: ['И', 'Г'] });
    const [a, b] = all;
    a.send({ t: 'concede', on: true });
    await a.until(() => a.game!.concede.includes('Ж'), 'голос');
    expect(a.view.winner).toBeNull();
    b.send({ t: 'concede', on: true });
    await a.until(() => a.view.winner === 'КОМПАНИЯ', 'сдались');
    expect(a.log.some((l) => l.includes('сдаются') || l.includes('сдал'))).toBe(true);
  });

  it('«Реванш»: starts when every person at the table agreed; the same seats and bots, a new seed, the placement again', async () => {
    const { srv } = await server();
    // A fixed seed of the room: the rematch still gets a new one.
    const { all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И'] }, { seed: 7 });
    const [a, b] = all;
    const first = a.game!.view;
    a.send({ t: 'rematch', on: true });
    await a.until(() => a.errors.length > 0, 'отказ до конца партии');
    expect(a.errors.at(-1)).toContain('после конца партии');
    a.send({ t: 'concede', on: true });
    await a.until(() => !!a.room!.rematch, 'голосование');
    expect(a.room!.rematch).toEqual({ agreed: 0, need: 2, you: false });
    a.send({ t: 'rematch', on: true });
    await b.until(() => b.room!.rematch?.agreed === 1, 'один голос');
    expect(a.room!.phase).toBe('game');
    expect(b.room!.rematch).toEqual({ agreed: 1, need: 2, you: false });
    b.send({ t: 'rematch', on: true });
    await a.until(() => a.room!.match === 2, 'реванш');
    expect(a.room!.phase).toBe('placement');
    expect(a.room!.rematch).toBeNull();
    expect(a.room!.seats.Г.bot).toBe(true);
    expect(a.room!.you.seats).toEqual(['Ж', 'М']);
    expect(b.room!.you.seats).toEqual(['И']);
    a.game = null;
    b.game = null;
    a.send({ t: 'place', side: 'ПИРАТЫ', positions: ['Ж', 'М'] });
    b.send({ t: 'place', side: 'КОМПАНИЯ', positions: ['И', 'Г'] });
    for (const c of all) await c.until(() => !!c.game && !c.game.view.winner, 'новая партия');
    expect(a.game!.actions).toBe(0);
    expect(a.game!.bots).toEqual(['Г']);
    // A new seed: the hands of the new game differ from the first one's.
    expect(a.game!.view.ships.Ж.hand).not.toEqual(first.ships.Ж.hand);
  });

  it('«Скачать партию» by network: only after the end, and the record replays the game', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] });
    const [a] = all;
    a.send({ t: 'record' });
    await a.until(() => a.errors.length > 0, 'отказ');
    expect(a.errors.at(-1)).toContain('после её конца');
    expect(a.record).toBeNull();
    a.send({ t: 'concede', on: true });
    await a.until(() => finished(a), 'конец');
    a.send({ t: 'record' });
    await a.until(() => !!a.record, 'запись');
    const r = a.record!;
    expect(r.format).toBe('bortom-k-bortu/match');
    expect(replay(data, r.setup, r.actions).winner).toBe('КОМПАНИЯ');
  });

  it('after a restart of the server the game goes on; players come back by their tokens', async () => {
    const first = await server();
    const { code, all } = await table(first.srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] });
    const [a, b] = all;
    a.act({ type: 'sell', seat: 'Ж', card: a.view.ships['Ж'].hand[0] });
    await a.until(() => a.game!.actions === 1, 'действие');
    const view = a.view;
    for (const c of all) c.close();
    await first.srv.close();
    servers.splice(servers.indexOf(first.srv), 1);
    const second = await server(first.dir);
    expect([...second.srv.rooms.keys()]).toEqual([code]);
    const a2 = await new Client(`ws://127.0.0.1:${second.srv.port}/ws`, 'Аня').open();
    a2.send({ t: 'hello', token: a.token });
    await a2.until(() => !!a2.game, 'вернулась');
    expect(a2.view).toEqual(view);
    expect(a2.room!.you.seats).toEqual(['Ж', 'М']);
    const b2 = await new Client(`ws://127.0.0.1:${second.srv.port}/ws`, 'Боря').open();
    b2.send({ t: 'hello', token: 'чужой' });
    await b2.until(() => b2.messages > 0, 'ответ на чужой токен');
    expect(b2.room).toBeNull();
    b2.send({ t: 'hello', token: b.token });
    await b2.until(() => !!b2.game, 'вернулся');
  });

  it('the folder of the rooms removed under a running game: the server goes on and writes the room again', async () => {
    const { srv, dir } = await server();
    const { code, all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] });
    const [a] = all;
    rmSync(join(dir, 'rooms'), { recursive: true, force: true });
    a.act({ type: 'sell', seat: 'Ж', card: a.view.ships['Ж'].hand[0] });
    await a.until(() => a.game!.actions === 1, 'действие');
    const r = await fetch(`http://127.0.0.1:${srv.port}/health`);
    expect(await r.json()).toMatchObject({ ok: true, rooms: 1 });
    expect(existsSync(join(dir, 'rooms', `${code}.json`))).toBe(true);
  });

  it('«Заменить ботом»: the creator gives a player who left to a bot; the player comes back to the seat', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] });
    const [a, b] = all;
    a.send({ t: 'replace', seat: 'И' });
    await a.until(() => a.errors.length === 1, 'игрок в сети');
    expect(a.errors[0]).toBe('Этот игрок в сети');
    const token = b.token;
    b.close();
    await a.until(() => !a.room!.seats['И'].online, 'Боря вышел');
    a.send({ t: 'replace', seat: 'И' });
    await a.until(() => a.game!.bots.includes('И') && a.game!.bots.includes('Г'), 'боты');
    // The bots play the Company's turn after the Pirates end theirs (Аня answers the Reaction windows).
    a.auto = true;
    a.autoplay();
    await a.until(() => a.view.round >= 2 || !!a.view.winner, 'ход ботов прошёл', 30_000);
    a.auto = false;
    const b2 = await new Client(`ws://127.0.0.1:${srv.port}/ws`, 'Боря').open();
    b2.send({ t: 'hello', token });
    await b2.until(() => !!b2.game && b2.game.bots.length === 0, 'место вернулось');
    expect(b2.room!.seats['И']).toMatchObject({ bot: false, replaced: false, online: true });
  });

  it('«Напомнить» reaches the people the game waits for, not more often than every 10 s', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж'], Боря: ['М'], Вера: ['И', 'Г'] });
    const [a, b, v] = all;
    a.send({ t: 'ready' });
    await a.until(() => a.game!.ready.includes('Ж'), 'готов');
    v.send({ t: 'remind' });
    await b.until(() => b.reminded.length === 1, 'напоминание');
    expect(b.reminded[0]).toBe('Вера');
    expect(a.reminded).toEqual([]);
    v.send({ t: 'remind' });
    await v.until(() => v.errors.length === 1, 'не чаще раза в 10 с');
  });

  it('the lobby: seats of one team only, the coin, bots by the creator, a wrong code', async () => {
    const { srv } = await server();
    const host = await enter(srv, 'Аня');
    const code = host.room!.code;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{5}$/);
    host.send({ t: 'sit', seat: 'Ж' });
    host.send({ t: 'sit', seat: 'И' });
    await host.until(() => host.errors.length === 1, 'другая команда');
    const b = await enter(srv, 'Боря', code.toLowerCase());
    b.send({ t: 'sit', seat: 'Ж' });
    await b.until(() => b.errors.length === 1, 'занято');
    b.send({ t: 'bot', seat: 'Г', on: true });
    await b.until(() => b.errors.length === 2, 'не создатель');
    b.send({ t: 'sit', seat: 'И' });
    host.send({ t: 'coin' });
    await host.until(() => !!host.room!.coin, 'жребий');
    expect(host.room!.coin).toMatch(/Аня — за (Пиратов|Компанию), Боря — за (Пиратов|Компанию)|Боря — за .*, Аня — за/);
    const lost = await new Client(`ws://127.0.0.1:${srv.port}/ws`, 'Гость').open();
    lost.send({ t: 'join', code: 'ZZZZZ', name: 'Гость' });
    await lost.until(() => lost.errors.length === 1, 'нет комнаты');
    expect(lost.errors[0]).toContain('ZZZZZ');
  });

  it('too many messages and too big messages are refused', async () => {
    const { srv } = await server(undefined, { rate: { burst: 10, perSecond: 1 } });
    const c = await new Client(`ws://127.0.0.1:${srv.port}/ws`, 'Спамер').open();
    for (let i = 0; i < 20; i++) c.send({ t: 'ping' });
    await c.until(() => c.errors.length > 0, 'ограничение частоты');
    expect(c.errors[0]).toContain('Слишком много сообщений');
    const closed = new Promise<number>((ok) => c.ws.once('close', (code) => ok(code)));
    c.ws.send('x'.repeat(20_000));
    expect(await closed).toBe(1009);
  });
});

/** A seed where the first Volley of «Жемчужина» at «Индевор» finds the Company with (or without) a Reaction. */
function seedWhere(withReaction: boolean): number {
  for (let seed = 1; seed < 3000; seed++) {
    const s = createGame(data, { seed, positions: { ПИРАТЫ: ['Ж', 'М'], КОМПАНИЯ: ['И', 'Г'] }, pauseEmptyWindows: true }).state;
    const r = applyAction(s, { type: 'volley', ship: 'Ж', target: 'И' }, data).state;
    if (r.pending?.kind === 'reactions' && r.pending.waiting.length > 0 === withReaction) return seed;
  }
  throw new Error('no seed');
}

describe('game server: the Reaction window', () => {
  it('no Reaction to play: the attackers wait the pause like a real window, the window closes by itself', async () => {
    const { srv } = await server(undefined, { delays: { bot: [0, 0], pause: [300, 300] } });
    const { all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] }, { seed: seedWhere(false) });
    const [a, b] = all;
    const start = Date.now();
    a.act({ type: 'volley', ship: 'Ж', target: 'И' });
    await a.until(() => a.view.pending?.kind === 'reactions', 'окно у нападающих');
    // The attackers see the whole team deciding; the defenders know they have nothing.
    expect(a.view.pending).toMatchObject({ waiting: ['И', 'Г'] });
    await b.until(() => b.view.pending?.kind === 'reactions', 'окно у защищающихся');
    expect(b.view.pending).toMatchObject({ waiting: [] });
    // The window «до урона» closes by itself after the pause; then the Volley hits.
    await a.until(() => a.log.some((l) => l.startsWith('Попадание')), 'попадание', 5000);
    expect(Date.now() - start).toBeGreaterThanOrEqual(250);
    expect(a.problems).toEqual([]);
  }, 15_000);

  it('against bots only there is no pause', async () => {
    const { srv } = await server(undefined, { delays: { bot: [0, 0], pause: [5000, 5000] } });
    const { all } = await table(srv, { Аня: ['Ж', 'М'] }, { seed: seedWhere(false) });
    const [a] = all;
    const start = Date.now();
    a.act({ type: 'volley', ship: 'Ж', target: 'И' });
    await a.until(() => a.log.some((l) => l.startsWith('Попадание')), 'попадание', 3000);
    expect(Date.now() - start).toBeLessThan(2000);
  });

  it('the timer of the room closes a window nobody answers', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] }, { seed: seedWhere(true), reactionTimer: 1 });
    const [a, b] = all;
    a.act({ type: 'volley', ship: 'Ж', target: 'И' });
    await b.until(() => b.view.pending?.kind === 'reactions' && b.view.pending.waiting.length > 0, 'окно');
    const start = Date.now();
    await a.until(() => a.log.some((l) => l.startsWith('Попадание')), 'окно закрылось по таймеру', 5000);
    expect(Date.now() - start).toBeGreaterThanOrEqual(800);
  });
});

/**
 * Makes `captain` a sunk ship whose captain plays on its ally's board (as the engine tests do: sunk, Hull 0), with a
 * Charge in the captain's hand; then a message of a player of that team makes the server send the new views.
 */
async function captainize(srv: GameServer, code: string, captain: string, by: Client, n = 1): Promise<string[]> {
  const t = srv.rooms.get(code)!.table!;
  const s = structuredClone(t.state);
  const ship = s.ships[captain];
  ship.sunk = true;
  ship.tracks.hull = 0;
  const isCharge = (c: string) => cardByCode(data, c).type === 'ЗАРЯД';
  const cards = [...new Set(ship.hand.filter(isCharge))].slice(0, n);
  for (const card of ship.deck) {
    if (cards.length >= n) break;
    if (!isCharge(card) || cards.includes(card)) continue;
    ship.deck.splice(ship.deck.indexOf(card), 1);
    ship.hand.push(card);
    cards.push(card);
  }
  t.state = s;
  const before = by.messages;
  by.send({ t: 'unready' });
  await by.until(() => by.messages > before && !!by.game?.view.ships[captain].sunk, 'капитан');
  return cards;
}

/** A Volley of the ally `ship` with the captain's Charge, at the first target it may have. */
function captainVolley(c: Client, ship: string, captain: string, card: string): Action {
  const target = volleyTargets(c.view, data, { ship, charge: card, chargeFrom: captain }).targets[0].target;
  return { type: 'volley', ship, target, charge: card, chargeFrom: captain };
}

describe('game server: the captain of a sunk ship (P6)', () => {
  it('the ally is another person: the captain may not fire the ally’s Volley, the ally may not take the Charge unoffered', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['М'], Боря: ['Ж'], Вера: ['И', 'Г'] });
    const [a, b] = all;
    const [card] = await captainize(srv, code, 'М', a);
    await b.until(() => !!b.view.ships['М'].sunk, 'капитан у союзника');
    a.act(captainVolley(a, 'Ж', 'М', card));
    await a.until(() => a.refused.length === 1, 'отказ капитану');
    expect(a.refused[0]).toBe('Этим кораблём играет союзник: Залп даёт он, а вы можете предложить ему Заряд');
    b.act(captainVolley(b, 'Ж', 'М', card));
    await b.until(() => b.refused.length === 1, 'отказ союзнику');
    expect(b.refused[0]).toBe('Заряд — только из своей руки');
    expect(a.game!.actions).toBe(0);
  });

  it('the ally is a bot: the captain fires the Volley with the Charge as before', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['М'], Вера: ['И', 'Г'] });
    const [a] = all;
    expect(a.game!.bots).toEqual(['Ж']);
    const [card] = await captainize(srv, code, 'М', a);
    a.act(captainVolley(a, 'Ж', 'М', card));
    await a.until(() => a.game!.actions > 0, 'Залп');
    expect(a.refused).toEqual([]);
    expect(a.view.ships['М'].discard).toContain(card);
    expect(a.view.turn.captainPlayed).toEqual(['М']);
  });

  it('the ally is a bot or the same person: nothing to offer', async () => {
    const { srv } = await server();
    const bot = await table(srv, { Аня: ['М'], Вера: ['И', 'Г'] });
    const [card] = await captainize(srv, bot.code, 'М', bot.all[0]);
    bot.all[0].send({ t: 'offer', seat: 'М', card });
    await bot.all[0].until(() => bot.all[0].errors.length === 1, 'отказ: бот');
    expect(bot.all[0].errors[0]).toBe('Союзным кораблём играет бот: добавьте Заряд в его Залп сами');
    const one = await table(srv, { Аня: ['Ж', 'М'], Вера: ['И', 'Г'] });
    const [card2] = await captainize(srv, one.code, 'М', one.all[0]);
    one.all[0].send({ t: 'offer', seat: 'М', card: card2 });
    await one.all[0].until(() => one.all[0].errors.length === 1, 'отказ: оба корабля');
    expect(one.all[0].errors[0]).toBe('Оба корабля ваши: добавьте Заряд в Залп сами');
  });

  it('one person plays both ships: the captain’s Charge goes into the Volley as before', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['Ж', 'М'], Вера: ['И', 'Г'] });
    const [a] = all;
    const [card] = await captainize(srv, code, 'М', a);
    a.act(captainVolley(a, 'Ж', 'М', card));
    await a.until(() => a.game!.actions > 0, 'Залп');
    expect(a.refused).toEqual([]);
    expect(a.view.ships['М'].discard).toContain(card);
  });
});

describe('game server: the captain offers a Charge (P6)', () => {
  it('the ally sees the offer, the enemy and a spectator get nothing; the ally fires with the offered Charge only', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['М'], Боря: ['Ж'], Вера: ['И', 'Г'] });
    const [a, b, v] = all;
    const w = await enter(srv, 'Зритель', code);
    await w.until(() => !!w.game, 'вид зрителя');
    const [card, other] = await captainize(srv, code, 'М', a, 2);
    expect(other).toBeDefined();
    for (const c of [b, v, w]) await c.until(() => !!c.game?.view.ships['М'].sunk, 'капитан у всех');
    const enemyBefore = JSON.stringify(v.game);
    const watcherBefore = JSON.stringify(w.game);
    const [vn, wn] = [v.messages, w.messages];
    a.send({ t: 'offer', seat: 'М', card });
    await b.until(() => b.game!.offers.length === 1, 'предложение у союзника');
    expect(b.game!.offers).toEqual([{ from: 'М', to: 'Ж', card }]);
    expect(a.game!.offers).toEqual([{ from: 'М', to: 'Ж', card }]);
    // The enemy and the spectator get no message at all (an empty update would tell them when the team spoke, R-08).
    await new Promise((r) => setTimeout(r, 200));
    expect([v.messages, w.messages]).toEqual([vn, wn]);
    expect(JSON.stringify(v.game)).toBe(enemyBefore);
    expect(JSON.stringify(w.game)).toBe(watcherBefore);
    expect(v.game!.offers).toEqual([]);
    // Another Charge of the captain was not offered.
    b.act(captainVolley(b, 'Ж', 'М', other));
    await b.until(() => b.refused.length === 1, 'отказ: не предложен');
    expect(b.refused[0]).toBe('Заряд — только из своей руки');
    b.act(captainVolley(b, 'Ж', 'М', card));
    await b.until(() => b.view.ships['М'].discard.includes(card), 'Залп с Зарядом капитана');
    expect(b.view.turn.captainPlayed).toEqual(['М']);
    await a.until(() => a.game!.offers.length === 0, 'предложение исчезло у капитана');
    expect(b.game!.offers).toEqual([]);
    for (const c of [a, b, v, w]) expect(c.problems).toEqual([]);
  });

  it('withdraw; the offer goes when the card is sold and at the end of the turn; wrong offers are refused', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['М'], Боря: ['Ж'], Вера: ['И', 'Г'] });
    const [a, b, v] = all;
    const [card, other] = await captainize(srv, code, 'М', a, 2);
    await b.until(() => !!b.game?.view.ships['М'].sunk, 'капитан у союзника');
    const nonCharge = a.view.ships['М'].hand.find((c) => cardByCode(data, c).type !== 'ЗАРЯД');
    const refusals: [Client, ClientMsg, string][] = [
      [b, { t: 'offer', seat: 'Ж', card: b.view.ships['Ж'].hand[0] }, 'Предложить Заряд может только капитан утонувшего корабля'],
      [b, { t: 'offer', seat: 'М', card }, 'Это не ваш корабль'],
      [a, { t: 'offer', seat: 'М', card: 'Ж-01' }, 'Этой карты нет у капитана'],
      ...(nonCharge ? [[a, { t: 'offer', seat: 'М', card: nonCharge }, 'Предложить можно только Заряд'] as [Client, ClientMsg, string]] : []),
    ];
    for (const [c, msg, why] of refusals) {
      const n = c.errors.length;
      c.send(msg);
      await c.until(() => c.errors.length > n, why);
      expect(c.errors.at(-1)).toBe(why);
    }
    // Withdraw: the ally may not take the Charge any more.
    a.send({ t: 'offer', seat: 'М', card });
    await b.until(() => b.game!.offers.length === 1, 'предложение');
    a.send({ t: 'unoffer', seat: 'М' });
    await b.until(() => b.game!.offers.length === 0, 'отозвано');
    b.act(captainVolley(b, 'Ж', 'М', card));
    await b.until(() => b.refused.length === 1, 'отказ после отзыва');
    // The captain sells the offered card: the offer is gone.
    a.send({ t: 'offer', seat: 'М', card });
    await b.until(() => b.game!.offers.length === 1, 'предложение снова');
    a.act({ type: 'sell', seat: 'М', card });
    await b.until(() => b.game!.offers.length === 0, 'карта продана');
    // After «Ход окончен» the captain offers nothing; the offer made before goes at the end of the turn.
    a.send({ t: 'offer', seat: 'М', card: other });
    await b.until(() => b.game!.offers.length === 1, 'предложение другого Заряда');
    a.send({ t: 'ready' });
    await a.until(() => a.game!.ready.includes('М'), 'капитан готов');
    const n = a.errors.length;
    a.send({ t: 'offer', seat: 'М', card: other });
    await a.until(() => a.errors.length > n, 'отказ после «Ход окончен»');
    expect(a.errors.at(-1)).toContain('Вернуться к ходу');
    expect(b.game!.offers).toEqual([{ from: 'М', to: 'Ж', card: other }]);
    b.send({ t: 'ready' });
    await b.until(() => b.view.active === 'КОМПАНИЯ', 'ход перешёл');
    expect(b.game!.offers).toEqual([]);
    for (const c of [a, b, v]) expect(c.problems).toEqual([]);
  });

  it('liveOffers: an offer lives while the card is there, the captain has not played and the ally is afloat and a person', () => {
    const s = createGame(data, { seed: 3, positions: { ПИРАТЫ: ['Ж', 'М'], КОМПАНИЯ: ['И', 'Г'] } }).state;
    s.ships['М'].sunk = true;
    s.ships['М'].tracks.hull = 0;
    const card = s.ships['М'].hand[0];
    const offers = [{ from: 'М', to: 'Ж', card }];
    expect(liveOffers(s, offers, new Set())).toEqual(offers);
    expect(liveOffers(s, offers, new Set(['Ж']))).toEqual([]);
    expect(liveOffers({ ...s, turn: { ...s.turn, captainPlayed: ['М'] } }, offers, new Set())).toEqual([]);
    const gone = structuredClone(s);
    gone.ships['М'].hand = gone.ships['М'].hand.slice(1).filter((c) => c !== card);
    expect(liveOffers(gone, offers, new Set())).toEqual([]);
    const sunk = structuredClone(s);
    sunk.ships['Ж'].sunk = true;
    expect(liveOffers(sunk, offers, new Set())).toEqual([]);
  });
});

describe('game server: presets and the admin password (E9c)', () => {
  /** A password of the tests only: the real one is written by the owner of the server into .env. */
  const PASSWORD = 'test-only-пароль-42';
  const preset = () => {
    const d = structuredClone(raw) as any;
    d.ships.find((x: any) => x.code === 'М').hull = 13;
    return d;
  };
  const call = (port: number, method: string, path: string, body?: unknown, password?: string) =>
    fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      // As the admin page sends it: percent-encoded (a header carries only Latin-1).
      headers: { 'content-type': 'application/json', ...(password !== undefined ? { authorization: `Bearer ${encodeURIComponent(password)}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  it('without ADMIN_PASSWORD the admin routes are off: 403 with a clear text', async () => {
    const { srv } = await server();
    const r = await call(srv.port, 'POST', '/admin/presets', { name: 'Тест', data: preset() }, PASSWORD);
    expect(r.status).toBe(403);
    expect((await r.json()).error).toContain('выключена');
    expect((await (await call(srv.port, 'GET', '/presets')).json()).presets).toEqual([]);
  });

  it('a wrong password: 401 after a delay, nothing saved', async () => {
    const { srv } = await server(undefined, { adminPassword: PASSWORD, adminDelayMs: 50 });
    const t = Date.now();
    const r = await call(srv.port, 'POST', '/admin/presets', { name: 'Тест', data: preset() }, 'не тот');
    expect(r.status).toBe(401);
    expect(Date.now() - t).toBeGreaterThanOrEqual(45);
    expect((await r.json()).error).toContain('Неверный пароль');
    expect((await call(srv.port, 'POST', '/admin/presets', { name: 'Тест', data: preset() })).status).toBe(401);
    expect((await (await call(srv.port, 'GET', '/presets')).json()).presets).toEqual([]);
  });

  it('the right password: the preset is in the list and loads; delete removes it', async () => {
    const { srv } = await server(undefined, { adminPassword: PASSWORD, adminDelayMs: 0 });
    const r = await call(srv.port, 'POST', '/admin/presets', { name: 'Крепкая Месть', data: preset() }, PASSWORD);
    expect(r.status).toBe(200);
    const info = await r.json();
    const list = (await (await call(srv.port, 'GET', '/presets')).json()).presets;
    expect(list).toEqual([{ name: 'Крепкая Месть', hash: info.hash, updated: info.updated }]);
    const got = await (await call(srv.port, 'GET', `/presets/${encodeURIComponent('Крепкая Месть')}`)).json();
    expect(got.hash).toBe(info.hash);
    expect(got.data.ships.find((x: any) => x.code === 'М').hull).toBe(13);
    expect((await call(srv.port, 'DELETE', `/admin/presets/${encodeURIComponent('Крепкая Месть')}`, undefined, PASSWORD)).status).toBe(200);
    expect((await (await call(srv.port, 'GET', '/presets')).json()).presets).toEqual([]);
  });

  it('a broken preset: 400 with the problems in words', async () => {
    const { srv } = await server(undefined, { adminPassword: PASSWORD, adminDelayMs: 0 });
    const bad = preset();
    bad.decks['М'][0].cost = -1;
    const r = await call(srv.port, 'POST', '/admin/presets', { name: 'Битый', data: bad }, PASSWORD);
    expect(r.status).toBe(400);
    const body = await r.json();
    expect(body.error).toContain('ошибки в данных');
    expect(body.error).toContain('«Ядра»');
    expect(body.error).toContain('cost');
    const notJson = await fetch(`http://127.0.0.1:${srv.port}/admin/presets`, { method: 'POST', headers: { authorization: `Bearer ${encodeURIComponent(PASSWORD)}` }, body: '{' });
    expect(notJson.status).toBe(400);
    expect((await notJson.json()).error).toContain('это не JSON');
    expect((await (await call(srv.port, 'GET', '/presets')).json()).presets).toEqual([]);
  });
});

// ——— Bug hunt of December 2026 (docs/review/bugs-2026-12.md) ———

describe('bug hunt: the end of the turn on the server', () => {
  const settings = { ...DEFAULT_ROOM_SETTINGS };
  const fast = { bot: [0, 0] as [number, number], pause: [0, 0] as [number, number] };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it('№2: the Pearl sinks after her player pressed «Ход окончен» with Plans — the turn still ends', () => {
    const t = new Table(data, { seed: 1, positions: { ПИРАТЫ: ['Ж', 'М'], КОМПАНИЯ: ['И', 'Г'] }, sea: true }, settings, [], fast, () => {});
    const s = t.state;
    expect(s.pending).toBeNull();
    s.sea!.current = seaCards(data).find((c) => c.key === 'reefs')!.code;
    s.ships['Ж'].tracks.hull = 1;
    s.teams['ПИРАТЫ'].powder = 0;
    expect(t.setReady(['Ж'], true, [s.ships['Ж'].hand[0]])).toBeNull();
    expect(t.act({ type: 'regroup', side: 'ПИРАТЫ' })).toBeNull();
    expect(t.state.ships['Ж'].sunk).toBe(true);
    expect(() => t.setReady(['М'], true)).not.toThrow();
    expect(t.state.active).toBe('КОМПАНИЯ');
    t.dispose();
  });

  it('№1, №13: Plans that are not in the hand or not a list do not stop the turn or crash the server through a bot timer', async () => {
    const uncaught: unknown[] = [];
    const handler = (e: unknown) => uncaught.push(e);
    process.on('uncaughtException', handler);
    try {
      for (const plans of [['Ж-99', 'Ж-98', 'Ж-97'], 'Ж-01', { length: 1 }, [null]]) {
        const t = new Table(data, { seed: 1, positions: { ПИРАТЫ: ['Ж', 'М'], КОМПАНИЯ: ['И', 'Г'] }, sea: false }, settings, ['М', 'И', 'Г'], fast, () => {});
        expect(() => t.setReady(['Ж'], true, plans as unknown as string[])).not.toThrow();
        for (let i = 0; i < 40 && t.state.active === 'ПИРАТЫ' && t.state.round === 1; i++) await wait(5);
        expect(t.state.active === 'КОМПАНИЯ' || t.state.round > 1, JSON.stringify(plans)).toBe(true);
        t.dispose();
      }
    } finally {
      process.off('uncaughtException', handler);
    }
    expect(uncaught.map(String)).toEqual([]);
  });

  it('«Бот-союзник»: a signal of the enemy does not cancel the person’s request; signals do not stop the bot', async () => {
    const options = { seed: 7, positions: { ПИРАТЫ: ['Ж', 'М'] as [string, string], КОМПАНИЯ: ['И', 'Г'] as [string, string] }, sea: false, proby: ['soyuznik'] };
    const t = new Table(data, options, settings, ['М'], { bot: [40, 40], pause: [1, 1] }, () => {});
    const said = () => t.signals.filter((x) => x.from === 'М').map((x) => x.kind);
    for (let i = 0; i < 40 && said().length === 0; i++) await wait(5);
    expect(said()).toEqual(['target']);
    // The person asks, then for 0.4 s the enemy and the person signal by turns, faster than the bot's pause.
    t.addSignal('Ж', 'target', 'И');
    t.addSignal('И', 'target', 'Ж');
    // Only the last few signals are kept: the answers are collected as they come.
    const answers = new Map<number, string>();
    for (let i = 0; i < 20; i++) {
      await wait(20);
      for (const x of t.signals) if (x.from === 'М' && x.kind !== 'target') answers.set(x.n, x.kind);
      t.addSignal(i % 2 ? 'И' : 'Ж', 'target', i % 2 ? 'Ж' : 'И');
    }
    expect(answers.size).toBeGreaterThan(2);
    expect(new Set(answers.values())).toEqual(new Set(['yes']));
    t.setReady(['Ж'], true);
    const shot = () => t.actions.find((x) => x.type === 'volley' && x.ship === 'М');
    for (let i = 0; i < 100 && !shot(); i++) await wait(10);
    expect(shot()).toMatchObject({ target: 'И' });
    t.dispose();
  });

  it('the reasons of the bots’ moves stay in the log after a restart of the server', async () => {
    const options = { seed: 3, positions: { ПИРАТЫ: ['Ж', 'М'] as [string, string], КОМПАНИЯ: ['И', 'Г'] as [string, string] }, sea: false };
    const t = new Table(data, options, settings, ['Ж', 'М', 'И', 'Г'], fast, () => {});
    const reasons = (x: Table) => x.infoFor([], 0).log.filter((l) => l.why).map((l) => `${l.text} ${l.why}`);
    for (let i = 0; i < 400 && reasons(t).length < 3; i++) await wait(5);
    const record = structuredClone(t.record());
    const before = reasons(t);
    t.dispose();
    expect(before.length).toBeGreaterThanOrEqual(3);
    const restored = new Table(data, options, settings, record.bots, fast, () => {}, record);
    expect(reasons(restored)).toEqual(before);
    restored.dispose();
  });

  it('№5: a game restored after a restart of the server goes on: the bots of the Company move', async () => {
    const options = () => ({ seed: 3, positions: { ПИРАТЫ: ['Ж', 'М'] as [string, string], КОМПАНИЯ: ['И', 'Г'] as [string, string] }, sea: false });
    const t = new Table(data, options(), settings, ['И', 'Г'], fast, () => {});
    t.setReady(['Ж', 'М'], true);
    const record = t.record();
    t.dispose();
    expect(t.state.active).toBe('КОМПАНИЯ');
    const restored = new Table(data, options(), settings, record.bots, fast, () => {}, record);
    const n = restored.actions.length;
    for (let i = 0; i < 40 && restored.actions.length === n; i++) await wait(5);
    expect(restored.actions.length).toBeGreaterThan(n);
    restored.dispose();
  });
});

describe('bug hunt: a room where the Pirates are bots', () => {
  it('№14: one person plays the Company against bot Pirates — the bots start the game by themselves', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Вера: ['И', 'Г'] });
    const [vera] = all;
    await vera.until(() => (vera.game?.actions ?? 0) > 0, 'первый ход ботов-Пиратов', 3000);
    expect(vera.game!.actions).toBeGreaterThan(0);
  });
});

describe('bug hunt: odd messages of a client', () => {
  it('№4: a seat «__proto__» is refused and writes nothing into every object of the server', async () => {
    const { srv } = await server();
    const c = await enter(srv, 'Оля');
    for (const t of ['sit', 'stand', 'bot'] as const) c.send({ t, seat: '__proto__', on: true } as ClientMsg);
    c.send({ t: 'sit', seat: 'constructor' });
    await c.until(() => c.errors.length >= 4, 'отказы');
    expect(({} as Record<string, unknown>).player).toBeUndefined();
    expect(({} as Record<string, unknown>).bot).toBeUndefined();
    expect(c.errors.every((e) => e === 'Нет такого корабля' || e === 'Это не ваше место')).toBe(true);
  });
});

describe('«Морская карта»: who may move a ship on the map', () => {
  it('own ships only, only in a game on the sea map', () => {
    const ctx = { bots: new Set<string>(), offers: [] };
    const sea = createGame(data, { seed: 5, seaMap: 'fort-strait' }).state;
    const move = { type: 'bfMove', side: 'ПИРАТЫ', ship: 'Ж', to: 0 } as const;
    expect(permissionRefusal(sea, data, ['Ж'], move, false, ctx)).toBeNull();
    expect(permissionRefusal(sea, data, ['М'], move, false, ctx)).toBe(permissionRefusal(sea, data, ['М'], { type: 'sword', ship: 'Ж' }, false, ctx));
    expect(permissionRefusal(sea, data, ['И'], move, false, ctx)).not.toBeNull();
    expect(permissionRefusal(sea, data, ['Ж'], { type: 'seaFort', side: 'ПИРАТЫ', ship: 'Ж' }, false, ctx)).toBeNull();
    expect(permissionRefusal(sea, data, ['Ж'], { type: 'bfHook', side: 'ПИРАТЫ', ship: 'Ж', target: 'И' }, false, ctx)).toBe('Этого действия нет в основной игре');
    const plain = createGame(data, { seed: 5 }).state;
    expect(permissionRefusal(plain, data, ['Ж'], move, false, ctx)).toBe('Этого действия нет в основной игре');
  });
});

describe('bug hunt: whose cards', () => {
  it('№7: the player of the Endeavour orders «Сердце Дейви Джонса» but may not spend a Charge from the hand of the Dutchman’s player', () => {
    let s = createGame(data, { seed: 5, sea: false, positions: { ПИРАТЫ: ['Ж', 'М'], КОМПАНИЯ: ['И', 'Г'] } }).state;
    s = applyAction(s, { type: 'endTurn', side: 'ПИРАТЫ' }, data).state;
    const card = [...s.ships['Г'].deck, ...s.ships['Г'].hand].find((c) => cardByCode(data, c).type === 'ЗАРЯД')!;
    s.ships['Г'].deck = s.ships['Г'].deck.filter((c) => c !== card);
    if (!s.ships['Г'].hand.includes(card)) s.ships['Г'].hand.push(card);
    const ctx = { bots: new Set<string>(), offers: [] };
    const heart = (extra: object) => ({ type: 'volley', ship: 'Г', target: 'М', heart: true, charge: card, ...extra }) as Action;
    expect(permissionRefusal(s, data, ['И'], heart({}), false, ctx)).toBe('Заряд — только из своей руки');
    expect(permissionRefusal(s, data, ['И'], heart({ chargeFrom: 'Г' }), false, ctx)).toBe('Заряд — только из своей руки');
    // Without a Charge, or when one person plays both ships, or the Dutchman is a bot — allowed.
    expect(permissionRefusal(s, data, ['И'], { type: 'volley', ship: 'Г', target: 'М', heart: true }, false, ctx)).toBeNull();
    expect(permissionRefusal(s, data, ['И', 'Г'], heart({}), false, ctx)).toBeNull();
    expect(permissionRefusal(s, data, ['И'], heart({}), false, { bots: new Set(['Г']), offers: [] })).toBeNull();
  });
});

describe('bug hunt: what an ally sees on the server', () => {
  const fast = { bot: [0, 0] as [number, number], pause: [0, 0] as [number, number] };
  const positions = () => ({ ПИРАТЫ: ['Ж', 'М'] as [string, string], КОМПАНИЯ: ['И', 'Г'] as [string, string] });

  it('№8: with the allies’ hands hidden, the ally does not learn the cards the Pearl took with «Компас Джека»', () => {
    const t = new Table(data, { seed: 1, positions: positions(), sea: false }, { ...DEFAULT_ROOM_SETTINGS, allyHands: false }, [], fast, () => {});
    const pearl = t.state.ships['Ж'];
    const [code] = codesOf('Ж', 'Компас Джека');
    expect(cardByCode(data, code).name).toBe('Компас Джека');
    pearl.deck = pearl.deck.filter((c) => c !== code);
    pearl.hand = pearl.hand.filter((c) => c !== code);
    pearl.hand.push(code);
    expect(t.act({ type: 'playCard', seat: 'Ж', card: code })).toBeNull();
    const p = t.state.pending!;
    expect(p.kind).toBe('choice');
    const options = p.kind === 'choice' ? p.options : [];
    expect(t.act({ type: 'choose', seat: 'Ж', cards: options.slice(0, 2) })).toBeNull();
    const ally = t.infoFor(['М'], 0);
    const last = ally.last!.action;
    expect(last.type === 'choose' && last.cards).toEqual([HIDDEN, HIDDEN]);
    const known = new Set(options.slice(0, 2));
    expect(ally.log.some((l) => [...known].some((c) => l.text.includes(cardByCode(data, c).name) && !l.text.includes('Компас')))).toBe(false);
    // The Pearl herself sees them.
    const own = t.infoFor(['Ж'], 0).last!.action;
    expect(own.type === 'choose' && own.cards).toEqual(options.slice(0, 2));
    t.dispose();
  });
});

describe('bug hunt: four clients that do odd things (step 3)', () => {
  it('broken messages, two actions at once, all four leave and come back — the server lives and the game ends', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['Ж'], Боря: ['М'], Вера: ['И'], Гоша: ['Г'] });
    const [a, b] = all;
    // Broken and odd messages: refused or answered with an error, never a crash.
    const odd: unknown[] = [
      { t: 'act', action: null },
      { t: 'act', action: { type: 'volley' } },
      { t: 'act', action: { type: 'nonsense', seat: 'Ж' } },
      { t: 'act', action: { type: 'playCard', seat: 'Ж', card: { x: 1 }, target: ['И'] } },
      { t: 'act', action: { type: 'tortuga', side: 'ПИРАТЫ', draws: { __proto__: 5 } } },
      { t: 'act', action: { type: 'sell', seat: 'Ж', card: 'Ж-01'.repeat(1000) } },
      { t: 'place', side: 'ПИРАТЫ', positions: 'ЖМ' },
      { t: 'replace', seat: '__proto__' },
      { t: 'offer', seat: 'Ж', card: null },
      { t: 'concede', on: 'да' },
      { t: 'rematch', on: true },
      { t: 'remind' },
      { t: 42 },
    ];
    for (const msg of odd) a.ws.send(JSON.stringify(msg));
    a.ws.send('{not json');
    a.ws.send(Buffer.from([1, 2, 3]), { binary: true });
    // Two actions at once: both people of the Pirates regroup and the Pearl fires twice in one tick.
    const target = volleyTargets(a.view, data, { ship: 'Ж' }).targets[0].target;
    a.send({ t: 'act', action: { type: 'volley', ship: 'Ж', target } });
    a.send({ t: 'act', action: { type: 'volley', ship: 'Ж', target } });
    a.send({ t: 'act', action: { type: 'regroup', side: 'ПИРАТЫ' } });
    b.send({ t: 'act', action: { type: 'regroup', side: 'ПИРАТЫ' } });
    await a.until(() => a.refused.length + a.errors.length >= odd.length, 'ответы на кривые сообщения');
    const health = await (await fetch(`http://127.0.0.1:${srv.port}/health`)).json();
    expect(health.ok).toBe(true);
    // The game went on, the concede vote «да» did not give up the game.
    expect(a.view.winner).toBeNull();
    // All four leave in the middle of a turn and come back by their tokens.
    const tokens = all.map((c) => c.token);
    const names = all.map((c) => c.name);
    for (const c of all) c.close();
    await new Promise((r) => setTimeout(r, 100));
    expect(srv.rooms.get(code)).toBeDefined();
    const back: Client[] = [];
    for (let i = 0; i < 4; i++) {
      const c = await new Client(`ws://127.0.0.1:${srv.port}/ws`, names[i]).open();
      c.send({ t: 'hello', token: tokens[i] });
      back.push(c);
    }
    for (const c of back) await c.until(() => !!c.game, 'возвращение');
    for (const c of back) c.auto = true;
    for (const c of back) c.autoplay();
    for (const c of back) await c.until(() => finished(c), 'конец партии', 120_000);
    expect(new Set(back.map((c) => c.view.winner)).size).toBe(1);
    for (const c of [...all, ...back]) expect(c.problems).toEqual([]);
  }, 180_000);
});

describe('game server: «Сигналы за столом»', () => {
  it('a signal reaches everybody at the table, the enemy and a spectator too (RULES.md 5.1: aloud); wrong ones are refused', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['М'], Боря: ['Ж'], Вера: ['И', 'Г'] });
    const [a, b, v] = all;
    const w = await enter(srv, 'Зритель', code);
    await w.until(() => !!w.game, 'вид зрителя');
    a.send({ t: 'signal', seat: 'М', kind: 'target', target: 'Г' });
    for (const c of [a, b, v, w]) await c.until(() => (c.game!.signals ?? []).length === 1, `сигнал у ${c.name}`);
    expect(v.game!.signals![0]).toMatchObject({ from: 'М', kind: 'target', target: 'Г' });
    expect(signalText(data, v.game!.signals![0])).toBe('«Месть»: Бью сюда → «Голландец»');
    // Too soon, not one's own ship, the wrong side of the target, a spectator, an unknown phrase.
    const refusals: [Client, ClientMsg, string][] = [
      [a, { t: 'signal', seat: 'М', kind: 'yes' }, 'Не так часто: сигнал — раз в полторы секунды'],
      [b, { t: 'signal', seat: 'М', kind: 'yes' }, 'Это не ваш корабль'],
      [b, { t: 'signal', seat: 'Ж', kind: 'target', target: 'М' }, 'Выберите вражеский корабль'],
      [b, { t: 'signal', seat: 'Ж', kind: 'save', target: 'Г' }, 'Выберите корабль своей команды'],
      [b, { t: 'signal', seat: 'Ж', kind: 'yes', target: 'Г' }, 'Этот сигнал без цели'],
      [v, { t: 'signal', seat: 'И', kind: '__proto__' as never }, 'Нет такого сигнала'],
      [w, { t: 'signal', seat: 'И', kind: 'yes' }, 'Вы зритель: сигналы подают игроки'],
    ];
    for (const [c, msg, text] of refusals) {
      const n = c.errors.length;
      c.send(msg);
      await c.until(() => c.errors.length > n, `отказ: ${text}`);
      expect(c.errors.at(-1)).toBe(text);
    }
    b.send({ t: 'signal', seat: 'Ж', kind: 'save', target: 'М' });
    await v.until(() => v.game!.signals!.length === 2, 'второй сигнал');
    // The numbers grow (the clock in ms, R-07), they are not 1, 2, 3.
    const ns = v.game!.signals!.map((x) => x.n);
    expect(ns[1]).toBeGreaterThan(ns[0]);
    for (const c of [a, b, v, w]) expect(c.problems).toEqual([]);
  });

  it('«Сигналы только своей команде»: the enemy and a spectator get nothing; the room keeps the last six', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['Ж'], Боря: ['М'], Вера: ['И', 'Г'] }, { seed: 7, secretSignals: true });
    const [a, b, v] = all;
    const w = await enter(srv, 'Зритель', code);
    await w.until(() => !!w.game, 'вид зрителя');
    const kinds = ['wait', 'yes', 'no', 'powder', 'regroup', 'first', 'reaction'] as const;
    // Two people of the team speak in turn: each waits SIGNAL_MS between own signals.
    for (const [i, kind] of kinds.entries()) {
      const [c, seat] = i % 2 ? [b, 'М'] : [a, 'Ж'];
      c.send({ t: 'signal', seat, kind });
      await a.until(() => (a.game!.signals ?? []).at(-1)?.kind === kind, `сигнал ${i + 1}`);
      await new Promise((r) => setTimeout(r, SIGNAL_MS / 2 + 20));
    }
    expect(a.game!.signals!.map((x) => x.kind)).toEqual(kinds.slice(1));
    expect(b.game!.signals).toEqual(a.game!.signals);
    v.send({ t: 'signal', seat: 'И', kind: 'yes' });
    await v.until(() => (v.game!.signals ?? []).length === 1, 'свой сигнал Компании');
    expect(v.game!.signals!.every((x) => x.from === 'И')).toBe(true);
    expect(w.game!.signals).toEqual([]);
    expect(a.game!.signals!.some((x) => x.from === 'И')).toBe(false);
  }, 30_000);
});

// Stream «Боты» (docs/tasks/boty.md, items 2 and 3).
describe('game server: the bot next to a person, the proba «Бот-союзник»', () => {
  it('says its target before the person moves, answers their signal, fires there; the reasons of its moves tell the enemy no card', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж'], Вера: ['И', 'Г'] }, { seed: 7, sea: false, proby: ['soyuznik'] });
    const [a, v] = all;
    const said = (c: Client) => (c.game!.signals ?? []).filter((x) => x.from === 'М');
    await a.until(() => said(a).length === 1, 'бот назвал цель');
    expect(said(a)[0]).toMatchObject({ kind: 'target' });
    expect(a.game!.view.turn.volleys).not.toHaveProperty('М', 1);
    // The person wants the other ship: the bot answers and its Volley goes there.
    const other = said(a)[0].target === 'И' ? 'Г' : 'И';
    a.send({ t: 'signal', seat: 'Ж', kind: 'target', target: other });
    await a.until(() => said(a).length === 2, 'бот ответил');
    expect(said(a)[1].kind).toBe('yes');
    a.send({ t: 'ready' });
    const shot = (c: Client) => c.log.find((x) => x.startsWith('«Месть»: Залп по'));
    for (let i = 0; i < 40 && !shot(v); i++) {
      const p = v.game!.view.pending;
      if (p?.kind === 'reactions' && p.side === 'КОМПАНИЯ') v.send({ t: 'act', action: { type: 'noReaction', seat: p.waiting.find((x) => x !== 'М')! } });
      await new Promise((r) => setTimeout(r, 25));
    }
    expect(shot(v)).toContain(other === 'И' ? '«Индевору»' : '«Голландцу»');
    // The enemy gets the same reasons as the bot's team, and none with a passed card.
    const reasons = (c: Client) => c.game!.recent.flatMap((x) => x.events).filter((e) => e.type === 'botWhy');
    await a.until(() => a.game!.actions === v.game!.actions, 'одна и та же партия');
    expect(reasons(v)).toEqual(reasons(a));
    for (const x of v.game!.recent) if (x.events.some((e) => e.type === 'passed')) expect(x.events.some((e) => e.type === 'botWhy')).toBe(false);
    for (const c of all) expect(c.problems).toEqual([]);
  });

  it('without the proba the bot beside a person is silent, as before', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж'], Вера: ['И', 'Г'] }, { seed: 7 });
    await new Promise((r) => setTimeout(r, 150));
    expect(all[0].game!.signals ?? []).toEqual([]);
    expect(all[0].log.some((x) => x.includes('передаёт карту'))).toBe(false);
  });
});

// Window «Ревизор» (docs/review/2026-12.md): a hung turn. Both bugs are older than PR #120 (they are in main) and wait
// for the owner of server/: fixed by «Фичи онлайн 2» (server/table.ts driveKey, server/rooms.ts replace in the placement).
describe('Ревизор: the game does not hang', () => {
  it('a player toggling «Сдаться» does not stop the bots: their timer is not restarted by a message that moves nothing (R-03)', async () => {
    const { srv } = await server(undefined, { delays: { bot: [300, 300], pause: [5, 5] } });
    const { all } = await table(srv, { Вера: ['И', 'Г'] });
    const [v] = all;
    // Without the messages the Pirate bots make several moves in 2 s; with one message every 100 ms — none.
    const start = v.game!.actions;
    const until = Date.now() + 2000;
    while (Date.now() < until && !finished(v)) {
      v.send({ t: 'concede', on: false });
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(v.game!.actions).toBeGreaterThan(start);
  }, 15_000);

  it('control for R-03: without the messages the Pirate bots move in the same 2 s', async () => {
    const { srv } = await server(undefined, { delays: { bot: [300, 300], pause: [5, 5] } });
    const { all } = await table(srv, { Вера: ['И', 'Г'] });
    const [v] = all;
    const start = v.game!.actions;
    await new Promise((r) => setTimeout(r, 2000));
    expect(v.game!.actions).toBeGreaterThan(start);
  }, 15_000);

  it('a player who leaves during the secret placement does not hang the room: the seat can go to a bot (R-04)', async () => {
    const { srv } = await server();
    const host = await enter(srv, 'Аня', undefined, { seed: 7 });
    const code = host.room!.code;
    const b = await enter(srv, 'Боря', code);
    host.send({ t: 'sit', seat: 'Ж' });
    host.send({ t: 'sit', seat: 'М' });
    b.send({ t: 'sit', seat: 'И' });
    b.send({ t: 'sit', seat: 'Г' });
    await host.until(() => ['Ж', 'М', 'И', 'Г'].every((x) => host.room!.seats[x].player), 'все сели');
    host.send({ t: 'start' });
    await host.until(() => host.room!.phase === 'placement', 'расстановка');
    b.send({ t: 'leave' });
    await new Promise((r) => setTimeout(r, 100));
    host.send({ t: 'place', side: 'ПИРАТЫ', positions: ['Ж', 'М'] });
    // Either the room puts a bot on the seats left or the creator may: «Заменить ботом» / «бот».
    host.send({ t: 'replace', seat: 'И' });
    host.send({ t: 'bot', seat: 'И', on: true });
    await host.until(() => !!host.game, 'партия началась', 3000);
  }, 15_000);

  it('signals after a restart of the server are numbered above the old ones: the clients do not miss them (R-07)', async () => {
    const first = await server();
    const { all } = await table(first.srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] });
    const [a] = all;
    a.send({ t: 'signal', seat: 'Ж', kind: 'yes' });
    await a.until(() => (a.game!.signals ?? []).length === 1, 'сигнал до перезапуска');
    const before = a.game!.signals![0].n;
    for (const c of all) c.close();
    await first.srv.close();
    servers.splice(servers.indexOf(first.srv), 1);
    const second = await server(first.dir);
    const a2 = await new Client(`ws://127.0.0.1:${second.srv.port}/ws`, 'Аня').open();
    a2.send({ t: 'hello', token: a.token });
    await a2.until(() => !!a2.game, 'вернулась');
    a2.send({ t: 'signal', seat: 'Ж', kind: 'no' });
    await a2.until(() => (a2.game!.signals ?? []).length === 1, 'сигнал после перезапуска');
    expect(a2.game!.signals![0].n).toBeGreaterThan(before);
  });

  it('«Сигналы только своей команде»: the other team gets no message at the moment of a signal (R-08)', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж'], Боря: ['М'], Вера: ['И', 'Г'] }, { seed: 7, secretSignals: true });
    const [a, b, v] = all;
    await new Promise((r) => setTimeout(r, 200));
    const seen = v.messages;
    a.send({ t: 'signal', seat: 'Ж', kind: 'yes' });
    await b.until(() => (b.game!.signals ?? []).length === 1, 'союзник видит сигнал');
    await new Promise((r) => setTimeout(r, 200));
    expect(v.messages).toBe(seen);
  });
});

// ——— 29.12, docs/tasks/2912-2-set.md ———

/** A seed where the first Volley of «Жемчужина» at «Индевор» finds a Reaction at `n` ships of the Company. */
function seedWithReactions(n: number): number {
  for (let seed = 1; seed < 5000; seed++) {
    const s = createGame(data, { seed, positions: { ПИРАТЫ: ['Ж', 'М'], КОМПАНИЯ: ['И', 'Г'] }, pauseEmptyWindows: true }).state;
    const r = applyAction(s, { type: 'volley', ship: 'Ж', target: 'И' }, data).state;
    if (r.pending?.kind === 'reactions' && r.pending.waiting.length === n) return seed;
  }
  throw new Error('no seed');
}

/** Every defender presses «Без Реакции» in every window until the Volley is over. */
async function declineAll(attacker: Client, defenders: Client[]): Promise<void> {
  const end = Date.now() + 4000;
  while (attacker.view.volley !== null || attacker.view.pending) {
    if (Date.now() > end) throw new Error(`Залп не кончился: ${JSON.stringify(attacker.view.pending)}`);
    for (const d of defenders) {
      const p = d.view.pending;
      const seat = p?.kind === 'reactions' ? p.waiting.find((x) => d.room!.you.seats.includes(x)) : undefined;
      if (seat) d.send({ t: 'act', action: { type: 'noReaction', seat }, at: d.game!.actions });
    }
    await new Promise((ok) => setTimeout(ok, 10));
  }
}

describe('29.12: the attackers do not learn who held a Reaction', () => {
  it('a full window, a half-full and an empty one look the same: no «без Реакции» with a ship, no extra messages', async () => {
    const seen: string[] = [];
    for (const n of [0, 1, 2]) {
      const { srv } = await server();
      const { all } = await table(srv, { Аня: ['Ж', 'М'], Вера: ['И'], Гоша: ['Г'] }, { seed: seedWithReactions(n), sea: false });
      const [a, c, d] = all;
      const sent: GameInfo[] = [];
      a.ws.on('message', (raw) => {
        const m = JSON.parse(raw.toString()) as ServerMsg;
        if (m.t === 'game') sent.push(m.game);
      });
      a.act({ type: 'volley', ship: 'Ж', target: 'И' });
      await a.until(() => a.view.pending?.kind === 'reactions', 'окно');
      // «Напомнить» says nothing either: an empty window is not refused as such.
      if (n === 0) a.send({ t: 'remind' });
      await declineAll(a, [c, d]);
      expect(a.errors).toEqual([]);
      expect(JSON.stringify(sent)).not.toContain('"type":"noReaction"');
      seen.push(sent.map((g) => `${g.actions}: ${g.recent.map((r) => `${r.n} ${r.action.type} ${r.by}`).join(', ')}`).join(' | '));
    }
    expect(new Set(seen).size, seen.join('\n')).toBe(1);
  });

  it('control: the ally still sees that the seat has answered', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж', 'М'], Вера: ['И'], Гоша: ['Г'] }, { seed: seedWithReactions(2), sea: false });
    const [a, c, d] = all;
    a.act({ type: 'volley', ship: 'Ж', target: 'И' });
    await c.until(() => c.view.pending?.kind === 'reactions', 'окно');
    c.act({ type: 'noReaction', seat: 'И' });
    await d.until(() => d.game!.last?.action.type === 'noReaction', 'ответ союзника');
    expect(d.view.pending).toMatchObject({ kind: 'reactions', waiting: ['Г'] });
    expect(a.view.pending).toMatchObject({ kind: 'reactions', waiting: ['И', 'Г'] });
  });
});

describe('29.12: a press that comes twice or late', () => {
  it('the same button twice before the answer: one action, no refusal; pressed again later it is a new one', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] }, { seed: 7, sea: false });
    const [a] = all;
    const at = a.game!.actions;
    const before = a.view.ships['Ж'].pos;
    for (let i = 0; i < 2; i++) a.send({ t: 'act', action: { type: 'regroup', side: 'ПИРАТЫ' }, at });
    a.send({ t: 'ping' });
    await a.until(() => a.view.ships['Ж'].pos !== before, 'перестроение');
    await new Promise((r) => setTimeout(r, 50));
    expect(srv.rooms.get(a.room!.code)!.table!.actions).toEqual([{ type: 'regroup', side: 'ПИРАТЫ' }]);
    expect(a.refused).toEqual([]);
    // Pressed on the new table — a new action: the engine answers it.
    a.send({ t: 'act', action: { type: 'regroup', side: 'ПИРАТЫ' }, at: a.game!.actions });
    await a.until(() => a.refused.length > 0 || a.game!.actions > at + 1, 'второе нажатие дошло до движка');
  });

  it('«Без Реакции» of the last window does not answer the next one', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] }, { seed: seedWithReactions(1), sea: false });
    const [a, b] = all;
    const t = srv.rooms.get(code)!.table!;
    a.act({ type: 'volley', ship: 'Ж', target: 'И' });
    await b.until(() => b.view.pending?.kind === 'reactions', 'первое окно');
    const old = b.game!.actions;
    const seat = (b.view.pending as { waiting: string[] }).waiting[0];
    await declineAll(a, [b]);
    a.act({ type: 'volley', ship: 'М', target: 'И' });
    await b.until(() => b.view.pending?.kind === 'reactions' && b.game!.actions > old + 1, 'второе окно');
    const waiting = (t.state.pending as { waiting: string[] }).waiting;
    expect(waiting).toContain(seat);
    b.send({ t: 'act', action: { type: 'noReaction', seat }, at: old });
    b.send({ t: 'act', action: { type: 'cover', seat }, at: old });
    await b.until(() => b.refused.length > 0, 'ответ на опоздавшее');
    expect((t.state.pending as { waiting: string[] }).waiting).toEqual(waiting);
  });

  it('what was pressed without a connection in an earlier turn does nothing in this one', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] }, { seed: 7, sea: false });
    const [a, b] = all;
    const t = srv.rooms.get(code)!.table!;
    const old = a.game!.actions;
    a.send({ t: 'ready', at: old });
    await b.until(() => b.view.active === 'КОМПАНИЯ', 'ход Компании');
    b.send({ t: 'ready', at: b.game!.actions });
    await a.until(() => a.view.round === 2 && a.view.active === 'ПИРАТЫ' && !a.view.pending, 'второй раунд');
    const n = t.actions.length;
    a.send({ t: 'ready', at: old });
    a.send({ t: 'act', action: { type: 'regroup', side: 'ПИРАТЫ' }, at: old });
    await a.until(() => a.refused.length > 0, 'отказ');
    expect(a.refused[0]).toMatch(/ход сменился/);
    expect(t.actions.length).toBe(n);
    expect(t.ready.size).toBe(0);
    // The page of before (without `at`) plays as it did.
    a.send({ t: 'ready' });
    await b.until(() => b.view.active === 'КОМПАНИЯ' && b.view.round === 2, 'ход Компании, раунд 2');
  });
});

describe('29.12: the same player from another device', () => {
  const later = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const gone = async (c: Client, watcher: Client, seat: string) => {
    c.close();
    await watcher.until(() => !watcher.room!.seats[seat].online, 'пропал');
  };

  it('the ally lets the newcomer in: the seats, the hand and the log are theirs; the old device only watches', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['Ж', 'М'], Вера: ['И'], Гоша: ['Г'] }, { seed: 7 });
    const [a, c, d] = all;
    const oldToken = c.token;
    const x = await enter(srv, 'Вера', code);
    await x.until(() => !!x.game, 'стол');
    x.send({ t: 'claim', seat: 'И' });
    await x.until(() => x.errors.length > 0, 'отказ: Вера в сети');
    expect(x.errors).toEqual(['Этот игрок в сети']);
    await gone(c, x, 'И');
    x.send({ t: 'claim', seat: 'И' });
    await d.until(() => (d.room!.claims ?? []).length > 0, 'просьба у союзника');
    expect(d.room!.claims).toEqual([{ id: x.room!.you.id, name: 'Вера', seats: ['И'] }]);
    await x.until(() => x.room!.claimed?.join() === 'И', 'просьба ушла');
    // The enemy is not asked, and cannot answer though they made the room.
    expect(a.room!.claims).toEqual([]);
    a.send({ t: 'answerClaim', player: x.room!.you.id, ok: true });
    await a.until(() => a.errors.length > 0, 'отказ противнику');
    expect(x.room!.you.seats).toEqual([]);
    expect(x.view.ships['И'].hand.every((k) => k === HIDDEN)).toBe(true);
    d.send({ t: 'answerClaim', player: x.room!.you.id, ok: true });
    await x.until(() => x.room!.you.seats.join() === 'И' && x.view.ships['И'].hand.every((k) => k !== HIDDEN), 'место');
    const back = await new Client(`ws://127.0.0.1:${srv.port}/ws`, 'Вера, старый телефон').open();
    back.send({ t: 'hello', token: oldToken });
    await back.until(() => !!back.game, 'старое устройство');
    expect(back.room!.you.seats).toEqual([]);
    expect(back.view.ships['И'].hand.every((k) => k === HIDDEN)).toBe(true);
    for (const y of [a, x, d]) {
      y.auto = true;
      y.autoplay();
    }
    for (const y of [a, x, d]) await y.until(() => finished(y), 'конец партии', 60_000);
    for (const y of [a, x, d, back]) expect(y.problems).toEqual([]);
  }, 90_000);

  it('a refusal, a second ask not at once; alone against bots the seat comes back without asking, from the bot too', async () => {
    const { srv } = await server(undefined, { delays: { ...DELAYS, away: 60 } });
    const { code, all } = await table(srv, { Аня: ['Ж'], Боря: ['И'] }, { seed: 7 });
    const [a, b] = all;
    const x = await enter(srv, 'Боря', code);
    await gone(b, x, 'И');
    await later(80);
    x.send({ t: 'claim', seat: 'И' });
    await a.until(() => a.room!.claims!.length === 1, 'просьба');
    a.send({ t: 'answerClaim', player: x.room!.you.id, ok: false });
    await x.until(() => x.room!.claimed === null, 'отказ');
    x.send({ t: 'claim', seat: 'И' });
    await x.until(() => x.errors.length > 0, 'не сразу');
    expect(x.errors[0]).toMatch(/раз в 10 секунд/);
    a.send({ t: 'replace', seat: 'И' });
    await x.until(() => x.room!.seats['И'].bot, 'бот');
    await gone(a, x, 'Ж');
    await later(80);
    x.send({ t: 'claim', seat: 'И' });
    await x.until(() => x.room!.you.seats.join() === 'И', 'место без вопросов');
    expect(x.room!.seats['И']).toMatchObject({ bot: false, replaced: false, online: true });
    expect(x.game!.bots).not.toContain('И');
  });

  it('a blink of the network hands the seat to nobody: neither the enemy nor an empty table gives it at once', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] }, { seed: 7 });
    const [a, b] = all;
    const x = await enter(srv, 'Боря', code);
    await gone(b, x, 'И');
    x.send({ t: 'claim', seat: 'И' });
    await x.until(() => x.errors.length > 0, 'отказ при противнике');
    await gone(a, x, 'Ж');
    x.send({ t: 'claim', seat: 'Ж' });
    await x.until(() => x.errors.length > 1, 'отказ при пустом столе');
    for (const e of x.errors) expect(e).toMatch(/подождите полминуты/);
    expect(x.room!.you.seats).toEqual([]);
  });

  it('a wrong «Пустить»: the first owner takes the seats and the rights of the creator back by a press', async () => {
    const { srv } = await server(undefined, { delays: { ...DELAYS, away: 40 } });
    const { code, all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] }, { seed: 7 });
    const [a, b] = all;
    const x = await enter(srv, 'Чужой', code);
    await gone(a, x, 'Ж');
    await later(60);
    x.send({ t: 'claim', seat: 'Ж' });
    await b.until(() => b.room!.claims!.length === 1, 'просьба');
    b.send({ t: 'answerClaim', player: x.room!.you.id, ok: true });
    await x.until(() => x.room!.you.seats.length === 2 && x.room!.you.creator, 'место у чужого');
    expect(x.room!.yours).toEqual([]);
    const back = await new Client(`ws://127.0.0.1:${srv.port}/ws`, 'Аня').open();
    back.send({ t: 'hello', token: a.token });
    await back.until(() => back.room?.yours?.length === 2, 'место помнит Аню');
    expect(back.room!.you.seats).toEqual([]);
    back.send({ t: 'claim', seat: 'Ж' });
    await back.until(() => back.room!.you.seats.length === 2, 'место снова у Ани');
    await x.until(() => x.room!.you.seats.length === 0, 'чужой смотрит');
    expect(back.room!.you.creator).toBe(true);
    expect(x.view.ships['Ж'].hand.every((k) => k === HIDDEN)).toBe(true);
    x.send({ t: 'claim', seat: 'Ж' });
    await x.until(() => x.errors.length > 0, 'отказ');
    expect(x.errors).toEqual(['Этот игрок в сети']);
  });

  it('who asked and then sat down at a free ship does not get a seat in the other team too', async () => {
    const { srv } = await server(undefined, { delays: { ...DELAYS, away: 0 } });
    const a = await enter(srv, 'Аня');
    const code = a.room!.code;
    const b = await enter(srv, 'Боря', code);
    const x = await enter(srv, 'Вера', code);
    a.send({ t: 'sit', seat: 'Ж' });
    b.send({ t: 'sit', seat: 'И' });
    await x.until(() => x.room!.seats['И'].online, 'сели');
    await gone(b, x, 'И');
    x.send({ t: 'claim', seat: 'И' });
    await a.until(() => a.room!.claims!.length === 1, 'просьба');
    x.send({ t: 'sit', seat: 'М' });
    await a.until(() => a.room!.seats['М'].player !== null, 'села');
    expect(a.room!.claims).toEqual([]);
    a.send({ t: 'answerClaim', player: x.room!.you.id, ok: true });
    await a.until(() => a.errors.length > 0, 'отказ');
    expect(x.room!.you.seats).toEqual(['М']);
  });
});

describe('29.12: people come and go', () => {
  it('the number of the game stays with the one who typed it: the next creator does not read it', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] }, { seed: 4242 });
    const [a, b] = all;
    a.send({ t: 'leave' });
    await b.until(() => b.room!.you.creator, 'новый создатель');
    expect(b.room!.settings.seed).toBe(0);
  });

  it('«Реванш» does not wait for one who left or vanished after the victory: a bot takes the seat', async () => {
    const { srv } = await server(undefined, { delays: { ...DELAYS, away: 150 } });
    const { all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И'], Вера: ['Г'] }, { seed: 7 });
    const [a, b, c] = all;
    a.send({ t: 'concede', on: true });
    await a.until(() => finished(a), 'конец');
    a.send({ t: 'rematch', on: true });
    b.send({ t: 'rematch', on: true });
    await a.until(() => a.room!.rematch?.agreed === 2, 'двое согласны');
    expect(a.room!.rematch!.need).toBe(3);
    c.close();
    await a.until(() => a.room!.match === 2, 'реванш без Веры');
    expect(a.room!.seats['Г']).toMatchObject({ bot: true, replaced: true });
    // She comes back: the seat is hers.
    const back = await new Client(`ws://127.0.0.1:${srv.port}/ws`, 'Вера').open();
    back.send({ t: 'hello', token: c.token });
    await a.until(() => !a.room!.seats['Г'].bot, 'Вера вернулась');
    // The next game: Боря leaves for good after the victory, those who agreed go on.
    a.send({ t: 'place', side: 'ПИРАТЫ', positions: ['Ж', 'М'] });
    b.send({ t: 'place', side: 'КОМПАНИЯ', positions: ['И', 'Г'] });
    await a.until(() => a.room!.phase === 'game' && !!a.game && !a.game.view.winner, 'вторая партия');
    a.send({ t: 'concede', on: true });
    await a.until(() => finished(a), 'конец второй');
    a.send({ t: 'rematch', on: true });
    back.send({ t: 'rematch', on: true });
    await a.until(() => a.room!.rematch?.agreed === 2, 'двое согласны');
    b.send({ t: 'leave' });
    await a.until(() => a.room!.match === 3, 'реванш без Бори');
  });

  it('a press left from the last game (without a connection) does nothing in the next one', async () => {
    const { srv } = await server();
    const { all } = await table(srv, { Аня: ['Ж', 'М'], Боря: ['И', 'Г'] }, { seed: 7 });
    const [a, b] = all;
    b.send({ t: 'concede', on: true });
    await a.until(() => finished(a), 'конец');
    for (const x of all) x.send({ t: 'rematch', on: true });
    await a.until(() => a.room!.match === 2, 'реванш');
    a.send({ t: 'place', side: 'ПИРАТЫ', positions: ['Ж', 'М'] });
    b.send({ t: 'place', side: 'КОМПАНИЯ', positions: ['И', 'Г'] });
    await a.until(() => a.room!.phase === 'game' && !!a.game && !a.game.view.winner, 'вторая партия');
    a.send({ t: 'ready', at: 50 });
    a.send({ t: 'ready', at: 0, match: 1 });
    a.send({ t: 'act', at: 0, match: 1, action: { type: 'regroup', side: 'ПИРАТЫ' } });
    await a.until(() => a.refused.length + a.errors.length > 0, 'отказ');
    expect([...a.refused, ...a.errors].join()).toContain('прошлая партия');
    // Neither press is counted: the first turn of the new game is not over.
    await new Promise((r) => setTimeout(r, 200));
    expect(a.game!.ready).toEqual([]);
    expect(a.game!.view.active).toBe('ПИРАТЫ');
  });

  it('the creator is gone: another person starts the game; the creator is back — theirs again', async () => {
    const { srv } = await server();
    const host = await enter(srv, 'Аня', undefined, { seed: 12345 });
    const b = await enter(srv, 'Боря', host.room!.code);
    b.send({ t: 'sit', seat: 'И' });
    b.send({ t: 'start' });
    await b.until(() => b.errors.length > 0, 'отказ');
    expect(b.errors).toEqual(['Начинает создатель комнаты']);
    // The number of the game gives away every deck: only its creator reads it.
    expect(b.room!.settings.seed).toBe(0);
    expect(host.room!.settings.seed).toBe(12345);
    const token = host.token;
    host.close();
    await b.until(() => b.room!.you.creator, 'за создателя');
    expect(b.room!.settings.seed).toBe(0);
    const again = await new Client(`ws://127.0.0.1:${srv.port}/ws`, 'Аня').open();
    again.send({ t: 'hello', token });
    await b.until(() => !b.room!.you.creator, 'создатель вернулся');
    again.close();
    await b.until(() => b.room!.you.creator, 'снова за создателя');
    b.send({ t: 'start' });
    await b.until(() => b.room!.phase === 'placement', 'старт');
  });

  it('«Выйти» in one of two pages of a player closes both; the name stays at the seat; closed pages do not «watch»', async () => {
    const { srv } = await server();
    const { code, all } = await table(srv, { Аня: ['Ж'], Боря: ['И'] }, { seed: 7 });
    const [a, b] = all;
    const second = await new Client(`ws://127.0.0.1:${srv.port}/ws`, 'Боря, вторая вкладка').open();
    second.send({ t: 'hello', token: b.token });
    await second.until(() => !!second.game, 'вторая вкладка');
    const eye = await enter(srv, 'Зритель', code);
    await a.until(() => a.room!.spectators.length === 1, 'зритель');
    eye.close();
    await a.until(() => a.room!.spectators.length === 0, 'зритель ушёл');
    b.send({ t: 'leave' });
    await a.until(() => !a.room!.seats['И'].online, 'Боря вышел');
    expect(a.room!.seats['И'].name).toBe('Боря');
    second.send({ t: 'act', action: { type: 'regroup', side: 'КОМПАНИЯ' } });
    await second.until(() => second.errors.length > 0, 'ответ второй вкладке');
    expect(second.errors).toEqual(['Сначала войдите в комнату']);
  });

  it('«Создать» and «Войти» pressed twice leave no second room and no second player; out and in again shows the table', async () => {
    const { srv } = await server();
    const a = await new Client(`ws://127.0.0.1:${srv.port}/ws`, 'Аня').open();
    a.send({ t: 'create', name: 'Аня', settings: { seed: 7 } });
    a.send({ t: 'create', name: 'Аня', settings: { seed: 7 } });
    await a.until(() => srv.rooms.size === 1 && a.room?.code === [...srv.rooms.keys()][0], 'одна комната');
    const code = a.room!.code;
    const b = await new Client(`ws://127.0.0.1:${srv.port}/ws`, 'Боря').open();
    b.send({ t: 'join', code, name: 'Боря' });
    b.send({ t: 'join', code, name: 'Боря' });
    await b.until(() => !!b.room, 'вошёл');
    expect(srv.rooms.get(code)!.players.size).toBe(2);
    a.send({ t: 'sit', seat: 'Ж' });
    a.send({ t: 'start' });
    a.send({ t: 'place', side: 'ПИРАТЫ', positions: ['Ж', 'М'] });
    await b.until(() => !!b.game, 'стол');
    // The table has not moved meanwhile: the same first message must come again.
    b.send({ t: 'leave' });
    b.game = null;
    b.send({ t: 'join', code, name: 'Боря' });
    await b.until(() => !!b.game, 'стол после возвращения');
  });

  it('an error of a bot does not stop the game for the people: the plainest move instead', async () => {
    const quiet = console.error;
    const said: string[] = [];
    console.error = (...x) => void said.push(x.join(' '));
    try {
      const t = new Table(data, { seed: 3, positions: { ПИРАТЫ: ['Ж', 'М'], КОМПАНИЯ: ['И', 'Г'] }, sea: false }, { ...DEFAULT_ROOM_SETTINGS }, ['Ж', 'М'], DELAYS, () => {});
      // The bot of the Pirates breaks at every move.
      (t as unknown as { teamBotStep: () => void }).teamBotStep = () => {
        throw new TypeError('сломанный бот');
      };
      const end = Date.now() + 3000;
      while (t.state.active === 'ПИРАТЫ' && Date.now() < end) await new Promise((r) => setTimeout(r, 10));
      expect(t.state.active).toBe('КОМПАНИЯ');
      expect(said.join()).toContain('сломанный бот');
      t.dispose();
    } finally {
      console.error = quiet;
    }
  });
});

describe('29.12: whole games of people who press anything, next to bots (scripts/net-soak.ts)', () => {
  for (const seed of [101, 102, 103, 104, 105, 106, 107, 108]) {
    it(`seed ${seed}: random proby and map — the game ends, nobody gets a hidden card`, async () => {
      const r = await soakGame(seed);
      expect(r.problems, JSON.stringify(r.settings)).toEqual([]);
      expect(r.winner).not.toBeNull();
    }, 60_000);
  }
});
