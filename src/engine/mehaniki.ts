// Proby of the task «Новые механики» (docs/rules-2/legenda/pasporta.md, 8–13): each works only when its key is in
// GameState.redesign and takes an old rule away, so a player never has more rules than now:
//   loot     «Грабёж» (the Pirates) — a Volley at the ship opposite deals 2 less, the Pirates take a card or 1 Powder;
//            instead of selling cards by the Pirates;
//   morrow   «Приказ на завтра» (the Company) — an Order laid face up now is played next turn beyond the Crew limit;
//            instead of «Казна Компании»;
//   stowaway «Безбилетник» — the captain of a sunk ship goes over to an enemy ship; there he plays no cards for the ally;
//   mend     «Починка всей командой» — instead of the Volley 2 cells of any tracks; no Reactions until the ship's next turn;
//            instead of putting out Fires with cards.
// «Залп эскадры» is Redesign.team.squadron (team.ts).
import { addPowder, losePowder, restore } from './damage';
import { discard, payCardCost, requireSeat, useCardPlay } from './turn';
import {
  RuleError,
  cardByCode,
  getShip,
  isCaptain,
  shipData,
  startValue,
  takeCard,
  type Action,
  type Ctx,
  type GameState,
  type MehanikaWhat,
  type Pending,
  type ShipState,
  type VolleyState,
} from './state';
import type { Side, Track } from './types';

/** What the proby keep between the actions (GameState.mk). */
export interface MehState {
  /** «Приказ на завтра»: the card under the ship and the Hull the ship lost since then. */
  morrow?: { seat: string; card: string; lost: number };
  /** The card of yesterday's order, in the hand now: free and beyond the limit until the end of the turn. */
  ready?: string;
  /** «Безбилетник»: the captain and the enemy ship he is on. */
  stow?: { captain: string; on: string };
  /** Who was caught on which ship («captain:ship»): he does not get on it again. */
  known?: string[];
  /** The ship that fires without Charges in its next turn. */
  wet?: string;
  /** «Починка»: ships without Reactions until their next turn; the round of the last repair by ship. */
  quiet?: string[];
  mended?: Record<string, number>;
}

/** The numbers of the proby, found by bot games (docs/rules-2/legenda/progony.md). */
export const MEH_N = { lootLess: 2, lootPowder: 1, morrowBreak: 6, mend: 2, squadCost: 2 };

type Act = Extract<Action, { type: 'mehanika' }>;
const TRACKS: Track[] = ['hull', 'sails', 'guns', 'crew'];
type Choice = Extract<Pending, { kind: 'choice' }>;

export const mehOn = (s: GameState): boolean => {
  const r = s.redesign;
  return !!r && !!(r.loot || r.morrow || r.stowaway || r.mend);
};

const note = (ctx: Ctx, what: MehanikaWhat, ship: string, target: string | null = null, n = 0, card?: string) =>
  ctx.events.push({ type: 'mehanika', what, side: getShip(ctx.s, ship).side, ship, target, n, ...(card ? { card } : {}) });

const enemyAfloat = (s: GameState, side: Side, code: string | undefined): string | null => {
  const t = code ? s.ships[code] : undefined;
  if (!t || t.side === side || t.sunk || t.burning) return 'Нужен вражеский корабль на плаву';
  return t.submerged ? 'Этот корабль под водой' : null;
};

/** Why the seat cannot do this now, or null. */
export function mehRefusal(ctx: Ctx, a: Omit<Act, 'type'>): string | null {
  const { s, data } = ctx;
  const r = s.redesign ?? {};
  const mk = s.mk;
  const own = getShip(s, a.seat);
  if (!mk) return 'Этого в партии нет';
  if (s.active !== own.side) return 'Сейчас ход другой команды';
  switch (a.what) {
    case 'morrow': {
      if (!r.morrow || own.side !== 'КОМПАНИЯ') return 'Приказ на завтра отдаёт Компания';
      if (own.sunk || own.submerged || own.burning) return 'Приказ отдаёт корабль на плаву';
      if (mk.morrow || s.turn.morrow) return 'Приказ на завтра — один на команду';
      if (!a.card) return 'Выберите Приказ с руки';
      if (!own.hand.includes(a.card)) return 'Этой карты нет на руке';
      if (a.card === mk.ready) return 'Этот приказ уже ждал один ход';
      const c = cardByCode(data, a.card);
      if (c.type !== 'ПРИКАЗ') return 'На завтра кладут только Приказ';
      return s.teams[own.side].powder < c.cost ? `Нужно ${c.cost} Пороха: платят сразу` : null;
    }
    case 'mend': {
      if (!r.mend) return 'Починки всей командой в партии нет';
      if (own.sunk || own.submerged || own.burning) return 'Чинится корабль на плаву';
      if ((s.turn.volleys[a.seat] ?? 0) > 0 || s.turn.dived.includes(a.seat) || s.turn.fired?.includes(a.seat)) return 'Починка — вместо Залпа этого корабля';
      if (own.blockaded) return 'Корабль под «Блокадой» не чинится';
      if (mk.mended?.[a.seat] === s.round - 1) return 'Два своих хода подряд не чинятся';
      const room = TRACKS.reduce((n, t) => n + startValue(data, a.seat, t) - own.tracks[t], 0);
      if (room + own.fires === 0) return 'Чинить нечего';
      const want = a.tracks ?? [];
      if (want.length > MEH_N.mend) return `Не больше ${MEH_N.mend} клеток`;
      if (TRACKS.some((t) => want.filter((x) => x === t).length > startValue(data, a.seat, t) - own.tracks[t])) return 'На этой шкале столько не починить';
      return null;
    }
    case 'board': {
      if (!r.stowaway || !isCaptain(s, a.seat)) return 'Перебирается капитан утонувшего корабля';
      if (s.turn.captainPlayed.includes(a.seat)) return 'Капитан в этот ход уже занят';
      if (s.turn.boarded) return 'Перебраться можно один раз за ход';
      if (mk.stow?.on === a.target) return 'Капитан уже на этом корабле';
      if (mk.known?.includes(`${a.seat}:${a.target}`)) return 'Здесь капитана уже поймали: на этот корабль он больше не проберётся';
      return enemyAfloat(s, own.side, a.target);
    }
    case 'home':
      return mk.stow?.captain !== a.seat ? 'Капитан и так у союзника' : s.turn.captainPlayed.includes(a.seat) ? 'Капитан в этот ход уже занят' : null;
    case 'swap':
    case 'wet': {
      if (mk.stow?.captain !== a.seat) return 'Капитан не на вражеском корабле';
      if (s.turn.captainPlayed.includes(a.seat)) return 'Капитан в этот ход уже занят';
      if (a.what === 'swap' && getShip(s, mk.stow.on).hand.length === 0) return 'Рука этого игрока пуста';
      if (!a.card) return own.hand.length === 0 ? 'Нет карты, которую можно отдать' : 'Выберите свою карту';
      return own.hand.includes(a.card) ? null : 'Этой карты нет на руке';
    }
    case 'catch': {
      if (mk.stow?.on !== a.seat) return 'Чужого капитана на борту нет';
      return own.sunk || own.submerged ? 'Ловит корабль на плаву' : null;
    }
  }
}

export function mehanika(ctx: Ctx, a: Act): void {
  const { s } = ctx;
  const own = requireSeat(ctx, a.seat);
  const refusal = mehRefusal(ctx, a);
  if (refusal) throw new RuleError(refusal);
  const mk = s.mk!;
  switch (a.what) {
    case 'morrow':
      payCardCost(ctx, a.card!, own);
      takeCard(own.hand, a.card!, 'Этой карты нет на руке');
      mk.morrow = { seat: a.seat, card: a.card!, lost: 0 };
      s.turn.morrow = true;
      note(ctx, 'morrow', a.seat, null, 0, a.card);
      return;
    case 'mend': {
      s.turn.volleys[a.seat] = shipData(ctx.data, a.seat).volleysPerTurn;
      (s.turn.fired ??= []).push(a.seat);
      (mk.quiet ??= []).push(a.seat);
      (mk.mended ??= {})[a.seat] = s.round;
      note(ctx, 'mend', a.seat, null, own.fires);
      own.fires = 0;
      for (const t of a.tracks ?? []) restore(ctx, a.seat, t, 1);
      return;
    }
    case 'board':
      // He does his one deed there in the same turn, or waits.
      s.turn.boarded = true;
      mk.stow = { captain: a.seat, on: a.target! };
      note(ctx, 'board', a.seat, a.target!);
      return;
    case 'home':
      delete mk.stow;
      note(ctx, 'home', a.seat);
      return;
    case 'wet':
      s.turn.captainPlayed.push(a.seat);
      takeCard(own.hand, a.card!, 'Этой карты нет на руке');
      discard(ctx, a.card!);
      mk.wet = mk.stow!.on;
      note(ctx, 'wet', a.seat, mk.wet);
      return;
    case 'swap': {
      s.turn.captainPlayed.push(a.seat);
      const { on } = mk.stow!;
      const options = [...getShip(s, on).hand];
      note(ctx, 'swap', a.seat, on);
      ctx.events.push({ type: 'shown', seat: on, to: a.seat });
      s.pending = { kind: 'choice', what: 'stowTake', seat: a.seat, waiting: [a.seat], options, picks: {}, give: a.card };
      return;
    }
    case 'catch': {
      const steps = useCardPlay(ctx, a.seat, a.seat);
      const { captain } = mk.stow!;
      delete mk.stow;
      (mk.known ??= []).push(`${captain}:${a.seat}`);
      note(ctx, 'catch', a.seat, captain);
      if (steps.length > 0) s.queue.unshift(...steps);
      return;
    }
  }
}

/** «Безбилетник» took a card out of the shown hand and leaves his own instead. */
export function stowChoose(ctx: Ctx, p: Choice, seat: string, card: string): void {
  const { s } = ctx;
  const from = getShip(s, s.mk!.stow!.on);
  const own = getShip(s, seat);
  s.pending = null;
  takeCard(from.hand, card, 'Этой карты нет на руке');
  takeCard(own.hand, p.give!, 'Этой карты нет на руке');
  own.hand.push(card);
  from.hand.push(p.give!);
  ctx.events.push({ type: 'stolen', seat, from: from.code, card, chosen: true });
}

/** The captain is on an enemy ship: he plays neither a card nor a Reaction for his ally. */
export const stowedAway = (s: GameState, seat: string): boolean => s.mk?.stow?.captain === seat;

/** Hull lost by a ship: MEH_N.morrowBreak in all break its «Приказ на завтра». */
export function mehHullLost(s: GameState, ship: ShipState, n: number): void {
  const m = s.mk?.morrow;
  if (m && m.seat === ship.code) m.lost += n;
}

/** Start of the turn of `side`: what the last one left ends. The laid Order comes back after the draw (mehReady). */
export function mehStartTurn(ctx: Ctx, side: Side): void {
  const mk = ctx.s.mk!;
  if (mk.quiet) mk.quiet = mk.quiet.filter((x) => getShip(ctx.s, x).side !== side);
}

/** After the draw: the laid Order goes to the hand to be played at will, or it was broken. */
export function mehReady(ctx: Ctx, side: Side): void {
  const { s } = ctx;
  const mk = s.mk!;
  const m = mk.morrow;
  if (!m || getShip(s, m.seat).side !== side) return;
  delete mk.morrow;
  if (getShip(s, m.seat).sunk || m.lost >= MEH_N.morrowBreak) {
    discard(ctx, m.card);
    note(ctx, 'broken', m.seat, null, m.lost, m.card);
    return;
  }
  getShip(s, m.seat).hand.push(m.card);
  mk.ready = m.card;
  note(ctx, 'ready', m.seat, null, 0, m.card);
}

/** End of the turn: an order that was not played is lost; wet Charges are dry again; a sunk ship lets the captain go. */
export function mehEndTurn(ctx: Ctx, side: Side): void {
  const { s } = ctx;
  const mk = s.mk!;
  if (mk.ready && side === 'КОМПАНИЯ') {
    const card = mk.ready;
    delete mk.ready;
    const holder = Object.values(s.ships).find((x) => x.hand.includes(card));
    if (holder?.side === side) {
      takeCard(holder.hand, card, 'Этой карты нет на руке');
      discard(ctx, card);
    }
  }
  if (mk.wet && getShip(s, mk.wet).side === side) delete mk.wet;
}

/** After every action: the captain leaves a ship that sank. */
export function mehSettle(s: GameState): void {
  if (s.mk?.stow && getShip(s, s.mk.stow.on).sunk) delete s.mk.stow;
}

// ---------- «Грабёж»

export function lootRefusal(ctx: Ctx, ship: string, target: string): string | null {
  const { s } = ctx;
  const own = getShip(s, ship);
  if (!s.redesign?.loot || own.side !== 'ПИРАТЫ') return 'Грабят только Пираты';
  if (s.turn.looted) return 'Грабёж — раз в ход';
  const t = getShip(s, target);
  return t.pos !== own.pos ? 'Грабят корабль напротив' : null;
}

/** The addend of the Volley; it goes away when no damage would be left (volley.ts). */
export const LOOT_TERM = 'грабёж';

export function takeLoot(ctx: Ctx, v: VolleyState): void {
  const { s } = ctx;
  const own = getShip(s, v.shooter);
  const t = getShip(s, v.target);
  if (v.loot === 'card') {
    if (t.hand.length === 0) return;
    const [card] = t.hand.splice(ctx.rng.int(t.hand.length), 1);
    own.hand.push(card);
    note(ctx, 'loot', v.shooter, v.target, 0);
    ctx.events.push({ type: 'stolen', seat: v.shooter, from: v.target, card });
  } else {
    const n = Math.min(MEH_N.lootPowder, s.teams[t.side].powder);
    note(ctx, 'loot', v.shooter, v.target, n);
    losePowder(ctx, t.side, n);
    if (n > 0) addPowder(ctx, own.side, n, 'card');
  }
}

/** The tracks a repair is best spent on for a hint and the bots: Guns or Crew at 0–1 first, then the Hull. */
export function mendTracks(ctx: Ctx, code: string): Track[] {
  const { s, data } = ctx;
  const left = { ...getShip(s, code).tracks };
  const out: Track[] = [];
  const room = (t: Track) => left[t] < startValue(data, code, t);
  for (let i = 0; i < MEH_N.mend; i++) {
    const t = left.guns === 0 && room('guns') ? 'guns' : left.crew <= 1 && room('crew') ? 'crew' : left.hull <= 4 && room('hull') ? 'hull' : (['guns', 'crew', 'hull', 'sails'] as Track[]).find(room);
    if (!t) break;
    left[t]++;
    out.push(t);
  }
  return out;
}

