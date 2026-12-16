const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 430, height: 519 }, deviceScaleFactor: 4 });
  await p.goto('http://127.0.0.1:5199/bortom-k-bortu/koncept/index.html?k=5&flat', { waitUntil: 'networkidle' }); await p.evaluate(() => window.__ready); await p.waitForTimeout(300);
  await p.screenshot({ path: '/home/user/bortom-k-bortu/report/koncept/assets/k5-flat.png', omitBackground: true }); await b.close(); })();
