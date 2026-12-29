// Setting up a game (RULES.md 2, 20.1).
import { deckCards, seaCards } from './data';
import { createRng } from './rng';
import { newTurn, type Ctx, type GameEvent, type GameState, type LegendyKind, type Pos, type Redesign, type ShipState, type Variant } from './state';
import { probyData, probyOf, probyRedesign } from './proby';
import { runQueue } from './queue';
import { layOut, type LayoutId } from './showcase';
import { startCols } from './field';
import { seaGameRedesign, seaSetup, seaStartsOf, withPole } from './seaPlay';
import { drawUp } from './turn';
import { secondStart } from './perekos';
import { newLeg } from './legendy';
import { mehOn } from './mehaniki';
import type { GameData, Side } from './types';

export interface GameOptions {
  seed: number;
  variant?: Variant;
  /** Ship codes of each team from left to right. A team without it is placed at random, as bots do (RULES.md 2.2). */
  positions?: Partial<Record<Side, [string, string]>>;
  /** Play with the sea deck and the Legends (docs/TZ.md, setup screen). «Первая партия» plays without both by default (RULES.md 20.1). */
  sea?: boolean;
  legends?: boolean;
  /** Network games: open a Reaction window also when nobody can react (see GameState.pauseEmptyWindows). */
  pauseEmptyWindows?: boolean;
  /**
   * The team that moves first (the balance lab); the Pirates by default. The first team gets `first_income` in the very
   * first turn, the second team starts with `second_start` Powder (RULES.md 4, 5.2: «Пираты» / «Компания» stand for them).
   */
  first?: Side;
  /** Rules of the redesign proposal (bot games, docs/ideas/redesign.md); none by default. */
  redesign?: Redesign;
  /**
   * Window «Поле и мир»: play on the sea map of this id (seaMaps.ts: «open-sea», «archipelago», «fort-strait»,
   * «random-<n>»), with the rules of docs/rules-2/sea-map.md. Off when absent: the game has places and columns.
   */
  seaMap?: string;
  /** Ids of the «Пробы» the game is played with (src/engine/proby.ts); none by default. */
  proby?: string[];
  /** A table laid out beforehand instead of a new battle (src/engine/showcase.ts); none by default. */
  layout?: LayoutId;
  /** Proba «Командные Легенды»: the Legend each team has taken; the first of its list by default. */
  legendy?: Partial<Record<Side, LegendyKind>>;
}

export function createGame(mainData: GameData, options: GameOptions): { state: GameState; events: GameEvent[] } {
  const data = probyData(mainData, options.proby);
  const variant = options.variant ?? 'standard';
  const withSea = options.sea ?? variant !== 'first';
  const withLegends = options.legends ?? variant !== 'first';
  const rng = createRng(options.seed);
  const first: Side = options.first ?? 'ПИРАТЫ';
  const second: Side = first === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ';
  const ships: Record<string, ShipState> = {};
  const redesign = withPole(probyRedesign(options.proby, options.redesign ?? (options.seaMap ? seaGameRedesign(options.seaMap) : undefined)));

  for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]) {
    const codes = data.ships.filter((x) => x.side === side).map((x) => x.code);
    const order = options.positions?.[side] ?? rng.shuffle([...codes]);
    if (order.length !== codes.length || !codes.every((c) => order.includes(c))) {
      throw new Error(`Bad positions for ${side}: ${order.join(', ')}`);
    }
    // Window «Поле боя», «Поле в три колонки» (bot games only): the team takes two of the three cells.
    const kind = redesign?.field?.kind;
    // Window «Поле и мир»: the sea map's starts, in the order of the ships.
    const seaStarts = kind === 'sea' ? seaStartsOf(redesign!.field!.sea!.map, side) : null;
    const cols: Pos[] = seaStarts ? seaStarts.slice(0, 2) : kind === 'grid3' ? startCols(rng.int(3)) : kind === 'open' || kind === 'range' || kind === 'hook' ? [0, 0] : [0, 1];
    for (const code of codes) {
      ships[code] = { code, side, pos: cols[order.indexOf(code)] } as ShipState;
    }
  }

  const side = (code: string) => ships[code].side;
  for (const ship of data.ships) {
    Object.assign(ships[ship.code], {
      tracks: { hull: ship.hull, sails: ship.sails, guns: ship.guns, crew: ship.crew },
      souls: ship.start_souls ?? 0,
      fires: 0,
      sunk: false,
      submerged: false,
      legend: withLegends && (!redesign?.teamLegend || redesign.teamLegend[side(ship.code)] === ship.code),
      deck: rng.shuffle(deckCards(data, ship.code).map((c) => c.code)),
      hand: [],
      discard: [],
      plans: [],
      lastDive: null,
      surfaced: false,
      blockaded: false,
      parley: false,
      voodoo: null,
    });
  }

  const state: GameState = {
    seed: options.seed,
    rng: 0,
    variant,
    round: 0,
    active: first,
    ships,
    teams: {
      [first]: { powder: 0 },
      [second]: { powder: variant === 'first' ? data.rules.firstGameSecondStart : secondStart(redesign, data.econ.second_start) },
    } as GameState['teams'],
    sea: !withSea ? null : { deck: rng.shuffle(seaCards(data).map((c) => c.code)), discard: [], current: null },
    turn: newTurn(),
    winner: null,
    queue: [{ k: 'startRound' }],
    pending: null,
    volley: null,
    card: null,
  };
  if (options.pauseEmptyWindows) state.pauseEmptyWindows = true;
  if (first !== 'ПИРАТЫ') state.first = first;
  if (redesign) state.redesign = redesign;
  if (options.proby?.length) state.proby = probyOf(options.proby).map((p) => p.id);
  if (redesign?.legendy && withLegends) state.leg = newLeg(state, options.legendy);
  if (mehOn(state)) state.mk = {};
  if (redesign?.field?.kind === 'sea') seaSetup(state);

  const ctx: Ctx = { s: state, data, rng, events: [] };
  for (const code of Object.keys(ships)) drawUp(ctx, code);
  if (options.layout) layOut(state, data, options.layout, rng);
  runQueue(ctx);
  state.rng = rng.state;
  return { state, events: ctx.events };
}
