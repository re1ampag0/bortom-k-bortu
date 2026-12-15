// Window «Поле и мир»: bot games on a map from the editor, in a Web Worker so the page does not freeze. The same engine,
// bots and variant as the demo and scripts/sea-map-sim.ts.
import raw from '../../../data/game-data.json';
import { loadGameData } from '../../engine/data';
import type { SeaMapFile } from '../../engine/seaMap';
import { labData, labSeeds } from '../../engine/sim/lab';
import { playGame, SIDES } from '../../engine/sim/sim';
import type { GameState } from '../../engine/state';
import { registerSeaMap } from '../../engine/seaMaps';
import { seaRedesign } from '../../../scripts/pole-mir-configs';

export interface SeaRunJob {
  file: SeaMapFile;
  variant: string;
  games: number;
  seed: number;
}

export interface SeaRunResult {
  games: number;
  pirates: number;
  draws: number;
  rounds: number;
  firstSink: number;
  noTarget: number;
  /** Entries into each zone per game, by zone index. */
  entries: number[];
}

export type SeaRunReply = { t: 'progress'; done: number } | { t: 'done'; result: SeaRunResult } | { t: 'fail'; message: string };

const post = (msg: SeaRunReply) => (globalThis as unknown as Worker).postMessage(msg);

globalThis.addEventListener('message', (e: MessageEvent<SeaRunJob>) => {
  const job = e.data;
  try {
    const data = labData(loadGameData(raw), []);
    registerSeaMap(job.file);
    const redesign = seaRedesign(job.variant, job.file.id);
    const off = new Set(['trick:regroup']);
    let pirates = 0;
    let draws = 0;
    let rounds = 0;
    let sinkSum = 0;
    let sinkGames = 0;
    let turns = 0;
    let none = 0;
    let entries: number[] = [];
    let done = 0;
    for (const seed of labSeeds(job.seed, job.games)) {
      let sink = 0;
      const was: Record<string, number> = {};
      const onState = (st: GameState) => {
        for (const x of Object.values(st.ships)) {
          if (!x.sunk && was[x.code] !== undefined && was[x.code] !== x.pos) entries[x.pos] = (entries[x.pos] ?? 0) + 1;
          was[x.code] = x.pos;
        }
        if (!sink && Object.values(st.ships).some((x) => x.sunk)) sink = st.round;
      };
      const g = playGame(data, seed, 'standard', onState, { off, redesign });
      if (g.winner === 'ПИРАТЫ') pirates++;
      if (g.winner === 'НИЧЬЯ') draws++;
      rounds += g.rounds;
      if (sink) {
        sinkSum += sink;
        sinkGames++;
      }
      for (const side of SIDES) {
        turns += g.stats[side].counts['team:bf:shipTurns'] ?? 0;
        none += g.stats[side].counts['team:bf:noTarget'] ?? 0;
      }
      if (++done % 10 === 0) post({ t: 'progress', done });
    }
    entries = Array.from(entries, (n) => (n ?? 0) / job.games);
    post({
      t: 'done',
      result: { games: job.games, pirates: pirates / job.games, draws: draws / job.games, rounds: rounds / job.games, firstSink: sinkGames ? sinkSum / sinkGames : 0, noTarget: none / Math.max(1, turns), entries },
    });
  } catch (err) {
    post({ t: 'fail', message: err instanceof Error ? err.message : String(err) });
  }
});
