// «Витрина для экзамена»: a table laid out beforehand (data/showcase.json). The layout «exam» is the one of the show of
// 21.01.2027, second version (tests/demo-exam-2.test.ts): the end of round 2, the next step opens the sea card of round 3.
// The layout «pokaz» (?pokaz) is the table of docs/deliverables/pokaz-yanvar.md, the sheet printed for the host; every number
// of that sheet goes through the engine in tests/pokaz.test.ts.
import layouts from '../../data/showcase.json' with { type: 'json' };
import type { MatchSetup } from './match';
import { deckCards, seaCards } from './data';
import type { Rng } from './rng';
import type { GameState } from './state';
import type { GameData, Side } from './types';

interface Seat {
  hull: number;
  sails: number;
  guns: number;
  crew: number;
  hand: string[];
  /** The cards on the top of the deck, the first is drawn first; the rest follow in the order of the data. */
  top: string[];
  /** So many cards lie in the discard, and the deck is shuffled (the seed of the game decides which). Without it: none, in order. */
  discard?: number;
}

interface Layout {
  name: string;
  /** The round that is over. */
  round: number;
  positions: Record<Side, [string, string]>;
  powder: Record<Side, number>;
  legendsPlayed: string[];
  souls: Record<string, number>;
  sea: { open: string; top: string[]; discard?: string[] };
  seats: Record<string, Seat>;
}

export type LayoutId = 'exam' | 'pokaz';
const LAYOUTS = layouts as unknown as Record<LayoutId, Layout>;

/** The show of the exam: both teams at one screen, open hands. */
export function showcaseSetup(id: LayoutId = 'exam'): MatchSetup {
  return {
    game: { seed: 1, variant: 'standard', positions: LAYOUTS[id].positions, layout: id },
    players: { ПИРАТЫ: 'human', КОМПАНИЯ: 'human' },
    openHands: true,
    hints: true,
  };
}

/** What everyone at the table sees of the layout, with the codes of the sea cards. */
export function showcaseTable(data: GameData, id: LayoutId): Pick<Layout, 'round' | 'powder' | 'legendsPlayed' | 'sea'> {
  const { name, round, powder, legendsPlayed, sea } = LAYOUTS[id];
  const all = seaCards(data);
  const code = (key: string) => {
    const card = all.find((c) => c.key === key);
    if (!card) throw new Error(`Раскладка «${name}»: нет карты моря «${key}»`);
    return card.code;
  };
  return { round, powder, legendsPlayed, sea: { open: code(sea.open), top: sea.top.map(code), ...(sea.discard ? { discard: sea.discard.map(code) } : {}) } };
}

/** Lays the table out in a new game, before its first step. The names must be in the data: a wrong one is an error. */
export function layOut(s: GameState, data: GameData, id: LayoutId, rng: Rng): void {
  const layout = LAYOUTS[id];
  if (!layout) throw new Error(`Нет раскладки «${id}»`);
  s.round = layout.round;
  for (const [code, seat] of Object.entries(layout.seats)) {
    const ship = s.ships[code];
    Object.assign(ship.tracks, { hull: seat.hull, sails: seat.sails, guns: seat.guns, crew: seat.crew });
    const free = deckCards(data, code);
    const take = (name: string) => {
      const i = free.findIndex((c) => c.name === name);
      if (i < 0) throw new Error(`Раскладка «${layout.name}»: в колоде нет карты «${name}»`);
      return free.splice(i, 1)[0].code;
    };
    ship.hand = seat.hand.map(take);
    const top = seat.top.map(take);
    if (seat.discard) rng.shuffle(free);
    ship.discard = free.splice(0, seat.discard ?? 0).map((c) => c.code);
    ship.deck = [...top, ...free.map((c) => c.code)];
    ship.plans = [];
    ship.souls = layout.souls[code] ?? ship.souls;
    if (layout.legendsPlayed.includes(code)) ship.legend = false;
  }
  for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]) s.teams[side].powder = layout.powder[side];
  if (s.sea) {
    const { open, top, discard = [] } = showcaseTable(data, id).sea;
    s.sea = { deck: [...top, ...s.sea.deck.filter((c) => c !== open && !top.includes(c) && !discard.includes(c))], discard, current: open };
  }
}
