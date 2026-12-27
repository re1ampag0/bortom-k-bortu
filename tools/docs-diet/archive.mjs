// The docs/ diet (docs/integration/docs-diet.md): lists the folders proposed for a GitHub release, with their sizes.
// Without flags it only prints. With --zip it packs each folder from git (git archive) into report/docs-diet/.
// It never deletes and never uploads: both wait for the author's «yes».
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';

const FOLDERS = [
  'docs/mockups/2026-10-26',
  'docs/ui/proto',
  'docs/mockups/menus/previews',
  'docs/mockups/a5/png',
  'docs/mockups/v',
  'docs/mockups/weather-window',
  'docs/ui/look',
  'docs/ui/look2',
  'docs/ui/full',
  'docs/ui/ux',
  'docs/ui/ux2',
  'docs/mockups/menus/artboards',
];
const zip = process.argv.includes('--zip');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 26 });
let total = 0;
if (zip) mkdirSync('report/docs-diet', { recursive: true });
for (const dir of FOLDERS) {
  const files = git('ls-files', '-z', '--', dir).split('\0').filter(Boolean);
  const bytes = files.reduce((n, f) => n + statSync(f).size, 0);
  total += bytes;
  const name = dir.replace(/^docs\//, '').replaceAll('/', '-');
  console.log(`${(bytes / 1e6).toFixed(1).padStart(6)} МБ  ${String(files.length).padStart(4)} файлов  ${dir}${zip ? `  → report/docs-diet/${name}.zip` : ''}`);
  if (zip && files.length) git('archive', '--format=zip', `--output=report/docs-diet/${name}.zip`, 'HEAD', '--', dir);
}
console.log(`${(total / 1e6).toFixed(1).padStart(6)} МБ  всего${zip ? '' : ' (ничего не изменено; --zip — собрать архивы)'}`);
