// Console simulator: npm run sim -- --games 3000 --seed 1 [--variant first] [--nabor mesta,signal] [--map open-sea]
// --nabor — any set of the new mechanics, the words of «?nabor=» on the site (docs/rules-2/nabory-29-12.md); --proby is the same.
// Bots of both teams play by the engine; the result is printed next to the PDF (page 26).
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { PDF_REFERENCES, formatReport, runSims, summarize } from '../src/engine/sim/sim';
import { parseNabor, probyParts } from '../src/engine/proby';
import { isKnownSeaMap } from '../src/engine/seaMaps';
import { seaGameRedesign } from '../src/engine/seaPlay';
import type { Variant } from '../src/engine/state';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

const games = Number(arg('games', '1000'));
const seed = Number(arg('seed', '1'));
const variant = arg('variant', 'standard') as Variant;
const { ids: proby, unknown } = parseNabor(`${arg('nabor', '')},${arg('proby', '')}`);
const map = arg('map', '');
if (unknown.length > 0) {
  console.error(`Таких механик нет: ${unknown.join(', ')}. Список — docs/rules-2/nabory-29-12.md`);
  process.exit(1);
}
if (map && !isKnownSeaMap(map)) {
  console.error(`Такой морской карты нет: ${map}. Есть open-sea, archipelago, fort-strait, hex-windward`);
  process.exit(1);
}
if (!map && probyParts(proby).some((p) => p.sea)) console.warn('Борт и нос, галеон и водоворот есть только на морской карте: добавьте --map open-sea');
if (!Number.isInteger(games) || games < 1 || !Number.isInteger(seed) || !['standard', 'first', 'quick'].includes(variant)) {
  console.error('Использование: npm run sim -- --games 3000 --seed 1 [--variant standard|first|quick] [--nabor mesta,signal] [--map open-sea]');
  process.exit(1);
}

const data = loadGameData(raw);
const started = Date.now();
const result = runSims(data, { games, seed, variant, proby, ...(map ? { redesign: seaGameRedesign(map) } : {}) });
const label = `${games} партий, seed ${seed}, вариант ${variant}${proby.length > 0 ? `, набор ${proby.join(', ')}` : ''}${map ? `, море ${map}` : ''} (${((Date.now() - started) / 1000).toFixed(1)} с)`;
console.log(formatReport(summarize(result), label, PDF_REFERENCES[variant] ?? null));
