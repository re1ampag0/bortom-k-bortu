// node shoot.cjs <k> [pc] [out] : a sketch → PNG (430×932 @2 or 1366×768 @1)
const { chromium } = require('playwright');
(async () => { const [, , k, mode, out] = process.argv, pc = mode === 'pc';
  const b = await chromium.launch(); const p = await b.newPage({ viewport: pc ? { width: 1366, height: 768 } : { width: 430, height: 932 }, deviceScaleFactor: pc ? 1 : 2 });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(`http://127.0.0.1:5199/bortom-k-bortu/koncept/index.html?k=${k}${pc ? '&pc' : ''}`, { waitUntil: 'networkidle' });
  await p.evaluate(() => window.__ready); await p.waitForTimeout(400);
  const f = out || `/home/user/bortom-k-bortu/report/koncept/k${k}${pc ? '-pc' : ''}.png`;
  await p.screenshot({ path: f }); if (errs.length) console.log(errs.join('\n')); console.log(f); await b.close(); })();
