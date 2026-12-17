// The printed ship boards for the game (wave 4, «планшеты как печатные»): each page of the print's 03-planshety.html
// (front «стол капитана» v2 and back «Затонул», tools/print/parts/boards, PR #100) → one webp, plus the places of its cells
// in millimetres (the SVG's data-plate boxes) → src/ui/print-board/plates.json. The live markers lie over the picture.
// Run in a print checkout after `npm run print -- --only 03`:
//   node <game>/scripts/board-portraits.mjs <print checkout> <game>/src
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const [, , printRoot = '.', gameSrc = 'src'] = process.argv;
// BOARD_W=2800 SUFFIX=@2x — the sharp version for a big window and DPR ≥ 2 (srcset in PrintBoard)
const W = +(process.env.BOARD_W || 1400), SUFFIX = process.env.BOARD_SUFFIX || '', SHIPS = ['pearl', 'revenge', 'endeavour', 'dutch'];
const exe = fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {};
const b = await chromium.launch(exe);
const p = await b.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: W / (297 * 96 / 25.4) });
await p.goto('file://' + path.resolve(printRoot, 'out/print/html/03-planshety.html'));
await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
await p.waitForTimeout(500);
const sheets = p.locator('section.sheet');
const n = await sheets.count();
const plates = {};
const outDir = path.resolve(gameSrc, 'ui/art/boards-print');
fs.mkdirSync(outDir, { recursive: true });
for (let i = 0; i < n; i++) {
  const sh = sheets.nth(i);
  const cls = await sh.evaluate((e) => e.querySelector('.v2')?.className ?? '');
  const ship = SHIPS.find((k) => cls.includes('v2-' + k));
  const side = ship ? 'front' : 'back';
  const key = ship ?? SHIPS[Math.floor(i / 2)];
  if (ship) plates[ship] = await sh.evaluate((e) => {
    const out = {};
    for (const el of e.querySelectorAll('svg.v2-svg [data-plate]')) { const bb = el.getBBox(); const k = el.getAttribute('data-plate'); if (!out[k]) out[k] = [+bb.x.toFixed(2), +bb.y.toFixed(2), +bb.width.toFixed(2), +bb.height.toFixed(2)]; }
    return out;
  });
  await sh.scrollIntoViewIfNeeded();
  const png = await sh.screenshot();
  const webp = await p.evaluate(async ([b64, q]) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); return c.toDataURL('image/webp', q).split(',')[1]; }, [png.toString('base64'), W > 2000 ? 0.72 : 0.8]);
  const f = path.join(outDir, `${key}-${side}${SUFFIX}.webp`);
  fs.writeFileSync(f, Buffer.from(webp, 'base64'));
  console.log(path.basename(f), (fs.statSync(f).size / 1024).toFixed(0), 'KB');
}
fs.mkdirSync(path.resolve(gameSrc, 'ui/print-board'), { recursive: true });
fs.writeFileSync(path.resolve(gameSrc, 'ui/print-board/plates.json'), JSON.stringify(plates));
await b.close();
