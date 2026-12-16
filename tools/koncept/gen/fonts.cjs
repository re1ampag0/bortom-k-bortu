// node fonts.cjs: which font families the text of each sketch is drawn with (computed style of every text-bearing element)
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); for (const k of [1, 2, 3, 4, 5, 6]) { const p = await b.newPage({ viewport: { width: 430, height: 932 } });
  await p.goto(`http://127.0.0.1:5199/bortom-k-bortu/koncept/index.html?k=${k}`, { waitUntil: 'networkidle' }); await p.evaluate(() => window.__ready);
  const f = await p.evaluate(() => { const c = {}; for (const e of document.querySelectorAll('body *')) { if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const ff = getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim(); c[ff] = (c[ff] || 0) + 1; } return c; });
  console.log('k' + k, JSON.stringify(f)); await p.close(); } await b.close(); })();
