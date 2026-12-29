// Random legal play (bug hunt, docs/review/bugs-2026-12.md): many games where every move is a random action the
// engine accepts — not a smart bot, so rare places get reached. After every action the invariants are checked.
//   npm run fuzz -- --games 10000 --seed 1
//   npm run fuzz -- --config full --games 2000 --seed 1   — the same with the rules behind the flags (battlefield-configs)
//   npm run fuzz -- --sea zK --map archipelago --games 1000 — on the sea map (pole-mir-configs)
// This file is the library (tests and scripts/check-games.ts use it); the command is scripts/fuzz-run.ts.
// A failure is printed as «seed S, action N» with the action; `--only S` replays one game and prints its actions.
import raw from '../data/game-data.json';
import { TRACKS, loadGameData } from '../src/engine/data';
import { choiceFor } from '../src/engine/cards';
import { applyAction, createGame } from '../src/engine/engine';
import { legalReactions } from '../src/engine/reactions';
import { createRng, type Rng } from '../src/engine/rng';
import {
  RuleError,
  TRACK_MIN,
  aliveShips,
  cardByCode,
  seatShip,
  seatsOf,
  type Action,
  type GameEvent,
  type GameState,
  type Redesign,
  type Variant,
} from '../src/engine/state';
import type { GameOptions } from '../src/engine/setup';
import { deckCards, seaCards } from '../src/engine/data';
import { fistMax, legendyRefusal, powersOf } from '../src/engine/legendy';
import { mehRefusal } from '../src/engine/mehaniki';
import { probyData } from '../src/engine/proby';
import { seaMapOf } from '../src/engine/seaPlay';
import type { GameData, Side } from '../src/engine/types';

const data: GameData = loadGameData(raw);

const pick = <T>(rng: Rng, items: readonly T[]): T | undefined => (items.length ? items[rng.int(items.length)] : undefined);

/** A game on the site's own rules: its proby, or the sea map of the site (not the runs' configs of `redesign`). */
const siteRules = (s: GameState) => !!s.proby?.length || !!s.redesign?.pole || !!s.seaCells;

/** An answer to the pending decision; sometimes a wrong one (the engine must refuse it). */
function randomAnswer(s: GameState, rng: Rng): Action {
  const p = s.pending!;
  // The answers of the proby: the fists take fewer cards too; «Подставить борт», «Ложный флаг», «Удар из глубины».
  if (siteRules(s)) {
    if (p.kind === 'choice' && p.what === 'fist') {
      const seat = pick(rng, p.waiting)!;
      return { type: 'choose', seat, cards: rng.shuffle([...s.ships[seat].hand]).slice(0, rng.int(fistMax(s, seat) + 1)) };
    }
    // A team Legend lies in wait for this Volley: mostly it answers, or these places would hardly be reached.
    const trap = !!s.leg?.flag || !!s.leg?.depth;
    if (p.kind === 'reactions' && p.waiting.length > 0 && rng.next() < (trap ? 0.7 : 0.35)) {
      const seat = pick(rng, p.waiting)!;
      return rng.next() < (trap ? 0.1 : 0.5) ? { type: 'cover', seat } : { type: 'legendyAnswer', seat, ...(rng.next() < 0.5 ? { aim: 'guns' as const } : {}) };
    }
  }
  if (p.kind === 'choice') {
    const seat = pick(rng, p.waiting)!;
    const c = choiceFor(s, seat)!;
    const count = rng.next() < 0.95 ? c.count : rng.int(3);
    return { type: 'choose', seat, cards: rng.shuffle([...c.from]).slice(0, count) };
  }
  if (p.kind === 'jack') return { type: 'jack', play: rng.next() < 0.6 };
  if (p.kind === 'tortuga') {
    const side = pick(rng, p.waiting)!;
    const seats = seatsOf(s, side).map((x) => x.code);
    const draws: Record<string, number> = {};
    for (const seat of seats) draws[seat] = rng.int(2);
    return { type: 'tortuga', side, draws };
  }
  if (rng.next() < 0.03) return { type: 'closeWindow' };
  const seat = pick(rng, p.waiting);
  if (!seat) return { type: 'closeWindow' };
  const ctx = { s, data, rng: createRng(1), events: [] as GameEvent[] };
  const options = legalReactions(ctx, seat);
  if (options.length > 0 && rng.next() < 0.55) return { type: 'react', seat, card: pick(rng, options)!.card };
  if (rng.next() < 0.05) return { type: 'react', seat, card: pick(rng, s.ships[seat].hand) ?? 'Ж-01' };
  return { type: 'noReaction', seat };
}

function randomAction(s: GameState, rng: Rng, perTurn: number): Action {
  if (s.pending) return randomAnswer(s, rng);
  if (siteRules(s) && perTurn <= 60 && rng.next() < 0.3) {
    const a = probaAction(s, rng);
    if (a) return a;
  }
  const side = s.active;
  const seats = seatsOf(s, side);
  const enemies = Object.values(s.ships).filter((x) => x.side !== side);
  const anyShip = Object.values(s.ships);
  const seat = pick(rng, seats)!;
  if (perTurn > 60 || rng.next() < 0.07) {
    const pearl = s.ships['Ж'];
    const plans = side === 'ПИРАТЫ' && rng.next() < 0.6 ? rng.shuffle([...pearl.hand]).slice(0, rng.int(3)) : undefined;
    return { type: 'endTurn', side, plans };
  }
  const own = seatShip(s, seat.code);
  const cards = [...seat.hand, ...seat.plans];
  const card = pick(rng, cards);
  // With the rules of the redesign on (--config), three more rolls give its actions; without it the sequence is as before.
  const roll = rng.int(s.redesign ? 23 : 20);
  if (roll >= 20) return redesignAction(s, rng, roll - 20);
  if (roll < 8 && card) {
    const c = cardByCode(data, card);
    if (c.type === 'ЗАРЯД') {
      return {
        type: 'volley',
        ship: own?.code ?? seat.code,
        target: pick(rng, enemies)!.code,
        charge: card,
        ...(own && own.code !== seat.code ? { chargeFrom: seat.code } : {}),
        paid: c.fx.paid ? rng.int(4) : undefined,
        heart: rng.next() < 0.1,
      };
    }
    const ally = seats.find((x) => x.code !== seat.code);
    return {
      type: 'playCard',
      seat: seat.code,
      card,
      target: rng.next() < 0.95 ? pick(rng, enemies)?.code : undefined,
      ship: rng.next() < 0.4 ? pick(rng, [seat, ...(ally ? [ally] : [])])!.code : undefined,
      repair: rng.next() < 0.3 ? { [pick(rng, TRACKS)!]: rng.int(3), hull: rng.int(2) } : undefined,
      souls: rng.next() < 0.3 ? rng.int(4) : undefined,
      regroup: rng.next() < 0.6,
    };
  }
  switch (roll) {
    case 8:
    case 9:
    case 10:
      return { type: 'volley', ship: pick(rng, anyShip)!.code, target: pick(rng, enemies)!.code, heart: rng.next() < 0.25 };
    case 11:
      return { type: 'sell', seat: seat.code, card: card ?? 'Ж-01' };
    case 12:
      return { type: 'pass', seat: seat.code, card: card ?? 'Ж-01' };
    case 13:
      return { type: 'regroup', side };
    case 14:
      return { type: 'extinguish', seat: seat.code, card: card ?? 'Ж-01' };
    case 15:
      return { type: 'playLegend', seat: seat.code, target: pick(rng, enemies)!.code };
    case 16:
      return { type: (['dive', 'sword', 'treasury'] as const)[rng.int(3)], ship: pick(rng, anyShip)!.code };
    case 17:
      return { type: 'souls', ship: seat.code, track: rng.next() < 0.5 ? 'hull' : 'crew' };
    default:
      return { type: 'volley', ship: own?.code ?? seat.code, target: pick(rng, enemies)!.code };
  }
}

/** A random action of the site's proby and of its sea map: mostly a legal one, so the rare rules get played. */
function probaAction(s: GameState, rng: Rng): Action | null {
  const side = s.active;
  const seats = seatsOf(s, side);
  const own = Object.values(s.ships).filter((x) => x.side === side);
  const enemies = Object.values(s.ships).filter((x) => x.side !== side);
  const anyShip = Object.values(s.ships);
  const ctx = { s, data: probyData(data, s.proby), rng: createRng(1), events: [] as GameEvent[] };
  const legal = rng.next() < 0.9;
  const kinds: (() => Action | null | undefined)[] = [];
  if (s.leg) {
    kinds.push(() => {
      const all = seats.flatMap((x) => powersOf(s.leg!.pick[side]).flatMap((power) => [undefined, ...anyShip.map((y) => y.code)].map((target) => ({ seat: x.code, power, target }))));
      const ok = legal ? all.filter((x) => legendyRefusal(ctx, x.seat, x.target, x.power) === null) : all;
      const a = pick(rng, ok);
      // Half the time the cheap powers wait, so the scale gets to the dear ones.
      if (a && a.power !== s.leg!.pick[side] && rng.next() < 0.5) return null;
      return a && { type: 'legendy', seat: a.seat, power: a.power, ...(a.target ? { target: a.target } : {}) };
    });
  }
  if (s.mk) {
    kinds.push(() => {
      const all = seats.flatMap((x) =>
        (['morrow', 'board', 'home', 'swap', 'wet', 'catch', 'mend'] as const).flatMap((what) => {
          const cards = ['morrow', 'swap', 'wet'].includes(what) ? x.hand : [undefined];
          const targets = what === 'board' ? enemies.map((y) => y.code) : [undefined];
          return cards.flatMap((card) => targets.map((target) => ({ what, seat: x.code, ...(card ? { card } : {}), ...(target ? { target } : {}) })));
        }),
      );
      const a = pick(rng, legal ? all.filter((x) => mehRefusal(ctx, x) === null) : all);
      return a && { type: 'mehanika', ...a };
    });
    if (s.redesign?.loot) kinds.push(() => ({ type: 'volley', ship: pick(rng, own)!.code, target: pick(rng, enemies)!.code, loot: rng.next() < 0.5 ? 'card' : 'powder' }));
  }
  if (s.redesign?.team?.squadron) kinds.push(() => ({ type: 'volley', ship: pick(rng, own)!.code, target: pick(rng, enemies)!.code, squad: true }));
  if (s.redesign?.balans?.swordRam) kinds.push(() => ({ type: 'sword', ship: 'М' }));
  if (s.seaCells) {
    const zones = seaMapOf(s).cells.length;
    kinds.push(
      () => ({ type: 'bfMove', side, ship: pick(rng, own)!.code, to: legal ? pick(rng, seaMapOf(s).adj[pick(rng, own)!.pos])! : rng.int(zones + 1) }),
      () => {
        const t = pick(rng, enemies)!;
        return { type: 'sword', ship: 'М', target: t.code, to: legal ? pick(rng, seaMapOf(s).adj[t.pos]) : rng.int(zones + 1) };
      },
      () => ({ type: 'seaFort', side, ship: pick(rng, own)!.code }),
      () => ({ type: 'seaTurn', side, ship: pick(rng, own)!.code }),
    );
  }
  return pick(rng, kinds)?.() ?? null;
}

/** A random action of the rules behind the flags (team Legend 3, the Manoeuvre and the hook of the field). */
function redesignAction(s: GameState, rng: Rng, roll: number): Action {
  const side = s.active;
  const seats = seatsOf(s, side);
  const seat = pick(rng, seats)!;
  const own = Object.values(s.ships).filter((x) => x.side === side);
  const anyShip = Object.values(s.ships);
  if (roll === 0) {
    const hands = seats.flatMap((x) => x.hand);
    return {
      type: 'legend3',
      seat: seat.code,
      full: rng.next() < 0.5,
      target: rng.next() < 0.9 ? pick(rng, anyShip)?.code : undefined,
      cards: rng.next() < 0.7 ? rng.shuffle([...hands]).slice(0, rng.int(4)) : undefined,
      n: rng.next() < 0.3 ? rng.int(4) : undefined,
    };
  }
  // On the sea map a cell is a zone (up to ~15 of them); on the other fields 0–2 (and one too many).
  const sea = s.redesign?.field?.kind === 'sea';
  if (roll === 1) return { type: 'bfMove', side, ship: pick(rng, own)!.code, to: rng.int(sea ? 16 : 4), pearl: rng.next() < 0.3 };
  if (sea && rng.next() < 0.5) return { type: 'seaFort', side, ship: pick(rng, own)!.code };
  return { type: 'bfHook', side, ship: pick(rng, own)!.code, target: pick(rng, anyShip)?.code };
}

const deckOf = Object.fromEntries(data.ships.map((x) => [x.code, deckCards(data, x.code).map((c) => c.code).sort().join()]));
const seaAll = seaCards(data).map((c) => c.code).sort().join();

/** Every card is in one place: the decks with the cards on the table, the sea deck. Reserve games keep cards elsewhere. */
export function lostCards(s: GameState): string[] {
  const out: string[] = [];
  const by: Record<string, string[]> = {};
  const add = (code: string) => (by[code.split('-')[0]] ??= []).push(code);
  for (const x of Object.values(s.ships)) for (const code of [...x.deck, ...x.hand, ...x.discard, ...x.plans]) add(code);
  // A played card goes to the discard of its owner (9.3).
  for (const x of Object.values(s.ships)) {
    const other = [...x.deck, ...x.discard].filter((code) => code.split('-')[0] !== x.code);
    if (other.length) out.push(`в колоде или сбросе ${x.code} чужие карты: ${other.join(' ')}`);
  }
  if (s.card && !s.card.legend) add(s.card.card);
  // «Приказ на завтра»: the card lies under the ship.
  if (s.mk?.morrow) add(s.mk.morrow.card);
  for (const [deck, all] of Object.entries(deckOf)) {
    const now = (by[deck] ?? []).sort();
    if (now.join() !== all) {
      const want = all.split(',');
      const twice = now.filter((c, i) => now[i - 1] === c);
      out.push(`колода ${deck}: пропали ${want.filter((c) => !now.includes(c)).join(' ') || '—'}, удвоились ${twice.join(' ') || '—'}`);
    }
    delete by[deck];
  }
  if (Object.keys(by).length > 0) out.push(`чужие карты: ${Object.values(by).flat().join(' ')}`);
  if (s.sea) {
    const sea = [...s.sea.deck, ...s.sea.discard, ...(s.sea.current ? [s.sea.current] : [])].sort().join();
    if (sea !== seaAll) out.push('колода моря: карты потеряны или повторяются');
  }
  return out;
}

/** The engine waits for a decision: every seat it waits for has an answer the rules accept. Otherwise the game is stuck. */
export function stuck(s: GameState): string[] {
  const p = s.pending;
  if (!p || s.winner) return [];
  const answers: Action[] = [];
  if (p.kind === 'jack') answers.push({ type: 'jack', play: true }, { type: 'jack', play: false });
  else if (p.waiting.length === 0) {
    // Only a window opened for the pause (the server closes it) may wait for nobody.
    if (p.kind !== 'reactions' || !s.pauseEmptyWindows) return [`${p.kind}: ждём решения, а отвечать некому`];
    answers.push({ type: 'closeWindow' });
  } else if (p.kind === 'reactions') for (const seat of p.waiting) answers.push({ type: 'noReaction', seat });
  else if (p.kind === 'tortuga') for (const side of p.waiting) answers.push({ type: 'tortuga', side, draws: {} });
  else {
    for (const seat of p.waiting) {
      const c = choiceFor(s, seat);
      if (!c) return [`${p.what}: ждём ${seat}, а выбирать нечего`];
      answers.push({ type: 'choose', seat, cards: c.from.slice(0, c.min ?? c.count) });
    }
  }
  const out: string[] = [];
  for (const a of answers) {
    try {
      applyAction(s, a, data);
    } catch (e) {
      out.push(`ждём ответа, а он не принят: ${JSON.stringify(a)} — ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return out;
}

/** What the proby and the sea map keep in the state. */
function probaInvariants(s: GameState): string[] {
  const out: string[] = [];
  const leg = s.leg;
  if (leg) {
    for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]) if (!(leg.scale[side] >= 0 && leg.scale[side] <= leg.need[side])) out.push(`${side}: шкала Легенды ${leg.scale[side]} из ${leg.need[side]}`);
    if (leg.depth && !s.ships[leg.depth].submerged && !s.ships[leg.depth].sunk) out.push('«Засада» ждёт, а корабль не под водой');
  }
  const stow = s.mk?.stow;
  if (stow && (!s.ships[stow.captain].sunk || s.ships[stow.on].sunk)) out.push(`«Безбилетник» ${stow.captain} на ${stow.on}: корабль на плаву или место утонуло`);
  for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]) {
    const ships = aliveShips(s, side);
    if (s.seaCells) {
      for (const x of ships) if (!seaMapOf(s).cells[x.pos]) out.push(`${x.code}: зоны ${x.pos} нет на карте`);
    } else if (ships.some((x) => x.pos !== 0 && x.pos !== 1) || (ships.length === 2 && ships[0].pos === ships[1].pos)) out.push(`${side}: места кораблей ${ships.map((x) => x.pos).join(', ')}`);
  }
  return out;
}

/** Broken invariants of the state after an action (`before` — the state before it, `events` — what it did). */
export function invariants(before: GameState, s: GameState, action: Action, events: GameEvent[]): string[] {
  const out: string[] = [];
  const bad = (what: string) => out.push(what);
  for (const [side, team] of Object.entries(s.teams)) {
    if (!Number.isInteger(team.powder) || team.powder < 0 || team.powder > data.econ.cap) bad(`${side}: Порох ${team.powder}`);
  }
  for (const ship of data.ships) {
    const x = s.ships[ship.code];
    for (const track of TRACKS) {
      const v = x.tracks[track];
      if (!Number.isInteger(v)) bad(`${ship.code} ${track} не целое: ${v}`);
      if (v < (track === 'hull' ? 0 : TRACK_MIN[track]) || v > ship[track]) bad(`${ship.code} ${track} ${v}`);
    }
    const jack = s.pending?.kind === 'jack' && s.pending.ship === ship.code;
    // Behind the flags a ship may stay afloat at Hull 0: «Последний бой» (burning), «Пробоина» (adrift).
    const afloatAtZero = !x.sunk && x.tracks.hull === 0 && (x.burning || x.adrift);
    if (!(x.sunk === (x.tracks.hull === 0) || (jack && !x.sunk) || afloatAtZero)) bad(`${ship.code}: sunk ${x.sunk}, hull ${x.tracks.hull}`);
    if (x.plans.length > data.rules.plansMax) bad(`${ship.code}: Планов ${x.plans.length}`);
    if (!Number.isInteger(x.fires) || x.fires < 0 || x.fires > data.rules.maxFires) bad(`${ship.code}: Пожаров ${x.fires}`);
    if (!Number.isInteger(x.souls) || x.souls < 0 || x.souls > (ship.souls ?? 0)) bad(`${ship.code}: Душ ${x.souls}`);
    if (x.sunk && (x.fires > 0 || x.submerged || x.plans.length > 0 || x.legend)) bad(`${ship.code}: утонул, но Пожары/под водой/Планы/Легенда`);
    if (x.submerged && x.fires > 0) bad(`${ship.code}: под водой с Пожаром`);
    const limit = s.turn.limit[ship.code];
    // И3 «Одна команда на двоих» (behind the flag): the limit is the team's; one ship at most its own + sharedCap.
    const shared = s.redesign?.team?.sharedCrew;
    const own = limit === undefined ? undefined : limit + (shared ? (s.redesign?.team?.sharedCap ?? Infinity) : 0);
    if (own !== undefined && (s.turn.played[ship.code] ?? 0) > own) bad(`${ship.code}: сыграно ${s.turn.played[ship.code]} при лимите ${own}`);
  }
  if (s.redesign?.team?.sharedCrew) {
    for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as const) {
      // All the team's ships: a ship that sank after playing (end of «Последний бой») keeps its plays and its share.
      const ships = Object.values(s.ships).filter((x) => x.side === side);
      const limit = ships.reduce((n, x) => n + (s.turn.limit[x.code] ?? 0), 0);
      const played = ships.reduce((n, x) => n + (s.turn.played[x.code] ?? 0), 0);
      if (played > limit) bad(`${side}: сыграно ${played} при общем лимите ${limit}`);
    }
  }
  if (!s.pending && !s.winner && (s.queue.length > 0 || s.volley || s.card)) bad('движок остановился, не доделав шаги');
  if (s.winner && (s.pending || s.queue.length > 0)) bad('партия окончена, но движок чего-то ждёт');
  // «Джек ускользает» after the last enemy ship has sunk in the same effect: the answer decides, a win or a draw (19.2).
  if (!s.winner && s.pending?.kind !== 'jack') {
    for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as const) if (aliveShips(s, side).length === 0) bad(`${side}: нет кораблей, а победителя нет`);
  }
  if (s.round > data.rules.maxRounds) bad(`раунд ${s.round}`);
  if (siteRules(s) || !s.redesign) out.push(...lostCards(s), ...probaInvariants(s), ...stuck(s));
  // A ship under water is not hit by the enemy's Volleys or cards (14.8, Q14).
  for (const e of events) {
    if (e.type === 'hit' && before.ships[e.target].submerged && s.ships[e.target].submerged) bad(`Залп по ${e.target} под водой`);
    // Sea cards act on it as usual (Q14): they come with «Ход окончен» (a new round) or «Меч Тритона» in «Рифы»;
    // in its own turn it may take damage from its own moves («Рифы», «Кукла вуду»).
    // «Ложные огни» (the proba «legendy») change places as «Меч Тритона» does.
    const seaOnly = ['endTurn', 'jack', 'tortuga', 'sword'].includes(action.type) || (action.type === 'legendy' && action.power === 'lights');
    const x = before.ships[e.type === 'damage' ? e.ship : 'Ж'];
    if (e.type === 'damage' && x.submerged && before.active !== x.side && !seaOnly) bad(`урон по ${e.ship} под водой от действия ${action.type}`);
  }
  // Drawing at the start of a turn: up to 5 with the Plans, unless the deck and the discard ran out (5.5).
  const started = events.findIndex((e) => e.type === 'turnStarted');
  if (started >= 0 && !s.pending && !s.winner) {
    for (const seat of seatsOf(s, s.active)) {
      // «Приказ на завтра»: the laid Order comes back after the draw, over the five cards.
      const back = s.mk?.ready && seat.hand.includes(s.mk.ready) ? 1 : 0;
      const held = seat.hand.length + seat.plans.length - back;
      const drew = events.slice(started).some((e) => e.type === 'drew' && e.seat === seat.code);
      // «На абордаж» with boardDrawCost (behind the flags): cards put in a fist are drawn that many fewer.
      const less = (before.r2?.l3?.drawLess?.[seat.code] ?? 0) + (before.leg?.less?.[seat.code] ?? 0);
      if (held < data.rules.hand - less && seat.deck.length + seat.discard.length > 0) bad(`${seat.code}: после добора ${held} карт, а колода не пуста`);
      if (drew && held > data.rules.hand) bad(`${seat.code}: добрал до ${held}`);
    }
  }
  return out;
}

export interface FuzzResult {
  seed: number;
  actions: number;
  rounds: number;
  winner: string | null;
  failure: string | null;
  /** Index of the failing action among the applied ones and the action itself. */
  at: number | null;
  action: Action | null;
  counts: Record<string, number>;
}

/** The options of a random game besides its seed and variant: the proby, the sea map, the team Legends. */
export type FuzzOptions = Pick<GameOptions, 'proby' | 'seaMap' | 'legendy' | 'sea' | 'legends'>;

/** One random game; stops at the first broken invariant or exception. */
export function fuzzGame(
  seed: number,
  variant: Variant,
  log?: (a: Action, state: GameState, events: GameEvent[]) => void,
  redesign?: Redesign,
  site: FuzzOptions = {},
  /** Every created game: its options (for the record) and the state it starts from. */
  onStart?: (options: GameOptions, state: GameState, events: GameEvent[]) => void,
): FuzzResult {
  const rng = createRng(seed ^ 0x2f6b1a3d);
  const options: GameOptions = { seed, variant, pauseEmptyWindows: rng.next() < 0.2, ...(redesign ? { redesign } : {}), ...site };
  const created = createGame(data, options);
  let s = created.state;
  onStart?.(options, s, created.events);
  const counts: Record<string, number> = {};
  const count = (k: string) => (counts[k] = (counts[k] ?? 0) + 1);
  let applied = 0;
  let perTurn = 0;
  let turnKey = '';
  for (let step = 0; step < 40000; step++) {
    if (s.winner) return { seed, actions: applied, rounds: s.round, winner: s.winner, failure: null, at: null, action: null, counts };
    const key = `${s.round}:${s.active}`;
    if (key !== turnKey) [turnKey, perTurn] = [key, 0];
    const action = randomAction(s, rng, perTurn++);
    let r: { state: GameState; events: GameEvent[] };
    try {
      r = applyAction(s, action, data);
    } catch (e) {
      if (e instanceof RuleError) {
        // The turn always ends: «Ход окончен» without Plans is refused only while the engine waits for a decision.
        if (action.type === 'endTurn' && !s.pending && !action.plans?.length) {
          return { seed, actions: applied, rounds: s.round, winner: null, failure: `«Ход окончен» отказан: ${e.message}`, at: applied, action, counts };
        }
        continue;
      }
      return { seed, actions: applied, rounds: s.round, winner: null, failure: `исключение: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`, at: applied, action, counts };
    }
    log?.(action, r.state, r.events);
    const broken = invariants(s, r.state, action, r.events);
    count(action.type);
    for (const e of r.events) {
      if (e.type === 'sunk') count('sunk');
      if (e.type === 'jackEscaped') count('jackEscaped');
      if (e.type === 'dived') count('dived');
      if (e.type === 'cardPlayed' && s.ships[e.seat].sunk) count('captainCard');
      if (e.type === 'reaction' && s.ships[e.seat].sunk) count('captainReaction');
      if (e.type === 'reaction' && e.fromPlan) count('planReaction');
      if (e.type === 'volley' && s.ships[e.target]?.submerged) count('volleyAtSubmerged');
      if (e.type === 'cardLost') count('cardLost');
      if (e.type === 'stolen') count('stolen');
    }
    s = r.state;
    applied++;
    if (broken.length > 0) return { seed, actions: applied, rounds: s.round, winner: s.winner, failure: broken.join('; '), at: applied - 1, action, counts };
  }
  return { seed, actions: applied, rounds: s.round, winner: s.winner, failure: s.winner ? null : 'партия не закончилась за 40 000 действий', at: applied, action: null, counts };
}
