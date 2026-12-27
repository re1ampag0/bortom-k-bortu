// Guard of the light menu (CI, after `npm run build`): the entry script the menu waits for must not grow back to the
// whole table. Counts the scripts of dist/index.html with everything they import statically, after gzip. The task allows
// 300 KB. 27.12: the menu weighs 248 (the engine grew with the proby); with the table's windows inside it would be about
// 67 more, over the budget.
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const MAX_KB = 280;

const html = readFileSync('dist/index.html', 'utf8');
const read = (f) => readFileSync(join('dist/assets', f));
const queue = [...html.matchAll(/(?:src|href)="([^"]+\.js)"/g)].map((m) => basename(m[1]));
if (!queue.length) {
  console.error('check-menu-size: в dist/index.html нет скрипта (сначала npm run build)');
  process.exit(1);
}
const files = new Set();
while (queue.length) {
  const f = queue.pop();
  if (files.has(f)) continue;
  files.add(f);
  // Static imports of a built chunk: `import{a}from"./x.js"`, `import"./x.js"`, `export*from"./x.js"`; not `import("./x.js")`.
  for (const m of read(f).toString('utf8').matchAll(/(?:\bfrom|\bimport)\s*"\.\/([^"]+\.js)"/g)) queue.push(m[1]);
}
const kb = [...files].reduce((n, f) => n + gzipSync(read(f), { level: 9 }).length, 0) / 1000;
if (kb > MAX_KB) {
  console.error(`Меню потяжелело: ${[...files].join(', ')} — ${kb.toFixed(0)} КБ gzip, больше ${MAX_KB}. Обычно это значит, что меню снова импортирует стол (src/ui/game/…).`);
  process.exit(1);
}
console.log(`check-menu-size: ${kb.toFixed(0)} КБ gzip из ${MAX_KB} — в порядке`);
