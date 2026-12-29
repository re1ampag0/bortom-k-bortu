// Bots: the class AI of reference/sim.py ported without improvements (docs/TZ.md, «Боты»).
// The bot only sends actions to the engine, so it plays by RULES.md; where the engine forbids what sim.py
// allows, the bot skips the move (RULES.md 21).
//
// A bot's turn is a generator of actions: the driver applies each action, answers pending decisions
// (botAnswer) and resumes the generator with the new state. Numbers below are sim.py's weights for its greedy
// estimates, not rule numbers: those come from GameData.
import { captainBurns, captainCharge, captainKeep, captainNerve, captainTaste, captainsOn } from './captains';
import { legend3Bot } from './legend3Bot';
import { legN, legTargetRefusal } from '../legendy';
import { lootKind, mehBefore, mehEnd, wantMend } from './mehanikiBot';
import { legAnswerOf, legChoiceAnswer, legendyBot } from './legendyBot';
import { flagRefusal, flagWorth, l3VolleyMod } from '../legend3';
import { aidRefusal, heartRefusal, sharedShipLeft, squadDamage, squadRefusal } from '../team';
import { jointAllowed, legendRefusal, survTerms, untargetable, volleysAllowed } from '../survival';
import { coverCost, coverRefusal, legalReactions } from '../reactions';
import { captainCan, charges, holdDamage, holdRefusal, hullRoom, sideCoverCost, sideCoverOf, sideCoverRefusal } from '../rules2';
import { regroupPrice, regroupRefusal } from '../turn';
import { createRng, type Rng } from '../rng';
import {
  ABILITY,
  TRACK_MIN,
  aliveShips,
  cardByCode,
  hasAbility,
  otherSide,
  planFx,
  seaKey,
  shipData,
  startValue,
  teamShips,
  type Action,
  type Ctx,
  type GameState,
  type ShipState,
} from '../state';
import type { CardInstance, Fx, GameData, Op, Side, Track } from '../types';
import { volleyDamage, volleyTerms } from '../volley';
import { boardable, hookLock, inReach, isHook, isRange, partner, rangeOf } from '../field';
import { fieldMoves, fieldSword, hookSwordMove } from './fieldBot';
import { ramRefusal } from '../balans';
import { diveCost, heartCost, heartCrew, heartNoCharge, legendTooEarly, soulsCrewOnly, surfaceBonus, treasuryCost } from '../perekos';
import { isSea, seaChase, seaRake, seaRulesOf } from '../seaPlay';

const TRACKS: Track[] = ['hull', 'sails', 'guns', 'crew'];
const trackWeights = (t: BotTune): Record<Track, number> => ({ hull: 1, guns: t.guns, crew: t.crew, sails: t.sails });
/** Operations a bot plays before its Volleys (sim.py SETUP_OPS). */
const SETUP_OPS = new Set([
  'draw', 'draw_to_plan', 'to_plan', 'powder', 'mark', 'team_volley_bonus', 'no_react_team', 'no_diag_turn',
  'ally_extra_plays', 'extra_plays', 'kill_reaction', 'steal_random', 'rob', 'parley', 'lose_crew', 'pass',
  'ally_draw', 'dice', 'discard_enemy_each', 'soul',
]);
/** Reactions one team plays at most against one Volley or card (sim.py Game.react). */
const MAX_REACTIONS = 4;
/** Actions in one turn at most: a guard against a bot that loops. */
const MAX_TURN_ACTIONS = 300;

/** What the driver tells the bot after an action: the new state, or the old one and the refusal. */
export interface BotFeedback {
  state: GameState;
  error?: string;
}

/**
 * Features the bots do not use, as `cfg.off` of sim.py (the balance lab; none by default): «Меч Тритона», «Погружение»,
 * «Сердце Дейви Джонса», Plans, «Корабль в бутылке», «Джек ускользает». «souls» and «free_regroup» are rules, not choices:
 * the lab turns them off in a copy of the data (sim/lab.ts).
 */
export type BotOff = ReadonlySet<string> & {
  /** Stream «Боты», 29.12: the estimates of this side's bot, where they differ from the base bot's (BASE_TUNE). */
  readonly tune?: Partial<BotTune>;
};
const NO_OFF: BotOff = new Set();

/**
 * Stream «Боты», 29.12 (docs/progress/boty-29-12.md): the numbers of the bot's estimates in one place. BASE_TUNE is the
 * base bot, the scale of the balance (the Pirates 46.5 %): never change it. The strong bot thinks with its own numbers.
 */
export interface BotTune {
  /** The worth of Powder in points: a factor of the price of a card. */
  pv: number;
  /** Sinking a ship; how much dearer the last cells of the Hull are. */
  kill: number;
  low: number;
  /** The least worth of a card played; of a ship's Legend. */
  net: number;
  legend: number;
  /** Powder kept while the team holds a Reaction that costs Powder. */
  reserve: number;
  /** The Hull of the «Жемчужина» at which the price of «Джек ускользает» is kept too (0 — never). */
  jackAt: number;
  /** At the end of the turn a card not worth more than this is sold while the Hold has less Powder than this. */
  sellKv: number;
  sellPowder: number;
  /** At the start of the turn each ship sells a card not worth more than this (0 — never). */
  sellFirst: number;
  /** The tracks (the Hull is 1), a Fire, a card drawn, «Право на переговоры», a repaired cell. */
  guns: number;
  crew: number;
  sails: number;
  fire: number;
  draw: number;
  parley: number;
  repair: number;
  /** A Reaction is played when it is worth more than react + reactCost × its price. */
  react: number;
  reactCost: number;
  /** The gain a change of places needs. */
  regroup: number;
  /** The Hull at which the «Голландец» dives. */
  dive: number;
  /** How many more times the turn is gone through from the top before it is ended. */
  again: number;
}

export const BASE_TUNE: Readonly<BotTune> = {
  pv: 1, kill: 6, low: 3, net: 0.6, legend: 4, reserve: 1, jackAt: 0, sellKv: 1.1, sellPowder: 4, sellFirst: 0,
  guns: 1.3, crew: 0.9, sails: 0.5, fire: 1.5, draw: 1, parley: 0.9, repair: 1.1, react: 0.9, reactCost: 1.1,
  regroup: 0.12, dive: 4, again: 0,
};
const BASE_TRACK_W = trackWeights(BASE_TUNE);

/** Bot memory kept by the driver between answers. */
export interface BotMemory {
  rng: Rng;
  off: BotOff;
  /** Reactions played in the current window (sim.py plays at most 4 against one Volley or card). */
  reactionsInWindow: number;
  /** Which window they were played in, see windowKey. */
  window: string;
}

export function newBotMemory(seed: number, off: BotOff = NO_OFF): BotMemory {
  return { rng: createRng(seed), off, reactionsInWindow: 0, window: '' };
}

/** Tells one Reaction window from another: the window, its Volley or card and the turn's counters. */
function windowKey(s: GameState): string {
  const p = s.pending;
  if (p?.kind !== 'reactions') return '';
  const t = s.turn;
  const v = s.volley;
  return [s.round, s.active, p.window, p.subject, JSON.stringify(t.volleys), JSON.stringify(t.played), t.heartUsed,
    t.captainPlayed.length, v?.shooter, v?.target, v?.rest.length, s.card?.card].join('|');
}

/**
 * Card fx as sim.py knows it. The app plays some cards exactly by their text (scripts/convert-data.py
 * FX_OVERRIDES); the bot scores them as sim.py does: «Компас Джека» — draw 1 and 1 to a Plan, «Тиа Дальма» — only
 * the cards, «Строй линии» — no Regroup, «Сто лет службы» — Crew of the ship that plays it.
 */
function simOps(ops: Op[]): Op[] {
  const out: Op[] = [];
  for (const op of ops) {
    if (op[0] === 'compass') out.push(['draw', 1], ['draw_to_plan', 1]);
    else if (op[0] === 'repair_named') out.push(['repair_track', ...op.slice(1)]);
    else if (op[0] !== 'sea_look' && op[0] !== 'regroup_free') out.push(op);
  }
  return out;
}

/** The first item with the largest key, as Python's max(). */
export function maxBy<T>(items: T[], key: (x: T) => number): T | undefined {
  let best: T | undefined;
  let bestKey = -Infinity;
  for (const x of items) {
    const k = key(x);
    if (best === undefined || k > bestKey) {
      best = x;
      bestKey = k;
    }
  }
  return best;
}

export const minBy = <T>(items: T[], key: (x: T) => number) => maxBy(items, (x) => -key(x));

/** Read-only queries about a game state, shared by the turn and the answers. */
export class View {
  /** «Характеры капитанов» (captains.ts): off in the main game and in the balance. */
  captainsPlay: boolean;
  /** The numbers of the estimates: the base bot's, unless the side has its own. */
  readonly tune: Readonly<BotTune>;
  readonly trackW: Readonly<Record<Track, number>>;

  constructor(
    public s: GameState,
    public data: GameData,
    off: BotOff = NO_OFF,
  ) {
    this.captainsPlay = captainsOn(s, off);
    this.tune = off.tune ? { ...BASE_TUNE, ...off.tune } : BASE_TUNE;
    this.trackW = off.tune ? trackWeights(this.tune) : BASE_TRACK_W;
  }

  get ctx(): Ctx {
    return { s: this.s, data: this.data, rng: createRng(this.s.rng), events: [] };
  }

  card(code: string): CardInstance {
    return cardByCode(this.data, code);
  }

  sea(): string | null {
    return seaKey(this.ctx);
  }

  powder(side: Side): number {
    return this.s.teams[side].powder;
  }

  alive(side: Side): ShipState[] {
    return aliveShips(this.s, side);
  }

  /** Captains of sunk ships while the team still has a ship afloat. */
  captains(side: Side): ShipState[] {
    return this.alive(side).length > 0 ? teamShips(this.s, side).filter((x) => x.sunk) : [];
  }

  players(side: Side): ShipState[] {
    return [...this.alive(side), ...this.captains(side)];
  }

  missing(ship: ShipState, track?: Track): number {
    if (track) return startValue(this.data, ship.code, track) - ship.tracks[track];
    return TRACKS.reduce((n, t) => n + this.missing(ship, t), 0);
  }

  maxSouls(side: Side): number {
    return this.data.ships.find((x) => x.side === side && x.souls !== undefined)?.souls ?? 0;
  }

  /** Value of n damage to a track of the target (sim.py AI.dmg_value). */
  dmgValue(tgt: ShipState, track: Track, n: number, src: ShipState | null): number {
    if (n <= 0 || tgt.sunk) return 0;
    // The window «Живучесть», «Последний бой»: a burning ship can only lose its Guns (with `gunsOnly`) before its last turn.
    if (tgt.burning) return untargetable(this.s, tgt) || tgt.side === this.s.active ? 0 : Math.min(n, tgt.tracks.guns) * 1.0;
    if (track === 'crew' && this.sea() === 'moon') n -= this.data.rules.seaMoon;
    // Runs of December 2026: B1 the Hull a ship may still lose this turn; a sinking wins (B1) or leads (B2) the game.
    const cap = hullRoom(this.s, tgt);
    const kill = this.killBonus();
    if (track === 'hull') {
      const hull = tgt.tracks.hull;
      const m = Math.min(n, cap);
      let v = Math.min(m, hull) * (1 + this.tune.low / (hull + 1));
      if (m >= hull) v += kill;
      return v;
    }
    const room = tgt.tracks[track] - TRACK_MIN[track];
    const take = Math.min(n, room);
    const over = Math.min(n - take, cap);
    let w = this.trackW[track];
    if (track === 'crew' && src && hasAbility(this.data, src, ABILITY.eternalService)) w += 0.6;
    let v = take * w + over * (1 + this.tune.low / (tgt.tracks.hull + 1));
    if (over >= tgt.tracks.hull) v += kill;
    return v;
  }

  /** Value of sinking a ship: 6 (sim.py); more when the first sinking ends the game (B1) or the final round (B2). */
  killBonus(): number {
    const r = this.s.redesign;
    return r?.firstSink ? 30 : r?.finalRound ? 14 : this.tune.kill;
  }

  /** How much the bot wants to keep a card (sim.py AI.keep_value). */
  keepValue(p: ShipState, code: string): number {
    return this.captainsPlay ? this.baseKeep(p, code) + captainKeep(p.code, this.card(code)) : this.baseKeep(p, code);
  }

  private baseKeep(p: ShipState, code: string): number {
    const c = this.card(code);
    const alive = this.alive(p.side);
    const ship = !p.sunk ? p : (alive[0] ?? p);
    if (c.type === 'РЕАКЦИЯ') return ship.tracks.sails === 0 && !p.sunk ? 0.6 : c.v * 0.8;
    if (c.type === 'ЗАРЯД') {
      const n = p.hand.filter((x) => this.card(x).type === 'ЗАРЯД').length;
      return c.v * (n <= 2 ? 0.9 : 0.5);
    }
    if (c.cost > this.powder(p.side) + 2) return 0.8;
    return c.v * 0.8;
  }

  /** Which card the Black Pearl puts into a Plan (sim.py AI.make_plans). */
  planValue(code: string): number {
    const c = this.card(code);
    if (c.type === 'РЕАКЦИЯ') return 3 + (c.fx.plan_any ? 2 : 0) + c.v;
    if (c.fx.plan) return 2 + c.v;
    return -1;
  }
}

type Target = ShipState | null;

/** One team's turn (sim.py class AI). */
export class TurnBot extends View {
  readonly enemy: Side;
  /** Cards the engine refused this turn: the bot does not try them again. */
  readonly refused = new Set<string>();

  constructor(
    s: GameState,
    data: GameData,
    readonly side: Side,
    readonly rng: Rng,
    readonly off: BotOff = NO_OFF,
  ) {
    super(s, data, off);
    this.enemy = otherSide(side);
  }

  get winner() {
    return this.s.winner;
  }

  ship(code: string): ShipState {
    return this.s.ships[code];
  }

  // ---------- estimates

  pv(): number {
    const p = this.powder(this.side);
    return (p >= 6 ? 0.75 : p >= 3 ? 1.0 : 1.25) * this.tune.pv;
  }

  volleyed(ship: ShipState): boolean {
    const t = this.s.turn;
    return (t.volleys[ship.code] ?? 0) >= volleysAllowed(this.s, this.data, ship.code) || t.dived.includes(ship.code);
  }

  pendingVolleys(): number {
    return this.alive(this.side).filter(
      (x) => !this.volleyed(x) && x.tracks.guns > 0 && !x.submerged && !x.parley,
    ).length;
  }

  reactReserve(): number {
    const jack = this.jackReserve();
    if (this.tune.reserve <= jack) return jack;
    for (const p of this.players(this.side)) {
      for (const code of [...p.hand, ...p.plans]) {
        const c = this.card(code);
        if (c.type === 'РЕАКЦИЯ' && c.cost) return this.tune.reserve;
      }
    }
    return jack;
  }

  private jackReserve(): number {
    if (!this.tune.jackAt || this.off.has('jack')) return 0;
    const x = this.alive(this.side).find((y) => y.legend && y.tracks.hull <= this.tune.jackAt && this.card(`${y.code}-Л`).fx.r === 'escape');
    return x ? this.card(`${x.code}-Л`).cost : 0;
  }

  reserve(): number {
    return this.pendingVolleys() + this.reactReserve();
  }

  enemies(): ShipState[] {
    return this.alive(this.enemy).filter((x) => !x.submerged && !(x.burning && untargetable(this.s, x)));
  }

  allyOf(ship: ShipState): ShipState | null {
    return this.alive(this.side).find((x) => x.code !== ship.code) ?? null;
  }

  playsLeft(ship: ShipState): number {
    const t = this.s.turn;
    let limit = t.limit[ship.code] ?? 0;
    // Runs of December 2026, C: extra card plays do not stack above the starting Crew + 1.
    if (this.s.redesign?.crewMove) limit = Math.min(limit, shipData(this.data, ship.code).crew + 1);
    // Window «Механики»: «Одна команда на двоих» — the team's plays left.
    const shared = sharedShipLeft(this.s, ship);
    if (shared !== null) return shared;
    return limit - (t.played[ship.code] ?? 0);
  }

  captainCanPlay(cap: ShipState): boolean {
    return captainCan(this.s, this.s.turn.captainPlayed, cap.code);
  }

  // ---------- Orders and Repairs

  opTarget(s: ShipState, scope: string, track: Track, n: number): [Target, number] {
    // B3: cards do not hurt a ship adrift, only a Volley sinks it.
    let es = this.enemies().filter((e) => !e.adrift && (scope === 'all' || inReach(this.s, s, e)));
    if (scope === 'opposite') es = es.filter((e) => e.pos === s.pos && (!isRange(this.s) || rangeOf(this.s) === 2) && (!isHook(this.s) || boardable(this.s, s, e)));
    const best = maxBy(es, (e) => this.dmgValue(e, track, n, s));
    return best ? [best, this.dmgValue(best, track, n, s)] : [null, 0];
  }

  /** Value of playing an Order or a Repair now, without its cost (sim.py AI.card_score). */
  cardScore(s: ShipState, card: CardInstance, phase: 'setup' | 'main'): [number, Target] {
    const ops = simOps(card.fx.ops ?? []);
    if (card.type === 'РЕМОНТ' && s.blockaded) return [-9, null];
    if (card.soul && s.souls < card.soul) return [-9, null];
    if (phase === 'setup' && !ops.every((o) => SETUP_OPS.has(o[0]))) return [-9, null];
    let total = 0;
    let tgt: Target = null;
    const ally = this.allyOf(s);
    const pending = this.pendingVolleys();
    const powder = this.powder(this.side);
    const maxFires = this.data.rules.maxFires;
    for (const op of ops) {
      const k = op[0];
      const a = Number(op[1]);
      switch (k) {
        case 'draw':
          total += a * (s.hand.length < 7 ? 1.0 : 0.4) * this.tune.draw;
          break;
        case 'draw_to_plan':
        case 'ally_draw':
          total += a * 0.9;
          break;
        case 'to_plan':
          total += 0.2;
          break;
        case 'powder':
          total += Math.min(a, this.data.econ.cap - powder) * 0.9;
          break;
        case 'rob':
          total += Math.min(a, this.powder(this.enemy)) * 1.8;
          break;
        case 'parley':
          total += Math.max(0, ...this.enemies().map((e) => e.tracks.guns)) * this.tune.parley;
          break;
        case 'steal_random':
          total += this.players(this.enemy).some((p) => p.hand.length > 0) ? 1.8 : 0;
          break;
        case 'kill_reaction':
          total += 1.3;
          break;
        case 'team_volley_bonus':
          total += pending * a;
          break;
        case 'no_react_team':
          total += 0.8 * pending + (phase === 'setup' ? 0.5 : 0);
          break;
        case 'no_diag_turn':
          total += 0.4 * pending;
          break;
        case 'mark':
          total += Number(op[2]) * pending * 0.9;
          break;
        case 'extra_plays':
          total += Math.min(a, Math.max(0, s.hand.length - 2)) * 0.7;
          break;
        case 'ally_extra_plays':
          total += ally ? Math.min(a, ally.hand.length - 1) * 0.7 : 0;
          break;
        case 'lose_crew':
          total -= s.tracks.crew > 1 ? 0.9 : 1.5;
          break;
        case 'pass':
          total += 0.2;
          break;
        case 'dice':
          total += 0.7;
          break;
        case 'discard_enemy_each':
          total += this.players(this.enemy).filter((p) => p.hand.length > 0).length * 0.9;
          break;
        case 'soul':
          total += Math.min(a, this.maxSouls(this.side) - s.souls) * 0.9;
          break;
        case 'repair_self':
          total += this.repairValue(s, a);
          break;
        case 'repair_track':
          total += Math.min(Number(op[2]), this.missing(s, op[1] as Track)) * this.trackW[op[1] as Track] * this.tune.repair;
          break;
        case 'repair_track_any': {
          const track = op[1] as Track;
          const cands = ally ? [s, ally] : [s];
          total += Math.max(...cands.map((x) => Math.min(Number(op[2]), this.missing(x, track)) * this.trackW[track] * this.tune.repair));
          break;
        }
        case 'repair_ally':
          total += ally ? this.repairValue(ally, a) : 0;
          break;
        case 'repair_crew_both':
          total += Math.min(1, this.missing(s, 'crew')) + (ally ? Math.min(1, this.missing(ally, 'crew')) : 0);
          break;
        case 'souls_repair': {
          const k2 = Math.min(s.souls, Math.floor((this.missing(s) + 1) / 2));
          total += k2 * 2 - k2 * 0.9;
          break;
        }
        case 'dmg': {
          const [, scope, track, printed] = op as [string, string, Track, number];
          // «Правила 2.0» «Армада» по раундам: as the engine (cards.ts).
          const armada = this.s.redesign?.armadaRound && card.code === 'И-Л' && track === 'hull';
          const n = armada ? Math.min(this.s.round, this.s.redesign!.armadaRound!) : printed;
          if (scope === 'all') total += this.enemies().reduce((sum, e) => sum + this.dmgValue(e, track, n, s), 0);
          else if (scope === 'same') {
            if (tgt) total += this.dmgValue(tgt, track, n, s);
          } else {
            const [t, v] = this.opTarget(s, scope, track, n);
            if (!t) return [-9, null];
            tgt = t;
            total += v;
          }
          break;
        }
        case 'fire': {
          const es = this.enemies().filter((e) => e.fires < maxFires);
          const t = maxBy(es, (e) => e.tracks.hull);
          if (!t) return [-9, null];
          tgt = t;
          total += Math.min(Number(op[2]), maxFires - t.fires) * this.tune.fire;
          break;
        }
        case 'voodoo': {
          const t = maxBy(this.enemies(), (e) => e.tracks.crew);
          if (!t) return [-9, null];
          tgt = t;
          total += 2.0;
          break;
        }
        case 'no_react':
          total += 0.6;
          break;
        case 'no_repair': {
          const t = maxBy(this.enemies(), (e) => this.missing(e));
          if (!t) return [-9, null];
          tgt = t;
          total += 0.6 + 0.2 * Math.min(4, this.missing(t));
          break;
        }
        case 'extra_volley_free': {
          const es = this.enemies();
          if (es.length === 0 || s.tracks.guns === 0 || s.submerged) return [-9, null];
          const bonus = op.length > 1 ? a : 0;
          total +=
            Math.max(...es.map((e) => this.dmgValue(e, 'hull', s.tracks.guns + bonus - (e.pos !== s.pos ? 1 : 0), s))) + 1.0;
          break;
        }
        case 'bottle': {
          const es = this.enemies().filter((e) => e.tracks.hull <= a);
          if (es.length === 0 || this.off.has('bottle')) return [-9, null];
          tgt = es[0];
          total += 12;
          break;
        }
      }
    }
    if (this.captainsPlay) total += captainTaste(s.code, card, powder);
    return [total, tgt];
  }

  repairValue(s: ShipState | null, n: number): number {
    if (!s) return 0;
    let v = 0;
    let left = n;
    for (const tr of ['guns', 'hull', 'crew', 'sails'] as Track[]) {
      const k = Math.min(left, this.missing(s, tr));
      v += k * this.trackW[tr] * this.tune.repair;
      left -= k;
    }
    return v;
  }

  /**
   * The choices the engine asks for when a card is played, made as sim.py makes them while playing the card
   * (AI.play_card): the enemy ship or player, the ship to repair.
   */
  cardParams(s: ShipState, card: CardInstance): { target?: string; ship?: string } {
    const ops = card.fx.ops ?? [];
    const out: { target?: string; ship?: string } = {};
    const es = this.enemies();
    const maxFires = this.data.rules.maxFires;
    for (const op of ops) {
      if (out.target) break;
      const k = op[0];
      let t: Target | undefined = null;
      if (k === 'dmg' && op[1] === 'any') t = this.opTarget(s, 'any', op[2] as Track, Number(op[3]))[0];
      else if (k === 'fire') t = maxBy(es.filter((e) => e.fires < maxFires), (e) => e.tracks.hull);
      else if (k === 'voodoo') t = maxBy(es, (e) => e.tracks.crew);
      else if (k === 'parley') t = maxBy(es, (e) => e.tracks.guns);
      else if (k === 'no_repair') t = maxBy(es, (e) => this.missing(e));
      else if (k === 'mark') t = minBy(es, (e) => e.tracks.hull);
      else if (k === 'bottle') t = minBy(es.filter((e) => e.tracks.hull <= Number(op[1])), (e) => e.tracks.hull);
      else if (k === 'extra_volley_free') {
        const bonus = op.length > 1 ? Number(op[1]) : 0;
        t = this.chooseVolley(this.shooterOf(card, s), false, bonus).target;
      } else if (k === 'steal_random' || k === 'dice') {
        const pl = this.players(this.enemy).filter((p) => p.hand.length > 0);
        t = pl.length ? pl[this.rng.int(pl.length)] : null;
      } else if (k === 'kill_reaction') {
        const pl = this.players(this.enemy);
        t = pl.find((p) => p.hand.some((c) => this.card(c).type === 'РЕАКЦИЯ')) ?? pl[0];
      }
      if (t) out.target = t.code;
      if (k === 'repair_track_any') {
        const ally = this.allyOf(s);
        const track = op[1] as Track;
        out.ship = maxBy(ally ? [s, ally] : [s], (x) => this.missing(x, track))!.code;
      }
    }
    return out;
  }

  /** The ship that fires by «Зомби у пушек» or «Всплытие»: the ship the card names, while it is afloat (Q43). */
  shooterOf(card: CardInstance, s: ShipState): ShipState {
    const named = this.s.ships[card.deck];
    return named && named.side === s.side && !named.sunk ? named : s;
  }

  // ---------- Volley

  chargeOptions(s: ShipState): { card: string | null; plan: boolean; holder: ShipState | null }[] {
    const opts: { card: string | null; plan: boolean; holder: ShipState | null }[] = [{ card: null, plan: false, holder: null }];
    for (const c of s.hand) if (this.card(c).type === 'ЗАРЯД') opts.push({ card: c, plan: false, holder: s });
    for (const c of s.plans) if (this.card(c).type === 'ЗАРЯД') opts.push({ card: c, plan: true, holder: s });
    for (const cap of this.captains(this.side)) {
      if (!this.captainCanPlay(cap)) continue;
      for (const c of cap.hand) if (this.card(c).type === 'ЗАРЯД') opts.push({ card: c, plan: false, holder: cap });
    }
    // Redesign «Карта союзнику»: the ally's Charge, against the ally's Crew limit.
    // «Правила 2.0» «Флаг эскадры»: only while the flag is raised.
    const flagOk = !this.s.redesign?.flag || !!this.s.teams[this.side].flag;
    const ally = this.s.redesign?.allyCards && flagOk ? this.alive(this.side).find((x) => x.code !== s.code) : undefined;
    if (ally && this.playsLeft(ally) > 0) {
      for (const c of ally.hand) if (this.card(c).type === 'ЗАРЯД') opts.push({ card: c, plan: false, holder: ally });
    }
    return opts;
  }

  /** «С хода»: what a ship that moved this turn loses of its Volley on the sea map. */
  private seaMoveFire(s: ShipState): number {
    return (this.s.turn.seaMoved ?? []).includes(s.code) ? (seaRulesOf(this.s)?.moveFire ?? 0) : 0;
  }

  /** The best target and Charge for a Volley (sim.py AI.choose_volley). */
  chooseVolley(
    s: ShipState,
    allowCharge = true,
    extra = 0,
    /** Only at this enemy ship (the bot as an ally: allyBot.ts). */
    only: string | null = null,
  ): { v?: number; target: Target; card: string | null; plan: boolean; holder: ShipState | null; paid: number } {
    const sea = this.sea();
    let es = this.enemies().filter((e) => inReach(this.s, s, e) && hookLock(this.s, s, e));
    if (sea === 'fog') es = es.filter((e) => e.pos === s.pos && (!isHook(this.s) || !!partner(this.s, e)));
    if (this.s.leg) es = es.filter((e) => !legTargetRefusal(this.s, s, e));
    if (only) es = es.filter((e) => e.code === only);
    const none = { target: null, card: null, plan: false, holder: null, paid: 0 };
    if (es.length === 0) return none;
    let best = { v: -99, ...none } as { v: number; target: Target; card: string | null; plan: boolean; holder: ShipState | null; paid: number };
    const res = this.reactReserve();
    const freePowder = this.powder(this.side) - 1 - Math.max(0, this.pendingVolleys() - 1) - res;
    const opts = allowCharge ? this.chargeOptions(s) : [{ card: null, plan: false, holder: null }];
    const turn = this.s.turn;
    const storm = turn.reduceAll.reduce((sum, t) => sum + t.n, 0);
    // Runs of December 2026: «Наводка» 2 (C) and the stances (D) as the engine counts them (volley.ts aim).
    const mine = this.s.r2?.stance?.[this.side];
    const theirs = this.s.r2?.stance?.[this.enemy];
    const spot2 = this.s.redesign?.spot2 && !turn.spotUsed && turn.spotter !== s.code ? turn.spot : null;
    for (const { card, plan, holder } of opts) {
      const c = card ? this.card(card) : null;
      const fx: Fx = c ? planFx(c.fx, plan) : {};
      const cost = c ? c.cost : 0;
      // «Характеры капитанов»: Blackbeard in a rage burns with the Powder others keep for a Reaction.
      const spend = this.captainsPlay && captainBurns(s.code, fx, s.tracks.hull, shipData(this.data, s.code).hull) ? freePowder + res : freePowder;
      if (c && cost > spend) continue;
      if (c && holder === s && this.playsLeft(s) <= 0 && !plan) continue;
      // A Charge from a Plan uses the Crew limit too (RULES.md 7.4, 21.1): the engine refuses it.
      if (c && plan && this.playsLeft(s) <= 0) continue;
      let paid = 0;
      if (fx.paid) paid = Math.max(0, Math.min(this.data.rules.paidChargeMax, spend - cost));
      if (fx.both) {
        if (only) continue;
        let v = this.enemies().reduce((sum, e) => sum + this.dmgValue(e, 'hull', s.tracks.guns, s), 0);
        v -= cost * this.pv() + 0.8;
        if (v > best.v) best = { v, target: this.enemies()[0], card, plan, holder, paid: 0 };
        continue;
      }
      for (const e of es) {
        const track = fx.track ?? 'hull';
        // Runs 3, item A: the variants of the team Legend, as the engine counts them (legend3.ts l3VolleyMod).
        const l3 = l3VolleyMod(this.s, s, e);
        if (l3.forbidden) continue;
        const noDiag = fx.no_diag || turn.noDiag || sea === 'maelstrom' || theirs === 'manoeuvre' || spot2 === e.code || l3.noDiag;
        let d = s.tracks.guns + (fx.dmg ?? 0) + paid + extra + turn.volleyBonus + (turn.marks[e.code] ?? 0) + l3.n;
        if (spot2 === e.code) d += 1;
        if (theirs === 'attack') d += 1;
        if (e.pos !== s.pos && !noDiag) d -= 1;
        if (isSea(this.s)) d += seaRake(this.s, s, e) - seaChase(this.s, s, e);
        if (e.pos === s.pos && sea === 'clear') d += this.data.rules.seaClear;
        if (sea === 'storm') d -= this.data.rules.seaStorm;
        if (fx.if_fire && e.fires) d += fx.if_fire;
        // «Калёные ядра» of the proba «Баланс»: the Fires turn into damage now and stop burning.
        if (fx.burst) d += fx.burst * e.fires;
        if (fx.if_damaged && turn.damaged.includes(e.code)) d += fx.if_damaged;
        if (s.surfaced) d += surfaceBonus(this.s, this.data.rules.surfaceBonus);
        // The window «Живучесть»: its addends as the engine counts them (survival.ts survTerms).
        if (this.s.redesign?.survival) d += survTerms(this.s, s, e).reduce((sum, t) => sum + t.n, 0);
        const tr = this.s.redesign?.team;
        if (tr?.signal || tr?.squadron || tr?.freeSecond) {
          // Window «Механики»: «Сигнал цели» — every later Volley at the signalled target; the others have no +1.
          if (tr.signal && turn.tm?.signal === e.code) d += this.data.rules.jointBonus;
        } else if (turn.firstTarget === e.code && turn.firstShooter !== s.code && !turn.jointUsed && mine !== 'defence' && jointAllowed(this.s)) {
          d += this.data.rules.jointBonus + (mine === 'attack' ? 1 : 0);
        }
        d += storm;
        // On the sea map a shot «на дистанции», «с хода» may do nothing at all: no Powder and no Crew for it.
        if (isSea(this.s) && !fx.fire && !e.adrift && d - this.seaMoveFire(s) <= 0) continue;
        // B3 «Пробоина»: any Volley sinks a ship adrift.
        let v = e.adrift ? 10 : this.dmgValue(e, track, d, s);
        if (fx.fire && e.fires < this.data.rules.maxFires) v += this.tune.fire;
        // The second damage is worth playing the card for, not changing the target for: the same for every target.
        if (fx.also && d > 0 && e.tracks[fx.also[0]] > TRACK_MIN[fx.also[0]]) v += 0.7;
        if (fx.burst && d < e.tracks.hull) v -= 1.1 * e.fires;
        if (fx.no_react) v += 0.6;
        if (c) v -= (cost + paid) * this.pv() + (!plan ? 0.5 : 0.9);
        if (c && this.captainsPlay) v += captainCharge(s.code, fx, cost);
        // Let the second ship finish off the same target.
        if (turn.firstTarget === null && this.alive(this.side).length === 2) v += 0.3 * (1.0 / (e.tracks.hull + 1)) * 10;
        if (v > best.v) best = { v, target: e, card, plan, holder, paid };
      }
    }
    return best;
  }
}

/**
 * One turn of the bot for `side` (sim.py AI.run): Souls → Fires → Regroup → Legends → Orders before the Volleys →
 * Triton's Sword → Volleys (or the dive) → Heart of Davy Jones → Legends → Orders → selling → Plans → end of turn.
 */
export function* botTurn(state: GameState, data: GameData, rng: Rng, off: BotOff = NO_OFF): Generator<Action, void, BotFeedback> {
  const side = state.active;
  if (state.redesign?.botOff) off = Object.assign(new Set([...off, ...state.redesign.botOff]), { tune: off.tune });
  const bot = new TurnBot(state, data, side, rng, off);
  let actions = 0;
  /** Actions the engine accepted. */
  let done = 0;
  /** Sends an action; true if the engine accepted it. */
  function* act(action: Action): Generator<Action, boolean, BotFeedback> {
    if (++actions > MAX_TURN_ACTIONS) throw new Error(`Bot made more than ${MAX_TURN_ACTIONS} actions in one turn`);
    const r = yield action;
    bot.s = r.state;
    if (!r.error) done++;
    return !r.error;
  }

  // Runs of December 2026, the draw step: «Перебросить матросов» (C), the stance (D).
  yield* crewMove();
  yield* stance();

  // Souls (sim.py AI.souls).
  const dutch = bot.alive(side).find((x) => hasAbility(data, x, ABILITY.eternalService));
  if (dutch) {
    const keep = dutch.legend && dutch.tracks.hull > 4 ? 3 : 0;
    for (;;) {
      const d = bot.ship(dutch.code);
      const crewOnly = soulsCrewOnly(bot.s);
      if (d.sunk || !(d.souls > keep && ((!crewOnly && bot.missing(d, 'hull') >= 1) || bot.missing(d, 'crew') >= 1))) break;
      const crew = crewOnly || d.tracks.crew === 1 || (bot.missing(d, 'crew') > 0 && bot.missing(d, 'hull') <= 1);
      if (!(yield* act({ type: 'souls', ship: d.code, track: crew ? 'crew' : 'hull' }))) break;
    }
  }

  // Fires (sim.py AI.extinguish).
  for (const code of bot.alive(side).map((x) => x.code)) {
    for (;;) {
      const x = bot.ship(code);
      if (x.sunk || !x.fires || x.hand.length <= 2) break;
      const c = minBy(x.hand, (card) => bot.keepValue(x, card))!;
      if (bot.keepValue(x, c) > 2.5) break;
      if (!(yield* act({ type: 'extinguish', seat: code, card: c }))) break;
    }
  }
  if (bot.winner) return;

  yield* sellFirst();
  yield* phases();
  for (let i = 0; i < bot.tune.again && !bot.winner; i++) {
    const before = done;
    yield* sellOne(false);
    yield* phases();
    if (done === before) break;
  }
  if (!bot.winner) {
    yield* sellOne(false);
    yield* act({ type: 'endTurn', side, plans: makePlans() });
  }

  /** The turn from its top: the change of places, the Legends, the cards before the Volleys, the Volleys, the other cards. */
  function* phases(): Generator<Action, void, BotFeedback> {
    yield* fieldMove(false);
    yield* regroup();
    yield* legends();
    yield* teamUlt();
    yield* legend2('before');
    if (bot.s.mk) yield* mehBefore(bot, act);
    yield* playPhase('setup');
    yield* sword();
    yield* signal();
    yield* spot();
    const ships = [...bot.alive(side)].sort((a, b) => b.tracks.guns - a.tracks.guns).map((x) => x.code);
    for (const code of ships) {
      if (bot.winner) return;
      if (bot.ship(code).sunk) continue;
      if (yield* maybeDive(code)) continue;
      if (yield* maybeAid(code)) continue;
      if (bot.s.redesign?.mend) {
        const mend = wantMend(bot, code);
        if (mend && (yield* act(mend))) continue;
      }
      if (yield* maybeHold(code)) continue;
      yield* doVolley(code, false);
      yield* fieldMove(true);
      yield* midRegroup();
      yield* midSword();
    }
    // The window «Живучесть», «Две команды у пушек»: a lone ship fires once more.
    if (bot.s.redesign?.survival?.twoCrews) {
      for (const code of ships) {
        const x = bot.ship(code);
        for (let k = 0; k < 3 && !bot.winner && !x.sunk && !bot.volleyed(bot.ship(code)); k++) {
          const before = bot.s.turn.volleys[code] ?? 0;
          yield* doVolley(code, false);
          if ((bot.s.turn.volleys[code] ?? 0) === before) break;
        }
      }
    }
    // Runs 3, item A, «Свистать всех наверх»: a ship given the ally's Volley fires once more.
    if (bot.s.redesign?.legend3) {
      for (const code of ships) {
        const x = bot.ship(code);
        if (!bot.winner && !x.sunk && (bot.s.turn.volleys[code] ?? 0) < shipData(data, code).volleysPerTurn) yield* doVolley(code, false);
      }
    }
    if (!bot.winner) yield* heart();
    if (!bot.winner) {
      yield* legends();
      yield* legend2('end');
      yield* playPhase('main');
      if (bot.s.mk && !bot.winner) yield* mehEnd(bot, act);
    }
  }

  // ---------- parts of the turn

  /** «Правила 2.0» «Флаг эскадры»: the signal when the extra joint damage may sink the weakest enemy, else keep the flag. */
  function* signal(): Generator<Action, void, BotFeedback> {
    const rule = bot.s.redesign?.flag;
    if (!rule || !bot.s.teams[side].flag) return;
    const al = bot.alive(side).filter((x) => x.tracks.guns > 0 && !x.submerged && !x.parley && !bot.volleyed(x));
    const es = bot.enemies();
    if (al.length < 2 || es.length === 0 || bot.powder(side) < 2) return;
    const t = minBy(es, (e) => e.tracks.hull)!;
    const est = al.reduce((sum, x) => sum + x.tracks.guns - (x.pos !== t.pos ? 1 : 0), 0) + data.rules.jointBonus;
    const safe = bot.alive(side).every((x) => x.tracks.hull > 7);
    // Timing test of scripts/sim-rules2.ts: «flag:always» — the signal at once, the flag never kept for the enemy turn.
    if ((t.tracks.hull > est && t.tracks.hull <= est + rule.jointExtra + 1) || safe || off.has('flag:always')) yield* act({ type: 'signal', side });
  }

  /**
   * Runs of December 2026, C «Перебросить матросов»: a sailor goes from a ship with spare card plays to the ally that has
   * more good cards than plays.
   */
  function* crewMove(): Generator<Action, void, BotFeedback> {
    if (!bot.s.redesign?.crewMove) return;
    const al = bot.alive(side);
    if (al.length !== 2) return;
    const powder = bot.powder(side);
    const demand = (x: ShipState) => {
      let n = 0;
      let charges = 0;
      for (const code of [...x.hand, ...x.plans]) {
        const c = bot.card(code);
        if (c.type === 'ЗАРЯД') charges++;
        else if ((c.type === 'ПРИКАЗ' || c.type === 'РЕМОНТ') && c.cost <= powder && bot.cardScore(x, c, 'main')[0] - c.cost * bot.pv() >= 0.6) n++;
      }
      return n + Math.min(1, charges);
    };
    for (const [a, b] of [[al[0], al[1]], [al[1], al[0]]]) {
      const spare = bot.playsLeft(a) - demand(a);
      const need = demand(b) - bot.playsLeft(b);
      if (spare >= 1 && need >= 1 && a.tracks.crew >= 2 && b.tracks.crew <= startValue(data, b.code, 'crew')) {
        yield* act({ type: 'crewMove', from: a.code, to: b.code });
        return;
      }
    }
  }

  /** D «Стойки»: placeholder, see stanceChoice. */
  function* stance(): Generator<Action, void, BotFeedback> {
    if (!bot.s.redesign?.stances) return;
    const choice = stanceChoice(bot, side, off);
    if (choice) yield* act({ type: 'stance', side, stance: choice });
  }

  /**
   * Runs of December 2026, C «Держать залп»: a ship that has no kill and only a diagonal shot keeps its Volley for the
   * enemy turn when a ship of the team is in danger.
   */
  function* maybeHold(code: string): Generator<Action, boolean, BotFeedback> {
    if (!bot.s.redesign?.holdFire) return false;
    const s = bot.ship(code);
    if (s.sunk || s.submerged || s.parley || s.adrift || s.tracks.guns <= 0 || s.tracks.sails < 2 || bot.volleyed(s)) return false;
    if (bot.powder(side) < 1) return false;
    const es = bot.enemies();
    if (es.length === 0 || es.some((e) => e.pos === s.pos)) return false;
    const t = bot.s.turn;
    const kill = es.some((e) => {
      const joint = t.firstTarget === e.code && !t.jointUsed ? data.rules.jointBonus : 0;
      return s.tracks.guns - 1 + joint >= e.tracks.hull;
    });
    if (kill) return false;
    const threat = Math.max(0, ...bot.alive(bot.enemy).map((e) => e.tracks.guns)) + 2;
    if (!bot.alive(side).some((x) => x.tracks.hull <= threat)) return false;
    return yield* act({ type: 'hold', ship: code });
  }

  /** Runs of December 2026, C «Меч режет пары»: after the first Volley the next shooter gets the first target opposite. */
  function* midSword(): Generator<Action, void, BotFeedback> {
    if (!bot.s.redesign?.swordPairs || off.has('sword') || bot.winner) return;
    const t = bot.s.turn;
    const m = bot.alive(side).find((x) => hasAbility(data, x, ABILITY.sword));
    if (!m || t.swordUsed || t.firstTarget === null || t.noDiag || bot.sea() === 'maelstrom') return;
    const target = bot.ship(t.firstTarget);
    if (target.sunk || target.submerged) return;
    const next = bot.alive(side).find((x) => !bot.volleyed(x) && x.tracks.guns > 0 && !x.submerged && !x.parley);
    if (!next || next.pos === target.pos) return;
    if (bot.alive(bot.enemy).some((x) => x.blockaded)) return;
    const cost = shipData(data, next.code).volleyCost;
    if (bot.powder(side) < data.rules.swordCost + cost + bot.reactReserve()) return;
    // Only when the +1 of the place opposite may sink the target (as the Sword of sim.py: «killSoon»).
    const joint = !t.jointUsed && t.firstShooter !== next.code ? data.rules.jointBonus : 0;
    const opposite = next.tracks.guns + joint;
    if (opposite < target.tracks.hull || opposite - 1 >= target.tracks.hull) return;
    yield* act({ type: 'sword', ship: m.code });
  }

  /**
   * Runs of December 2026, C «Наводка» 2: the ship opposite a target marks it when one ally Volley with +1 and no diagonal
   * penalty is worth more than the joint volley of both (it saves a Volley's Powder).
   */
  function* spot2(): Generator<Action, void, BotFeedback> {
    if (bot.s.turn.spot) return;
    const al = bot.alive(side).filter((x) => !x.submerged && !x.adrift && !bot.volleyed(x) && x.tracks.guns > 0 && !x.parley);
    if (al.length < 2) return;
    const powder = bot.powder(side);
    let best: { gain: number; w: ShipState; t: ShipState } | null = null;
    for (const w of al) {
      const a = al.find((x) => x.code !== w.code)!;
      const t = bot.enemies().find((e) => e.pos === w.pos);
      if (!t) continue;
      const costA = shipData(data, a.code).volleyCost;
      const costW = shipData(data, w.code).volleyCost;
      if (powder < costA) continue;
      const aDiag = a.tracks.guns - (a.pos !== t.pos ? 1 : 0);
      const vSpot = bot.dmgValue(t, 'hull', a.tracks.guns + 1, a) - costA * bot.pv();
      const vJoint =
        powder >= costA + costW
          ? bot.dmgValue(t, 'hull', w.tracks.guns + aDiag + data.rules.jointBonus, a) - (costA + costW) * bot.pv()
          : bot.dmgValue(t, 'hull', Math.max(w.tracks.guns, aDiag), a) - costA * bot.pv();
      const gain = vSpot - vJoint;
      if (gain > 0.2 && (!best || gain > best.gain)) best = { gain, w, t };
    }
    if (best) yield* act({ type: 'spot', ship: best.w.code, target: best.t.code });
  }

  /** «Правила 2.0» «Наводка»: a weak ship (no Guns, no Powder for two Volleys, or 1 damage) marks the ally's target. */
  function* spot(): Generator<Action, void, BotFeedback> {
    if (bot.s.redesign?.spot2) return yield* spot2();
    if (!bot.s.redesign?.spot || bot.s.turn.spot) return;
    const al = bot.alive(side).filter((x) => !x.submerged && !bot.volleyed(x));
    if (al.length < 2) return;
    const [w, a] = [...al].sort((x, y) => x.tracks.guns - y.tracks.guns);
    if (a.tracks.guns === 0 || a.parley) return;
    const cost = shipData(data, a.code).volleyCost;
    if (bot.powder(side) < cost) return;
    const t = bot.chooseVolley(a, false).target;
    if (!t) return;
    const own = w.tracks.guns - (w.pos !== t.pos ? 1 : 0);
    const poor = bot.powder(side) < 2 * cost + bot.reactReserve();
    if (w.tracks.guns === 0 || w.parley || own <= 1 || poor) yield* act({ type: 'spot', ship: w.code, target: t.code });
  }

  /**
   * «Правила 2.0» «Слава эскадры»: the team Legend. At max Glory always; earlier only at a good moment — «Чёрный флаг»
   * when the Volleys may sink the weakest enemy, «Сомкнуть строй» when a ship of ours is in danger.
   */
  function* teamUlt(): Generator<Action, void, BotFeedback> {
    const rule = bot.s.redesign?.glory;
    const ult = rule?.ult[side];
    const glory = bot.s.teams[side].glory ?? 0;
    if (!rule || !ult || glory < rule.need) return;
    const al = bot.alive(side);
    if (al.some((x) => bot.playsLeft(x) <= 0)) return;
    const strong = glory >= rule.max;
    let good = false;
    if (ult === 'blackFlag') {
      const shooters = al.filter((x) => x.tracks.guns > 0 && !x.submerged && !x.parley);
      const es = bot.enemies();
      if (shooters.length === 0 || es.length === 0 || bot.powder(side) < shooters.length) return;
      const t = minBy(es, (e) => e.tracks.hull)!;
      good = t.tracks.hull <= shooters.reduce((sum, x) => sum + x.tracks.guns + 1, 0);
    } else {
      const danger = Math.max(0, ...bot.alive(bot.enemy).map((e) => e.tracks.guns)) + 2;
      good = al.some((x) => x.tracks.hull <= danger);
    }
    // Timing tests of scripts/sim-rules2.ts: «ult:asap» — at once when allowed, «ult:max» — only at max Glory.
    if (strong || off.has('ult:asap') || (good && !off.has('ult:max'))) yield* act({ type: 'teamUlt', side });
  }

  /**
   * Runs of December 2026, A: the trick «перестроиться между Залпами» (only with «trick:regroup»): after the first Volley
   * the team swaps places so the ship still to fire stands opposite the first target (+1 to the joint volley).
   */
  function* midRegroup(): Generator<Action, void, BotFeedback> {
    if (bot.s.redesign?.field) return;
    if (!off.has('trick:regroup') || bot.winner) return;
    const t = bot.s.turn;
    const al = bot.alive(side);
    if (al.length !== 2 || t.regrouped || t.firstTarget === null) return;
    const target = bot.ship(t.firstTarget);
    if (target.sunk || target.submerged) return;
    const next = al.find((x) => !bot.volleyed(x) && x.tracks.guns > 0 && !x.submerged && !x.parley);
    if (!next || next.pos === target.pos) return;
    const sea = bot.sea();
    if (sea === 'calm' || sea === 'reefs' || sea === 'maelstrom' || t.noDiag || al.some((x) => x.blockaded || x.tracks.sails === 0)) return;
    if (regroupRefusal(bot.ctx, side)) return;
    const price = regroupPrice(bot.ctx, side);
    const cost = shipData(data, next.code).volleyCost;
    if (price > 0 && bot.powder(side) < price + cost + bot.reactReserve()) return;
    if (bot.powder(side) < cost) return;
    // Runs 2, 3b: the enemy «Месть» answers the swap with a shot — swap only when it makes the kill and the shot sinks
    // no ship of ours (the ship now opposite «Месть» ends on its diagonal).
    const m = revengeReady();
    if (m) {
      const opp = target.pos === next.pos ? 0 : 1;
      const d = next.tracks.guns + (t.jointUsed ? 0 : data.rules.jointBonus);
      if (!(target.tracks.hull > d - opp && target.tracks.hull <= d)) return;
      const hit = al.find((x) => x.pos === m.pos);
      if (hit && hit.tracks.hull <= m.tracks.guns) return;
    }
    yield* act({ type: 'regroup', side });
  }

  /** Runs 2, 3b: the enemy «Месть» that would answer our change of places with a shot, or undefined. */
  function revengeReady(): ShipState | undefined {
    if (!bot.s.redesign?.revengeShot) return undefined;
    const m = bot.alive(bot.enemy).find((x) => hasAbility(data, x, ABILITY.sword) && !x.submerged && !x.adrift && !x.parley);
    return m && m.tracks.guns > 0 && bot.powder(bot.enemy) >= shipData(data, m.code).volleyCost ? m : undefined;
  }

  /**
   * Runs 2, «Командная Легенда»: the Pirates play it before the Volleys when the bonus sinks a target the Volleys would
   * not sink; the Company after its Volleys when the shield saves a ship from sinking in the enemy turn. Otherwise the
   * team keeps the charges and plays the full version as soon as it has it.
   */
  function* legend2(when: 'before' | 'end'): Generator<Action, void, BotFeedback> {
    // Proba «Командные Легенды» (src/engine/ai/legendyBot.ts).
    if (bot.s.leg) return yield* legendyBot(bot, act, when);
    // Runs 3, item A: the variants of the team Legend (src/engine/ai/legend3Bot.ts).
    if (bot.s.redesign?.legend3) return yield* legend3Bot(bot, act, when);
    const rule = bot.s.redesign?.legend2;
    // Runs 3, item B: the strong bots (smart.ts) plan the Legend themselves.
    if (!rule || bot.winner || off.has('team:legend')) return;
    const ch = charges(bot.s, side);
    const pirates = side === 'ПИРАТЫ';
    if (ch < rule.weak || pirates !== (when === 'before')) return;
    const players = bot.alive(side).filter((x) => bot.playsLeft(x) > 0);
    if (players.length === 0) return;
    const versions = ch >= rule.full ? [false, true] : [false];
    const fog = bot.sea() === 'fog';
    const dmg = (x: ShipState, e: ShipState) => (fog && x.pos !== e.pos ? 0 : Math.max(0, x.tracks.guns - (x.pos !== e.pos ? 1 : 0)));
    if (pirates) {
      const shooters = bot.alive(side).filter((x) => x.tracks.guns > 0 && !x.submerged && !x.parley && !x.adrift && !bot.volleyed(x));
      const can = players.filter((x) => shooters.includes(x));
      if (can.length === 0 || bot.powder(side) < 1) return;
      for (const full of versions) {
        const n = rule.boost[full ? 1 : 0];
        for (const e of bot.enemies()) {
          const base = shooters.reduce((sum, x) => sum + dmg(x, e), 0) + (shooters.length === 2 ? data.rules.jointBonus : 0);
          const x = maxBy(can.filter((y) => !fog || y.pos === e.pos), (y) => dmg(y, e));
          if (x && e.tracks.hull > base && e.tracks.hull <= base + n) {
            yield* act({ type: 'legend2', seat: x.code, full });
            return;
          }
        }
      }
      if (ch >= rule.full) yield* act({ type: 'legend2', seat: maxBy(can, (x) => x.tracks.guns)!.code, full: true });
      return;
    }
    const es = bot.alive(bot.enemy).filter((e) => e.tracks.guns > 0 && !e.parley);
    if (es.length === 0) return;
    const threat = (x: ShipState) => es.reduce((sum, e) => sum + dmg(e, x), 0) + (es.length === 2 ? data.rules.jointBonus : 0) + 1;
    for (const full of versions) {
      const n = rule.shield[full ? 1 : 0] * es.length;
      const x = minBy(players.filter((y) => y.tracks.hull <= threat(y) && y.tracks.hull > threat(y) - n), (y) => y.tracks.hull);
      if (x) {
        yield* act({ type: 'legend2', seat: x.code, full });
        return;
      }
    }
    if (ch >= rule.full) yield* act({ type: 'legend2', seat: minBy(players, (x) => x.tracks.hull - threat(x))!.code, full: true });
  }

  function regroupBlocked(): boolean {
    const al = bot.alive(side);
    const sea = bot.sea();
    return al.length !== 2 || sea === 'calm' || sea === 'reefs' || bot.s.turn.regrouped || al.some((x) => x.blockaded || x.tracks.sails === 0);
  }

  function* regroup(): Generator<Action, void, BotFeedback> {
    if (bot.s.redesign?.field) return;
    const al = bot.alive(side);
    const sea = bot.sea();
    if (bot.s.redesign?.noRegroup || bot.s.redesign?.cover) return;
    const maneuver = bot.s.r2?.stance?.[side] === 'manoeuvre' && !bot.s.turn.maneuverUsed;
    if (sideCoverOf(bot.s, side) && bot.sea() !== 'wind' && !maneuver) return;
    if (bot.s.redesign?.balans?.lateRegroup) return;
    // D «Манёвр»: the free swap puts the stronger shooter opposite the weakest enemy.
    if (maneuver) {
      const shooters = bot.alive(side).filter((x) => x.tracks.guns > 0 && !x.submerged);
      const es = bot.enemies();
      if (shooters.length === 2 && es.length > 0 && !regroupBlocked()) {
        const weakest = minBy(es, (e) => e.tracks.hull)!;
        if (maxBy(shooters, (x) => x.tracks.guns)!.pos !== weakest.pos) yield* act({ type: 'regroup', side });
      }
      return;
    }
    if (al.length !== 2 || sea === 'calm' || bot.s.turn.regrouped || al.some((x) => x.blockaded)) return;
    if (sea === 'reefs') return;
    // Runs 2, 3b: no change of places before the Volleys under the enemy «Месть»'s shot.
    if (revengeReady()) return;
    const free = bot.alive(side).some((x) => hasAbility(data, x, ABILITY.fasterThanWind)) || sea === 'wind';
    if (!free && bot.powder(side) < data.rules.regroupCost + bot.reactReserve()) return;
    const danger = (pos: Record<string, number>) => {
      let tot = 0;
      for (const x of al) {
        const worst = Math.max(0, ...bot.alive(bot.enemy).map((e) => e.tracks.guns - (e.pos !== pos[x.code] ? 1 : 0)));
        tot += worst / Math.max(1, x.tracks.hull);
      }
      return tot;
    };
    const d0 = danger({ [al[0].code]: al[0].pos, [al[1].code]: al[1].pos });
    const d1 = danger({ [al[0].code]: al[1].pos, [al[1].code]: al[0].pos });
    // Proba «Командные Легенды», «Сигнал»: the healthier ship goes to the marked place when the blow would sink the other.
    const order = side === 'ПИРАТЫ' ? bot.s.leg?.order : undefined;
    if (order && !order.power) {
      const there = al.find((x) => x.pos === order.pos);
      const other = al.find((x) => x !== there);
      if (there && other && other.tracks.hull > there.tracks.hull && there.tracks.hull <= legN(bot.s, 'orderHull') + 2) yield* act({ type: 'regroup', side });
      return;
    }
    // «Характеры капитанов»: Jack slips away from the Guns sooner than the others.
    const jack = bot.captainsPlay && al.some((x) => hasAbility(data, x, ABILITY.fasterThanWind));
    // «eager:regroup» (scripts/sim-rules2.ts): Regroup on any gain, not only a clear one.
    if (d1 < d0 - (off.has('eager:regroup') ? 0 : jack ? 0.025 : bot.tune.regroup)) yield* act({ type: 'regroup', side });
  }

  /** Window «Поле боя»: the Manoeuvre on the field (fieldBot.ts); before the Volleys the Sword may follow it. */
  function* fieldMove(mid: boolean): Generator<Action, void, BotFeedback> {
    if (!bot.s.redesign?.field || bot.winner) return;
    const spare = bot.powder(side) - bot.pendingVolleys() - bot.reactReserve();
    for (const a of fieldMoves(bot.s, data, side, bot.enemy, Math.max(0, spare), mid)) if (!(yield* act(a))) break;
  }

  function* sword(): Generator<Action, void, BotFeedback> {
    if (bot.s.redesign?.field) {
      if (off.has('sword') || bot.powder(side) < data.rules.swordCost + bot.pendingVolleys() + bot.reactReserve()) return;
      const a = fieldSword(bot.s, data, side, bot.enemy) ?? hookSwordMove(bot.s, data, side, bot.enemy);
      if (a) yield* act(a);
      return;
    }
    const m = bot.alive(side).find((x) => hasAbility(data, x, ABILITY.sword));
    if (!m || off.has('sword') || bot.s.turn.swordUsed || m.tracks.guns === 0 || bot.s.redesign?.swordPairs || bot.s.redesign?.balans?.swordRam) return;
    const es = bot.enemies();
    const volleyCost = shipData(data, m.code).volleyCost;
    if (es.length === 0 || bot.powder(side) < data.rules.swordCost + volleyCost + bot.reactReserve()) return;
    const weakest = minBy(es, (e) => e.tracks.hull)!;
    const killSoon = weakest.tracks.hull <= m.tracks.guns + 1;
    // «eager:sword» (scripts/sim-rules2.ts, the audit of rules): the Sword whenever the weakest enemy is not opposite.
    if (weakest.pos !== m.pos && (killSoon || off.has('eager:sword')) && bot.sea() !== 'maelstrom' && !bot.s.turn.noDiag) {
      yield* act({ type: 'sword', ship: m.code });
    }
  }

  function* legends(): Generator<Action, void, BotFeedback> {
    for (const code of bot.alive(side).map((x) => x.code)) {
      const s = bot.ship(code);
      if (s.sunk || !s.legend || bot.playsLeft(s) <= 0) continue;
      // «legend:<ship>» (scripts/sim-rules2.ts, the audit of rules): the bots never play this Legend.
      if (off.has(`legend:${code}`)) continue;
      // Redesign «Командная Легенда»: the ally afloat spends a card play too.
      if (bot.s.redesign?.teamLegend && !bot.alive(side).some((x) => x.code !== code && bot.playsLeft(x) > 0)) continue;
      const L = bot.card(`${code}-Л`);
      if (L.type !== 'ПРИКАЗ') continue;
      if (legendRefusal(bot.s) ?? legendTooEarly(bot.s)) continue;
      if (L.soul && s.souls < L.soul) continue;
      if (bot.powder(side) < L.cost) continue;
      const [sc] = bot.cardScore(s, L, 'main');
      if (sc - L.cost * bot.pv() - L.soul * 0.5 >= bot.tune.legend) {
        yield* act({ type: 'playLegend', seat: code, target: bot.cardParams(s, L).target });
      }
    }
  }

  function* playPhase(phase: 'setup' | 'main'): Generator<Action, void, BotFeedback> {
    for (let i = 0; i < 12; i++) {
      if (bot.winner) return;
      let best: { net: number; seat: string; card: string; s: ShipState; forAlly?: boolean } | null = null;
      const res = bot.reserve();
      const powder = bot.powder(side);
      for (const s of bot.alive(side)) {
        if (bot.playsLeft(s) <= 0) continue;
        for (const code of [...s.hand, ...s.plans]) {
          const c = bot.card(code);
          if ((c.type !== 'ПРИКАЗ' && c.type !== 'РЕМОНТ') || bot.refused.has(code)) continue;
          if (powder - c.cost < res && c.cost > 0) continue;
          const [sc] = bot.cardScore(s, c, phase);
          const net = sc - c.cost * bot.pv() - c.soul * 0.9;
          if (net >= bot.tune.net && (!best || net > best.net)) best = { net, seat: s.code, card: code, s };
        }
      }
      const al = bot.alive(side);
      // Redesign «Карта союзнику»: an Order or a Repair of one ship played on the ally's board, against its own Crew.
      // «Правила 2.0» «Флаг эскадры»: a card for the ally spends the flag, so it must be worth more.
      const flagRule = !!bot.s.redesign?.flag;
      if (bot.s.redesign?.allyCards && al.length === 2 && (!flagRule || bot.s.teams[side].flag)) {
        for (const s of al) {
          if (bot.playsLeft(s) <= 0) continue;
          const ally = al.find((x) => x.code !== s.code)!;
          for (const code of s.hand) {
            const c = bot.card(code);
            if ((c.type !== 'ПРИКАЗ' && c.type !== 'РЕМОНТ') || bot.refused.has(code)) continue;
            if (powder - c.cost < res && c.cost > 0) continue;
            const [sc] = bot.cardScore(ally, c, phase);
            const net = sc - c.cost * bot.pv() - c.soul * 0.9 - (flagRule ? 0.8 : 0);
            if (net >= bot.tune.net && (!best || net > best.net)) best = { net, seat: s.code, card: code, s: ally, forAlly: true };
          }
        }
      }
      for (const cap of bot.captains(side)) {
        if (!bot.captainCanPlay(cap) || al.length === 0) continue;
        for (const code of cap.hand) {
          const c = bot.card(code);
          if ((c.type !== 'ПРИКАЗ' && c.type !== 'РЕМОНТ') || bot.refused.has(code)) continue;
          if (powder - c.cost < res && c.cost > 0) continue;
          const [sc] = bot.cardScore(al[0], c, phase);
          const net = sc - c.cost * bot.pv();
          if (net >= bot.tune.net && (!best || net > best.net)) best = { net, seat: cap.code, card: code, s: al[0] };
        }
      }
      if (!best) {
        // «Казна Компании»: the Endeavour buys one more card play for 2 Powder.
        const ship = bot.alive(side).find((x) => hasAbility(data, x, ABILITY.treasury));
        const cost = treasuryCost(bot.s, data.rules.treasuryCost);
        if (ship && !off.has('treasury') && bot.playsLeft(ship) <= 0 && !bot.s.turn.treasuryUsed && powder >= cost + res) {
          const scores = ship.hand
            .map((code) => bot.card(code))
            .filter((c) => (c.type === 'ПРИКАЗ' || c.type === 'РЕМОНТ') && powder - cost - c.cost >= res)
            .map((c) => bot.cardScore(ship, c, phase)[0] - c.cost * bot.pv());
          if (scores.length > 0 && Math.max(...scores) >= 1.6) {
            if (yield* act({ type: 'treasury', ship: ship.code })) continue;
          }
        }
        return;
      }
      const card = bot.card(best.card);
      const ok = yield* act({ type: 'playCard', seat: best.seat, card: best.card, ...bot.cardParams(best.s, card), regroup: false, ...(best.forAlly ? { forAlly: true } : {}) });
      if (!ok) bot.refused.add(best.card);
    }
  }

  function* maybeDive(code: string): Generator<Action, boolean, BotFeedback> {
    const s = bot.ship(code);
    if (!hasAbility(data, s, ABILITY.dive) || s.submerged || off.has('dive')) return false;
    const ally = bot.allyOf(s);
    if (!ally) return false;
    // Not two own turns in a row (RULES.md 14.8, 21.10): the engine refuses, the bot fires instead.
    if (s.lastDive === bot.s.round - 1) return false;
    // Window «Механики», wave 3, П1: the dive costs Powder.
    if (bot.s.teams[s.side].powder < diveCost(bot.s)) return false;
    const threat = bot.alive(bot.enemy).reduce((sum, e) => sum + e.tracks.guns, 0) + 2;
    const hull = s.tracks.hull;
    if ((hull <= bot.tune.dive || (hull <= bot.tune.dive + 2 && threat >= hull)) && hull < ally.tracks.hull) {
      return yield* act({ type: 'dive', ship: code });
    }
    return false;
  }

  /**
   * Window «Механики», «Плотники союзнику»: instead of its Volley the ship repairs the ally — when the ally is in danger
   * (its Hull not above the enemy's threat) and the own Volley is weak (Guns 2 or less) or there is no Powder for it.
   */
  function* maybeAid(code: string): Generator<Action, boolean, BotFeedback> {
    const n = bot.s.redesign?.team?.aid;
    if (!n || off.has(`aid:${side}`) || aidRefusal(bot.ctx, code)) return false;
    const s = bot.ship(code);
    const ally = bot.allyOf(s);
    if (!ally || bot.missing(ally, 'hull') < n) return false;
    const threat = bot.alive(bot.enemy).reduce((sum, e) => sum + e.tracks.guns, 0) + 1;
    const weak = s.tracks.guns <= 2 || bot.powder(side) < shipData(data, code).volleyCost;
    if (ally.tracks.hull <= threat && ally.tracks.hull + n > threat - 2 && weak) return yield* act({ type: 'aid', ship: code });
    return false;
  }

  function* heart(): Generator<Action, void, BotFeedback> {
    const i = bot.alive(side).find((x) => hasAbility(data, x, ABILITY.heart));
    const d = i && bot.allyOf(i);
    if (!i || !d || d.submerged || bot.s.turn.heartUsed || off.has('heart')) return;
    if (bot.s.redesign?.team && heartRefusal(bot.s, d.code)) return;
    if (d.tracks.guns === 0 || (d.tracks.crew <= heartCrew(bot.s, 1) && d.souls === 0)) return;
    if (bot.powder(side) < heartCost(bot.s, shipData(data, d.code).volleyCost) + bot.reactReserve()) return;
    yield* doVolley(d.code, true);
  }

  function* doVolley(code: string, heartVolley: boolean): Generator<Action, void, BotFeedback> {
    const s = bot.ship(code);
    if (!heartVolley && !off.has('sword') && ramWorth(s) && (yield* act({ type: 'sword', ship: code }))) return;
    if (s.tracks.guns <= 0 || s.submerged || s.parley || s.sunk) return;
    const cost = heartVolley ? heartCost(bot.s, shipData(data, code).volleyCost) : shipData(data, code).volleyCost;
    if (bot.powder(side) < cost) {
      yield* sellOne(true);
      if (bot.powder(side) < cost) return;
    }
    const v = bot.chooseVolley(bot.ship(code));
    if (!v.target) return;
    const action: Action = { type: 'volley', ship: code, target: v.target.code, heart: heartVolley || undefined };
    // Window «Механики», «Залп эскадры»: the ally joins when it would hit the same target anyway (it saves a Powder) —
    // when its part is at least 2 or the Powder is short for two Volleys.
    if (bot.s.redesign?.team?.squadron && !heartVolley && !squadRefusal(bot.ctx, s, v.target.code)) {
      const part = squadDamage(bot.ctx, s, v.target.code);
      const squadCost = bot.s.redesign.team.squadCost;
      // Proba «Залп эскадры» (2 Powder, no diagonal): when the ally or the ship has a diagonal to lose.
      if (squadCost !== undefined ? bot.powder(side) >= squadCost + (v.card ? bot.card(v.card).cost : 0) + v.paid && squadWorth(s, v.target) : part >= 2 || bot.powder(side) < 2 * cost) action.squad = true;
    }
    if (v.card && heartVolley && heartNoCharge(bot.s)) v.card = null;
    // Proba «Грабёж».
    if (bot.s.redesign?.loot && !heartVolley && !action.squad) action.loot = lootKind(bot, s, v.target, v.card);
    if (v.card) Object.assign(action, { charge: v.card, chargeFrom: v.holder!.code, paid: v.paid || undefined });
    if (yield* act(action)) return;
    // The engine refused the Charge (e.g. «Залп с обоих бортов» at a diagonal target in «Туман»): fire without it.
    if (!v.card) return;
    const plain = bot.chooseVolley(bot.ship(code), false);
    if (plain.target) yield* act({ type: 'volley', ship: code, target: plain.target.code, heart: heartVolley || undefined });
  }

  /** «Столкнуть корабли» (balans.ts): better than the plain Volley of this ship. */
  function ramWorth(s: ShipState): boolean {
    const n = bot.s.redesign?.balans?.swordRam;
    if (!n || ramRefusal(bot.ctx, s)) return false;
    const value = bot.enemies().reduce((sum, e) => sum + bot.dmgValue(e, 'hull', n, s), 0);
    if (s.tracks.guns <= 0) return value > 0;
    const v = bot.chooseVolley(s);
    return !v.target || value > (v.v ?? 0);
  }

  /** «Залп эскадры»: both ships would fire at this target anyway, and one of them stands on its diagonal. */
  function squadWorth(s: ShipState, t: ShipState): boolean {
    const ally = bot.allyOf(s);
    if (!ally || (s.pos === t.pos && ally.pos === t.pos)) return false;
    const other = bot.chooseVolley(ally, false).target;
    return other?.code === t.code || s.tracks.guns + ally.tracks.guns >= t.tracks.hull;
  }

  /** The strong bot's habit: a spare card of every ship becomes Powder at the start of the turn. The base bot never does it. */
  function* sellFirst(): Generator<Action, void, BotFeedback> {
    if (!bot.tune.sellFirst || off.has('sell')) return;
    for (const code of bot.players(side).map((x) => x.code)) {
      const p = bot.ship(code);
      if (bot.s.turn.sold.includes(code) || p.hand.length === 0 || bot.powder(side) >= data.econ.cap) continue;
      const c = minBy(p.hand, (card) => bot.keepValue(p, card))!;
      if (bot.keepValue(p, c) <= bot.tune.sellFirst) yield* act({ type: 'sell', seat: code, card: c });
    }
  }
  function* sellOne(force: boolean): Generator<Action, boolean, BotFeedback> {
    // «sell» (window «Боты и баланс», clean bans of the strong bot's rollouts): this side never sells a card.
    if (off.has('sell')) return false;
    for (const code of bot.players(side).map((x) => x.code)) {
      const p = bot.ship(code);
      if (bot.s.turn.sold.includes(code) || p.hand.length === 0) continue;
      if (data.econ.cap - bot.powder(side) <= 0) continue;
      const c = minBy(p.hand, (card) => bot.keepValue(p, card))!;
      const kv = bot.keepValue(p, c);
      // «Характеры капитанов»: Beckett turns spare cards into Powder also with a fuller Hold.
      const low = bot.captainsPlay && hasAbility(data, p, ABILITY.treasury) ? 6 : bot.tune.sellPowder;
      if (force || (kv < bot.tune.sellKv && bot.powder(side) < low)) {
        yield* act({ type: 'sell', seat: code, card: c });
        if (force) return true;
      }
    }
    return false;
  }

  function makePlans(): string[] | undefined {
    const p = bot.alive(side).find((x) => hasAbility(data, x, ABILITY.madPlan));
    if (!p || off.has('plans')) return undefined;
    const hand = [...p.hand];
    const out: string[] = [];
    while (p.plans.length + out.length < data.rules.plansMax && hand.length > 0) {
      const c = maxBy(hand, (x) => bot.planValue(x))!;
      if (bot.planValue(c) < 0) break;
      hand.splice(hand.indexOf(c), 1);
      out.push(c);
    }
    return out.length > 0 ? out : undefined;
  }
}

/**
 * The bot's answer to the pending decision: Reactions (sim.py Game.react), «Джек ускользает» (always, when the
 * team can pay), «Тортуга» (sim.py reveal_sea), and the card choices sim.py does not have (see RULES.md 21).
 */
export function botAnswer(state: GameState, data: GameData, mem: BotMemory): Action {
  const p = state.pending;
  if (!p) throw new Error('Nothing to answer');
  const view = new View(state, data, mem.off);
  switch (p.kind) {
    case 'jack':
      return { type: 'jack', play: !mem.off.has('jack') };
    case 'tortuga': {
      const side = p.waiting[0];
      const n = Math.min(data.rules.seaTortuga, Math.max(0, view.powder(side) - 2));
      const pl = view.players(side);
      const draws: Record<string, number> = {};
      for (let i = 0; i < n; i++) draws[pl[i % pl.length].code] = (draws[pl[i % pl.length].code] ?? 0) + 1;
      return { type: 'tortuga', side, draws };
    }
    case 'choice':
      return { type: 'choose', seat: p.waiting[0], cards: choiceAnswer(view, p.waiting[0], mem) };
    case 'reactions': {
      const key = windowKey(state);
      if (key !== mem.window) {
        mem.window = key;
        mem.reactionsInWindow = 0;
      }
      // Runs of December 2026, C «Держать залп»: fire back at once.
      if (state.redesign?.holdFire) {
        const ctx = view.ctx;
        const seat = p.waiting.find((x) => !holdRefusal(ctx, x) && holdDamage(ctx, x) > 0);
        if (seat) return { type: 'holdShot', seat };
      }
      // Window «Механики»: «Ложный флаг» 3 — open the flag at a big Volley or one that would sink the ship.
      if (state.r2?.l3?.trap?.flag && state.volley) {
        const ctx = view.ctx;
        const seat = p.waiting.find((x) => !flagRefusal(ctx, x));
        if (seat && flagWorth(ctx, volleyDamage(ctx, state.volley))) return { type: 'openFlag', seat };
      }
      // Proba «Командные Легенды»: «Ложный флаг», «Удар из глубины».
      if (state.leg && state.volley) {
        const answer = legAnswerOf(view, p.waiting, volleyDamage(view.ctx, state.volley));
        if (answer) return answer;
      }
      const cover = state.redesign?.sideCover ? bestSideCover(view) : bestCover(view);
      if (cover) return { type: 'cover', seat: cover };
      const best = mem.reactionsInWindow < MAX_REACTIONS ? bestReaction(view) : null;
      if (best) {
        mem.reactionsInWindow++;
        return { type: 'react', seat: best.seat, card: best.card };
      }
      return { type: 'noReaction', seat: p.waiting[0] };
    }
  }
}

function choiceAnswer(view: View, seat: string, mem: BotMemory): string[] {
  const p = view.s.pending;
  if (p?.kind !== 'choice') return [];
  const holder = view.s.ships[seat];
  const byV = (code: string) => view.card(code).v;
  switch (p.what) {
    case 'compass':
      // sim.py draws the two top cards.
      return p.options.slice(0, 2);
    case 'tia':
      return [...p.options];
    case 'spy':
    case 'stowTake':
      return [maxBy(p.options, byV)!];
    case 'bell':
      return [minBy(holder.hand, byV)!];
    case 'toPlan':
      return [maxBy(holder.hand, (c) => view.planValue(c))!];
    case 'pass':
      return [minBy(holder.hand, (c) => view.keepValue(holder, c))!];
    case 'dice':
      if (seat === p.seat) return [maxBy(holder.hand, (c) => view.card(c).cost)!];
      return [holder.hand[mem.rng.int(holder.hand.length)]];
    default:
      return legChoiceAnswer(view, seat, p, mem.rng);
  }
}

/**
 * Redesign «Прикрыть союзника»: the seat that takes the declared Volley at its ally, or null. Valued as the Reaction
 * «Прикрыть бортом» (reactValue 'redirect') against the threshold of a Reaction of the same cost.
 */
function bestCover(view: View): string | null {
  const p = view.s.pending;
  const rule = view.s.redesign?.cover;
  if (!rule || p?.kind !== 'reactions') return null;
  let best: { score: number; seat: string } | null = null;
  for (const seat of p.waiting) {
    if (coverRefusal(view.ctx, seat, p.window, p.subject)) continue;
    const powder = view.powder(p.side);
    const cost = coverCost(view.ctx, p.side);
    const fake = { fx: { r: 'redirect', n: rule.reduce }, cost, soul: 0 } as unknown as CardInstance;
    const val = reactValue(view, fake, false, view.s.ships[seat], p.window, p.subject);
    const thr = 0.9 + 1.1 * cost + (powder - cost < 1 && cost ? 0.3 : 0);
    if (val - thr > 0 && (!best || val - thr > best.score)) best = { score: val - thr, seat };
  }
  return best?.seat ?? null;
}

/**
 * Runs of December 2026, C «Подставить борт»: the seat whose ship takes the declared Volley by changing places, or null.
 * Two ships: worth it when the Volley hurts the target much more than the ship that steps in; a lone ship: when −1 saves it.
 */
function bestSideCover(view: View): string | null {
  const p = view.s.pending;
  const v = view.s.volley;
  if (p?.kind !== 'reactions' || !v) return null;
  const ctx = view.ctx;
  const tgt = view.s.ships[v.target];
  const shooter = view.s.ships[v.shooter];
  const dmg = Math.max(0, volleyTerms(ctx, v).reduce((sum, t) => sum + t.n, 0));
  let best: { score: number; seat: string } | null = null;
  for (const seat of p.waiting) {
    if (sideCoverRefusal(ctx, seat)) continue;
    const sub = view.s.ships[seat];
    const lone = view.alive(sub.side).length === 1;
    const cost = sideCoverCost(ctx, sub.side, lone);
    const val = lone
      ? view.dmgValue(tgt, v.track, dmg, shooter) - view.dmgValue(tgt, v.track, Math.max(0, dmg - (view.s.redesign?.sideCover?.loneCut ?? 1)), shooter)
      : view.dmgValue(tgt, v.track, dmg, shooter) - view.dmgValue(sub, v.track, dmg, shooter);
    const thr = 1.2 + 1.1 * cost + (view.powder(p.side) - cost < 1 && cost ? 0.3 : 0);
    if (val - thr > 0 && (!best || val - thr > best.score)) best = { score: val - thr, seat };
  }
  return best?.seat ?? null;
}

/**
 * Runs of December 2026, D «Стойки»: Атака when the two Volleys may sink the weakest enemy; Оборона when a ship of ours
 * may sink in the enemy turn; Манёвр when a swap puts the stronger shooter opposite the weakest enemy; else Атака with
 * two ships that can fire and Powder for both, Оборона otherwise.
 */
export function stanceChoice(view: View, side: Side, off: BotOff = NO_OFF): 'attack' | 'defence' | 'manoeuvre' {
  const { data } = view;
  const enemy = otherSide(side);
  const al = view.alive(side).filter((x) => !x.adrift);
  const shooters = al.filter((x) => x.tracks.guns > 0 && !x.submerged && !x.parley);
  const es = view.alive(enemy).filter((x) => !x.submerged);
  const powder = view.powder(side);
  if (es.length === 0 || shooters.length === 0) return 'defence';
  const weakest = minBy(es, (e) => e.tracks.hull)!;
  const two = shooters.length === 2 && powder >= 2;
  const dmg = shooters.reduce((sum, x) => sum + x.tracks.guns - (x.pos !== weakest.pos ? 1 : 0), 0) + (two ? data.rules.jointBonus + 1 : 0);
  if (two && dmg >= weakest.tracks.hull) return 'attack';
  // Оборона only when a ship may sink and «Подставить борт» would cost Powder (the Pirates with the Pearl afloat cover
  // for free anyway, and Оборона would only take their joint volley away).
  const threat = view.alive(enemy).reduce((sum, e) => sum + e.tracks.guns, 0) + 1;
  const paidCover = !!view.s.redesign?.sideCover && al.length === 2 && sideCoverCost(view.ctx, side, false) > 0;
  // «stance:noDefence:<side>» (diagnostics of scripts/sim-rules2.ts): the side never takes Оборона.
  if (al.some((x) => x.tracks.hull <= threat) && paidCover && !off.has(`stance:noDefence:${side}`)) return 'defence';
  const strong = maxBy(shooters, (x) => x.tracks.guns)!;
  if (shooters.length === 2 && strong.pos !== weakest.pos) return 'manoeuvre';
  return two ? 'attack' : 'defence';
}

/** The best Reaction of the defending team now, or null (sim.py Game.react: value minus a threshold). */
function bestReaction(view: View): { seat: string; card: string } | null {
  const p = view.s.pending;
  if (p?.kind !== 'reactions') return null;
  const ctx = view.ctx;
  const powder = view.powder(p.side);
  let best: { score: number; seat: string; card: string } | null = null;
  for (const seat of p.waiting) {
    for (const o of legalReactions(ctx, seat)) {
      const c = view.card(o.card);
      const val = reactValue(view, c, o.fromPlan, view.s.ships[o.ship], p.window, p.subject);
      let thr = view.tune.react + view.tune.reactCost * c.cost;
      if (powder - c.cost < 1 && c.cost) thr += 0.3;
      if (val > 0 && view.captainsPlay) thr -= captainNerve(o.ship);
      const score = val - thr;
      if (score > 0 && (!best || score > best.score)) best = { score, seat, card: o.card };
    }
  }
  return best;
}

/** sim.py Game.react_value. `asShip` is the ship the Reaction is played for. */
function reactValue(
  view: View,
  card: CardInstance,
  plan: boolean,
  asShip: ShipState,
  window: 'before' | 'after',
  subject: 'volley' | 'card',
): number {
  const s = view.s;
  const fx = planFx(card.fx, plan);
  const r = fx.r;
  if (subject === 'card') {
    const c = s.card!;
    if (window !== 'before') return 0;
    const att = s.ships[c.ship];
    const tgtCode = c.target ?? c.targets[0] ?? null;
    const ops = planFx(view.card(c.card).fx, c.fromPlan).ops ?? [];
    const crew = ops.reduce((sum, op) => sum + (op[0] === 'dmg' && op[2] === 'crew' ? Number(op[3]) : 0), 0);
    if (r === 'cancel' && fx.cards && tgtCode === asShip.code && att.code === fx.vs) return (c.target ? 4 : 3) + 1;
    if (r === 'cancel_crew' && fx.cards && crew && tgtCode === asShip.code) return crew;
    if (r === 'steal') return 1.6;
    return 0;
  }
  const v = s.volley!;
  const att = s.ships[v.shooter];
  const tgt = s.ships[v.target];
  const raw = volleyTerms(view.ctx, v).reduce((sum, t) => sum + t.n, 0);
  const dmg = Math.max(0, raw);
  const vfx: Fx = v.chargeCancelled ? {} : v.fx;
  if (window === 'after') {
    if (att.sunk || r !== 'counter' || !fx.counter) return 0;
    if (fx.self_only && tgt.code !== asShip.code) return 0;
    const [tr, n0] = fx.counter;
    const n = n0 === 'guns' ? asShip.tracks.guns : n0;
    let val = n * view.trackW[tr];
    if (fx.counter2) val += Number(fx.counter2[1]) * view.trackW[fx.counter2[0]];
    if (fx.fire) val += 1.5;
    if (tr === 'hull' && n >= att.tracks.hull) val += 5;
    return val;
  }
  const room = hullRoom(s, tgt);
  const lethal =
    v.track === 'hull' ? Math.min(raw, room) >= tgt.tracks.hull : Math.min(raw - (tgt.tracks[v.track] - TRACK_MIN[v.track]), room) >= tgt.tracks.hull;
  // Runs of December 2026: saving a ship matters more when the first sinking ends the game (B1) or the final round (B2).
  const lethalBonus = lethal ? (s.redesign?.firstSink ? 20 : s.redesign?.finalRound ? 10 : 4) : 0;
  const diag = v.diagonal && !v.both && !vfx.no_diag && !v.lineNoDiag && !v.seaNoDiag;
  const n = fx.n ?? 0;
  switch (r) {
    case 'reduce':
      if (!fx.self_only || tgt.code !== asShip.code) return 0;
      return Math.min(n, dmg) + (raw - Math.min(n, dmg) < tgt.tracks.hull || v.track !== 'hull' ? lethalBonus : 0);
    case 'reduce_all':
      return Math.min(n, dmg) + 0.7 + (dmg - n < tgt.tracks.hull ? lethalBonus : 0);
    case 'cancel':
      if (fx.self_only && tgt.code !== asShip.code) return 0;
      if (fx.vs && att.code !== fx.vs) return 0;
      if (fx.diag_only && !(plan && fx.plan_any) && !diag) return 0;
      return dmg + (vfx.fire ? 1.5 : 0) + lethalBonus;
    case 'redirect': {
      if (tgt.code === asShip.code || asShip.sunk || v.track !== 'hull') return 0;
      const nd = Math.max(0, dmg - 1);
      if (nd >= asShip.tracks.hull) return 0;
      return 1 + (dmg / Math.max(1, tgt.tracks.hull) - nd / Math.max(1, asShip.tracks.hull)) * 5 + lethalBonus;
    }
    case 'cancel_charge':
      if (!v.charge) return 0;
      return (vfx.dmg ?? 0) + (vfx.fire ? 1.5 : 0) + (vfx.track ? 0.7 : 0);
    case 'cancel_crew':
      return v.track === 'crew' ? dmg : n ? Math.min(n, dmg) + (vfx.also?.[0] === 'crew' ? 0.9 : 0) + (raw - n < tgt.tracks.hull ? lethalBonus : 0) : vfx.also?.[0] === 'crew' ? 0.9 : 0;
    default:
      return 0;
  }
}
