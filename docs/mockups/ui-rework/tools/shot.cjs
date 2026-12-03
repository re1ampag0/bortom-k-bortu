// Screenshot of a mock-up page: node shot.cjs file://<abs html> <out.png> <width> <height> [dpr]  (full page)
// In the cloud the project's Playwright does not find its own browser: the system Chromium is used then.
const fs = require('node:fs');
const { chromium } = require('playwright');
(async () => {
  const [, , url, out, w, h, dpr] = process.argv;
  const exe = '/opt/pw-browsers/chromium';
  const b = await chromium.launch(fs.existsSync(exe) ? { executablePath: exe } : {});
  const p = await (await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(dpr || 1) })).newPage();
  await p.goto(url); await p.waitForTimeout(800);
  await p.screenshot({ path: out, fullPage: true }); await b.close();
})();
