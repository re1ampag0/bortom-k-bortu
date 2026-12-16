// node raster.cjs <width px> <files...> : SVG → PNG next to it
const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const [, , W, ...files] = process.argv; const b = await chromium.launch(); const p = await b.newPage();
  for (const f of files) { const s = fs.readFileSync(f, 'utf8'); const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(s); const w = +W, h = Math.round(w * m[2] / m[1]);
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${w}px;height:${h}px}</style>` + s);
    await p.screenshot({ path: f.replace(/\.svg$/, '.png'), omitBackground: true }); }
  await b.close(); })();
