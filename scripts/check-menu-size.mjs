// Guard of the light menu (CI, after `npm run build`): the entry script the menu waits for must not grow back to the
// whole table. Fails when dist/index.html's own script is bigger than the budget after gzip.
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const MAX_KB = 300;

const html = readFileSync('dist/index.html', 'utf8');
const entries = [...html.matchAll(/<script[^>]*\ssrc="([^"]+\.js)"/g)].map((m) => basename(m[1]));
if (!entries.length) {
  console.error('check-menu-size: в dist/index.html нет скрипта (сначала npm run build)');
  process.exit(1);
}
const kb = entries.reduce((n, f) => n + gzipSync(readFileSync(join('dist/assets', f)), { level: 9 }).length, 0) / 1000;
if (kb > MAX_KB) {
  console.error(`Меню потяжелело: ${entries.join(', ')} — ${kb.toFixed(0)} КБ gzip, больше ${MAX_KB}. Обычно это значит, что меню снова импортирует стол (src/ui/game/…).`);
  process.exit(1);
}
console.log(`check-menu-size: ${kb.toFixed(0)} КБ gzip из ${MAX_KB} — в порядке`);
