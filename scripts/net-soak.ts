// Many whole games in rooms of the server without sockets (part 2 of 29.12, docs/tasks/2912-2-set.md): people who press
// anything their screen offers sit next to bots, with every proba and on the sea map. Each one decides by what the
// server sent them only. After every action: is the game still going, does any message carry what its reader may not see.
//   npx vite-node scripts/net-soak.ts -- --games 200 --seed 1
//   npx vite-node scripts/net-soak.ts -- --only 17            — one game again
import raw from '../data/game-data.json';
import { Room } from '../server/rooms';
import { choiceFor } from '../src/engine/cards';
import { loadGameData, TRACKS } from '../src/engine/data';
import { abilityButtons, decider, legendOptions, legendyActions, playOptions, volleyTargets } from '../src/engine/hints';
import { createRng, type Rng } from '../src/engine/rng';
import { PROBY } from '../src/engine/proby';
import { type Action, type GameState } from '../src/engine/state';
import type { GameData, Side } from '../src/engine/types';
import { HIDDEN, viewFor } from '../src/engine/view';
import { DEFAULT_ROOM_SETTINGS, type ClientMsg, type GameInfo, type RoomSettings } from '../src/net/protocol';

const data: GameData = loadGameData(raw);
const SIDES: Side[] = ['ПИРАТЫ', 'КОМПАНИЯ'];
const CARD = /[ЖМИГ]-(?:\d\d|Л)/g;

const pick = <T>(rng: Rng, items: readonly T[]): T | undefined => (items.length ? items[rng.int(items.length)] : undefined);

/** What a person who reads only `info` may press now; null — nothing. */
export function randomPress(info: GameInfo, seats: readonly string[], d: GameData, rng: Rng, perTurn: number): ClientMsg | null {
  const s = info.view;
  const mine = seats.filter((x) => !info.bots.includes(x));
  if (mine.length === 0 || s.winner) return null;
  const side = s.ships[mine[0]].side;
  const act = (action: Action): ClientMsg => ({ t: 'act', action });
  const p = s.pending;
  if (p) {
    const who = decider(s)!;
    if (p.kind === 'tortuga') {
      if (who.side !== side) return null;
      return act({ type: 'tortuga', side, draws: Object.fromEntries(who.seats.map((x) => [x, rng.int(2)])) });
    }
    if (p.kind === 'jack') return mine.includes(p.ship) ? act({ type: 'jack', play: rng.next() < 0.6 }) : null;
    const seat = pick(rng, p.waiting.filter((x) => mine.includes(x)));
    if (!seat) return null;
    if (p.kind === 'choice') {
      const c = choiceFor(s, seat);
      return c ? act({ type: 'choose', seat, cards: rng.shuffle([...c.from]).slice(0, c.count) }) : null;
    }
    const cards = [...s.ships[seat].hand, ...s.ships[seat].plans].filter((c) => c !== HIDDEN && !playOptions(s, d, seat, c).reason);
    const roll = rng.next();
    if (roll < 0.12) return act({ type: 'legendyAnswer', seat });
    if (roll < 0.24) return act({ type: 'cover', seat });
    if (cards.length > 0 && roll < 0.7) return act({ type: 'react', seat, card: pick(rng, cards)! });
    return act({ type: 'noReaction', seat });
  }
  if (s.active !== side || mine.every((x) => info.ready.includes(x))) return null;
  const seat = pick(rng, mine)!;
  const me = s.ships[seat];
  if (perTurn > 25 || rng.next() < 0.1) return { t: 'ready', plans: rng.next() < 0.5 ? rng.shuffle([...me.hand]).slice(0, 2) : undefined };
  const enemies = Object.values(s.ships).filter((x) => x.side !== side).map((x) => x.code);
  const card = pick(rng, [...me.hand, ...me.plans].filter((c) => c !== HIDDEN));
  const options: (() => Action | undefined)[] = [
    () => (card ? pick(rng, playOptions(s, d, seat, card).actions) : undefined),
    () => (card ? pick(rng, playOptions(s, d, seat, card).actions) : undefined),
    () => (card ? pick(rng, playOptions(s, d, seat, card).actions) : undefined),
    () => {
      const t = pick(rng, volleyTargets(s, d, { ship: seat }).targets);
      return t && { type: 'volley', ship: seat, target: t.target, ...(rng.next() < 0.3 ? { loot: rng.next() < 0.5 ? 'card' : 'powder' } : {}), ...(rng.next() < 0.3 ? { squad: true } : {}) };
    },
    () => (card ? { type: 'sell', seat, card } : undefined),
    () => (card ? { type: 'pass', seat, card } : undefined),
    () => ({ type: 'regroup', side }),
    () => (card && me.fires > 0 ? { type: 'extinguish', seat, card } : undefined),
    () => pick(rng, legendOptions(s, d, seat).actions),
    () => pick(rng, abilityButtons(s, d, seat))?.action,
    () => (s.leg ? pick(rng, legendyActions(s, d, side).actions.filter((a) => a.seat === seat)) : undefined),
    () =>
      s.mk
        ? pick<Action>(rng, [
            ...(['morrow', 'swap', 'wet'] as const).map((what) => ({ type: 'mehanika', what, seat, card }) as const),
            { type: 'mehanika', what: 'mend', seat, tracks: [pick(rng, TRACKS)!] },
            { type: 'mehanika', what: 'board', seat, target: pick(rng, enemies) },
            { type: 'mehanika', what: 'home', seat },
            { type: 'mehanika', what: 'catch', seat },
          ])
        : undefined,
    () => (s.redesign?.field?.kind === 'sea' ? { type: 'bfMove', side, ship: seat, to: rng.int(30) } : undefined),
    () => (s.redesign?.field?.kind === 'sea' ? (rng.next() < 0.5 ? { type: 'seaFort', side, ship: seat } : { type: 'seaTurn', side, ship: seat }) : undefined),
  ];
  const a = pick(rng, options)!();
  return a ? act(a) : { t: 'unready' };
}

/** The same table for this reader, with the cards they may not see dealt otherwise: their view must not change. */
export function redeal(s: GameState, seats: readonly string[], allyHands: boolean, rng: Rng): GameState {
  const o = structuredClone(s);
  o.seed = rng.int(1e9);
  o.rng = rng.int(1e9);
  const side = seats.length > 0 ? s.ships[seats[0]].side : null;
  for (const x of Object.values(o.ships)) {
    const plansSeen = x.side === side;
    const handSeen = seats.includes(x.code) || (plansSeen && allyHands);
    const pool = rng.shuffle([...x.deck, ...(handSeen ? [] : x.hand), ...(plansSeen ? [] : x.plans)]);
    if (!plansSeen) x.plans = x.plans.map(() => pool.pop()!);
    if (!handSeen) x.hand = x.hand.map(() => pool.pop()!);
    x.deck = pool;
  }
  if (o.sea) {
    const known = o.sea.peek && seats.includes(o.sea.peek.seat) ? o.sea.peek.n : 0;
    o.sea.deck = [...o.sea.deck.slice(0, known), ...rng.shuffle(o.sea.deck.slice(known))];
  }
  // Which ships of the enemy hold a Reaction is hidden too.
  if (o.pending?.kind === 'reactions' && o.pending.side !== side) o.pending.waiting = [];
  return o;
}

function hiddenFrom(s: GameState, seats: readonly string[], allyHands: boolean): Set<string> {
  const side = seats.length > 0 ? s.ships[seats[0]].side : null;
  const out = new Set<string>();
  for (const x of Object.values(s.ships)) {
    for (const c of x.deck) out.add(c);
    if (x.side !== side) for (const c of x.plans) out.add(c);
    if (!seats.includes(x.code) && !(x.side === side && allyHands)) for (const c of x.hand) out.add(c);
  }
  return out;
}

/** The field of a value that holds the card: «ships.И.hand.2». */
function where(value: unknown, card: string, path = ''): string {
  if (typeof value === 'string') return value.includes(card) ? path : '';
  if (!value || typeof value !== 'object') return '';
  for (const [k, x] of Object.entries(value)) {
    const found = where(x, card, path ? `${path}.${k}` : k);
    if (found) return found;
  }
  return '';
}

export interface SoakResult {
  seed: number;
  settings: Partial<RoomSettings>;
  seating: string[][];
  winner: string | null;
  actions: number;
  rounds: number;
  problems: string[];
}

const SEATINGS: string[][][] = [
  [['Ж', 'М'], ['И', 'Г']],
  [['Ж'], ['М'], ['И'], ['Г']],
  [['Ж'], ['И', 'Г']],
  [['М'], ['И'], ['Г']],
  [['Ж'], ['Г']],
  [['М'], ['И']],
  [['Ж', 'М']],
  [['И']],
];
const MAPS = [null, null, null, 'open-sea', 'archipelago', 'fort-strait', 'random-7', 'hexrandom-5'];

export interface SoakOptions {
  proby?: string[];
  seating?: string[][];
  settings?: Partial<RoomSettings>;
  /** The game is stuck when nothing happened for so long, ms. */
  stuckMs?: number;
}

/** One game of random people and bots in a room, from the lobby to the victory. */
export async function soakGame(seed: number, o: SoakOptions = {}): Promise<SoakResult> {
  const rng = createRng(seed ^ 0x51ed270b);
  const seating = o.seating ?? pick(rng, SEATINGS)!;
  const proby = o.proby ?? PROBY.map((p) => p.id).filter(() => rng.next() < 0.35);
  const settings: RoomSettings = {
    ...DEFAULT_ROOM_SETTINGS,
    variant: pick(rng, ['standard', 'standard', 'quick', 'first'] as const)!,
    allyHands: rng.next() < 0.6,
    seaMap: pick(rng, MAPS)!,
    proby,
    legendy: { ПИРАТЫ: pick(rng, ['dice', 'flag', 'board'] as const) as never, КОМПАНИЯ: pick(rng, ['order', 'depth', 'boat'] as const) as never },
    seed,
    ...o.settings,
  };
  const problems: string[] = [];
  const bad = (what: string) => problems.length < 20 && problems.push(what);
  const people = [...seating.map((seats, i) => ({ id: `p${i}`, seats, sent: 0, busy: false, perTurn: 0, turn: '' })), { id: 'eye', seats: [] as string[], sent: 0, busy: false, perTurn: 0, turn: '' }];
  let room!: Room;
  let last = Date.now();
  let count = -1;
  let hidden = new Map<string, Set<string>>();
  let queued = false;
  const push = () => {
    queued = false;
    const t = room.table;
    if (!t) return;
    const moved = t.actions.length !== count;
    if (moved) {
      count = t.actions.length;
      last = Date.now();
    }
    const now = new Map<string, Set<string>>();
    for (const x of people) {
      const info = t.infoFor(x.seats, x.sent);
      x.sent = info.logFrom + info.log.length;
      const text = JSON.stringify(info);
      JSON.stringify(room.info(x.id));
      const secret = hiddenFrom(t.state, x.seats, settings.allyHands);
      now.set(x.id, secret);
      if (moved) {
        const was = hidden.get(x.id) ?? secret;
        const { recent: _r, log, ...rest } = info;
        for (const [part, value] of [['вид', { ...rest, last: null }], ['последний ход', info.last], ['журнал', log]] as const) {
          // Cards laid open by the rules and taken back into the hand: «Кости», «На абордаж», the inspected hand, the laid Order.
          const open = new Set([t.state.mk?.ready, ...(info.last?.events ?? []).flatMap((e) => ((e.type === 'legendy' || e.type === 'dice') && e.cards ? Object.values(e.cards).flat() : []))]);
          // «Компас Джека», «Шпион Мерсер»: shown to the one who chooses.
          const p = t.state.pending;
          if (p?.kind === 'choice' && x.seats.includes(p.seat)) for (const c of p.options) open.add(c);
          const leaked = [...new Set(JSON.stringify(value).match(CARD) ?? [])].filter((c) => secret.has(c) && was.has(c) && !open.has(c));
          if (leaked.length > 0) bad(`действие ${count}, ${x.id} (${x.seats.join('') || 'зритель'}), ${part}: видны ${leaked.map((c) => `${c} в ${where(value, c)}`).join(', ')}; ход ${JSON.stringify(t.actions.at(-1))}`);
        }
        const side = x.seats.length > 0 ? t.state.ships[x.seats[0]].side : null;
        if (!process.env.SKIP_NR) for (const m of text.matchAll(/"type":"noReaction","seat":"([ЖМИГ])"/g)) if (t.state.ships[m[1]].side !== side) bad(`действие ${count}, ${x.id}: виден отказ от Реакции ${m[1]} — у корабля была Реакция`);
        const opt = { allyHands: settings.allyHands };
        const other = redeal(t.state, x.seats, settings.allyHands, rng);
        const a = JSON.stringify(viewFor(t.state, x.seats, opt));
        const b = JSON.stringify(viewFor(other, x.seats, opt));
        if (a !== b) {
          let i = 0;
          while (a[i] === b[i]) i++;
          bad(`действие ${count}, ${x.id}: вид зависит от закрытых карт: …${a.slice(Math.max(0, i - 80), i + 40)}…`);
        }
      }
      if (x.seats.length > 0 && !x.busy) {
        x.busy = true;
        setTimeout(() => {
          x.busy = false;
          press(x);
        }, 0);
      }
    }
    hidden = now;
  };
  const press = (x: (typeof people)[number]) => {
    const t = room.table!;
    if (t.state.winner) return;
    const info = t.infoFor(x.seats, x.sent);
    const turn = `${t.state.round}:${t.state.active}`;
    if (x.turn !== turn) [x.turn, x.perTurn] = [turn, 0];
    let msg: ClientMsg | null = null;
    try {
      msg = randomPress(info, x.seats, t.data, rng, x.perTurn++);
    } catch (e) {
      bad(`действие ${count}: подсказки по виду игрока упали: ${e instanceof Error ? e.stack?.split('\n').slice(0, 3).join(' | ') : String(e)}`);
      msg = { t: 'ready' };
    }
    if (!msg) return;
    try {
      const why = room.handle(x.id, msg);
      // A refused press: the person looks again and presses something else.
      if (why || msg.t === 'unready') again(x);
    } catch (e) {
      bad(`действие ${count}: ${JSON.stringify(msg)} — исключение ${e instanceof Error ? e.stack?.split('\n').slice(0, 4).join(' | ') : String(e)}`);
      again(x);
    }
  };
  const again = (x: (typeof people)[number]) => {
    if (x.busy) return;
    x.busy = true;
    setTimeout(() => {
      x.busy = false;
      press(x);
    }, 0);
  };
  room = new Room(data, 'SOAKS', 'p0', settings, Date.now(), rng, { bot: [0, 0], pause: [0, 0] }, {
    changed: () => {
      if (!queued) queueMicrotask(push);
      queued = true;
    },
    remind: () => {},
  });
  for (const x of people) room.addPlayer({ id: x.id, name: x.id, token: x.id, conns: 1, lastRemind: 0 });
  const errors = console.error;
  console.error = (...a: unknown[]) => void bad(`сервер: ${a.map(String).join(' ').split('\n').slice(0, 5).join(' | ')}`);
  try {
    for (const x of people) for (const seat of x.seats) room.handle(x.id, { t: 'sit', seat });
    room.handle('p0', { t: 'start' });
    for (const side of SIDES) {
      const codes = data.ships.filter((x) => x.side === side).map((x) => x.code) as [string, string];
      const placer = people.find((x) => x.seats.some((c) => codes.includes(c)));
      if (placer) room.handle(placer.id, { t: 'place', side, positions: rng.next() < 0.5 ? codes : [codes[1], codes[0]] });
    }
    last = Date.now();
    while (!room.table?.state.winner) {
      await new Promise((ok) => setTimeout(ok, 5));
      if (Date.now() - last > (o.stuckMs ?? 6000)) {
        const s = room.table!.state;
        bad(`игра стоит: раунд ${s.round}, ходят ${s.active}, ждём ${JSON.stringify(s.pending)}, готовы ${[...room.table!.ready].join('')}, боты ${[...room.table!.bots].join('')}, последний ход ${JSON.stringify(room.table!.actions.at(-1))}`);
        break;
      }
    }
  } finally {
    console.error = errors;
    room.dispose();
  }
  const s = room.table!.state;
  return { seed, settings: { proby, variant: settings.variant, seaMap: settings.seaMap, allyHands: settings.allyHands, legendy: settings.legendy }, seating, winner: s.winner, actions: room.table!.actions.length, rounds: s.round, problems };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const arg = (name: string, def: number) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? Number(args[i + 1]) : def;
  };
  const only = arg('only', 0);
  if (only) return console.log(JSON.stringify(await soakGame(only), null, 1));
  const games = arg('games', 100);
  const base = arg('seed', 1);
  const wins: Record<string, number> = {};
  let failed = 0;
  let actions = 0;
  const t0 = Date.now();
  for (let g = 0; g < games; g++) {
    const r = await soakGame(base * 100_000 + g);
    actions += r.actions;
    wins[r.winner ?? '—'] = (wins[r.winner ?? '—'] ?? 0) + 1;
    if (r.problems.length === 0) continue;
    failed++;
    console.log(`СБОЙ ${r.seed} ${JSON.stringify(r.settings)} ${JSON.stringify(r.seating)}\n  ${r.problems.slice(0, 3).join('\n  ')}`);
  }
  console.log(`Партий: ${games}, действий: ${actions}, со сбоем: ${failed}, ${Math.round((Date.now() - t0) / 1000)} с. Победы: ${JSON.stringify(wins)}`);
  if (failed > 0) process.exitCode = 1;
}

if (!process.env.VITEST) void main();
