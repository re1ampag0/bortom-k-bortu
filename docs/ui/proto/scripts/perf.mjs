// Frame-rate check of the table screen with CPU slowed down ×4 (Chrome DevTools Protocol).
//   node docs/ui/proto/scripts/perf.mjs [--styles A,B,C] [--sizes phone,pc] [--seconds 10]
// For each style × size × quality (high, low): opens «Стол — мой ход», records every animation frame for N seconds
// while the script plays: ship window opens/closes, a Volley shot, «+3 Пороха», a card window, the sea card.
// Prints a table and writes report/ui-proto/perf.json (not in git).
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '../../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'PLAN.json'), 'utf8'));
const styles = String(arg('styles', 'A,B,C')).split(',');
const sizes = String(arg('sizes', 'phone,pc')).split(',');
const seconds = +arg('seconds', 10);
const VIEW = { phone: [390, 844], pc: [1440, 900], land: [844, 390] };

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const results = [];
for (const style of styles) for (const size of sizes) for (const q of ['high', 'low']) {
  const [w, h] = VIEW[size];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: size === 'pc' ? 1 : 2 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  let bytes = 0; const byType = {};
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const types = {};
  cdp.on('Network.responseReceived', (e) => { types[e.requestId] = e.type; });
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; const t = types[e.requestId] || 'Other'; byType[t] = (byType[t] || 0) + e.encodedDataLength; });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const dir = (plan.dirs && plan.dirs[style]) || style;
  await page.goto(`${base}styles/${dir}/index.html?screen=03-table-my${q === 'low' ? '&q=low' : ''}`, { waitUntil: 'load' });
  await page.waitForSelector('html[data-ready="1"]', { timeout: 30000 });
  const paint = await page.evaluate(() => {
    const p = {}; for (const e of performance.getEntriesByType('paint')) p[e.name] = Math.round(e.startTime); return p;
  });
  const frames = await page.evaluate((sec) => new Promise((done) => {
    const P = window.PROTO, ts = [];
    const script = [
      [200, () => { P.ST.shipCode = 'Ж'; P.setSheet('ship'); }],
      [1600, () => P.setSheet('none')],
      [2000, () => { P.ST.target = 'И'; P.fire(); }],
      [3600, () => P.powderDrop()],
      [6400, () => { P.ST.sel = 1; P.setSheet('card'); }],
      [7800, () => P.setSheet('none')],
      [8200, () => { P.ST.target = 'Г'; P.fire(); }],
      [9200, () => P.setSheet('seacard')],
    ];
    const t0 = performance.now();
    script.forEach(([at, fn]) => setTimeout(fn, at * sec / 10));
    const tick = (t) => { ts.push(t); if (t - t0 < sec * 1000) requestAnimationFrame(tick); else done(ts); };
    requestAnimationFrame(tick);
  }), seconds);
  const d = frames.slice(1).map((t, i) => t - frames[i]);
  const total = frames[frames.length - 1] - frames[0];
  const r = {
    style, size, quality: q,
    fps: +(d.length / (total / 1000)).toFixed(1),
    slow: +(100 * d.filter((x) => x > 33.4).length / d.length).toFixed(1),
    worst: Math.round(Math.max(...d)),
    fcp: paint['first-contentful-paint'] ?? null,
    kb: Math.round(bytes / 1024),
    byType: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, Math.round(v / 1024)])),
  };
  results.push(r);
  console.log(`${style}\t${size}\t${q}\tFPS ${r.fps}\t>33ms ${r.slow}%\tworst ${r.worst}ms\tFCP ${r.fcp}ms\t${r.kb} KB\t${JSON.stringify(r.byType)}`);
  await ctx.close();
}
await browser.close(); server.close();
fs.mkdirSync(path.join(REPO, 'report/ui-proto'), { recursive: true });
fs.writeFileSync(path.join(REPO, 'report/ui-proto/perf.json'), JSON.stringify(results, null, 1));
