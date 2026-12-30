// Window «Умные боты» (docs/rules-2/smart-bots-2.md): games between agents of src/engine/ai/ahead.ts. Bot games only.
//   npm run sim:smart2 -- --mode match --config set --pirates ahead --company base --games 400 --seed 1 --jobs 4
//     agents: strong (the best strong bot, = STRONG), base (the site's bot), mc («Перебор»), w («Эволюция», base weights; w:<file> — weights from a file),
//             ahead («Наперёд»; --budget 48 --horizon 0), ahead:<file> («Наперёд» with the weights, scale and horizon
//             of a file, e.g. data/bots/best.json#set)
//     --jobs N — N processes in parallel (each plays every N-th game); the results are merged.
//   --config: main | set | l4 (set + «На абордаж всей командой» + «Удар из глубины») | l4f (set + «Ложный флаг» +
//             «Удар из глубины») | Pboarding+Cdepth (any pair by name; --l3 "k=v,…" numbers) ; «+lb» — «Последний бой» ;
//             bf:<name> — a config of scripts/battlefield-configs.ts (bf:full = FULL, bf:gridB = field D, bf:hookE = E2).
// Writes JSON into report/umnye-boty/ (not in git).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import raw from '../data/game-data.json';
import { AHEAD_DEFAULT, aheadAgent, baseAgent, baseNext, chooserAgent, newStats, playAgents, settleWith, type Agent, type AheadStats } from '../src/engine/ai/ahead';
import { STRONG_ANSWER_MS, STRONG_BUDGET, STRONG_CANDIDATES, STRONG_RESERVE_MS, STRONG_TURN_MS, searchTime } from '../src/net/strongBot';
import { quickMove, strongMove } from '../src/engine/ai/strongMove';
import { STRONG_TASTE, STRONG_TUNE } from '../src/engine/ai/strongTune';
import { noviceSlip } from '../src/engine/ai/novice';
import { skilledNext } from '../src/engine/ai/skilled';
import { applyAction } from '../src/engine/engine';
import { botAnswer, botTurn, newBotMemory, type BotFeedback, type BotOff } from '../src/engine/ai/bot';
import { BASE_WEIGHTS, WEIGHT_NAMES, monteCarloChooser, weightedChooser } from '../src/engine/ai/smart';
import { loadGameData } from '../src/engine/data';
import { createGame } from '../src/engine/engine';
import { createRng } from '../src/engine/rng';
import { SET_0912, charges } from '../src/engine/rules2';
import { MEH_CONFIGS } from './mehaniki-configs';
import { labSeeds } from '../src/engine/sim/lab';
import { BF_CONFIGS } from './battlefield-configs';
import { hookLock, inReach } from '../src/engine/field';
import { aliveShips, type GameState, type L3Company, type L3Pirates, type Redesign } from '../src/engine/state';
import type { Side } from '../src/engine/types';

const data = loadGameData(raw);

export function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

/** The numbers of the Legend 4 variants (docs/rules-2/legend-ideas.md, «Числа Легенд»). */
export const L4_NUMBERS =
  'boardV2=1,boardFixed=1,boardCap=3,boardCapFull=4,boardFull=2,boardDrawCost=1,ambushTokens=1,flagWeak=0,flagFull=1,flagNoRepeat=1,hookV2=1,hookPlus=0,depthBefore=1,depthPayNow=1,depthWeak=1,depthFull=3,dealAnswer=1,dealMinus=1,wagerV2=1,wagerMin=10,wagerLoot=1,wagerCharges=1,crossFull=0';

export function config(name: string, l3spec = ''): { redesign?: Redesign; off: BotOff } {
  const [base, ...extra] = name.split('+lb');
  const lastStand = extra.length > 0 || name.endsWith('+lb');
  const withLb = (r: Redesign | undefined): Redesign | undefined => {
    if (!lastStand) return r;
    // «Последний бой» (window «Живучесть», branch claude/rules-survival, docs/rules-2/survival.md).
    // As «lastG» of scripts/survival-configs.ts: the burning ship's Volleys +1, it may be hit only by Volleys at Guns.
    return { ...(r ?? {}), survival: { lastStand: { volley: 1, gunsOnly: true } } };
  };
  if (base === 'main') return { redesign: withLb(undefined), off: new Set() };
  const loaded = WINDOW_CONFIGS[base];
  if (loaded) return { redesign: withLb(loaded.redesign), off: new Set(loaded.off ?? []) };
  // Window «Механики»: «mh:<name>» of scripts/mehaniki-configs.ts (as «mehaniki:MEH_CONFIGS.<name>»).
  if (base.startsWith('mh:')) {
    const c = MEH_CONFIGS[base.slice(3)];
    if (!c) throw new Error(`Нет конфигурации ${name}`);
    return { redesign: withLb(c.redesign), off: new Set(c.off ?? []) };
  }
  // Window «Поле боя»: «bf:<name>» of scripts/battlefield-configs.ts (full = FULL: set + Legend 4 + «Последний бой»).
  if (base.startsWith('bf:')) {
    const c = BF_CONFIGS[base.slice(3)];
    if (!c) throw new Error(`Нет конфигурации ${name}`);
    return { redesign: withLb(c.redesign), off: new Set(c.off ?? []) };
  }
  const off = new Set(['trick:regroup']);
  if (base === 'set') return { redesign: withLb(SET_0912), off };
  const pair: Record<string, [L3Pirates, L3Company]> = { l4: ['boarding', 'depth'], l4f: ['ambush', 'depth'] };
  const named = /^P(\w+)\+C(\w+)$/.exec(base);
  const [p, c] = named ? [named[1] as L3Pirates, named[2] as L3Company] : (pair[base] ?? []);
  if (!p) throw new Error(`Нет конфигурации ${name}`);
  const spec = l3spec || (pair[base] ? L4_NUMBERS : '');
  const n = spec ? Object.fromEntries(spec.split(',').map((kv) => kv.split('=')).map(([k, v]) => [k, Number(v)])) : undefined;
  return { redesign: withLb({ ...SET_0912, legend3: { p, c, ...(n ? { n } : {}) } }), off };
}

/**
 * Window «Боты и баланс»: configs of other windows (CONTRACTS, section 5): «<window>:<name>» is the export <name> of
 * scripts/<window>-configs.ts — a Redesign, or { redesign, off? } as BF_CONFIGS; or an object of them by name
 * («mehaniki:SETS.x» — the key x of the export SETS), or a call of an exported function with plain words
 * («pole-mir:seaRedesign(zJ,open-sea)»). Loaded once before the games (main).
 */
const WINDOW_CONFIGS: Record<string, { redesign?: Redesign; off?: string[] }> = {};

async function loadWindowConfig(name: string): Promise<void> {
  const base = name.split('+lb')[0];
  const m = /^([a-z][\w-]*):([\w.]+)(?:\(([\w ,.-]*)\))?$/.exec(base);
  if (!m || m[1] === 'bf' || !fs.existsSync(`scripts/${m[1]}-configs.ts`)) return;
  const mod = (await import(`./${m[1]}-configs.ts`)) as Record<string, unknown>;
  let v: unknown = mod;
  for (const k of m[2].split('.')) v = (v as Record<string, unknown> | undefined)?.[k];
  if (m[3] !== undefined) {
    if (typeof v !== 'function') throw new Error(`${m[2]} в scripts/${m[1]}-configs.ts — не функция`);
    v = (v as (...a: string[]) => unknown)(...m[3].split(',').map((x) => x.trim()).filter(Boolean));
  }
  if (!v || typeof v !== 'object') throw new Error(`Нет конфигурации ${name} в scripts/${m[1]}-configs.ts`);
  const o = v as { redesign?: Redesign; off?: string[] };
  WINDOW_CONFIGS[base] = 'redesign' in o ? o : { redesign: v as Redesign, off: ['trick:regroup'] };
}

/** A weights file: { weights, scale?, horizon? } or { <config>: {…} } (data/bots/best.json#set). */
export function weightsFile(spec: string): { weights: number[]; scale?: number; horizon?: number; budget?: number } {
  const [file, key] = spec.split('#');
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  return key ? j[key] : j;
}

/**
 * The best strong bot. Since 29.12 (stream «Боты», docs/progress/boty-29-12.md) its guesses are played by better bots
 * (tune=1) and it tries every move; «ahead» is the one before (all numbers of docs/rules-2/ until 28.12).
 */
export const STRONG = 'ahead{tune=1,budget=100,maxCandidates=50}';

export function makeAgent(spec: string, off: Record<Side, BotOff>, side: Side, seed: number, stats?: AheadStats): Agent {
  // Stream «Боты»: «<bot>~» — the same bot with «Характеры капитанов» (src/engine/ai/captains.ts): base~, skilled~, novice~.
  if (spec.endsWith('~')) return makeAgent(spec.slice(0, -1), { ...off, [side]: new Set([...off[side], 'captains']) }, side, seed, stats);
  // «strong» (also «strong^pass») — the best bot, so other windows need not know its name.
  if (spec === 'strong' || spec.startsWith('strong^')) spec = STRONG + spec.slice(6);
  // Window «Боты и баланс», a middle level for the site: «mix<P>:<bot>» — each turn and each answer is played by <bot>
  // with the chance P %, else by the base bot (mix50:strong).
  const mix = /^mix(\d+):(.+)$/.exec(spec);
  if (mix) {
    const p = Number(mix[1]) / 100;
    const strong = makeAgent(mix[2], off, side, seed, stats);
    const weak = baseAgent(off[side], seed);
    const rng = createRng(seed ^ 0x51ed27);
    const pick = () => (rng.next() < p ? strong : weak);
    return { name: spec, turn: (s, d, answer) => pick().turn(s, d, answer), answer: (s, d) => pick().answer(s, d) };
  }
  // Window «Боты и баланс», the site's «Сильный» (src/net/strongBot.ts of «Фичи онлайн»): «site<K>» — the first K actions
  // of each own turn by strongMove (the turn's time limit lets ~2–3 strong decisions on a slow phone), the rest of the
  // turn by the base bot step by step (baseNext); each answer by strongMove. No time limit here: K stands for it.
  // «site<K>h<H>c<C>» — the same with strongMove's horizon H and candidates C (the faster settings: h1c6 ≈ 2× faster).
  // Window «Боты и баланс», the site's «Новичок»: «novice<P>» — the base bot that with the chance P % makes a random
  // other allowed move at each decision (src/engine/ai/novice.ts); «novice» — the site's slip NOVICE_SLIP.
  const nov = /^novice(\d+)?$/.exec(spec);
  if (nov) return noviceAgent(nov[1] ? Number(nov[1]) / 100 : undefined, off[side], seed);
  // Stream «Боты»: «skilled» — the site's «Опытный» (src/engine/ai/skilled.ts); «skilled0» — without the help of the ally.
  if (spec === 'skilled' || spec === 'skilled0') return skilledAgent(spec === 'skilled', off[side], seed);
  // Stream «Боты», 29.12: «web» — the site's «Сильный» with its real time limits (strongStep; slow, depends on the machine),
  // «web4» — the same on a device 4 times slower; «quick» — the strong bot without the search (quickMove).
  const web = /^web(\d+)?$/.exec(spec);
  if (web || spec === 'quick') return webAgent(spec, web ? Number(web[1] ?? 1) : 0, off[side], seed);
  const site = /^site(\d+)(?:h(\d+))?(?:c(\d+))?$/.exec(spec);
  if (site) return siteAgent(Number(site[1]), off[side], seed, site[2] ? Number(site[2]) : undefined, site[3] ? Number(site[3]) : undefined);
  // Stream «Боты», 29.12: «ahead{budget=384,maxCandidates=60,horizon=2,tune=1}» — the numbers of this side only, so that one
  // side may think longer than the other (AheadOptions); «tune=1» — both sides of its guesses play with STRONG_TUNE.
  // Bans as below: «ahead{…}^pass+sell».
  const own = /^ahead\{(.*)\}(?:\^(.+))?$/.exec(spec);
  if (own) {
    const { tune, ...nums } = Object.fromEntries(own[1].split(',').filter(Boolean).map((kv) => kv.split('=')).map(([k, v]) => [k, k === 'weights' ? v.split('/').map(Number) : Number(v)])) as Record<string, number>;
    const ban = own[2]?.split('+') ?? [];
    const offOf = (x: Side): BotOff => {
      const set = new Set([...off[x], ...(x === side ? ban.filter((b) => b.startsWith('off:')).map((b) => b.slice(4)) : [])]);
      return tune ? withTune(set.add('plain'), STRONG_TUNE[x]) : set;
    };
    return aheadAgent({ ...AHEAD_DEFAULT, more: !!tune, taste: tune && off[side].has('captains') ? STRONG_TASTE : 0, ...nums, off: { ПИРАТЫ: offOf('ПИРАТЫ'), КОМПАНИЯ: offOf('КОМПАНИЯ') }, stats, ...(ban.length ? { ban } : {}) }, seed, spec);
  }
  // Window «Боты и баланс»: «<bot>^pass+sell» — «Наперёд» that never tries these kinds of actions (the search for holes).
  const [bare, banned] = spec.split('^');
  if (banned !== undefined) {
    if (!bare.startsWith('ahead')) throw new Error(`Запрет приёмов — только у «Наперёд»: ${spec}`);
    return aheadBanned(bare, off, side, seed, banned.split('+'), stats);
  }
  if (spec === 'base') return baseAgent(off[side], seed);
  // Stream «Боты», 29.12: «base{sellFirst=1.6,again=1}» — the base bot with its own numbers (BotTune of bot.ts).
  const tuned = /^base\{(.*)\}$/.exec(spec);
  if (tuned) return baseAgent(withTune(off[side], numbers(tuned[1])), seed);
  // «Ложный флаг» 3 (window «Механики»): «Перебор» decides the flag by rollouts; without a flag nothing changes.
  if (spec === 'mc') return chooserAgent('mc', monteCarloChooser({ guesses: 4, limit: 24, off }), seed, { guesses: 4, off });
  if (spec === 'w' || spec.startsWith('w:')) {
    const weights = spec === 'w' ? BASE_WEIGHTS : weightsFile(spec.slice(2)).weights;
    return chooserAgent(spec, weightedChooser({ weights, guesses: 2, limit: 24, off }), seed);
  }
  if (spec === 'ahead' || spec.startsWith('ahead:')) return aheadBanned(spec, off, side, seed, [], stats);
  throw new Error(`Нет бота ${spec}`);
}

const numbers = (list: string): Record<string, number> => Object.fromEntries(list.split(',').filter(Boolean).map((kv) => kv.split('=')).map(([k, v]) => [k, Number(v)]));
export const withTune = (off: BotOff, tune: BotOff['tune']): BotOff => Object.assign(new Set(off), { tune });

function noviceAgent(slip: number | undefined, off: BotOff, seed: number): Agent {
  const mem = newBotMemory(seed);
  const opts = { seed, off, ...(slip === undefined ? {} : { slip }) };
  // planTurn of ahead.ts (the site's bot: one botTurn for the whole turn), each action passed through noviceSlip.
  return {
    name: `novice${slip === undefined ? '' : Math.round(slip * 100)}`,
    turn(state, data, answer) {
      let s = settleWith(state, data, answer);
      const turnOf = `${s.round}:${s.active}`;
      const turn = botTurn(s, data, mem.rng, off);
      let next = turn.next();
      for (let step = 0; step < 200 && !next.done && !s.winner && `${s.round}:${s.active}` === turnOf; step++) {
        let error: string | undefined;
        try {
          s = applyAction(s, noviceSlip(s, data, next.value, opts), data).state;
        } catch {
          error = 'refused';
        }
        s = settleWith(s, data, answer);
        next = turn.next({ state: s, error } as BotFeedback);
      }
      if (!s.winner && `${s.round}:${s.active}` === turnOf) s = settleWith(applyAction(s, { type: 'endTurn', side: s.active }, data).state, data, answer);
      return s;
    },
    answer: (s, data) => noviceSlip(s, data, botAnswer(s, data, mem), opts),
  };
}

function skilledAgent(team: boolean, off: BotOff, seed: number): Agent {
  const mem = newBotMemory(seed, off);
  return {
    name: team ? 'skilled' : 'skilled0',
    turn(state, data, answer) {
      let s = settleWith(state, data, answer);
      const turnOf = `${s.round}:${s.active}`;
      for (let step = 0; step < 80 && !s.winner && `${s.round}:${s.active}` === turnOf; step++) {
        let next: typeof s;
        try {
          next = applyAction(s, skilledNext(s, data, { seed, off, team }), data).state;
        } catch {
          next = applyAction(s, { type: 'endTurn', side: s.active }, data).state;
        }
        s = settleWith(next, data, answer);
      }
      return s;
    },
    answer: (s, data) => botAnswer(s, data, mem),
  };
}

function webAgent(name: string, slow: number, off: BotOff, seed: number): Agent {
  const step = (s: GameState, left: number, n: number) =>
    slow && left >= STRONG_RESERVE_MS
      ? strongMove(s, data, { msPerMove: searchTime(s, left) / slow, seed: seed + n, budget: STRONG_BUDGET, maxCandidates: STRONG_CANDIDATES, off })
      : quickMove(s, data, { seed: seed + n, off });
  let n = 0;
  return {
    name,
    turn(state, data, answer) {
      let s = settleWith(state, data, answer);
      const turnOf = `${s.round}:${s.active}`;
      let spent = 0;
      for (let i = 0; i < 80 && !s.winner && `${s.round}:${s.active}` === turnOf; i++) {
        const t = performance.now();
        const a = step(s, STRONG_TURN_MS - spent, n++) ?? { type: 'endTurn' as const, side: s.active };
        spent += (performance.now() - t) * Math.max(1, slow);
        s = settleWith(applyAction(s, a, data).state, data, answer);
      }
      return s;
    },
    answer: (s) => step(s, STRONG_ANSWER_MS, n++)!,
  };
}

function siteAgent(k: number, off: BotOff, seed: number, horizon?: number, maxCandidates?: number): Agent {
  const opts = { msPerMove: 600000, seed, ...(horizon ? { horizon } : {}), ...(maxCandidates ? { maxCandidates } : {}) };
  return {
    name: `site${k}${horizon ? `h${horizon}` : ''}${maxCandidates ? `c${maxCandidates}` : ''}`,
    turn(state, data, answer) {
      let s = settleWith(state, data, answer);
      const turnOf = `${s.round}:${s.active}`;
      for (let step = 0; step < 80 && !s.winner && `${s.round}:${s.active}` === turnOf; step++) {
        const a = step < k ? strongMove(s, data, { ...opts, off }) : baseNext(s, data, off);
        let next: typeof s | null = null;
        try {
          next = applyAction(s, a ?? { type: 'endTurn', side: s.active }, data).state;
        } catch {
          next = applyAction(s, { type: 'endTurn', side: s.active }, data).state;
        }
        s = settleWith(next, data, answer);
      }
      return s;
    },
    answer(s, data) {
      return strongMove(s, data, { ...opts, off })!;
    },
  };
}

function aheadBanned(spec: string, off: Record<Side, BotOff>, side: Side, seed: number, ban: string[], stats?: AheadStats): Agent {
  const budget = Number(arg('budget', String(AHEAD_DEFAULT.budget)));
  const horizon = Number(arg('horizon', String(AHEAD_DEFAULT.horizon)));
  const answers = arg('answers', '1') === '1';
  const file = spec === 'ahead' ? {} : (weightsFile(spec.slice(6)) as Record<string, unknown>);
  // A file may hold one set for both sides or one per side.
  const w = (file[side] ?? file) as { weights?: number[]; scale?: number; horizon?: number };
  // The file's numbers, then the command line's (what is given on the command line wins).
  const cli = { ...(arg('budget', '') ? { budget } : {}), ...(arg('horizon', '') ? { horizon } : {}), ...(arg('answers', '') ? { answers } : {}), ...(arg('cands', '') ? { maxCandidates: Number(arg('cands', '')) } : {}), ...(arg('skiprefused', '') === '1' ? { skipRefused: true } : {}), ...(arg('margin', '') ? { baseMargin: Number(arg('margin', '')) } : {}) };
  // «off:<switch>» in the ban list (window «Боты и баланс», clean bans): the base bot of this side never uses it either —
  // in the rollouts and at the end of the turn (BotOff of bot.ts: off:dive, off:treasury, off:legend:<ship>).
  const extra = ban.filter((b) => b.startsWith('off:')).map((b) => b.slice(4));
  const own = extra.length ? { ...off, [side]: new Set([...off[side], ...extra]) } : off;
  return aheadAgent({ ...AHEAD_DEFAULT, ...w, ...cli, off: own, stats, ...(ban.length ? { ban } : {}) }, seed, ban.length ? `${spec}^${ban.join('+')}` : spec);
}

const f = (x: number, d = 1) => x.toFixed(d).replace('.', ',');
/** Half the width of the 95 % interval of a share p over n games, in points. */
export const ci = (p: number, n: number) => 196 * Math.sqrt((p * (1 - p)) / Math.max(1, n));

export interface MatchOut {
  config: string;
  pirates: string;
  company: string;
  games: number;
  pirateWins: number;
  rounds: number;
  seconds: number;
  /** The round of the first sinking (sum over the games with one), and the games where a team played a turn with one ship. */
  firstSink: number;
  firstSinkGames: number;
  lone: number;
  /** Window «Боты и баланс»: the turns played, and those of a team with one ship afloat (as «одиночных ходов» of survival.md). */
  turns?: number;
  loneTurns?: number;
  /** The field: ship-turns, and those ending with no enemy in reach (as team:bf:shipTurns / team:bf:noTarget of sim.ts). */
  shipTurns?: number;
  noTarget?: number;
  /** Games where the first ship to sink was a Pirate one. */
  pirateSunkFirst?: number;
  legendBy: Record<string, number>;
  legendRound: Record<string, number>;
  stats: Record<string, AheadStats>;
}

/** Plays the games of one part. */
export function runPart(cfgName: string, pSpec: string, cSpec: string, games: number, seed: number, part: number, parts: number): MatchOut {
  const cfg = config(cfgName, arg('l3', ''));
  const off: Record<Side, BotOff> = { ПИРАТЫ: cfg.off, КОМПАНИЯ: cfg.off };
  const stats = { ПИРАТЫ: newStats(), КОМПАНИЯ: newStats() };
  const out: MatchOut = { config: cfgName, pirates: pSpec, company: cSpec, games: 0, pirateWins: 0, rounds: 0, seconds: 0, firstSink: 0, firstSinkGames: 0, lone: 0, legendBy: {}, legendRound: {}, stats };
  const started = Date.now();
  const seeds = labSeeds(seed, games).filter((_, i) => i % parts === part);
  for (const gs of seeds) {
    const start = createGame(data, { seed: gs, redesign: cfg.redesign }).state;
    const agents = { ПИРАТЫ: makeAgent(pSpec, off, 'ПИРАТЫ', gs ^ 0x1111, stats.ПИРАТЫ), КОМПАНИЯ: makeAgent(cSpec, off, 'КОМПАНИЯ', gs ^ 0x2222, stats.КОМПАНИЯ) };
    let sinkRound = 0;
    let lone = false;
    let turnKey = '';
    const r = playAgents(data, start, agents, (before, after) => {
      const side = before.active;
      if (aliveShips(before, side).length === 1) lone = true;
      if (before.redesign?.field && !after.winner) {
        const own = Object.values(after.ships).filter((x) => x.side === side && !x.sunk && !x.submerged && x.tracks.guns > 0);
        const foes = Object.values(after.ships).filter((x) => x.side !== side && !x.sunk && !x.submerged);
        for (const x of own) {
          out.shipTurns = (out.shipTurns ?? 0) + 1;
          if (!foes.some((e) => inReach(after, x, e) && hookLock(after, x, e))) out.noTarget = (out.noTarget ?? 0) + 1;
        }
      }
      if (`${before.round}:${side}` !== turnKey && !before.winner) {
        turnKey = `${before.round}:${side}`;
        out.turns = (out.turns ?? 0) + 1;
        if (aliveShips(before, side).length === 1) out.loneTurns = (out.loneTurns ?? 0) + 1;
      }
      if (!sinkRound && Object.values(after.ships).some((x) => x.sunk)) {
        sinkRound = before.round;
        if (Object.values(after.ships).some((x) => x.sunk && x.side === 'ПИРАТЫ')) out.pirateSunkFirst = (out.pirateSunkFirst ?? 0) + 1;
      }
      // The team Legend: its charges go down only when it is played.
      if (charges(after, side) < charges(before, side)) {
        out.legendBy[side] = (out.legendBy[side] ?? 0) + 1;
        out.legendRound[side] = (out.legendRound[side] ?? 0) + before.round;
      }
    });
    out.games++;
    out.rounds += r.rounds;
    out.pirateWins += r.winner === 'ПИРАТЫ' ? 1 : r.winner === 'НИЧЬЯ' ? 0.5 : 0;
    if (sinkRound) {
      out.firstSink += sinkRound;
      out.firstSinkGames++;
    }
    if (lone) out.lone++;
  }
  out.seconds = (Date.now() - started) / 1000;
  return out;
}

function mergeStats(a: AheadStats, b: AheadStats): AheadStats {
  const m = (x: Record<string, number>, y: Record<string, number>) => {
    for (const [k, v] of Object.entries(y)) x[k] = (x[k] ?? 0) + v;
    return x;
  };
  a.decisions += b.decisions;
  a.rollouts += b.rollouts;
  m(a.differs, b.differs);
  for (const [k, v] of Object.entries(b.picks)) a.picks[k] = m(a.picks[k] ?? {}, v);
  a.legend.push(...b.legend);
  return a;
}

export function merge(parts: MatchOut[]): MatchOut {
  const [a, ...rest] = parts.map((x) => structuredClone(x));
  for (const b of rest) {
    a.games += b.games;
    a.pirateWins += b.pirateWins;
    a.rounds += b.rounds;
    a.seconds = Math.max(a.seconds, b.seconds);
    a.firstSink += b.firstSink;
    a.firstSinkGames += b.firstSinkGames;
    a.lone += b.lone;
    a.turns = (a.turns ?? 0) + (b.turns ?? 0);
    a.loneTurns = (a.loneTurns ?? 0) + (b.loneTurns ?? 0);
    a.pirateSunkFirst = (a.pirateSunkFirst ?? 0) + (b.pirateSunkFirst ?? 0);
    a.shipTurns = (a.shipTurns ?? 0) + (b.shipTurns ?? 0);
    a.noTarget = (a.noTarget ?? 0) + (b.noTarget ?? 0);
    for (const side of Object.keys(b.legendBy)) {
      a.legendBy[side] = (a.legendBy[side] ?? 0) + b.legendBy[side];
      a.legendRound[side] = (a.legendRound[side] ?? 0) + b.legendRound[side];
    }
    for (const side of Object.keys(b.stats)) a.stats[side] = mergeStats(a.stats[side], b.stats[side]);
  }
  return a;
}

export function line(o: MatchOut): string {
  const p = o.pirateWins / o.games;
  return `${o.config}: Пираты ${o.pirates} — Компания ${o.company}, ${o.games} партий: Пираты ${f(p * 100)} % ±${f(ci(p, o.games))}, раундов ${f(o.rounds / o.games)}, первое потопление в ${f(o.firstSink / Math.max(1, o.firstSinkGames))} раунде, ходов одним кораблём ${f((100 * (o.loneTurns ?? 0)) / Math.max(1, o.turns ?? 0))} %, первым тонет пират в ${f((100 * (o.pirateSunkFirst ?? 0)) / Math.max(1, o.firstSinkGames), 0)} %,${o.shipTurns ? ` без цели ${f((100 * (o.noTarget ?? 0)) / o.shipTurns)} % ходов корабля,` : ''} ${f(o.seconds, 0)} с`;
}

/** Runs this script in `jobs` processes with --part i/jobs and the same other arguments; returns their outputs. */
export async function parallel(args: string[], jobs: number): Promise<MatchOut[]> {
  return pool(Array.from({ length: jobs }, (_, i) => [...args, '--part', `${i}/${jobs}`]), jobs);
}

let tmpN = 0;
/** Runs this script once per argument list, at most `jobs` at a time; each child writes its JSON into --out. */
export async function pool<T>(argLists: string[][], jobs: number): Promise<T[]> {
  const out: T[] = new Array(argLists.length);
  let next = 0;
  const one = (i: number) =>
    new Promise<void>((resolve, reject) => {
      const file = `report/umnye-boty/tmp-${process.pid}-${tmpN++}.json`;
      const child = spawn('npx', ['vite-node', 'scripts/smart-bots-2.ts', '--', ...argLists[i], '--out', file], { stdio: ['ignore', 'ignore', 'inherit'] });
      child.on('exit', (code) => {
        if (code !== 0) return reject(new Error(`child ${i} exit ${code}`));
        out[i] = JSON.parse(fs.readFileSync(file, 'utf8'));
        fs.unlinkSync(file);
        resolve();
      });
    });
  const worker = async () => {
    while (next < argLists.length) await one(next++);
  };
  await Promise.all(Array.from({ length: Math.min(jobs, argLists.length) }, worker));
  return out;
}

async function main() {
  fs.mkdirSync('report/umnye-boty', { recursive: true });
  await loadWindowConfig(arg('config', 'set'));
  const mode = arg('mode', 'match');
  if (mode === 'evolve') return evolve();
  if (mode === 'fitness') return fitnessChild();
  if (mode === 'tournament') return tournament();
  if (mode !== 'match') throw new Error(`Нет режима ${mode}`);
  const cfgName = arg('config', 'set');
  const pSpec = arg('pirates', 'base');
  const cSpec = arg('company', 'base');
  const games = Number(arg('games', '100'));
  const seed = Number(arg('seed', '1'));
  const jobs = Number(arg('jobs', '1'));
  const outFile = arg('out', '');
  if (jobs > 1) {
    const args = process.argv.slice(2).filter((x) => x !== '--');
    const i = args.indexOf('--jobs');
    args.splice(i, 2);
    const r = merge(await parallel(args, jobs));
    console.log(line(r));
    const tag = [arg('horizon', ''), arg('budget', '')].some(Boolean) ? `-h${arg('horizon', 'd')}-b${arg('budget', 'd')}` : '';
    const name = `report/umnye-boty/match-${cfgName}${arg('l3', '') ? '-t' : ''}-${pSpec.replace(/[/:.#]/g, '_')}-${cSpec.replace(/[/:.#]/g, '_')}${tag}-g${games}-s${seed}.json`;
    fs.writeFileSync(outFile || name, JSON.stringify(r, null, 1));
    return;
  }
  const [part, parts] = arg('part', '0/1').split('/').map(Number);
  const r = runPart(cfgName, pSpec, cSpec, games, seed, part, parts);
  if (outFile) fs.writeFileSync(outFile, JSON.stringify(r));
  else console.log(line(r));
}

// ---------- the tournament: every bot against every bot, for each side

/**
 *   --mode tournament --config set --bots base,mc,w,ahead,ahead:data/bots/best.json#set --games 400 --parts 8 --jobs 4
 * Cells already in report/umnye-boty/tournament-<config>-s<seed>/ are not played again (--fresh 1 replays them).
 */
async function tournament(): Promise<void> {
  const cfgName = arg('config', 'set');
  const bots = arg('bots', 'base,mc').split(',');
  const games = arg('games', '400');
  const seed = arg('seed', '1');
  const parts = Number(arg('parts', '8'));
  const jobs = Number(arg('jobs', '4'));
  const only = arg('cells', '');
  const dir = `report/umnye-boty/tournament-${cfgName}-s${seed}`;
  fs.mkdirSync(dir, { recursive: true });
  const key = (p: string, c: string) => `${p}__${c}`.replace(/[/:.#]/g, '_');
  const cells: [string, string][] = [];
  for (const p of bots) for (const c of bots) if (!only || only.split(';').includes(`${p}|${c}`)) cells.push([p, c]);
  const todo = cells.filter(([p, c]) => arg('fresh', '0') === '1' || !fs.existsSync(`${dir}/${key(p, c)}.json`));
  const extra = ['horizon', 'budget', 'l3', 'answers', 'cands', 'skiprefused', 'margin'].flatMap((k) => (arg(k, '') ? [`--${k}`, arg(k, '')] : []));
  const tasks = todo.flatMap(([p, c]) => Array.from({ length: parts }, (_, i) => ({ p, c, args: ['--mode', 'match', '--config', cfgName, '--pirates', p, '--company', c, '--games', games, '--seed', seed, '--part', `${i}/${parts}`, ...extra] })));
  const started = Date.now();
  console.log(`турнир ${cfgName}: ${todo.length} пар по ${games} партий, ${tasks.length} частей`);
  const res = await pool<MatchOut>(tasks.map((t) => t.args), jobs);
  for (const [p, c] of todo) {
    const r = merge(res.filter((_, i) => tasks[i].p === p && tasks[i].c === c));
    fs.writeFileSync(`${dir}/${key(p, c)}.json`, JSON.stringify(r, null, 1));
    console.log(line(r));
  }
  console.log(`${f((Date.now() - started) / 60000, 1)} мин`);
  // The table: rows — the Pirates' bot, columns — the Company's; the Pirates' share of wins ± half the 95 % interval.
  const rows = [`| Пираты \\ Компания | ${bots.join(' | ')} |`, `|---|${bots.map(() => '---').join('|')}|`];
  for (const p of bots) {
    const cellsOf = bots.map((c) => {
      const file = `${dir}/${key(p, c)}.json`;
      if (!fs.existsSync(file)) return '—';
      const r: MatchOut = JSON.parse(fs.readFileSync(file, 'utf8'));
      const x = r.pirateWins / r.games;
      return `${f(x * 100)} ±${f(ci(x, r.games))}`;
    });
    rows.push(`| ${p} | ${cellsOf.join(' | ')} |`);
  }
  fs.writeFileSync(`${dir}/table.md`, rows.join('\n') + '\n');
  console.log(rows.join('\n'));
}

// ---------- «Эволюция 2»: co-evolution of the weights of «Наперёд» for each side, with a league

interface Genome {
  weights: number[];
  scale: number;
}

/** A child process: the genome plays `games` games as `side` against each opponent; prints the share of wins. */
function fitnessChild(): void {
  const g: Genome = JSON.parse(fs.readFileSync(arg('genome', ''), 'utf8'));
  const side = arg('side', 'ПИРАТЫ') as Side;
  const cfgName = arg('config', 'set');
  const cfg = config(cfgName, arg('l3', ''));
  const off: Record<Side, BotOff> = { ПИРАТЫ: cfg.off, КОМПАНИЯ: cfg.off };
  const games = Number(arg('games', '16'));
  const seed = Number(arg('seed', '1'));
  const horizon = Number(arg('horizon', '2'));
  const budget = Number(arg('budget', '16'));
  const opps = arg('opps', 'base').split(',');
  const enemy: Side = side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ';
  const res: Record<string, number> = {};
  let wins = 0;
  let n = 0;
  for (const opp of opps) {
    let w = 0;
    for (const gs of labSeeds(seed, games)) {
      const start = createGame(data, { seed: gs, redesign: cfg.redesign }).state;
      const me = aheadAgent({ ...AHEAD_DEFAULT, budget, horizon, weights: g.weights, scale: g.scale, off }, gs ^ 0x1111);
      const them = makeAgent(opp, off, enemy, gs ^ 0x2222);
      const r = playAgents(data, start, side === 'ПИРАТЫ' ? { ПИРАТЫ: me, КОМПАНИЯ: them } : { ПИРАТЫ: them, КОМПАНИЯ: me });
      const v = r.winner === side ? 1 : r.winner === 'НИЧЬЯ' ? 0.5 : 0;
      w += v;
      wins += v;
      n++;
    }
    res[opp] = w / games;
  }
  fs.writeFileSync(arg('out', ''), JSON.stringify({ fit: wins / n, byOpp: res }));
}

async function evolve(): Promise<void> {
  const cfgName = arg('config', 'set');
  const pop = Number(arg('pop', '8'));
  const gens = Number(arg('gens', '10'));
  const games = arg('games', '16');
  const horizon = arg('horizon', '2');
  const budget = arg('budget', '16');
  const jobs = Number(arg('jobs', '4'));
  const seed = Number(arg('seed', '1'));
  const rng = createRng(seed * 7919 + 17);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());
  const mutate = (g: Genome, sigma: number): Genome => ({
    weights: g.weights.map((x) => x + sigma * gauss() * Math.max(0.3, Math.abs(x))),
    scale: Math.min(20, Math.max(0.5, g.scale * Math.exp(0.3 * sigma * gauss()))),
  });
  const dir = `report/umnye-boty/evolve-${cfgName}-s${seed}`;
  fs.mkdirSync(dir, { recursive: true });
  const start: Genome = { weights: [...BASE_WEIGHTS], scale: AHEAD_DEFAULT.scale };
  type Member = { g: Genome; sum: number; n: number; id: string };
  let id = 0;
  const member = (g: Genome): Member => ({ g, sum: 0, n: 0, id: `g${id++}` });
  const pops: Record<Side, Member[]> = {
    ПИРАТЫ: [member(start), ...Array.from({ length: pop - 1 }, () => member(mutate(start, 0.6)))],
    КОМПАНИЯ: [member(start), ...Array.from({ length: pop - 1 }, () => member(mutate(start, 0.6)))],
  };
  // The hall of fame of each side: its champions, the opponents of the other side's genomes.
  const hof: Record<Side, string[]> = { ПИРАТЫ: [], КОМПАНИЯ: [] };
  const save = (g: Genome, name: string) => {
    const file = `${dir}/${name}.json`;
    fs.writeFileSync(file, JSON.stringify({ weights: g.weights, scale: g.scale, horizon: Number(horizon), budget: Number(budget) }));
    return file;
  };
  hof.ПИРАТЫ.push(save(start, 'hof-ПИРАТЫ-0'));
  hof.КОМПАНИЯ.push(save(start, 'hof-КОМПАНИЯ-0'));
  const history: unknown[] = [];
  const started = Date.now();
  const mean = (m: Member) => m.sum / Math.max(1, m.n);
  for (let gen = 0; gen < gens; gen++) {
    const sigma = 0.5 - (0.3 * gen) / Math.max(1, gens - 1);
    const tasks: { side: Side; m: Member; args: string[] }[] = [];
    for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]) {
      const enemy: Side = side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ';
      // The league: the base bot, the newest champion of the other side and a random older one («Перебор» and the base
      // bot lose to every genome ~95 % of the games: they tell the genomes apart badly, so the champions weigh most).
      const h = hof[enemy];
      const older = h.length > 1 ? h[rng.int(h.length - 1)] : h[0];
      const opps = ['base', `ahead:${h[h.length - 1]}`, `ahead:${older}`].join(',');
      for (const m of pops[side]) {
        const file = `${dir}/cand-${m.id}.json`;
        fs.writeFileSync(file, JSON.stringify(m.g));
        tasks.push({ side, m, args: ['--mode', 'fitness', '--genome', file, '--side', side, '--config', cfgName, '--games', games, '--seed', String(seed * 1000 + gen), '--horizon', horizon, '--budget', budget, '--opps', opps, ...(arg('l3', '') ? ['--l3', arg('l3', '')] : [])] });
      }
    }
    const res = await pool<{ fit: number; byOpp: Record<string, number> }>(tasks.map((x) => x.args), jobs);
    const line: string[] = [];
    for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]) {
      tasks.forEach((t, i) => {
        if (t.side !== side) return;
        t.m.sum += res[i].fit;
        t.m.n++;
      });
      // The champion: the best average over all its generations (elites are played again on new seeds each time).
      const ranked = [...pops[side]].sort((a, b) => mean(b) - mean(a));
      const champ = ranked[0];
      hof[side].push(save(champ.g, `hof-${side}-${gen + 1}`));
      const byOpp = res[tasks.findIndex((t) => t.m === champ)].byOpp;
      history.push({ gen, side, champ: champ.g, fit: mean(champ), n: champ.n, byOpp, avg: pops[side].reduce((s, m) => s + mean(m), 0) / pop });
      line.push(`${side}: лучший ${f(mean(champ) * 100)} % (${champ.n} пок.; ${Object.entries(byOpp).map(([k, v]) => `${k.replace(/^ahead:.*hof-/, 'зал ')} ${f(v * 100, 0)}`).join(', ')})`);
      const elite = ranked.slice(0, Math.max(2, Math.floor(pop / 4)));
      const next: Member[] = [...elite];
      while (next.length < pop) {
        const a = elite[rng.int(elite.length)].g;
        const b = elite[rng.int(elite.length)].g;
        next.push(member(mutate({ weights: a.weights.map((x, i) => (rng.next() < 0.5 ? x : b.weights[i])), scale: rng.next() < 0.5 ? a.scale : b.scale }, sigma)));
      }
      pops[side] = next;
    }
    console.log(`поколение ${gen}: ${line.join('; ')}; ${f((Date.now() - started) / 1000, 0)} с`);
    fs.writeFileSync(`${dir}/history.json`, JSON.stringify(history, null, 1));
  }
  // The result: the champion of each side with the best average among those played at least twice.
  const best: Record<string, unknown> = { config: cfgName, names: WEIGHT_NAMES };
  for (const side of ['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]) {
    const ranked = [...pops[side]].filter((m) => m.n >= 2).sort((a, b) => mean(b) - mean(a));
    const c = ranked[0] ?? pops[side][0];
    best[side] = { weights: c.g.weights.map((x) => Math.round(x * 1000) / 1000), scale: Math.round(c.g.scale * 1000) / 1000, horizon: Number(horizon), fit: mean(c), generations: c.n };
  }
  fs.writeFileSync(`${dir}/best.json`, JSON.stringify(best, null, 1));
  console.log(JSON.stringify(best));
}

void main();
