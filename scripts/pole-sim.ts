// The sea-map mode as the site plays it (rules 0.3 + the map), with or without the proba «pole» (docs/rules-2/pole-zamysel.md).
//   npx vite-node scripts/pole-sim.ts -- --map open-sea [--games 3000] [--seed 1] [--pole] [--no-bow] [--no-mech]
//     [--rake 1] [--galleon 2] [--maelpool 1] [--with balans] [--at galleon=g,m,f,j,i] [--json]
// Several maps: one process a map.
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { SEA_TUNE } from '../src/engine/ai/seaBot';
import { mapOf, type SeaMech } from '../src/engine/seaMap';
import { isHexMap, seaGameRedesign, withPole } from '../src/engine/seaPlay';
import { registerSeaMap, seaMapFile } from '../src/engine/seaMaps';
import { labSeeds } from '../src/engine/sim/lab';
import { playGame, SIDES } from '../src/engine/sim/sim';
import { seaCardByCode, type GameState } from '../src/engine/state';
import { inReach } from '../src/engine/field';

const has = (name: string) => process.argv.includes(`--${name}`);
const arg = (name: string, fallback: string) => (has(name) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const games = Number(arg('games', '3000'));
const seed = Number(arg('seed', '1'));
let id = arg('map', 'open-sea');
if (has('at')) {
  // Other places of a mechanic, for a search: a draft of the map under its own id.
  const [mech, zones] = arg('at', '').split('=');
  const file = structuredClone(seaMapFile(id));
  file.id = id = `${id}-draft`;
  file.pole = zones ? [mech as SeaMech] : [];
  file.mech = { ...file.mech, [mech]: zones.split(zones.includes(';') ? ';' : ',').filter(Boolean) };
  registerSeaMap(file);
}
const redesign = withPole({ ...seaGameRedesign(id), ...(has('pole') ? { pole: true } : {}) })!;
const sea = redesign.field!.sea!;
if (has('no-bow')) delete sea.bow;
if (has('no-mech')) delete sea.mech;
if (has('rake') && sea.bow) sea.bow.rake = Number(arg('rake', '1'));
if (has('galleon')) sea.galleon = Number(arg('galleon', '2'));
if (has('maelpool')) sea.maelpool = Number(arg('maelpool', '1'));
if (has('chase') && sea.bow) sea.bow.chase = Number(arg('chase', '1'));
if (has('no-chase') && sea.bow) delete sea.bow.chase;
// createGame would put back what the switches above took out.
delete redesign.pole;
// --tuneP / --tuneK defence,close,idle — the bot's weights of a side (--tune — of both).
for (const [flag, sides] of [['tune', ['ПИРАТЫ', 'КОМПАНИЯ']], ['tuneP', ['ПИРАТЫ']], ['tuneK', ['КОМПАНИЯ']]] as const) {
  if (!has(flag)) continue;
  const [defence, close, idle] = arg(flag, '').split(',').map(Number);
  for (const side of sides) SEA_TUNE[side] = { defence, close, idle };
}
/** Other proby played together with the map: --with balans. */
const extra = arg('with', '').split(',').filter(Boolean);
const map = mapOf(seaMapFile(id));
const data = loadGameData(raw);

const n: Record<string, number> = {};
const add = (k: string, by = 1) => (n[k] = (n[k] ?? 0) + by);
const zoneTurns = map.cells.map(() => 0);
let turnsSeen = 0;
for (const s of labSeeds(seed, games)) {
  let key = '';
  const looted = new Set<string>();
  let sunk = 0;
  const g = playGame(
    data,
    s,
    'standard',
    (st: GameState) => {
      if (!sunk && Object.values(st.ships).some((x) => x.sunk)) sunk = st.round;
      const k = `${st.round}:${st.active}`;
      if (k === key || st.winner) return;
      key = k;
      for (const x of Object.values(st.ships)) if (x.side === st.active && !x.sunk) zoneTurns[x.pos]++, turnsSeen++;
    },
    {
      redesign,
      ...(extra.length ? { proby: extra } : {}),
      onEvents: (before, action, events) => {
        // «Впустую»: a ship that fired at nobody this turn and has nobody to fire at when it ends («без цели» of the older
        // runs also counts a ship that has just sunk its target).
        if (action?.type === 'endTurn') {
          for (const x of Object.values(before.ships)) {
            if (x.side !== action.side || x.sunk || x.submerged || x.tracks.guns === 0 || (before.turn.volleys[x.code] ?? 0) > 0) continue;
            if (Object.values(before.ships).some((e) => e.side !== x.side && !e.sunk && !e.submerged && inReach(before, x, e))) continue;
            add('впустую');
            if (looted.has(`${before.round}${x.code}`)) add('взяли обломки');
            const key = before.sea?.current ? seaCardByCode(data, before.sea.current).key : '';
            add(`впустую: ${key === 'calm' || key === 'fog' ? `море ${key}` : x.blockaded ? 'блокада' : `р${Math.min(before.round, 4)}`}`);
          }
        }
        // Wreckage taken by the move: a turn without a Volley, but not for nothing.
        if (action?.type === 'bfMove' && events.some((e) => e.type === 'powderGained' && e.reason === 'sea')) looted.add(`${before.round}${action.ship}`);
        for (const e of events) {
          if (e.type === 'seaMoved') add(`${e.reason === 'move' ? 'ход' : e.reason}`);
          else if (e.type === 'seaTurned') add('разворот');
          else if (e.type === 'hit') {
            add('залп');
            if (e.terms.some((t) => t.what === 'в нос')) add('в нос');
            if (!e.terms.some((t) => t.src?.kind === 'diag')) add('в упор');
          } else if (e.type === 'seaEffect' && e.key === 'galleonTaken') add(`флаг галеона ${action && 'side' in action ? action.side : ''}`);
          else if (e.type === 'seaEffect' && e.key === 'fortTaken') add('флаг форта');
        }
      },
    },
  );
  add(`победа ${g.winner}`);
  add('раунд', g.rounds);
  if (sunk) add('потоплений'), add('раунд потопления', sunk);
  for (const side of SIDES) add('ходов', g.stats[side].counts['team:bf:shipTurns'] ?? 0), add('без цели', g.stats[side].counts['team:bf:noTarget'] ?? 0);
}
const f = (x: number, d = 1) => x.toFixed(d).replace('.', ',');
const p = (n['победа ПИРАТЫ'] ?? 0) / games;
const err = 1.96 * Math.sqrt((p * (1 - p)) / games);
const flags = process.argv.slice(process.argv.findIndex((a) => a === '--map')).filter((a) => !['--map', '--json'].includes(a)).join(' ');
console.log(
  `${flags} | П ${f(p * 100)} ±${f(err * 100)} % | ничьи ${f(((n['победа НИЧЬЯ'] ?? 0) / games) * 100)} | раундов ${f(n['раунд'] / games, 2)} | 1-е потопление ${f((n['раунд потопления'] ?? 0) / (n['потоплений'] || 1), 2)} | без цели ${f((n['без цели'] / n['ходов']) * 100)} % | впустую ${f((n['впустую'] / n['ходов']) * 100)} %, из них с обломками ${f(((n['взяли обломки'] ?? 0) / n['ходов']) * 100)} (${Object.keys(n).filter((k) => k.startsWith('впустую:')).sort().map((k) => `${k.slice(9)} ${f((n[k] / n['ходов']) * 100)}`).join(', ')})`,
);
console.log(`   за партию: ${['ход', 'разворот', 'залп', 'в упор', 'в нос', 'флаг галеона ПИРАТЫ', 'флаг галеона КОМПАНИЯ', 'whirl', 'флаг форта', 'sword'].filter((k) => n[k]).map((k) => `${k} ${f(n[k] / games, 2)}`).join(' · ')}`);
if (!isHexMap(id)) console.log(`   где стоят, %: ${map.cells.map((c, i) => `${c.id} ${f((zoneTurns[i] / turnsSeen) * 100, 0)}`).join(' · ')}`);
