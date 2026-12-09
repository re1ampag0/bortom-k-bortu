// Bot games of «Правила 2.0» (docs/rules-2/): the audit of every rule and the variants of the new rules.
//   npm run sim:rules2 -- --audit [--games 3000]      — every rule off one at a time, and the Bots using it eagerly
//   npm run sim:rules2 -- --timing [--games 3000]     — how long each card waits in the hand before it is played
//   npm run sim:rules2 -- --config <name> [--games 3000] [--seed 1]  — one variant of the new rules (see CONFIGS)
// Same seeds as npm run sim (labSeeds): «main» with seed 1 and 3000 games gives the 46.5 % of the main report.
// The main game, the type Variant and scripts/sim.ts do not change: the new rules are GameOptions.redesign, off by default.
import fs from 'node:fs';
import raw from '../data/game-data.json';
import { botAnswer, botTurn, newBotMemory } from '../src/engine/ai/bot';
import { loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { SET_0912 } from '../src/engine/rules2';
import { labData, labSeeds } from '../src/engine/sim/lab';
import { playGame, SIDES, type GameResult, type PlayOptions } from '../src/engine/sim/sim';
import { RuleError, cardByCode, type Action, type GameEvent, type GameState, type Redesign, type Variant } from '../src/engine/state';
import type { GameData, Side } from '../src/engine/types';

interface Config {
  name: string;
  variant?: Variant;
  sea?: boolean;
  legends?: boolean;
  /** Features the bots skip (sim/lab.ts FEATURES, 'treasury', 'legend:<ship>') or use eagerly ('eager:sword', 'eager:regroup'). */
  off?: string[];
  /** Changes of data.rules and data.econ (numbers only). */
  rules?: Record<string, number>;
  econ?: Record<string, number>;
  redesign?: Redesign;
  /** Runs 2: Hull added to every ship (data only). */
  hull?: number;
}

const NO_REGROUP = { regroupCost: 99 };

/** The audit: the main game with one rule off (or used eagerly) at a time. `n` — the number of the rule in audit.md. */
const AUDIT: (Config & { n: string })[] = [
  { n: '0', name: 'всё включено' },
  { n: '3', name: 'без Колоды моря', sea: false },
  { n: '4', name: 'без предела Трюма 8', econ: { cap: 99 } },
  { n: '5', name: 'без Пожаров (огонь не ставится)', rules: { maxFires: 0 } },
  { n: '10', name: 'без совместного залпа', rules: { jointBonus: 0 } },
  { n: '13', name: 'без продажи карты (0 Пороха)', rules: { sellGain: 0 } },
  { n: '15', name: 'без Перестроения (и «Быстрее ветра»)', rules: NO_REGROUP, off: ['free_regroup'] },
  { n: '15+', name: 'Перестроение «жадно» (боты делают при любой пользе)', off: ['eager:regroup'] },
  { n: '17', name: 'Компания начинает с 0 Пороха', econ: { second_start: 0 } },
  { n: '18', name: 'без Планов «Жемчужины»', off: ['plans'] },
  { n: '19', name: 'без бесплатного Перестроения Пиратов', off: ['free_regroup'] },
  { n: '20', name: 'без Меча Тритона', off: ['sword'] },
  { n: '20+', name: 'Меч Тритона «жадно» (всегда, когда слабейший враг не напротив)', off: ['eager:sword'] },
  { n: '21', name: 'без Казны Компании', off: ['treasury'] },
  { n: '22', name: 'без Сердца Дейви Джонса', off: ['heart'] },
  { n: '23', name: 'без Душ «Голландца»', off: ['souls'] },
  { n: '24', name: 'без Погружения', off: ['dive'] },
  { n: '25', name: 'без всех Легенд', legends: false },
  { n: '25Ж', name: 'без «Джек ускользает»', off: ['jack'] },
  { n: '25М', name: 'без «Корабль в бутылке»', off: ['bottle'] },
  { n: '25И', name: 'без «Армада Компании»', off: ['legend:И'] },
  { n: '25Г', name: 'без «Кракен»', off: ['legend:Г'] },
];

/**
 * The common base of «Правила 2.0»: no Regroup (the team concept covers instead), «Меч Тритона» without moving ships,
 * the Pearl covers −2 («Быстрее ветра» 2.0), «Казна Компании» for 1 Powder.
 */
const BASE: Redesign = { sword2: true, pearlCover: 2, cover: { cost: 1, reduce: 1, pearlFree: false }, allyCards: true, armadaRound: 3 };
const BASE_RULES = { treasuryCost: 1 };
const GLORY: Redesign['glory'] = { need: 3, max: 5, ult: { ПИРАТЫ: 'blackFlag', КОМПАНИЯ: 'closeRanks' } };

/** Runs of December 2026, C: the bundle «Ноль компонентов» (docs/rules-2/team-variants.md, section 4). */
const ZERO: Redesign = { sideCover: { cost: 1, pearlFree: true, lone: 1 }, crewMove: true, spot2: true, swordPairs: true, armadaRound: 2 };

/** Runs 2, «Командная Легенда» (the author's decision of 09.12): [weak, full] of the Pirates' bonus and the Company's shield. */
const LEGEND2: Redesign['legend2'] = { weak: 3, full: 5, boost: [1, 2], shield: [1, 2] };

/** Window «Легенда 4»: the final numbers of the recommended pair (docs/rules-2/legend-ideas.md). */
export const L4_NUMBERS: Record<string, number> = {
  boardV2: 1, boardFixed: 1, boardCap: 3, boardCapFull: 4, boardFull: 2, boardDrawCost: 1,
  ambushTokens: 1, flagWeak: 0, flagFull: 1, flagNoRepeat: 1, hookV2: 1, hookPlus: 0,
  depthBefore: 1, depthPayNow: 1, depthWeak: 1, depthFull: 3, dealAnswer: 1, dealMinus: 1,
  wagerV2: 1, wagerMin: 10, wagerLoot: 1, wagerCharges: 1, crossFull: 0,
};
/** Window «Поле боя»: the set of 09.12 + Legend 4 «На абордаж всей командой» / «Удар из глубины» + «Последний бой» (+1, by Guns). */
export const FULL: Redesign = { ...SET_0912, legend3: { p: 'boarding', c: 'depth', n: L4_NUMBERS }, survival: { lastStand: { volley: 1, gunsOnly: true } } };

/** Variants of «Правила 2.0» (docs/rules-2/variants.md). */
export const CONFIGS: Record<string, Config> = {
  main: { name: 'Основная игра (как на сайте)' },
  // Concept A «Флаг эскадры»: one team move a round — cover (free), a card for the ally, or the signal (joint +1 more).
  flag: { name: 'А. Флаг эскадры', rules: BASE_RULES, redesign: { ...BASE, flag: { jointExtra: 1 } } },
  // Concept B «Плечом к плечу»: help paid by the helper — the cover is a Reaction of its own, «Наводка» is its Volley.
  shoulder: { name: 'Б. Плечом к плечу', rules: BASE_RULES, redesign: { ...BASE, coverBySails: true, spot: true } },
  // Concept C «Слава эскадры»: team moves fill the track, the team Legend spends it.
  glory: { name: 'В. Слава эскадры', rules: BASE_RULES, redesign: { ...BASE, glory: GLORY } },
  // Runs 4–6: one change each after runs 1–3 (docs/rules-2/variants.md).
  flag2: { name: 'А2. Флаг эскадры + «Быстрее ветра»: флаг Пиратов поднимается и в ход противника', rules: BASE_RULES, redesign: { ...BASE, flag: { jointExtra: 1, pearlTwice: true } } },
  shoulder2: { name: 'Б2. Плечом к плечу: прикрыть без −1 (у «Жемчужины» −1)', rules: BASE_RULES, redesign: { ...BASE, cover: { cost: 0, reduce: 0, pearlFree: false }, pearlCover: 1, coverBySails: true, spot: true } },
  glory2: { name: 'В2. Слава: «Чёрный флаг» всегда без Реакций, в полную силу +2', rules: BASE_RULES, redesign: { ...BASE, glory: { ...GLORY!, blackFlagStrong: 2, blackFlagNoReact: true } } },
  // Run 7: «Слава эскадры» with the Pearl's cover free (as «Быстрее ветра» of docs/ideas/redesign.md).
  glory3: { name: 'В3. Слава (В2) + Пиратам прикрыть бесплатно, пока «Жемчужина» на плаву', rules: BASE_RULES, redesign: { ...BASE, cover: { cost: 1, reduce: 1, pearlFree: true }, glory: { ...GLORY!, blackFlagStrong: 2, blackFlagNoReact: true } } },
  // Run 8: the timing test of «Флаг эскадры» — the bots raise the signal at once and never keep the flag for the cover.
  // ---- Runs of December 2026 (docs/rules-2/runs-2026-12.md). «trick:regroup»: the bots know the trick between the Volleys.
  a0: { name: 'A0. Правила как сейчас, боты знают приём «перестроиться между Залпами»', off: ['trick:regroup'] },
  a: { name: 'A. Строка «Перестроение — только до первого Залпа команды», боты пробуют приём', off: ['trick:regroup'], redesign: { regroupBeforeVolley: true } },
  b1: { name: 'B1. Бой до первого потопления + предел урона 4 за ход противника', redesign: { firstSink: true, hullCap: 4 } },
  b1c5: { name: 'B1. Бой до первого потопления + предел урона 5 за ход противника', redesign: { firstSink: true, hullCap: 5 } },
  b2: { name: 'B2. Финальный раунд после первого потопления', redesign: { finalRound: true } },
  b4: { name: 'B4. Двойной экипаж', redesign: { doubleCrew: true } },
  b1b4: { name: 'B1 (предел 4) + B4 Двойной экипаж', redesign: { firstSink: true, hullCap: 4, doubleCrew: true } },
  b2b4: { name: 'B2 Финальный раунд + B4 Двойной экипаж', redesign: { finalRound: true, doubleCrew: true } },
  c: { name: 'C. «Ноль компонентов»: Подставить борт + Матросы + Наводка + Меч режет пары + Казна за 1 + Армада слабее в 1-м раунде', rules: { treasuryCost: 1 }, redesign: ZERO },
  cHold: { name: 'C. «Ноль компонентов» с «Держать залп» вместо Наводки', rules: { treasuryCost: 1 }, redesign: { ...ZERO, spot2: false, holdFire: true } },
  cFair: { name: 'C. «Ноль компонентов» (с Наводкой), Армада как сейчас, Компания начинает с 3 Пороха', rules: { treasuryCost: 1 }, econ: { second_start: 3 }, redesign: { ...ZERO, armadaRound: undefined } },
  b3: { name: 'B3. Пробоина', redesign: { breach: true } },
  b3b2: { name: 'B3 Пробоина + B2 Финальный раунд', redesign: { breach: true, finalRound: true } },
  d: { name: 'D. Стойки (Атака / Оборона / Манёвр) + Подставить борт', redesign: { stances: true, sideCover: { cost: 1, pearlFree: true, lone: 1 } } },
  // ---- Runs 2 of December 2026 (docs/rules-2/runs-2026-12-2.md). «trick:regroup»: both sides know the manoeuvre.
  l1: { name: '1. Командная Легенда: 3 заряда — слабая (+1 / −1), 5 — полная (+2 / −2)', redesign: { legend2: LEGEND2 } },
  l2: { name: '1. Командная Легенда, версия 2: Пираты — слабая «нельзя ответить», полная +1 и нельзя ответить; Компания −1 / −2', redesign: { legend2: { ...LEGEND2!, boost: [0, 1] } } },
  ma: { name: '2а. Манёвр между Залпами бесплатно обеим сторонам, раз за ход', off: ['trick:regroup'], redesign: { maneuver: 'free' } },
  mb: { name: '2б. Манёвр: 1 Порох, Пиратам бесплатно с «Жемчужиной» (как сейчас)', off: ['trick:regroup'], redesign: { maneuver: 'asNow' } },
  mc: { name: '2в. Манёвр: 1 Порох обеим сторонам всегда', off: ['trick:regroup'], redesign: { maneuver: 'always' } },
  sa: { name: '3а. Манёвр 2а + Меч Тритона в ход врага запрещает перестановку (1 Порох)', off: ['trick:regroup'], redesign: { maneuver: 'free', swordBlock: true } },
  sb: { name: '3б. Манёвр 2а + «Месть» стреляет по диагонали без штрафа после вражеской перестановки', off: ['trick:regroup'], redesign: { maneuver: 'free', revengeShot: true } },
  h2: { name: '4. Корпус всем +2', hull: 2 },
  pack: { name: 'Отладка: Легенда v2 + манёвр 2б', off: ['trick:regroup'], redesign: { maneuver: 'asNow', legend2: { ...LEGEND2!, boost: [0, 1] } } },
  packA: { name: 'Отладка: Легенда v2 + манёвр 2а (бесплатно обеим)', off: ['trick:regroup'], redesign: { maneuver: 'free', legend2: { ...LEGEND2!, boost: [0, 1] } } },
  packAH: { name: 'Отладка: Легенда v2 + манёвр 2а + Корпус всем +2', hull: 2, off: ['trick:regroup'], redesign: { maneuver: 'free', legend2: { ...LEGEND2!, boost: [0, 1] } } },
  packH: { name: 'Отладка: Легенда v2 + манёвр 2б + Корпус всем +2', hull: 2, off: ['trick:regroup'], redesign: { maneuver: 'asNow', legend2: { ...LEGEND2!, boost: [0, 1] } } },
  h2mb: { name: '4. Корпус всем +2 + манёвр 2б (как сейчас, обе стороны знают)', hull: 2, off: ['trick:regroup'], redesign: { maneuver: 'asNow' } },
  // ---- Runs 3 (docs/rules-2/runs-2026-12-3.md): «набор 09.12» — the author's answers together; small tunings inside it.
  set: { name: 'Набор 09.12: Легенда команды (Пираты — нельзя ответить / +1 и нельзя ответить; Компания −1 / −2) + манёвр между Залпами бесплатно обеим + «Месть» отвечает выстрелом', off: ['trick:regroup'], redesign: SET_0912 },
  // ---- Runs 3, item A (docs/rules-2/legend-ideas.md): the set of 09.12 with another effect of the team Legend.
  L1: { name: 'Легенда 1. «Пороховая бочка» / «Резерв флота» (оба вкладывают карты)', off: ['trick:regroup'], redesign: { ...SET_0912, legend3: { p: 'barrel', c: 'reserve' } } },
  L2: { name: 'Легенда 2. «Всё или ничего» / «Сомкнуть строй» (ставка / делёж урона)', off: ['trick:regroup'], redesign: { ...SET_0912, legend3: { p: 'wager', c: 'ranks' } } },
  L3: { name: 'Легенда 3. «Абордажный крюк» / «Линия баталии» (один цепляет — другой бьёт / строй)', off: ['trick:regroup'], redesign: { ...SET_0912, legend3: { p: 'hook', c: 'line' } } },
  L4: { name: 'Легенда 4. «Брандер» / «Фрегат Компании» (третий корабль)', off: ['trick:regroup'], redesign: { ...SET_0912, legend3: { p: 'fireship', c: 'frigate' } } },
  L5: { name: 'Легенда 5. Кто играет — тот и решает («Лихой манёвр» / «Греческий огонь»; «Казна флота» / «Призрачная команда»)', off: ['trick:regroup'], redesign: { ...SET_0912, legend3: { p: 'byShip', c: 'byShip' } } },
  L6: { name: 'Легенда 6. Ловушка в ход противника («Ложный флаг» / «Встречный огонь»)', off: ['trick:regroup'], redesign: { ...SET_0912, legend3: { p: 'ambush', c: 'crossfire' } } },
  L7: { name: 'Легенда 7. Эстафета («Свистать всех наверх» / «Флагман ведёт»)', off: ['trick:regroup'], redesign: { ...SET_0912, legend3: { p: 'relay', c: 'flagship' } } },
  L8: { name: 'Легенда 8. «На абордаж всей командой» / «Флагман принимает огонь» (идеи геймдизайнера)', off: ['trick:regroup'], redesign: { ...SET_0912, legend3: { p: 'boarding', c: 'flagfire' } } },
  // ---- Runs 3, item C (docs/rules-2/ideas-2026-12.md): simpler old rules over the set of 09.12.
  c1: { name: 'C1. Перестроение — раз за ход, бесплатно, в любой момент (одно правило вместо Перестроения и манёвра)', off: ['trick:regroup'], redesign: { ...SET_0912, maneuver: 'anytime' } },
  c2: { name: 'C2. Перестроения в свой ход нет вовсе (и манёвра нет)', off: ['trick:regroup'], redesign: { ...SET_0912, noRegroup: true } },
  // ---- Window «Поле боя» (docs/rules-2/battlefield.md): the base for comparison — the set of 09.12 + Legend 4 + «Последний бой».
  full: { name: 'Набор 09.12 + Легенда 4 (абордаж / удар из глубины) + Последний бой', off: ['trick:regroup'], redesign: FULL },
  flagRush: { name: 'А2, но сигнал всегда сразу (флаг не бережём для защиты)', rules: BASE_RULES, off: ['flag:always'], redesign: { ...BASE, flag: { jointExtra: 1, pearlTwice: true } } },
};

function dataOf(base: GameData, c: Config): GameData {
  const d = labData(base, (c.off ?? []).filter((x) => x === 'souls' || x === 'free_regroup'));
  return {
    ...d,
    ships: c.hull ? d.ships.map((x) => ({ ...x, hull: x.hull + c.hull! })) : d.ships,
    rules: c.rules ? { ...d.rules, ...c.rules } : d.rules,
    econ: c.econ ? { ...d.econ, ...c.econ } : d.econ,
  };
}

export interface Row {
  n?: string;
  name: string;
  games: number;
  pirates: number;
  company: number;
  draws: number;
  rounds: number;
  rounds10: number;
  rounds90: number;
  /** Runs of December 2026: the mean round of the first ship sunk (games without a sinking are left out). */
  firstSink: number;
  /** Runs 3: share of games whose first ship sank in round 2 or earlier (of games with a sinking). */
  firstSinkEarly: number;
  /** Share of team turns that started with one ship in line (afloat and not adrift), overall and by side. */
  lone: number;
  loneBy: Record<string, number>;
  /** Per game, by side: «ПИРАТЫ.covers» … */
  per: Record<string, number>;
}

const COUNTERS = [
  'volleys', 'joint', 'regroups', 'covers', 'allyPlays', 'allyCharges', 'passes', 'planned', 'sword', 'heart', 'dived',
  'treasury', 'soulsSpent', 'firesTaken', 'firesOut', 'jackEscape', 'volleysCancelled',
];

function run(base: GameData, c: Config, games: number, seed: number): Row {
  const data = dataOf(base, c);
  const opts: PlayOptions = { off: new Set(c.off ?? []), sea: c.sea, legends: c.legends, redesign: c.redesign };
  const wins = { ПИРАТЫ: 0, КОМПАНИЯ: 0, НИЧЬЯ: 0 };
  const rounds: number[] = [];
  const per: Record<string, number> = {};
  const add = (k: string, n: number) => (per[k] = (per[k] ?? 0) + n / games);
  let sinkSum = 0;
  let sinkGames = 0;
  let sinkEarly = 0;
  const turnsBy: Record<string, number> = { ПИРАТЫ: 0, КОМПАНИЯ: 0 };
  const loneTurns: Record<string, number> = { ПИРАТЫ: 0, КОМПАНИЯ: 0 };
  for (const s of labSeeds(seed, games)) {
    let turnKey = '';
    let sinkRound = 0;
    const onState = (st: GameState) => {
      if (!sinkRound && Object.values(st.ships).some((x) => x.sunk)) sinkRound = st.round;
      const key = `${st.round}:${st.active}`;
      if (key !== turnKey && !st.winner) {
        turnKey = key;
        turnsBy[st.active]++;
        if (Object.values(st.ships).filter((x) => x.side === st.active && !x.sunk && !x.adrift).length === 1) loneTurns[st.active]++;
      }
    };
    const g: GameResult = playGame(data, s, c.variant ?? 'standard', onState, opts);
    if (sinkRound) {
      sinkSum += sinkRound;
      sinkGames++;
      if (sinkRound <= 2) sinkEarly++;
    }
    wins[g.winner]++;
    rounds.push(g.rounds);
    for (const side of SIDES) {
      const st = g.stats[side];
      for (const k of COUNTERS) add(`${side}.${k}`, st.counts[k] ?? 0);
      add(`${side}.legends`, st.legends);
      add(`${side}.reactions`, st.reactions);
      add(`${side}.sold`, st.sold);
      add(`${side}.turns`, st.turns);
      add(`${side}.cards`, st.cardsPlayed);
      add(`${side}.income`, st.income);
      add(`${side}.wasted`, st.wasted);
      add(`${side}.powderZero`, st.turnsPowderZero);
      add(`${side}.spentReactions`, st.spentReactions);
      for (const [k, n] of Object.entries(st.counts)) {
        if (k.startsWith('swap:') || k.startsWith('legend:') || k.startsWith('dmg:') || k.startsWith('team:')) add(`${side}.${k}`, n);
      }
    }
  }
  const sorted = [...rounds].sort((a, b) => a - b);
  return {
    name: c.name,
    games,
    pirates: (wins.ПИРАТЫ / games) * 100,
    company: (wins.КОМПАНИЯ / games) * 100,
    draws: (wins.НИЧЬЯ / games) * 100,
    rounds: rounds.reduce((a, b) => a + b, 0) / games,
    rounds10: sorted[Math.floor(games / 10)],
    rounds90: sorted[Math.floor((games * 9) / 10)],
    firstSink: sinkGames ? sinkSum / sinkGames : 0,
    firstSinkEarly: sinkGames ? (sinkEarly / sinkGames) * 100 : 0,
    lone: ((loneTurns.ПИРАТЫ + loneTurns.КОМПАНИЯ) / Math.max(1, turnsBy.ПИРАТЫ + turnsBy.КОМПАНИЯ)) * 100,
    loneBy: { ПИРАТЫ: (loneTurns.ПИРАТЫ / Math.max(1, turnsBy.ПИРАТЫ)) * 100, КОМПАНИЯ: (loneTurns.КОМПАНИЯ / Math.max(1, turnsBy.КОМПАНИЯ)) * 100 },
    per,
  };
}

// ---------- How long cards wait in the hand (the question «what is played at the first chance»)

interface Wait {
  plays: number;
  /** Played in the first turn it could be played (own turn for most cards, enemy turn for a Reaction). */
  first: number;
  /** Sum of the turns waited, for the mean. */
  waited: number;
  /** Left the hand otherwise: sold, used to put out a Fire, discarded or stolen. */
  lost: number;
}

/**
 * Plays bot games as sim.ts playGame does and follows every card of the hands and the Plans: in how many turns of the
 * right kind it waited before it was played. A card is «in the first chance» when it is played in the first own turn
 * it is held (a Reaction: in the first enemy turn).
 */
function timing(data: GameData, games: number, seed: number, c: Config = {} as Config): { cards: Record<string, Wait>; legendRound: Record<string, number[]> } {
  const cards: Record<string, Wait> = {};
  const legendRound: Record<string, number[]> = {};
  for (const gseed of labSeeds(seed, games)) {
    const mem = newBotMemory(gseed ^ 0x2545f491, new Set(c.off ?? []));
    let state: GameState = createGame(data, { seed: gseed, variant: c.variant ?? 'standard', sea: c.sea, legends: c.legends, redesign: c.redesign }).state;
    /** Card code → turns of the right kind it has been held, and the side that holds it. */
    const held = new Map<string, { n: number; side: Side }>();
    const isReaction = (code: string) => cardByCode(data, code).type === 'РЕАКЦИЯ';
    const entryCount = (code: string, side: Side, active: Side) => (isReaction(code) ? (side !== active ? 1 : 0) : side === active ? 1 : 0);
    const holding = (s: GameState) => {
      const out = new Map<string, Side>();
      for (const sh of Object.values(s.ships)) for (const c of [...sh.hand, ...sh.plans]) out.set(c, sh.side);
      return out;
    };
    for (const [c, side] of holding(state)) held.set(c, { n: entryCount(c, side, state.active), side });

    const keyOf = (code: string) => {
      const card = cardByCode(data, code);
      return `${card.deck}|${card.name}|${card.type}|${card.cost}`;
    };
    const apply = (action: Action) => {
      const r = applyAction(state, action, data);
      const played = new Set<string>();
      if (action.type === 'volley' && action.charge) played.add(action.charge);
      for (const e of r.events as GameEvent[]) {
        if (e.type === 'cardPlayed' || e.type === 'reaction') played.add(e.card);
        if (e.type === 'legendPlayed') (legendRound[cardByCode(data, e.card).name] ??= []).push(state.round);
        if (e.type === 'jackEscaped') (legendRound[cardByCode(data, `${e.ship}-Л`).name] ??= []).push(state.round);
        if (e.type === 'turnStarted') {
          for (const [code, h] of held) {
            if (isReaction(code) ? h.side !== e.side : h.side === e.side) h.n++;
          }
        }
      }
      state = r.state;
      const now = holding(state);
      for (const [code, h] of held) {
        if (now.has(code) && now.get(code) === h.side) continue;
        if (code.endsWith('-Л')) continue;
        const w = (cards[keyOf(code)] ??= { plays: 0, first: 0, waited: 0, lost: 0 });
        if (played.has(code)) {
          w.plays++;
          if (h.n <= 1) w.first++;
          w.waited += Math.max(0, h.n - 1);
        } else w.lost++;
        held.delete(code);
      }
      for (const [code, side] of now) if (!held.has(code)) held.set(code, { n: entryCount(code, side, state.active), side });
    };
    const settle = () => {
      while (state.pending && !state.winner) apply(botAnswer(state, data, mem));
    };
    settle();
    while (!state.winner) {
      const turn = botTurn(state, data, mem.rng, mem.off);
      let next = turn.next();
      while (!next.done && !state.winner) {
        let error: string | undefined;
        try {
          apply(next.value);
        } catch (e) {
          if (!(e instanceof RuleError)) throw e;
          error = e.message;
        }
        settle();
        next = turn.next({ state, error });
      }
    }
  }
  return { cards, legendRound };
}

const f = (x: number, d = 1) => x.toFixed(d).replace('.', ',');

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

const data = loadGameData(raw);
const seed = Number(arg('seed', '1'));
fs.mkdirSync('report/rules-2', { recursive: true });

if (process.argv.includes('--audit')) {
  const games = Number(arg('games', '3000'));
  const rows: Row[] = [];
  console.log(`== Аудит правил: ${games} партий на строку, seed ${seed}`);
  for (const c of AUDIT) {
    const r = { ...run(data, c, games, seed), n: c.n };
    rows.push(r);
    const base = rows[0].pirates;
    console.log(`${c.n.padEnd(4)} ${r.name.padEnd(62)} Пираты ${f(r.pirates).padStart(5)} %  (${(r.pirates - base >= 0 ? '+' : '') + f(r.pirates - base)})  раундов ${f(r.rounds)}`);
  }
  fs.writeFileSync('report/rules-2/audit.json', JSON.stringify(rows, null, 1));
} else if (process.argv.includes('--timing')) {
  const games = Number(arg('games', '3000'));
  const key = arg('config', 'main');
  const conf = CONFIGS[key];
  const { cards, legendRound } = timing(dataOf(data, conf), games, seed, conf);
  console.log(`== Сколько карта ждёт в руке: ${conf.name}, ${games} партий, seed ${seed}`);
  console.log('колода|карта|тип|цена | сыграна за партию | в первый же ход, % | ждала ходов в среднем | ушла иначе за партию');
  const rows = Object.entries(cards).sort((a, b) => b[1].first / Math.max(1, b[1].plays) - a[1].first / Math.max(1, a[1].plays));
  for (const [k, w] of rows) {
    console.log(`${k} | ${f(w.plays / games, 2)} | ${f((w.first / Math.max(1, w.plays)) * 100, 0)} | ${f(w.waited / Math.max(1, w.plays), 2)} | ${f(w.lost / games, 2)}`);
  }
  console.log('Легенды: раунд розыгрыша (среднее, доля в раундах 1–2), сыграна за партию');
  for (const [name, r] of Object.entries(legendRound)) {
    console.log(`${name}: ${f(r.reduce((a, b) => a + b, 0) / r.length)} раунд, в 1–2 — ${f((r.filter((x) => x <= 2).length / r.length) * 100, 0)} %, ${f(r.length / games, 2)} за партию`);
  }
  fs.writeFileSync(`report/rules-2/timing-${key}.json`, JSON.stringify({ cards, legendRound }, null, 1));
} else {
  const key = arg('config', 'main');
  let c = CONFIGS[key];
  // Runs 2, tuning: --legend "boostWeak,boostFull,shieldWeak,shieldFull" overrides the strength of «Командная Легенда».
  const lg = arg('legend', '');
  if (c && lg) {
    const [b1, b2, s1, s2] = lg.split(',').map(Number);
    c = { ...c, name: `${c.name} [Легенда ${lg}]`, redesign: { ...c.redesign, legend2: { ...(c.redesign?.legend2 ?? LEGEND2!), boost: [b1, b2], shield: [s1, s2] } } };
  }
  // Runs 3, tuning: --charges "weak,full" overrides the charges of the weak and the full version.
  const ch = arg('charges', '');
  if (c && ch) {
    const [weak, full] = ch.split(',').map(Number);
    c = { ...c, name: `${c.name} [заряды ${ch}]`, redesign: { ...c.redesign, legend2: { ...(c.redesign?.legend2 ?? LEGEND2!), weak, full } } };
  }
  // Runs 3, item A: --l3 "key=value,…" overrides the numbers of L3_NUMBERS; --l3p / --l3c swap one side's variant.
  const l3 = arg('l3', '');
  if (c && l3 && c.redesign?.legend3) {
    const n = Object.fromEntries(l3.split(',').map((x) => x.split('=')).map(([k, v]) => [k, Number(v)]));
    c = { ...c, name: `${c.name} [${l3}]`, redesign: { ...c.redesign, legend3: { ...c.redesign.legend3, n } } };
  }
  const l3p = arg('l3p', '');
  const l3c = arg('l3c', '');
  if (c && (l3p || l3c) && c.redesign?.legend3) {
    const L = c.redesign.legend3;
    c = { ...c, name: `${c.name} [П ${l3p || L.p}, К ${l3c || L.c}]`, redesign: { ...c.redesign, legend3: { ...L, p: (l3p || L.p) as typeof L.p, c: (l3c || L.c) as typeof L.c } } };
  }
  if (!c) {
    console.error(`Нет конфигурации ${key}: ${Object.keys(CONFIGS).join(', ')}`);
    process.exit(1);
  }
  const games = Number(arg('games', '3000'));
  const started = Date.now();
  const r = run(data, c, games, seed);
  console.log(`== ${r.name}: ${games} партий, seed ${seed} (${((Date.now() - started) / 1000).toFixed(1)} с)`);
  console.log(`Победы Пиратов ${f(r.pirates)} %, Компании ${f(r.company)} %, ничьи ${f(r.draws)} %`);
  console.log(`Раундов: среднее ${f(r.rounds)}, 10 % — ${r.rounds10}, 90 % — ${r.rounds90}`);
  console.log(`Первое потопление: раунд ${f(r.firstSink)} (во 2-м раунде или раньше — ${f(r.firstSinkEarly, 0)} %); ходов с одним кораблём ${f(r.lone)} % (Пираты ${f(r.loneBy.ПИРАТЫ)} %, Компания ${f(r.loneBy.КОМПАНИЯ)} %)`);
  for (const side of ['ПИРАТЫ', 'КОМПАНИЯ']) {
    const n = r.per[`${side}.team:legend2`] ?? 0;
    if (!n) continue;
    const by = Object.keys(r.per).filter((k) => k.startsWith(`${side}.team:legend2:by:`)).map((k) => `${k.split(':').pop()} ${f(((r.per[k] ?? 0) / n) * 100, 0)} %`);
    const fx = Object.keys(r.per).filter((k) => k.startsWith(`${side}.team:fx:`) && !k.endsWith(':n')).map((k) => `${k.split(':').pop()} ${f(r.per[k], 2)} (${f(r.per[`${k}:n`] ?? 0, 2)})`);
    if (fx.length) console.log(`  эффекты ${side}: ${fx.join(', ')}; карт отдано ${f(r.per[`${side}.team:legend3:cards`] ?? 0, 2)}`);
    console.log(`Командная Легенда, ${side}: ${f(n, 2)} за партию, раунд ${f((r.per[`${side}.team:legend2:roundSum`] ?? 0) / n)}, полная ${f(((r.per[`${side}.team:legend2:full`] ?? 0) / n) * 100, 0)} %, играл: ${by.join(', ')}`);
  }
  console.log('За партию (Пираты / Компания):');
  const keys = [...new Set(Object.keys(r.per).map((k) => k.split('.').slice(1).join('.')))].sort();
  for (const k of keys) console.log(`  ${k.padEnd(48)} ${f(r.per[`ПИРАТЫ.${k}`] ?? 0, 2).padStart(6)} / ${f(r.per[`КОМПАНИЯ.${k}`] ?? 0, 2)}`);
  const tag = [key, lg && `legend${lg}`, ch && `charges${ch}`, l3 && `l3${l3}`, l3p && `p${l3p}`, l3c && `c${l3c}`, `seed${seed}`].filter(Boolean).join('-').replace(/,/g, '_');
  fs.writeFileSync(`report/rules-2/${tag}.json`, JSON.stringify(r, null, 1));
}
