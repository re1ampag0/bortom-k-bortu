// The flow «Баланс», 27.12 (docs/rules-2/balans-27-12.md): what the bots do with every card of the four decks — played,
// sold, lost otherwise, how long it waits in the hand, and how often its team wins the games where it was played.
//   npx vite-node scripts/card-stats.ts -- [--games 3000] [--seed 1] [--bots base|strong] [--only "Ж:Ядра,Г:Жатва"] [--proby balans] [--jobs 4]
// By the example of timing() in sim-rules2.ts. The table and report/balans/cards-*.json (not in git).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import raw from '../data/game-data.json';
import { botAnswer, botTurn, newBotMemory } from '../src/engine/ai/bot';
import { strongMove } from '../src/engine/ai/strongMove';
import { deckCards, loadGameData } from '../src/engine/data';
import { applyAction, createGame } from '../src/engine/engine';
import { probyData } from '../src/engine/proby';
import { labSeeds } from '../src/engine/sim/lab';
import { RuleError, cardByCode, type Action, type GameState } from '../src/engine/state';
import type { Side } from '../src/engine/types';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
};
const games = Number(arg('games', '3000'));
const seed = Number(arg('seed', '1'));
const bots = arg('bots', 'base');
const proby = arg('proby', '').split(',').filter(Boolean);
const data = probyData(loadGameData(raw), proby);
const SHIPS = ['Ж', 'М', 'И', 'Г'];

export interface CardStat {
  /** Times the card came to the hand of its owner's team; of them played, sold, used up otherwise, still held at the end. */
  got: number;
  played: number;
  sold: number;
  lost: number;
  kept: number;
  /** Own turns (a Reaction: enemy turns) held before it was played or left. */
  waited: number;
  /** Games where the team played it, and of them won. */
  inGames: number;
  won: number;
}
export type Out = { games: number; pirates: number; cards: Record<string, CardStat> };

const keyOf = (code: string) => `${code[0]}:${cardByCode(data, code).name}`;

function play(seeds: number[]): Out {
  const out: Out = { games: 0, pirates: 0, cards: {} };
  const stat = (code: string) => (out.cards[keyOf(code)] ??= { got: 0, played: 0, sold: 0, lost: 0, kept: 0, waited: 0, inGames: 0, won: 0 });
  for (const s of SHIPS) for (const c of deckCards(data, s)) stat(c.code);
  for (const gs of seeds) {
    const mem = newBotMemory(gs ^ 0x2545f491);
    let state: GameState = createGame(data, { seed: gs, proby }).state;
    const held = new Map<string, { side: Side; n: number }>();
    const used = new Set<string>();
    const look = () => {
      const now = new Map<string, Side>();
      for (const x of Object.values(state.ships)) for (const c of [...x.hand, ...x.plans]) now.set(c, x.side);
      return now;
    };
    const enter = (now: Map<string, Side>) => {
      for (const [c, side] of now) {
        if (held.get(c)?.side === side) continue;
        held.set(c, { side, n: 0 });
        stat(c).got++;
      }
    };
    enter(look());
    const apply = (action: Action) => {
      const r = applyAction(state, action, data);
      const played = new Set<string>();
      const sold = new Set<string>();
      if (action.type === 'volley' && action.charge) played.add(action.charge);
      for (const e of r.events) {
        if (e.type === 'cardPlayed' || e.type === 'reaction') played.add(e.card);
        if (e.type === 'sold') sold.add(e.card);
        if (e.type === 'turnEnded') for (const [c, h] of held) if ((cardByCode(data, c).type === 'РЕАКЦИЯ') !== (h.side === e.side)) h.n++;
      }
      state = r.state;
      const now = look();
      for (const [c, h] of [...held]) {
        if (now.get(c) === h.side && !played.has(c) && !sold.has(c)) continue;
        const x = stat(c);
        if (played.has(c)) {
          x.played++;
          x.waited += h.n;
          used.add(`${h.side}|${keyOf(c)}`);
        } else if (sold.has(c)) x.sold++;
        else x.lost++;
        held.delete(c);
      }
      enter(now);
    };
    if (bots === 'strong') {
      for (let i = 0; i < 3000 && !state.winner; i++) apply(strongMove(state, data, { seed: gs + i, msPerMove: 60_000 })!);
    } else {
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
    for (const c of held.keys()) stat(c).kept++;
    out.games++;
    if (state.winner === 'ПИРАТЫ') out.pirates++;
    for (const u of used) {
      const [side, key] = [u.slice(0, u.indexOf('|')), u.slice(u.indexOf('|') + 1)];
      out.cards[key].inGames++;
      if (state.winner === side) out.cards[key].won++;
    }
  }
  return out;
}

const f = (x: number, d = 1) => x.toFixed(d).replace('.', ',');

function print(o: Out): void {
  const p = o.pirates / o.games;
  console.log(`== Карты: ${bots}, ${o.games} партий, сид ${seed}${proby.length ? `, пробы ${proby.join(', ')}` : ''}. Пираты ${f(100 * p)} %`);
  console.log('| Карта | Тип, цена | Экз. | Приходит за партию | Сыграна, % | Продана, % | Иначе ушла, % | Осталась, % | Ждёт ходов | Победа, когда сыграна | К своей стороне |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|');
  const only = arg('only', '').split(',').filter(Boolean);
  const rows = Object.entries(o.cards).filter(([k]) => only.length === 0 || only.includes(k));
  rows.sort((a, b) => a[1].played / a[1].got - b[1].played / b[1].got);
  for (const [k, x] of rows) {
    const own = SHIPS.indexOf(k[0]) < 2 ? p : 1 - p;
    const c = data.decks[k[0]].find((y) => y.name === k.slice(2))!;
    const pct = (n: number) => f((100 * n) / Math.max(1, x.got), 0);
    const win = x.inGames ? (100 * x.won) / x.inGames : 0;
    console.log(`| ${k} | ${c.type.toLowerCase()} ${c.cost}${c.soul ? `+${c.soul} Д` : ''} | ${c.copies} | ${f(x.got / o.games, 2)} | ${pct(x.played)} | ${pct(x.sold)} | ${pct(x.lost)} | ${pct(x.kept)} | ${f(x.waited / Math.max(1, x.played))} | ${f(win, 0)} | ${win >= 100 * own ? '+' : ''}${f(win - 100 * own, 0)} |`);
  }
}

const part = arg('part', '');
if (part) {
  const [i, n] = part.split('/').map(Number);
  fs.writeFileSync(arg('out', ''), JSON.stringify(play(labSeeds(seed, games).filter((_, k) => k % n === i))));
} else {
  const jobs = Number(arg('jobs', '4'));
  fs.mkdirSync('report/balans', { recursive: true });
  const base = `report/balans/cards-${bots}-${games}-s${seed}${proby.map((x) => `-${x}`).join('')}`;
  void Promise.all(Array.from({ length: jobs }, (_, i) => new Promise<Out>((resolve, reject) => {
    const out = `${base}-p${i}.json`;
    const p = spawn('node_modules/.bin/vite-node', ['scripts/card-stats.ts', '--', '--part', `${i}/${jobs}`, '--games', String(games), '--seed', String(seed), '--bots', bots, '--proby', proby.join(','), '--out', out], { stdio: ['ignore', 'ignore', 'inherit'] });
    p.on('close', (code) => (code === 0 ? resolve(JSON.parse(fs.readFileSync(out, 'utf8')) as Out) : reject(new Error(`часть ${i}: код ${code}`))));
  }))).then((parts) => {
    const all = parts[0];
    for (const x of parts.slice(1)) {
      all.games += x.games;
      all.pirates += x.pirates;
      for (const [k, c] of Object.entries(x.cards)) for (const n of Object.keys(c) as (keyof CardStat)[]) all.cards[k][n] += c[n];
    }
    fs.writeFileSync(`${base}.json`, JSON.stringify(all, null, 1));
    print(all);
  });
}
