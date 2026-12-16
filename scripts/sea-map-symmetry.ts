// Window «Поле и мир»: checks that a zone map is fair by shape — every adjacency has its mirror pair.
//   npx vite-node scripts/sea-map-symmetry.ts data/maps/archipelago.json
// LR — left/right (Pirates a, i ↔ Company d, l), 180 — turned round, UD — top/bottom. Types are not compared.
import { readFileSync } from 'node:fs';
import { mapOf } from '../src/engine/seaMap';
const file = process.argv[2];
for (const [name, pairs] of [['LR', ['ad', 'bc', 'eh', 'fg', 'il', 'jk', 'mm']], ['180', ['al', 'bk', 'cj', 'di', 'eh', 'fg', 'mm']], ['UD', ['ai', 'bj', 'ck', 'dl', 'ee', 'ff', 'gg', 'hh', 'mm']]] as const) {
  const mir: Record<string, string> = {};
  for (const [x, y] of pairs) { mir[x] = y; mir[y] = x; }
  const m: any = mapOf(JSON.parse(readFileSync(file, 'utf8')));
  const ids = m.cells.map((c: any) => c.id);
  const bad: string[] = [];
  m.cells.forEach((c: any, i: number) => {
    m.adj[i].forEach((j: number) => { if (!m.adj[ids.indexOf(mir[c.id])]?.includes(ids.indexOf(mir[ids[j]]))) bad.push(c.id + ids[j]); });
  });
  console.log(name, 'adjacency bad:', bad.join(',') || 0);
}
