// Portrait pictures of the printed cards for the game (wave 4, «карты как печатные»).
// Runs inside a checkout of the print branch (claude/fervent-fermat-pzvh53, PR #100: tools/print and tools/card-art live
// only there) and writes ready webp files into the game's src/ui/art/cards-portrait/:
//   <key>.webp    — the sharp portrait, 400 × 560 (the scene print rasterises to 1000 × 1400), ≤ 60 KB;
//   <key>-g.webp  — the smoked-glass layer, 160 × 224: the same picture blurred, darkened and tinted by print's own glass
//                   algorithm (tools/print/art.ts makeArt) over the whole region the plate may take (from 40 mm down);
//                   the game shows the part under its plate, whatever the plate's height.
// Keys: the card's slug (tools/print/layout.ts slug), legend-<ship>, sea-<key>.
// Run (cloud):  cd <print checkout> && cp <game>/scripts/card-portraits.mts tools/print/_game-portraits.mts &&
//   CHROMIUM_PATH=/opt/pw-browsers/chromium npx vite-node tools/print/_game-portraits.mts -- <game>/src/ui/art/cards-portrait
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
// these resolve inside tools/print/ of the print checkout
import { data, ROOT } from './kit';
import { hasScene, portraitSvg } from './art';
import { CARD, FACE, deckSheets, legendSheets, seaSheets, slug } from './layout';
import { DECK_BAND, DECK_KEY, LEGEND, SEA, TYPE, darken, type CardType, type DeckCode } from './colors';
import { wxSvg } from '../../src/ui/game/art/wx';

const OUT = path.resolve(process.argv.filter((a) => a !== '--').slice(2).find((a) => !a.startsWith('-')) ?? 'out/game-portraits');
const W = 400, H = 560, GW = 160, GH = 224, MAX = 60 * 1024;
fs.mkdirSync(OUT, { recursive: true });

function legendTempSvg(deck: DeckCode): string {
  const ship = { 'Ж': 'Main', 'М': 'Revenge', 'И': 'Endeavour', 'Г': 'Dutchman' }[deck];
  const uri = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(ROOT, `src/ui/game/ship-window/art/${ship}-legend.svg`)).toString('base64');
  const c = DECK_BAND[deck];
  return `<svg viewBox="0 0 200 280" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="lt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset="1" stop-color="${darken(c, .45)}"/></linearGradient><linearGradient id="lb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${darken(c, .45)}"/><stop offset="1" stop-color="${darken(c, .7)}"/></linearGradient></defs>`
    + `<rect width="200" height="280" fill="url(#lb)"/><image href="${uri}" x="0" y="0" width="200" height="166" preserveAspectRatio="xMidYMid slice"/><rect y="126" width="200" height="41" fill="url(#lt)"/><rect y="166" width="200" height="114" fill="url(#lb)"/></svg>`;
}
function seaTempSvg(key: string): string {
  const icon = wxSvg(key, 124, 105).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" x="38" y="14" ');
  return `<svg viewBox="0 0 200 280" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="ss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9dfc2"/><stop offset=".55" stop-color="#d3d9c8"/><stop offset="1" stop-color="#9fc0c4"/></linearGradient><linearGradient id="sw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f7f8e"/><stop offset="1" stop-color="#0e3442"/></linearGradient></defs>`
    + `<rect width="200" height="160" fill="url(#ss)"/><rect y="156" width="200" height="124" fill="url(#sw)"/>${Array.from({ length: 9 }, (_, i) => `<path d="M${-10 + (i % 3) * 14} ${170 + i * 12}q25 -5 50 0t50 0t50 0t50 0t50 0" stroke="#bfe0ea" stroke-width="${(.5 + i * .09).toFixed(2)}" fill="none" opacity="${(.22 + i * .03).toFixed(2)}"/>`).join('')}${icon}</svg>`;
}

interface Job { key: string; svg: string; tint: string; gold: boolean }
const jobs = new Map<string, Job>();
for (const sh of [...deckSheets(data), ...legendSheets(data), ...seaSheets(data)]) for (const it of sh.items) {
  if (it.kind === 'card') {
    const key = slug(it.card.name);
    if (!jobs.has(key) && hasScene(it.card.name)) jobs.set(key, { key, svg: portraitSvg(it.card.name), tint: TYPE[it.card.type as CardType].tint, gold: false });
  } else if (it.kind === 'legend') {
    const key = 'legend-' + DECK_KEY[it.deck];
    jobs.set(key, { key, svg: hasScene(it.card.name) ? portraitSvg(it.card.name) : legendTempSvg(it.deck), tint: LEGEND.glass.lo, gold: true });
  } else if (it.kind === 'sea') {
    const key = 'sea-' + it.card.key;
    jobs.set(key, { key, svg: hasScene(it.card.name) ? portraitSvg(it.card.name) : seaTempSvg(it.card.key), tint: SEA.tint, gold: false });
  }
}
const only = process.env.ONLY?.split(',');
const exe = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const page = await (await browser.newContext({ viewport: { width: 200, height: 280 }, deviceScaleFactor: W / 200 })).newPage();
await page.setContent(`<style>html,body{margin:0;background:#101010}#p{width:200px;height:280px;overflow:hidden}#p>svg{display:block;width:200px;height:280px}</style><div id="p"></div>`);
let total = 0, n = 0;
for (const j of jobs.values()) {
  if (only && !only.includes(j.key)) continue;
  await page.evaluate((s) => { document.getElementById('p')!.innerHTML = s; }, j.svg);
  await page.evaluate(() => Promise.all(Array.from(document.querySelectorAll('image')).map((i) => (i as unknown as HTMLImageElement).decode?.().catch(() => undefined))));
  await page.waitForTimeout(150);
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 280 } });
  const inset = j.gold ? FACE.legend.glass.inset : FACE.glass.inset, bottom = j.gold ? FACE.legend.glass.bottom : FACE.glass.bottom;
  const kx = GW / CARD.w;
  const box = { x: Math.round(inset * kx), y: Math.round(FACE.glass.minTop * kx), w: Math.round((CARD.w - 2 * inset) * kx), h: Math.round((CARD.h - bottom - FACE.glass.minTop) * kx) };
  const res = await page.evaluate(async ({ b64, W, H, GW, GH, box, tintHex, gold, lo, hi, target, gsat, MAX }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, W, H);
    let q = 0.82, sharp = c.toDataURL('image/webp', q);
    while (sharp.length * 0.75 > MAX && q > 0.4) { q -= 0.06; sharp = c.toDataURL('image/webp', q); }
    // the glass layer: print's makeArt glass over the region a plate may take, at a low resolution (it is blurred anyway)
    const s = document.createElement('canvas'); s.width = GW; s.height = GH;
    const sg = s.getContext('2d', { willReadFrequently: true })!; sg.imageSmoothingQuality = 'high'; sg.drawImage(img, 0, 0, GW, GH);
    const bc = document.createElement('canvas'); bc.width = GW; bc.height = GH;
    const bg = bc.getContext('2d', { willReadFrequently: true })!;
    bg.drawImage(s, 0, 0); bg.filter = `blur(${(GW * (gold ? 0.03 : 0.0233)).toFixed(2)}px)`; bg.drawImage(s, 0, 0);
    const src = bg.getImageData(box.x, box.y, box.w, box.h).data, dst = sg.getImageData(box.x, box.y, box.w, box.h), o = dst.data;
    const lin = (v: number) => { const t = v / 255; return t <= 0.03928 ? t / 12.92 : ((t + 0.055) / 1.055) ** 2.4; };
    const luma = (r: number, gr: number, b: number) => 0.2126 * r + 0.7152 * gr + 0.0722 * b;
    if (gold) {
      const hx = (col: string) => [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16)), L0 = hx(lo), L1 = hx(hi);
      let ym = 0, yn = 0; for (let i = 0; i < src.length; i += 16) { ym += luma(src[i], src[i + 1], src[i + 2]); yn++; } ym /= yn * 255;
      for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) {
        const i = (y * box.w + x) * 4, yy = luma(src[i], src[i + 1], src[i + 2]) / 255;
        const t = Math.max(0, Math.min(1, 0.52 + (yy - ym) * 0.55 + 0.22 * (1 - y / box.h) - 0.12 + 0.08 * Math.cos((x / box.w - y / box.h) * Math.PI * 1.6)));
        const p = L0.map((v, k) => v + (L1[k] - v) * t); o[i] = p[0]; o[i + 1] = p[1]; o[i + 2] = p[2];
      }
    } else {
      const tint = [1, 3, 5].map((i) => parseInt(tintHex.slice(i, i + 2), 16));
      const Yt = Math.max(1, luma(tint[0], tint[1], tint[2])), ts = (Math.max(...tint) - Math.min(...tint)) / Math.max(1, ...tint);
      const K = ts < 0.3 ? 0.8 : 0.65, gs = ts < 0.3 ? 1 : gsat, hue = tint.map((v) => v / Yt), FL = 6;
      const px = (i: number, f: number) => { const r = src[i] * f, gr = src[i + 1] * f, b = src[i + 2] * f, m = luma(r, gr, b) * K + FL, p = [r * (1 - K) + hue[0] * m, gr * (1 - K) + hue[1] * m, b * (1 - K) + hue[2] * m], yv = luma(p[0], p[1], p[2]); return p.map((v) => Math.max(0, Math.min(255, yv + (v - yv) * gs))); };
      const lum = (p: number[]) => 0.2126 * lin(Math.min(255, Math.round(p[0]))) + 0.7152 * lin(Math.min(255, Math.round(p[1]))) + 0.0722 * lin(Math.min(255, Math.round(p[2])));
      const BANDS = 10, bh = box.h / BANDS, fb: number[] = [];
      for (let b = 0; b < BANDS; b++) {
        const y0 = Math.floor(b * bh), y1 = Math.min(box.h, Math.ceil((b + 1) * bh));
        const meanAt = (f: number) => { let sm = 0, nn = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < box.w; x += 2) { sm += lum(px((y * box.w + x) * 4, f)); nn++; } return sm / nn; };
        let l = 0.05, h = 3.2;
        if (meanAt(h) > target) { for (let it = 0; it < 16; it++) { const mid = (l + h) / 2; if (meanAt(mid) > target) h = mid; else l = mid; } } else l = h;
        fb.push(l);
      }
      const fAt = (y: number) => { const t = Math.max(0, Math.min(BANDS - 1, y / bh - .5)), i = Math.min(BANDS - 2, Math.floor(t)); return fb[i] + (fb[i + 1] - fb[i]) * (t - i); };
      const cap = 0.085;
      for (let y = 0; y < box.h; y++) for (let x = 0, f = fAt(y); x < box.w; x++) {
        const i = (y * box.w + x) * 4; let p = px(i, f), L = lum(p);
        if (L > cap) { const qq = (cap / L) ** 0.32; p = p.map((v) => v * qq); L = lum(p); }
        o[i] = p[0]; o[i + 1] = p[1]; o[i + 2] = p[2];
      }
    }
    sg.putImageData(dst, box.x, box.y);
    return { sharp: sharp.split(',')[1], glass: s.toDataURL('image/webp', 0.8).split(',')[1], q };
  }, { b64: png.toString('base64'), W, H, GW, GH, box, tintHex: j.tint, gold: j.gold, lo: LEGEND.glass.lo, hi: LEGEND.glass.hi, target: 0.02, gsat: 1.2, MAX });
  const a = Buffer.from(res.sharp, 'base64'), b = Buffer.from(res.glass, 'base64');
  fs.writeFileSync(path.join(OUT, j.key + '.webp'), a); fs.writeFileSync(path.join(OUT, j.key + '-g.webp'), b);
  total += a.length + b.length; n++;
  console.log(`${j.key}: ${(a.length / 1024).toFixed(1)} KB (q ${res.q.toFixed(2)}) + glass ${(b.length / 1024).toFixed(1)} KB`);
}
await browser.close();
console.log(`${n} portraits → ${OUT}, ${(total / 1048576).toFixed(2)} MB`);
