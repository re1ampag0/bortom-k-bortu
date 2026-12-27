// Screenshots of the UI prototypes. No build step: serves docs/ui/proto/ as static files.
//   node docs/ui/proto/scripts/shoot.mjs --style A [--screen 03-table-my,05-hand] [--size phone,pc,land] [--notch] [--low] [--jpg]
// PNG (full quality, not in git) -> report/ui-proto/<style>/<screen>-<size>[-notch][-low].png
// --jpg also writes a JPEG under 200 KB -> docs/ui/proto/shots/<style>/ (this one goes to git).
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '../../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'PLAN.json'), 'utf8'));
const style = arg('style');
if (!style) { console.error('--style is required'); process.exit(1); }
const onlyScreens = arg('screen') ? String(arg('screen')).split(',') : null;
const onlySizes = arg('size') ? String(arg('size')).split(',') : null;
const notch = !!arg('notch'), low = !!arg('low'), jpg = !!arg('jpg');
const page0 = arg('page', `styles/${(plan.dirs && plan.dirs[style]) || style}/index.html`);

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

let rows = plan.rows.filter((r) => r.style === style);
if (!rows.length) rows = [{ screen: '03-table-my', size: 'phone' }, { screen: '03-table-my', size: 'pc' }];
rows = rows.filter((r) => (!onlyScreens || onlyScreens.includes(r.screen)) && (!onlySizes || onlySizes.includes(r.size)));

const outPng = path.join(REPO, 'report/ui-proto', style);
// favicon and other harmless misses are not errors

const outJpg = path.join(ROOT, 'shots', style);
fs.mkdirSync(outPng, { recursive: true });
if (jpg) fs.mkdirSync(outJpg, { recursive: true });

const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined });
const errors = [];
for (const r of rows) {
  const [w, h] = plan.sizes[r.size];
  const variants = [{ n: false }];
  if (notch && r.size === 'phone') variants.push({ n: true });
  for (const v of variants) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${r.screen}-${r.size}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${r.screen}-${r.size}: ${m.text()}`); });
    const q = new URLSearchParams({ screen: r.screen, ...(v.n ? { notch: '1' } : {}), ...(low ? { q: 'low' } : {}) });
    await page.goto(`${base}${page0}?${q}`);
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 }).catch(() => errors.push(`${r.screen}-${r.size}: not ready`));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    const name = `${r.screen}-${r.size}${v.n ? '-notch' : ''}${low ? '-low' : ''}`;
    const png = path.join(outPng, name + '.png');
    await page.screenshot({ path: png });
    if (jpg) {
      let quality = 82, buf;
      do { buf = await page.screenshot({ type: 'jpeg', quality }); quality -= 8; } while (buf.length > 200_000 && quality > 30);
      fs.writeFileSync(path.join(outJpg, name + '.jpg'), buf);
    }
    console.log('shot', path.relative(REPO, png));
    await ctx.close();
  }
}
await browser.close();
server.close();
if (errors.length) { console.log('ERRORS:\n' + [...new Set(errors)].join('\n')); process.exitCode = 1; }
