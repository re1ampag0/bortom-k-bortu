// node rects.cjs <k> <selectors...>: bounding boxes
const { chromium } = require('playwright');
(async () => { const [, , k, ...sels] = process.argv; const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 430, height: 932 } });
  await p.goto(`http://127.0.0.1:5199/bortom-k-bortu/koncept/index.html?k=${k}`, { waitUntil: 'networkidle' });
  for (const s of sels) console.log(s, JSON.stringify(await p.$$eval(s, (es) => es.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }))));
  await b.close(); })();
