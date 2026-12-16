// node shot-html.cjs <html> <out.png> [width] [height] [scale]
const { chromium } = require('playwright');
(async () => { const [, , src, out, w = 1123, h = 794, sc = 1] = process.argv;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +sc });
  await p.goto('file://' + src); await p.waitForTimeout(800); await p.screenshot({ path: out, fullPage: true }); await b.close(); })();
