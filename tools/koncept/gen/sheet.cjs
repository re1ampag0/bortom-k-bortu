// node sheet.cjs [set] [out.png]: the comparison sheet → PNG at 1×
const { chromium } = require('playwright');
(async () => { const [, , set, out] = process.argv; const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 2800, height: 1100 }, deviceScaleFactor: 1 });
  await p.goto(`http://127.0.0.1:5199/bortom-k-bortu/koncept/sheet.html${set ? '?set=' + set : ''}`, { waitUntil: 'networkidle' }); await p.evaluate(() => window.__ready);
  await (await p.$('.sh')).screenshot({ path: out || '/home/user/bortom-k-bortu/report/koncept/sheet.png' }); await b.close(); })();
