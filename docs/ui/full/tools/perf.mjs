// Speed checks of the full UI prototype (RULES §21, task «≤ 3 s on Slow 4G», «≥ 30 fps at CPU ×4»).
// Needs a static server at the repo root: python3 -m http.server 8765 --bind 127.0.0.1
//   [PORT=8766 with tools/serve-gz.mjs = gzip like GitHub Pages] node docs/ui/full/tools/perf.mjs            → table of results (menu load on Slow 4G; fps of menu sea, card sheet, enemy turn)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = `http://127.0.0.1:${process.env.PORT || 8765}/docs/ui/full/`;
const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const rows = [];
async function page(cpu = 4, net = null) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (net) { await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Network.emulateNetworkConditions', net); }
  return { p, ctx };
}
// Slow 4G as in Chrome DevTools: 1.6 Mbps down, 750 kbps up, 562.5 ms latency (×0.9 throughput like the DevTools preset)
const SLOW4G = { offline: false, latency: 562.5, downloadThroughput: 1.6 * 1024 * 1024 / 8 * .9, uploadThroughput: 750 * 1024 / 8 * .9 };
for (const look of ['chart', 'dusk', 'poster']) {
  const { p, ctx } = await page(4, SLOW4G);
  const t0 = Date.now();
  await p.goto(BASE + `app.html?look=${look}#menu`, { waitUntil: 'load' });
  const load = Date.now() - t0;
  await p.evaluate(() => document.fonts.ready);
  const fonts = Date.now() - t0;
  const m = await p.evaluate(() => { const e = performance.getEntriesByType('paint').find(x => x.name === 'first-contentful-paint'); const r = performance.getEntriesByType('resource'); return { fcp: e ? Math.round(e.startTime) : -1, n: r.length + 1, kb: Math.round((r.reduce((s, x) => s + (x.transferSize || 0), 0) + (performance.getEntriesByType('navigation')[0].transferSize || 0)) / 1024) }; });
  rows.push([`Меню (${look}), Slow 4G + CPU×4`, `первая отрисовка ${m.fcp} мс · load ${load} мс · шрифты готовы ${fonts} мс · ${m.n} файлов, ${m.kb} КБ`]);
  await ctx.close();
}
async function fps(url, label, act, ms = 4000, pre = null) {
  const { p, ctx } = await page(4);
  await p.goto(BASE + url, { waitUntil: 'networkidle' }); if (pre) await pre(p); await p.waitForTimeout(600);
  await p.evaluate(() => { window.__fr = []; const f = t => { window.__fr.push(t); if (window.__fr.length < 2000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  if (act) await act(p);
  await p.waitForTimeout(ms);
  const r = await p.evaluate(() => { const f = window.__fr; const d = f.slice(1).map((t, i) => t - f[i]); d.sort((a, b) => a - b); const dur = (f[f.length - 1] - f[0]) / 1000; return { fps: Math.round((f.length - 1) / dur), p95: Math.round(d[Math.floor(d.length * .95)]), worst: Math.round(d[d.length - 1]) }; });
  rows.push([label, `${r.fps} кадров/с · 95 % кадров ≤ ${r.p95} мс · худший ${r.worst} мс`]);
  await ctx.close();
}
for (const look of ['chart', 'dusk', 'poster']) {
  await fps(`app.html?look=${look}#menu`, `Живое море меню (${look}), CPU×4`);
  await fps(`table.html?look=${look}&at=actions`, `Стол: лист карты выезжает (${look}), CPU×4`, async p => { await p.waitForTimeout(200); await p.evaluate(() => openCardSheet('yadra')); }, 1500);
  await fps(`table.html?look=${look}&at=enemy`, `Стол: ход врага, залп, «ответить?» (${look}), CPU×4`, null, 6000);
  // the same with sound: a first touch lets the browser play audio (the touch lands on the round title, which does nothing)
  await fps(`table.html?look=${look}&at=enemy`, `То же со звуком (${look}), CPU×4`, null, 6000, async p => { await p.touchscreen.tap(60, 25); });
}
await b.close();
console.log('| Замер | Результат |\n|---|---|\n' + rows.map(r => `| ${r[0]} | ${r[1]} |`).join('\n'));
