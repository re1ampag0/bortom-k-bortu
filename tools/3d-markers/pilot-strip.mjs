// The pilot Hull strips for the 3D-printed slider (docs/ideas/3d-markers.md, variant 2): A4 landscape, one strip per ship,
// cells 13 mm at a 14 mm pitch, the number INSIDE the cell (the slider's label covers the space above it), the start
// value marked with a star and a thick frame. Glue on 1.5–2 mm card, cut along the thin grey lines, measure the thickness.
//   node tools/3d-markers/pilot-strip.mjs   → tools/3d-markers/pilot-strip.svg (+ .pdf when Playwright is installed)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(fs.readFileSync(path.join(HERE, '../../data/game-data.json'), 'utf8'));
const PAGE = { w: 297, h: 210 }, STRIP_H = 24, CELL = 13, PITCH = 14, CELL_TOP = 8.5, LABEL_W = 34, X0 = 15, GAP = 12;
const r = n => Math.round(n * 100) / 100;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const out = [];
let y = 22;
for (const ship of data.ships) {
  const n = ship.hull + 1, w = LABEL_W + n * PITCH + 4;
  out.push(`<rect x="${X0}" y="${r(y)}" width="${r(w)}" height="${STRIP_H}" fill="#f1e4c2" stroke="#999" stroke-width=".2"/>`);
  out.push(`<rect x="${X0}" y="${r(y)}" width="4" height="${STRIP_H}" fill="${ship.color}"/>`);
  out.push(`<text x="${X0 + 6}" y="${r(y + 10)}" font-size="4.2" font-weight="700" fill="#2a1c0c">КОРПУС</text>`);
  out.push(`<text x="${X0 + 6}" y="${r(y + 16)}" font-size="3" fill="#2a1c0c">${esc(ship.nick)}</text>`);
  out.push(`<text x="${X0 + 6}" y="${r(y + 21)}" font-size="2.6" font-style="italic" fill="#4f3d28">старт ${ship.hull}</text>`);
  for (let i = 0; i < n; i++) {
    const x = X0 + LABEL_W + i * PITCH, cy = y + CELL_TOP, start = i === ship.hull;
    out.push(`<rect x="${r(x)}" y="${r(cy)}" width="${CELL}" height="${CELL}" rx="1.8" fill="${i === 0 ? '#cfe0de' : '#f7eed6'}" stroke="${start ? ship.color : '#8a6a30'}" stroke-width="${start ? 0.8 : 0.3}"/>`);
    out.push(`<text x="${r(x + CELL / 2)}" y="${r(cy + CELL / 2 + 2.3)}" font-size="6.5" font-weight="700" text-anchor="middle" fill="#2a1c0c">${i}</text>`);
    if (start) out.push(`<text x="${r(x + CELL / 2)}" y="${r(cy - 1.6)}" font-size="4" text-anchor="middle" fill="${ship.color}">★</text>`);
    if (i === 0) out.push(`<text x="${r(x + CELL / 2)}" y="${r(cy - 1.6)}" font-size="2.6" font-style="italic" text-anchor="middle" fill="#4f3d28">тонет</text>`);
  }
  y += STRIP_H + GAP;
}
out.push(`<text x="${X0}" y="${PAGE.h - 12}" font-size="3" fill="#555">Пробные полосы Корпуса под 3D-бегунок. Печатать в масштабе 100 %, наклеить на картон 1,5–2 мм, резать по серым линиям.</text>`);
out.push(`<text x="${X0}" y="${PAGE.h - 7.5}" font-size="3" fill="#555">Проверка масштаба: клетка 13 мм, шаг 14 мм. Толщину полосы измерить и записать в slider.scad (strip_t).</text>`);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.w}mm" height="${PAGE.h}mm" viewBox="0 0 ${PAGE.w} ${PAGE.h}" font-family="DejaVu Sans, Arial, sans-serif">
<rect width="${PAGE.w}" height="${PAGE.h}" fill="#fff"/>
${out.join('\n')}
</svg>
`;
fs.writeFileSync(path.join(HERE, 'pilot-strip.svg'), svg);
try {
  const { chromium } = createRequire(import.meta.url)('playwright'); // the repo's @playwright/test also brings it
  const b = await chromium.launch(), p = await b.newPage();
  await p.setContent(`<style>@page{size:297mm 210mm;margin:0}body{margin:0}</style>${svg}`);
  await p.pdf({ path: path.join(HERE, 'pilot-strip.pdf'), width: '297mm', height: '210mm', printBackground: true });
  await b.close();
} catch (e) { console.log('no PDF (Playwright not available):', e.message); }
console.log('pilot-strip written');
