// Pre-render print pieces for the concept sketches: icons, charts (JPEG), brass bits. npx vite-node koncept/assets.ts
import fs from 'node:fs';
import path from 'node:path';
import { launch } from '../tools/print/kit';
import { chartSvg, chartPoint } from '../tools/print/map/chart';
import { rasterJpeg } from '../tools/print/map/raster';
import { iconSvg, TONE, ICON_NAMES } from '../tools/print/parts/icons';
import { brassDisc, flag, LOOK } from '../tools/print/parts/tokens-art';
const OUT = '/home/user/bortom-k-bortu/report/koncept/assets';
fs.mkdirSync(OUT + '/ic', { recursive: true });
for (const n of ICON_NAMES) for (const [t, tone] of Object.entries(TONE)) fs.writeFileSync(`${OUT}/ic/${n}-${t}.svg`, iconSvg(n as any, 64, tone).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'));
fs.writeFileSync(OUT + '/look.json', JSON.stringify(LOOK));
const flags = (side: 'pirates' | 'company') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">${flag(side, side === 'pirates' ? 5 : 5, 18, 1, 16, 'f' + side)}</svg>`;
fs.writeFileSync(OUT + '/flag-pirates.svg', flags('pirates')); fs.writeFileSync(OUT + '/flag-company.svg', flags('company'));
fs.writeFileSync(OUT + '/brass-disc.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">${brassDisc(10, 10, 9.5, 2.2)}</svg>`);
const browser = await launch();
async function chart(key: string, w: number, h: number, o: any, dpi = 200) {
  const svg = chartSvg({ style: 'plain', w, h, seed: 11, ...o });
  const res = await rasterJpeg(browser, 'k-' + key, svg, w, h, dpi);
  fs.copyFileSync(res.file, `${OUT}/chart-${key}.jpg`); console.log(key, res.file);
}
const at = (v: any, lon: number, lat: number) => chartPoint(v, lon, lat);
// phone portrait sheet 114 × 247 mm (430 × 932 px at 96/25.4·… — aspect only)
{ const v = { w: 114, h: 247, center: [-72.6, 19.4] as [number, number], mmPerDeg: 15 };
  await chart('phone', v.w, v.h, { ...v, inset: 0, roses: [{ x: 84, y: 150, r: 16 }, { x: 18, y: 214, r: 8 }],
    ships: [{ x: 30, y: 30, s: 0.7 }, { x: 90, y: 228, s: 0.6, flip: true }], serpent: { x: 88, y: 60, s: 0.55, flip: true },
    note: [{ x: 14, y: 180, text: 'здесь Пороху не жалеть', rot: -8 }] }); }
// phone sheet with a torn edge lying on a table (K5)
{ const v = { w: 180, h: 140, center: [-72.8, 19.2] as [number, number], mmPerDeg: 14 };
  await chart('table', v.w, v.h, { ...v, inset: 4, roses: [{ x: 140, y: 40, r: 14 }], ships: [{ x: 40, y: 110, s: 0.6 }], whale: { x: 160, y: 118, s: .5, flip: true },
    folds: { x: [90], y: [70] }, cartouche: { x: 10, y: 8, w: 60, h: 16 } }, 170); }
// landscape for PC 1366 × 768 (aspect)
{ const v = { w: 297, h: 167, center: [-73.2, 19.0] as [number, number], mmPerDeg: 12 };
  await chart('pc', v.w, v.h, { ...v, inset: 0, roses: [{ x: 250, y: 40, r: 18 }, { x: 40, y: 140, r: 9 }], ships: [{ x: 150, y: 30, s: .8 }, { x: 230, y: 140, s: .7, flip: true }],
    serpent: { x: 270, y: 110, s: .7, flip: true }, note: [{ x: 60, y: 120, text: 'здесь Пороху не жалеть', rot: -8 }] }, 150); }
// a small plate background (board), styles of the ships
for (const st of ['pearl', 'revenge', 'endeavour', 'dutch'] as const) {
  const v = { w: 100, h: 70, center: [-72.3 + (st.length % 3) * 0.6, 18.9] as [number, number], mmPerDeg: 16 };
  const svg = chartSvg({ style: st, ...v, seed: 3 + st.length, inset: 0 });
  const res = await rasterJpeg(browser, 'k-plate-' + st, svg, v.w, v.h, 160); fs.copyFileSync(res.file, `${OUT}/plate-${st}.jpg`);
}
await browser.close();
