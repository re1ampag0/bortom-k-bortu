// The sea map in the show (wave 2): a move from zone to zone (own, a current, the Sword, Jack; a reef, a shoal, fog,
// wreckage on the way), a fort's shot, a flag over a fort. A port of docs/mockups/anim/level1/play-seamap.js
// (PORTING.md): reference `fn(args)` → `fn(ctx, args)`, RICH → ctx.rich, RUN → ctx.run/ctx.live().
// How: a chart card slides out at the middle of the table — one still picture (own SVG, drawn once per map and decoded
// ahead); only stickers move on it (tokens, wake, fog, sand, flag) — transform and opacity (docs/mockups/anim/RULES.md).
// A reef's or a fort's damage is shown after on the plank, as a hit of the weather. The chart is the table's own card,
// not src/ui/seamap (that is «Поле и мир»'s): the engine's map is only read.
import type { SeaMap } from '../../../engine/seaMap';
import type { Side } from '../../../engine/types';
import { shipData } from '../../../engine/state';
import type { ClipPlayer } from './FxLayer';
import type { FlagClip, FortClip, SeaMoveClip } from './planFx';
import { weatherHit } from './misc';
import {
  A, ABORT, boardH, boardW, burst, bx, clamp, flash, fly, gainKegs, gapBox, hint, mk, payKegs, ring, sideOf, tag, visible, wait,
  type FxCtx, type Pt,
} from './primitives';

/** The map as the chart draws it: zones with their hexes (data/maps). */
interface ChartMap {
  id: string;
  w: number;
  h: number;
  cells: { type: string; label?: string; to: number | null }[];
  hexes: number[][][];
  land?: number[][];
  adj: number[][];
}
/** The sea map of the clip, or null (the usual table, or a map drawn without hexes). */
function chartMapOf(ctx: FxCtx): ChartMap | null {
  const m: SeaMap | undefined = ctx.seaMap?.map;
  return m && m.hexes ? (m as ChartMap) : null;
}
const esc = (s: string) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
const nick = (ctx: FxCtx, code: string) => `«${shipData(ctx.data, code).nick}»`;

const SM_R = 20, SM_HW = Math.sqrt(3) * SM_R;
const smHexCentre = (x: number, y: number): [number, number] => [(x + (y % 2 === 1 ? 0.5 : 0) + 0.5) * SM_HW, SM_R + y * 1.5 * SM_R];
const smSize = (m: ChartMap) => ({ w: (m.w + 0.5) * SM_HW, h: 2 * SM_R + (m.h - 1) * 1.5 * SM_R });
function smCorners(x: number, y: number, r = SM_R): [number, number][] { const [cx, cy] = smHexCentre(x, y); return [0, 1, 2, 3, 4, 5].map((k) => { const a = ((60 * k - 30) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number]; }); }
const SM_ODD = [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]], SM_EVEN = [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];
const smNeighbour = (x: number, y: number, k: number): [number, number] => { const [dx, dy] = (y % 2 === 1 ? SM_ODD : SM_EVEN)[k]; return [x + dx, y + dy]; };
function smZoneCentre(m: ChartMap, z: number): [number, number] { const pts = (m.hexes[z] || []).map(([x, y]) => smHexCentre(x, y)); return [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length]; }
/** Путь по воде от зоны к зоне (кратчайший по соседству): для следа фишки. Движок знает цену хода, не путь. */
function smPath(m: ChartMap, from: number, to: number): number[] {
  if (from === to) return [from];
  const prev = new Map<number, number>([[from, -1]]), q = [from];
  while (q.length) { const z = q.shift()!; for (const n of m.adj[z] || []) if (!prev.has(n)) { prev.set(n, z); if (n === to) { const out = [to]; let k = z; while (k !== -1) { out.unshift(k); k = prev.get(k)!; } return out; } q.push(n); } }
  return [from, to];
}
/** Детерминированный «шум» для неровного края пергамента и пятен (без Math.random: картинка одна и та же). */
const smNoise = (i: number) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

const SM_FILL: Record<string, string> = { sea: 'url(#smSea)', current: 'url(#smSea)', fog: 'url(#smFog)', reef: 'url(#smSea)', shoal: 'url(#smShoal)', fort: 'url(#smSea)', deep: 'url(#smDeep)', wreck: 'url(#smSea)', cove: 'url(#smSea)', island: 'url(#smLand)' };

/** Значок зоны — гравюрный, в духе печатного набора: тонкий контур, штрих, тень снизу-справа (свет сверху слева). */
function smZoneIcon(type: string, x: number, y: number, to: [number, number] | null): string {
  switch (type) {
    case 'reef': return `<g transform="translate(${x} ${y})"><path d="M-13 6 L-9 -3 L-6 2 L-2 -7 L2 1 L5 -4 L9 3 L13 6 Z" fill="#7d6a55" stroke="#3b2e22" stroke-width="1.1" stroke-linejoin="round"/><path d="M-9 -3 L-7.5 1 M-2 -7 L-0.5 -1 M5 -4 L6 1" stroke="#c9b89a" stroke-width="0.9"/><path d="M-12 6 L13 6" stroke="#3b2e22" stroke-width="0.6"/><path d="M-15 9 q4 -2 8 0 t8 0 t8 0 t8 0" fill="none" stroke="#f5f0e2" stroke-width="1.2" opacity=".9"/></g>`;
    case 'shoal': return `<g transform="translate(${x} ${y})" fill="#8a6a3a">${[[-10, 2], [-5, -2], [0, 3], [5, -1], [10, 2], [-2, -5], [7, 5]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.5"/>`).join('')}<path d="M-14 7 q7 -4 14 0 t14 0" fill="none" stroke="#8a6a3a" stroke-width="0.8" stroke-dasharray="2 2"/></g>`;
    case 'fog': return `<g transform="translate(${x} ${y})" fill="none" stroke="#6d7479" stroke-width="1.3" stroke-linecap="round"><path d="M-13 -4 q6 -5 12 0 t12 0"/><path d="M-10 2 q6 -5 12 0 t10 0"/><path d="M-13 8 q6 -5 12 0 t12 0" opacity=".6"/></g>`;
    case 'current': {
      if (!to) return '';
      const dx = to[0] - x, dy = to[1] - y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
      const ax = x - ux * 14, ay = y - uy * 14, bx2 = x + ux * 14, by2 = y + uy * 14, nx = -uy, ny = ux;
      return `<g fill="none" stroke="#2c5d6b" stroke-linecap="round"><path d="M${ax} ${ay} Q${x + nx * 4} ${y + ny * 4} ${bx2} ${by2}" stroke-width="2"/><path d="M${ax + nx * 5} ${ay + ny * 5} Q${x + nx * 8} ${y + ny * 8} ${bx2 + nx * 4 - ux * 4} ${by2 + ny * 4 - uy * 4}" stroke-width="0.8" opacity=".7"/><path d="M${bx2} ${by2} L${bx2 - ux * 7 - uy * 4.5} ${by2 - uy * 7 + ux * 4.5} M${bx2} ${by2} L${bx2 - ux * 7 + uy * 4.5} ${by2 - uy * 7 - ux * 4.5}" stroke-width="2"/></g>`;
    }
    case 'fort': return `<g transform="translate(${x} ${y})"><path d="M-11 9 L-11 -3 L-8 -3 L-8 -6 L-4 -6 L-4 -3 L-1 -3 L-1 -6 L3 -6 L3 -3 L6 -3 L6 -6 L10 -6 L10 -3 L11 -3 L11 9 Z" fill="url(#smStone)" stroke="#3b2e22" stroke-width="1.1" stroke-linejoin="round"/><path d="M-11 3 H11 M-5 -3 V3 M5 -3 V3 M0 3 V9" stroke="#5c4a36" stroke-width="0.6"/><rect x="-2.6" y="4" width="5.2" height="5" rx="2.4" fill="#2e241b"/><path d="M11 -3 L11 9" stroke="#2e241b" stroke-width="1.6" opacity=".45"/><circle cx="-6" cy="0" r="1" fill="#2e241b"/><circle cx="6" cy="0" r="1" fill="#2e241b"/></g>`;
    default: return '';
  }
}
/** Сундук обломков: крышка закрыта (кадр 1) — открытый сундук рисуется отдельной наклейкой. */
function smChest(x: number, y: number) { return `<g transform="translate(${x} ${y})"><path d="M-7 -1 h14 v8 h-14 z" fill="#8a5a2b" stroke="#3b2414" stroke-width="1"/><path d="M-7 -1 q7 -7 14 0" fill="#a06a33" stroke="#3b2414" stroke-width="1"/><path d="M-7 3 h14" stroke="#c8a24a" stroke-width="1"/><rect x="-1.3" y="0" width="2.6" height="3" fill="#e3c46a" stroke="#6b4f1f" stroke-width=".5"/><path d="M-9 9 q3 -2 6 0 t6 0 t6 0" fill="none" stroke="#f5f0e2" stroke-width="1"/></g>`; }
/** Роза ветров — латунь с бликом сверху слева. */
function smCompass(x: number, y: number, r: number) {
  const pts = (_rot: number, len: number, wid: number) => `M0 ${-len} L${wid} 0 L0 ${len} L${-wid} 0 Z`;
  return `<g transform="translate(${x} ${y})"><circle r="${r + 3}" fill="none" stroke="#6b4f1f" stroke-width="1"/><circle r="${r + 1}" fill="none" stroke="url(#smBrass)" stroke-width="2.2"/>${[0, 45].map((a, i) => `<path d="${pts(a, i ? r * 0.62 : r, i ? r * 0.12 : r * 0.18)}" transform="rotate(${a})" fill="url(#smBrass)" stroke="#5a3f14" stroke-width=".7"/><path d="${pts(a + 90, i ? r * 0.62 : r, i ? r * 0.12 : r * 0.18)}" transform="rotate(${a + 90})" fill="#d9c28a" stroke="#5a3f14" stroke-width=".7"/>`).join('')}<path d="M0 ${-r} L${r * 0.18} 0 L0 0 Z" fill="#fff3c4" opacity=".8"/><circle r="2" fill="#5a3f14"/></g>`;
}

/**
 * Картинка карты: пергамент с неровным краем и пятнами, вода по типам зон, суша со штриховкой и двойной береговой
 * линией, пунктир границ зон, гравюрные значки, роза ветров, рамка. Только своя SVG, без фильтров и размытия.
 */
function chartSVG(m: ChartMap, loot: readonly number[]): string {
  const { w, h } = smSize(m), P = 14, W = w + P * 2, H = h + P * 2;
  const at = new Map<string, number>();
  m.hexes.forEach((hs, z) => hs.forEach(([x, y]) => at.set(`${x},${y}`, z)));
    let hexes = '', tints = '', landH = '', beach = '', hills = '', borders = '', coasts = '', coastsIn = '';
  const TINT = ['#ffffff', '#0d4a54', '#ffffff', '#3a6b4f'], TINT_A = [0.12, 0.06, 0.05, 0.05];
  m.hexes.forEach((hs, z) => hs.forEach(([x, y]) => {
    const c = smCorners(x, y, SM_R + 0.6);
    const pts = c.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
    hexes += `<polygon points="${pts}" fill="${SM_FILL[m.cells[z].type] || 'url(#smSea)'}"/>`;
    // зоны различаются лёгким оттенком воды (соседние — разным), граница — пунктир
    tints += `<polygon points="${pts}" fill="${TINT[z % 4]}" opacity="${TINT_A[z % 4]}"/>`;
    const k6 = smCorners(x, y);
    for (let k = 0; k < 6; k++) {
      const [nx, ny] = smNeighbour(x, y, k), other = at.get(`${nx},${ny}`), [p, q] = [k6[k], k6[(k + 1) % 6]];
      const seg = `M${p[0].toFixed(1)} ${p[1].toFixed(1)} L${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
      if (other === undefined) {
        coasts += seg;
        // второй, внутренний штрих береговой линии — гравюрная «волна у берега»
        const [cx, cy] = smHexCentre(x, y); const s = 0.82;
        coastsIn += `M${(cx + (p[0] - cx) * s).toFixed(1)} ${(cy + (p[1] - cy) * s).toFixed(1)} L${(cx + (q[0] - cx) * s).toFixed(1)} ${(cy + (q[1] - cy) * s).toFixed(1)}`;
      } else if (other > z) borders += seg;
    }
  }));
  (m.land || []).forEach(([x, y], i) => {
    const poly = (r: number) => smCorners(x, y, r).map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
    beach += `<polygon points="${poly(SM_R + 1.5)}"/>`;
    landH += `<polygon points="${poly(SM_R - 2.5)}"/>`;
    // холмы гравюрой: два бугорка со штриховкой тени справа (свет сверху слева)
    const [cx, cy] = smHexCentre(x, y), dx = (smNoise(i + 21) - 0.5) * 6;
    hills += `<path d="M${cx - 10 + dx} ${cy + 4} q5 -9 10 0 q4 -6 8 0" fill="none" stroke="#5b4026" stroke-width="1"/><path d="M${cx - 2 + dx} ${cy + 2} l2 2 M${cx + 1 + dx} ${cy} l2 3 M${cx + 6 + dx} ${cy + 1} l1.5 2.5" stroke="#5b4026" stroke-width=".7"/>`;
  });
  const icons = m.cells.map((c, z) => {
    const [cx, cy] = smZoneCentre(m, z);
    return smZoneIcon(c.type, cx, cy - 4, c.to !== null && c.to !== undefined ? smZoneCentre(m, c.to) : null) + (loot.includes(z) ? smChest(cx + 18, cy - 4) : '');
  }).join('');
  // неровный край пергамента
  let edge = '';
  const N = 44;
  for (let i = 0; i < N * 4; i++) {
    const side = Math.floor(i / N), t = (i % N) / N, j = (smNoise(i) - 0.5) * 3.2;
    const [x, y]: number[] = side === 0 ? [t * W, j + 1.5] : side === 1 ? [W - 1.5 + j, t * H] : side === 2 ? [W - t * W, H - 1.5 + j] : [1.5 + j, H - t * H];
    edge += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  edge += 'Z';
  const stains = [0, 1, 2, 3].map((i) => `<ellipse cx="${(0.15 + smNoise(i + 7) * 0.7) * W}" cy="${(0.2 + smNoise(i + 11) * 0.6) * H}" rx="${20 + smNoise(i + 3) * 30}" ry="${14 + smNoise(i + 5) * 18}" fill="url(#smStain)"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
<radialGradient id="smPaper" cx="38%" cy="32%" r="80%"><stop offset="0" stop-color="#f6ead0"/><stop offset=".6" stop-color="#ead7ad"/><stop offset="1" stop-color="#cfb27a"/></radialGradient>
<radialGradient id="smStain" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#a07a3c" stop-opacity=".16"/><stop offset=".7" stop-color="#a07a3c" stop-opacity=".07"/><stop offset="1" stop-color="#a07a3c" stop-opacity="0"/></radialGradient>
<linearGradient id="smSea" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="${h}"><stop offset="0" stop-color="#cfe0d6"/><stop offset="1" stop-color="#a9c7bf"/></linearGradient>
<linearGradient id="smDeep" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="${h}"><stop offset="0" stop-color="#9fbfba"/><stop offset="1" stop-color="#7ea5a3"/></linearGradient>
<linearGradient id="smShoal" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="${h}"><stop offset="0" stop-color="#e8dcb4"/><stop offset="1" stop-color="#d3c08c"/></linearGradient>
<linearGradient id="smFog" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="${h}"><stop offset="0" stop-color="#dfe3df"/><stop offset="1" stop-color="#c3cfcb"/></linearGradient>
<linearGradient id="smLand" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="${h}"><stop offset="0" stop-color="#e2cb93"/><stop offset="1" stop-color="#c3a265"/></linearGradient>
<linearGradient id="smStone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8ccb6"/><stop offset="1" stop-color="#9c8b72"/></linearGradient>
<linearGradient id="smBrass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".35" stop-color="#d9b25a"/><stop offset=".7" stop-color="#a8812e"/><stop offset="1" stop-color="#6b4f1f"/></linearGradient>
<linearGradient id="smShade" x1="0" y1="0" x2="1" y2="1"><stop offset=".55" stop-color="#3b2414" stop-opacity="0"/><stop offset="1" stop-color="#3b2414" stop-opacity=".28"/></linearGradient>
<radialGradient id="smLight" cx="18%" cy="12%" r="70%"><stop offset="0" stop-color="#fffaf0" stop-opacity=".32"/><stop offset="1" stop-color="#fffaf0" stop-opacity="0"/></radialGradient>
<pattern id="smHatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><line x1="0" y1="0" x2="0" y2="5" stroke="#8a6a3a" stroke-width=".8" opacity=".55"/></pattern>
<pattern id="smRipple" width="26" height="12" patternUnits="userSpaceOnUse"><path d="M0 8 q6.5 -4 13 0 t13 0" fill="none" stroke="#ffffff" stroke-width=".7" opacity=".45"/></pattern>
<clipPath id="smClip"><path d="${edge}"/></clipPath>
</defs>
<path d="${edge}" transform="translate(3 4)" fill="#3b2414" opacity=".28"/>
<path d="${edge}" fill="url(#smPaper)"/>
<g clip-path="url(#smClip)">
${stains}
<g transform="translate(${P} ${P})">
<g>${hexes}</g><g>${tints}</g>
<rect x="${-P}" y="${-P}" width="${W}" height="${H}" fill="url(#smRipple)" opacity=".8"/>
<g fill="#ead9a8" stroke="#b39a62" stroke-width=".6" stroke-linejoin="round">${beach}</g>
<g fill="url(#smLand)" stroke="#8a6a3a" stroke-width=".8" stroke-linejoin="round">${landH}</g><g fill="url(#smHatch)">${landH}</g>${hills}
<path d="${coastsIn}" fill="none" stroke="#5b7f86" stroke-width=".8" opacity=".75"/>
<path d="${coasts}" fill="none" stroke="#4a3320" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="${coasts}" fill="none" stroke="#fffaf0" stroke-width="1.2" stroke-linecap="round" opacity=".55" transform="translate(1.1 1.1)"/>
<path d="${borders}" fill="none" stroke="#fffaf0" stroke-width="1.1" opacity=".5" transform="translate(-.9 -.9)"/>
<path d="${borders}" fill="none" stroke="#4f3c26" stroke-width="1.3" stroke-dasharray="4 3" opacity=".85"/>
${icons}
${smCompass(w - 22, 24, 14)}
</g>
<rect width="${W}" height="${H}" fill="url(#smLight)"/><rect width="${W}" height="${H}" fill="url(#smShade)"/>
</g>
<path d="${edge}" fill="none" stroke="#6b4f1f" stroke-width="1.4"/>
<rect x="${P - 6}" y="${P - 6}" width="${w + 12}" height="${h + 12}" fill="none" stroke="#6b4f1f" stroke-width=".8" opacity=".7"/>
</svg>`;
}


/** The picture of the chart for the show: made once per map (and set of wreckage), decoded ahead. */
const SM_CACHE = new Map<string, { img: HTMLImageElement; ready: Promise<unknown> }>();
function chartImage(m: ChartMap, loot: readonly number[]) {
  const key = m.id + '|' + loot.join(',');
  let hit = SM_CACHE.get(key);
  if (!hit) {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(chartSVG(m, loot));
    hit = { img, ready: img.decode().catch(() => {}) };
    SM_CACHE.set(key, hit);
  }
  return hit;
}
/** Decode the chart of this game's map ahead, while nothing plays (RULES.md: prepare before the show). */
export function prepareChart(ctx: FxCtx): void {
  const m = chartMapOf(ctx);
  if (m) chartImage(m, ctx.seaMap?.loot ?? []);
}

interface Token { el: HTMLElement; p: Pt; z: number; hull: HTMLElement; right: boolean }
interface Chart { m: ChartMap; card: HTMLElement; k: number; x0: number; y0: number; cw: number; ch: number; pt: (z: number, i?: number, n?: number) => Pt; icon: (z: number) => Pt; veil: HTMLElement | null; cap: Pt; extras: HTMLElement[]; tokens: Record<string, Token> }

/** The chart card at the middle of the table: its place, its scale, chart coordinates → table coordinates. */
async function chartCard(ctx: FxCtx, m: ChartMap, loot: readonly number[]): Promise<Chart> {
  const { w, h } = smSize(m), P = 14, Wsvg = w + P * 2, Hsvg = h + P * 2;
  const W = boardW(ctx), g = gapBox(ctx);
  // the chart lies in the gap; when it does not fit (a short screen) — over the whole sea under a veil, so the planks do
  // not stick out from under it in pieces; the event's labels — a caption under the chart, not on the ships
  const fits = Math.min(W - 20, 560) * Hsvg / Wsvg + 30 <= g.h;
  const pl = [...ctx.board.querySelectorAll('[data-fx-ship]')].filter(visible).map((el) => bx(ctx, el));
  const fld = fits || !pl.length ? { x: g.x, y: g.y, r: g.x + g.w, b: g.y + g.h } : { x: Math.min(...pl.map((b) => b.x)), y: Math.min(...pl.map((b) => b.y)), r: Math.max(...pl.map((b) => b.r)), b: Math.max(...pl.map((b) => b.b)) };
  const fh = fld.b - fld.y, fcy = fld.y + fh / 2;
  const cw = Math.min(W - 20, 560, ((fh - 30) * Wsvg) / Hsvg), k = cw / Wsvg, ch = Hsvg * k;
  const x0 = (W - cw) / 2, y0 = clamp(fcy - ch / 2 - 12, 4, boardH(ctx) - ch - 4);
  let veil: HTMLElement | null = null;
  if (!fits && pl.length) { veil = mk(ctx, 'smfx-veil', 0, 0); veil.style.width = fld.r - fld.x + 8 + 'px'; veil.style.height = fh + 8 + 'px'; A(ctx, veil, [{ opacity: 0, transform: `translate(${fld.x - 4}px,${fld.y - 4}px)` }, { opacity: 1, transform: `translate(${fld.x - 4}px,${fld.y - 4}px)` }], 260, 0, 'ease-out', 'forwards'); }
  const pic = chartImage(m, loot);
  await pic.ready;
  if (ctx.run !== ctx.live()) throw ABORT;
  const card = mk(ctx, 'smfx-card', 0, 0);
  card.style.width = cw + 'px'; card.style.height = ch + 'px';
  const img = pic.img.cloneNode() as HTMLImageElement; img.alt = ''; img.width = cw; img.height = ch; card.appendChild(img);
  // in a fort's zone the tokens stand right below its sign, else the fort's shot at a ship by its walls is not seen
  const pt = (z: number, i = 0, n = 1): Pt => { const fort = m.cells[z].type === 'fort', [cx0, cy0] = smZoneCentre(m, z), cx = cx0 + (fort ? 27 : 0), cy = cy0 + (fort ? 7 : 0); const d = 12; const off = n <= 1 ? [0, 0] : n === 2 ? [[-d, 0], [d, 0]][i % 2] : [[-d, -d], [d, -d], [-d, d], [d, d]][i % 4]; return { x: x0 + (P + cx + off[0]) * k, y: y0 + (P + cy + off[1]) * k }; };
  A(ctx, card, [{ opacity: 0, transform: `translate(${x0}px,${y0 + 18}px) rotate(-1.2deg) scale(.96)` }, { opacity: 1, transform: `translate(${x0}px,${y0}px) rotate(0deg) scale(1)` }], 380, 0, 'cubic-bezier(.2,.9,.3,1.1)', 'forwards');
  const icon = (z: number): Pt => { const [cx, cy] = smZoneCentre(m, z); return { x: x0 + (P + cx) * k, y: y0 + (P + cy - 4) * k }; };
  return { m, card, k, x0, y0, cw, ch, pt, icon, veil, cap: { x: W / 2, y: Math.min(y0 + ch + 13, boardH(ctx) - 10) }, extras: [], tokens: {} };
}
/** The label of a chart event — a caption under the chart (on parchment), not over the ships and the cells. */
function capTag(ctx: FxCtx, C: Chart, text: string, delay: number, cls = 'sm', dur = 1200) { return tag(ctx, C.cap.x, C.cap.y, text, delay, cls, dur); }
function chartOut(ctx: FxCtx, C: Chart, delay: number) { for (const e of C.extras) A(ctx, e, [{ opacity: 1 }, { opacity: 0 }], 260, delay, 'ease-in', 'forwards'); if (C.veil) A(ctx, C.veil, [{ opacity: 1 }, { opacity: 0 }], 320, delay, 'ease-in', 'forwards'); A(ctx, C.card, [{ opacity: 1, transform: `translate(${C.x0}px,${C.y0}px)` }, { opacity: 0, transform: `translate(${C.x0}px,${C.y0 + 10}px) scale(.985)` }], 320, delay, 'ease-in', 'forwards'); for (const t of Object.values(C.tokens)) A(ctx, t.el, [{ opacity: 1 }, { opacity: 0 }], 260, delay, 'ease-in', 'forwards'); }

/** A ship's sticker for a chart token: bow left, the ship's sail, the team's pennant, the hull cut by the waterline, a shadow to the lower right. */
function smShipSvg(ctx: FxCtx, c: string): string {
  const pir = sideOf(ctx, c) === 'ПИРАТЫ', dark = c === 'Ж', sail = dark ? '#3d3530' : c === 'Г' ? '#8d9a8c' : '#f3e8cc', line = dark ? '#14110f' : '#7a5a2e', flag = pir ? '#8e1f14' : '#24465c';
  return `<svg class="hull" viewBox="0 0 44 36" width="44" height="36" aria-hidden="true"><ellipse cx="25" cy="30" rx="18" ry="3.6" fill="#1d1a16" opacity=".32"/>`
    + `<path d="M3 21 L40 20 L37 27.5 Q22 30.5 9 27.5 Z" fill="#6b4422" stroke="#2a1a0c" stroke-width="1.1" stroke-linejoin="round"/><path d="M6 22.6 H38" stroke="#c8a24a" stroke-width=".9"/><path d="M9 24.6 h2 M15 24.6 h2 M21 24.6 h2 M27 24.6 h2 M33 24.6 h2" stroke="#2a1a0c" stroke-width="1.4"/>`
    + `<path d="M16 21 V3.5 M28 20 V5.5" stroke="#3b2414" stroke-width="1.4"/><path d="M3 21 L13 9" stroke="#3b2414" stroke-width="1"/>`
    + `<path d="M10 6.5 Q16 4.5 22 6.5 L21.2 17 Q16 15 10.8 17 Z" fill="${sail}" stroke="${line}" stroke-width=".8"/><path d="M22.5 8.5 Q28 6.5 33.5 8.5 L32.7 17.6 Q28 15.8 23.3 17.6 Z" fill="${sail}" stroke="${line}" stroke-width=".8"/><path d="M5 19 L12.5 10.5 L13.5 18.5 Z" fill="${sail}" stroke="${line}" stroke-width=".7"/>`
    + `<path d="M11 8 Q16 6.6 21 8" fill="none" stroke="#fffaf0" stroke-width=".7" opacity="${dark ? 0.35 : 0.8}"/><path d="M16 3.5 L25 5.3 L16 7.4 Z" fill="${flag}" stroke="#14110f" stroke-width=".5"/>`
    + `<path d="M0 28.2 Q5 26 10 28.2 T20 28.2 T30 28.2 T40 28.2 T48 28.2 V36 H0 Z" fill="#7fa7a8" opacity=".55"/><path d="M0 28.2 Q5 26 10 28.2 T20 28.2 T30 28.2 T40 28.2" fill="none" stroke="#fbfdf8" stroke-width="1.3" stroke-linecap="round"/><path d="M1 25.5 q2.5 -2.2 5.5 -.4" fill="none" stroke="#fbfdf8" stroke-width="1.2" stroke-linecap="round"/></svg>`;
}

/** The ships' tokens on the chart: where they are in the displayed state; only the sticker moves. */
function chartTokens(ctx: FxCtx, C: Chart, delay: number) {
  const byZone = new Map<number, string[]>();
  for (const c of Object.keys(ctx.display.ships)) { const s = ctx.display.ships[c]; if (!s || s.sunk) continue; byZone.set(s.pos, [...(byZone.get(s.pos) || []), c]); }
  for (const [z, list] of byZone) list.forEach((c, i) => {
    const p = C.pt(z, i, list.length);
    const el = mk(ctx, `smfx-ship ${sideOf(ctx, c) === 'ПИРАТЫ' ? 'p' : 'c'}${ctx.display.ships[c].submerged ? ' under' : ''}`, 0, 0, `${smShipSvg(ctx, c)}<b>${esc(c)}</b>`);
    A(ctx, el, [{ opacity: 0, transform: `translate(${p.x}px,${p.y}px) scale(.6)` }, { opacity: 1, transform: `translate(${p.x}px,${p.y}px) scale(1)` }], 260, delay, 'ease-out', 'forwards');
    C.tokens[c] = { el, p, z, hull: el.firstElementChild as HTMLElement, right: false };
  });
}
const ZONE_WORD: Record<string, string> = { reef: 'риф', shoal: 'мель', fog: 'туман', current: 'течение', fort: 'форт' };
const zoneLabel = (m: ChartMap, z: number) => (m.cells[z] && (m.cells[z].label || ZONE_WORD[m.cells[z].type])) || 'море';

/** The hull turns about: squeezed across and back, twice — the ship ends as it looked (the chart of the show has no axis). */
function turnToken(ctx: FxCtx, tk: Token, t0: number): number {
  const a = tk.right ? -1 : 1;
  A(ctx, tk.hull, [{ transform: `scaleX(${a})` }, { transform: 'scaleX(.1)', offset: 0.5 }, { transform: `scaleX(${-a})` }], 320, t0, 'ease-in-out', 'forwards');
  tk.right = !tk.right;
  return t0 + 700;
}

/** A token sails its path: step by step through the zones' centres, a wake astern, a slight lean. Returns the end. */
let smTop = 1; // the ship that moves stands over the others in its zone of arrival
function sailToken(ctx: FxCtx, C: Chart, ship: string, path: number[], t0: number, perStep: number, reason: string) {
  const tk = C.tokens[ship];
  if (!tk) return t0;
  tk.el.style.zIndex = String(++smTop);
  const pts = path.map((z) => C.pt(z));
  pts[0] = tk.p;
  // ships already in the zone of arrival: all take the zone's places, those standing move aside first
  const to = path[path.length - 1], here = Object.entries(C.tokens).filter(([c, x]) => c !== ship && x.z === to);
  if (here.length) {
    const n = here.length + 1;
    here.forEach(([, x], i) => { const q = C.pt(to, i, n); A(ctx, x.el, [{ transform: `translate(${x.p.x}px,${x.p.y}px)` }, { transform: `translate(${q.x}px,${q.y}px)` }], 300, t0 + perStep * Math.max(0, path.length - 2), 'ease-in-out', 'forwards'); x.p = q; });
    pts[pts.length - 1] = C.pt(to, n - 1, n);
  }
  const kf: Keyframe[] = pts.map((p, i) => { const q = pts[Math.min(i + 1, pts.length - 1)], r0 = pts[Math.max(0, i - 1)]; const dx = (q.x - r0.x) || 1; const lean = Math.max(-7, Math.min(7, dx * 0.06)); return { transform: `translate(${p.x}px,${p.y}px) rotate(${i === 0 || i === pts.length - 1 ? 0 : lean}deg)`, offset: pts.length === 1 ? 0 : i / (pts.length - 1) }; });
  const d = perStep * Math.max(1, pts.length - 1);
  if (pts.length > 1) smCourse(ctx, C, pts, t0, d);
  // the bow along the course: the sticker faces left, towards the right it is turned (squeezed across — like a turn)
  const goRight = pts[pts.length - 1].x - pts[0].x > 4, goLeft = pts[pts.length - 1].x - pts[0].x < -4;
  if ((goRight && !tk.right) || (goLeft && tk.right)) { const a = tk.right ? -1 : 1; A(ctx, tk.hull, [{ transform: `scaleX(${a})` }, { transform: 'scaleX(.1)', offset: 0.5 }, { transform: `scaleX(${-a})` }], 220, t0, 'ease-in-out', 'forwards'); tk.right = !tk.right; }
  A(ctx, tk.el, kf.length > 1 ? kf : [kf[0], kf[0]], d, t0, reason === 'current' ? 'ease-in-out' : 'cubic-bezier(.35,0,.25,1)', 'forwards');
  // the wake: a band of foam astern and spreading «whiskers» — they hold until the token is a step further, then melt
  const J = ctx.rich ? 4 : 1;
  for (let i = 0; i < pts.length - 1; i++) for (let j = 1; j <= J; j++) {
    const a = pts[i], b = pts[i + 1], f = j / (J + 1), x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f + 6, ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    const wk = mk(ctx, 'smfx-wake', 0, 0);
    A(ctx, wk, [{ opacity: 0, transform: `translate(${x}px,${y}px) rotate(${ang}deg) scale(.5,.6)` }, { opacity: 0.95, transform: `translate(${x}px,${y}px) rotate(${ang}deg) scale(1,1)`, offset: 0.12 }, { opacity: 0.8, offset: 0.55 }, { opacity: 0, transform: `translate(${x}px,${y}px) rotate(${ang}deg) scale(1.5,1.6)` }], 1800, t0 + (i + f) * perStep);
    if (ctx.rich) for (const sd of [-1, 1]) {
      const v = mk(ctx, 'smfx-wake v', 0, 0), sp = ang + 180 + sd * 28;
      A(ctx, v, [{ opacity: 0, transform: `translate(${x}px,${y}px) rotate(${sp}deg) translateX(4px)` }, { opacity: 0.75, offset: 0.15 }, { opacity: 0, transform: `translate(${x}px,${y}px) rotate(${sp}deg) translateX(16px)` }], 1500, t0 + (i + f) * perStep + 60);
    }
  }
  tk.p = pts[pts.length - 1];
  tk.z = path[path.length - 1];
  return t0 + d;
}
/** A current: streams along the zone's arrow, then the ship is carried. */
function currentStreams(ctx: FxCtx, C: Chart, from: number, t0: number) {
  const c = C.m.cells[from], to = c && c.to !== null && c.to !== undefined ? c.to : null;
  const a = C.pt(from), b = to !== null ? C.pt(to) : { x: a.x + 30, y: a.y };
  const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, n = ctx.rich ? 5 : 2;
  for (let i = 0; i < n; i++) {
    const s = mk(ctx, 'smfx-stream', 0, 0, '<svg viewBox="0 0 48 10" width="48" height="10"><path d="M2 6 Q14 1 26 5 T46 4" fill="none" stroke="#2c5d6b" stroke-width="2" stroke-linecap="round"/><path d="M8 8 Q18 5 30 7" fill="none" stroke="#ffffff" stroke-width="1" opacity=".8"/></svg>');
    const off = (i - (n - 1) / 2) * 9, nx = -Math.sin(ang * Math.PI / 180) * off, ny = Math.cos(ang * Math.PI / 180) * off;
    const x1 = a.x - (b.x - a.x) * 0.25 + nx, y1 = a.y - (b.y - a.y) * 0.25 + ny, x2 = a.x + (b.x - a.x) * 0.6 + nx, y2 = a.y + (b.y - a.y) * 0.6 + ny;
    A(ctx, s, [{ opacity: 0, transform: `translate(${x1}px,${y1}px) rotate(${ang}deg)` }, { opacity: 0.95, offset: 0.3 }, { opacity: 0, transform: `translate(${x2}px,${y2}px) rotate(${ang}deg)` }], 800, t0 + i * 90, 'linear');
  }
  return t0 + 520;
}
/** A shoal: sand rises from under the keel, the way gets heavy. */
function shoalSand(ctx: FxCtx, C: Chart, p: Pt, t0: number) { for (let i = 0; i < (ctx.rich ? 6 : 2); i++) { const a = (i / 6) * Math.PI * 2, r = 10 + (i % 2) * 6; const s = mk(ctx, 'smfx-sand', 0, 0); A(ctx, s, [{ opacity: 0, transform: `translate(${p.x}px,${p.y}px) scale(.4)` }, { opacity: 0.9, offset: 0.3 }, { opacity: 0, transform: `translate(${p.x + Math.cos(a) * r}px,${p.y + Math.sin(a) * r * 0.6}px) scale(1.5)` }], 900, t0 + i * 60); } capTag(ctx, C, 'Мель', t0 + 100, 'sm', 1100); return t0 + 700; }
/** Fog: two banks drift over the zone, the token pales — it is seen only near. */
function fogBanks(ctx: FxCtx, C: Chart, z: number, tk: Token | undefined, t0: number) {
  const p = C.pt(z);
  for (const [dx, dy, s, d0] of [[-16, -4, 1, 0], [14, 6, 0.85, 140]]) { const f = mk(ctx, 'smfx-fog', 0, 0); A(ctx, f, [{ opacity: 0, transform: `translate(${p.x + dx - 30}px,${p.y + dy}px) scale(${s})` }, { opacity: 0.95, offset: 0.45 }, { opacity: 0.85, transform: `translate(${p.x + dx}px,${p.y + dy}px) scale(${s * 1.08})` }], 1100, t0 + d0, 'ease-out', 'forwards'); }
  if (tk) A(ctx, tk.el, [{ opacity: 1 }, { opacity: 0.5 }], 500, t0 + 400, 'ease-in-out', 'forwards');
  capTag(ctx, C, 'Туман', t0 + 200, 'sm', 1100);
  return t0 + 1000;
}
/** A reef: a blow on the rocks — the token shakes, splinters, a flash. */
function reefHit(ctx: FxCtx, C: Chart, tk: Token, n: number, t0: number) {
  const p = tk.p;
  capTag(ctx, C, `Риф: −${n} Корпус`, t0 + 80, 'sm', 1400);
  smHurt(ctx, C, tk, t0 + 120);
  A(ctx, tk.el, [{ transform: `translate(${p.x}px,${p.y}px)` }, { transform: `translate(${p.x - 3}px,${p.y + 1}px) rotate(-6deg)` }, { transform: `translate(${p.x + 3}px,${p.y}px) rotate(5deg)` }, { transform: `translate(${p.x}px,${p.y}px)` }], 320, t0, 'ease-in-out', 'forwards');
  flash(ctx, p.x, p.y + 4, t0, 0.9);
  smSplash(ctx, p.x + 10, p.y - 4, t0 + 40); smSplash(ctx, p.x - 12, p.y - 2, t0 + 150, 0.8);
  burst(ctx, 'splinter lg', p.x, p.y + 2, t0, ctx.rich ? 11 : 4, 6, 30, 620, -Math.PI / 2, Math.PI * 1.4);
  burst(ctx, 'smfx-spray', p.x, p.y + 4, t0 + 30, ctx.rich ? 8 : 3, 8, 26, 560, -Math.PI / 2, Math.PI);
  return t0 + 520;
}
/** A splash on the chart: white water with a dark outline — read on the chart's light sea; rings spread. */
export function smSplash(ctx: FxCtx, x: number, y: number, delay: number, size = 1): void {
  const s = mk(ctx, 'smfx-splash', 0, 0, '<svg viewBox="0 0 44 34" width="44" height="34"><g fill="#fbfdf8" stroke="#2f5e68" stroke-width="1.2" stroke-linejoin="round"><path d="M22 33 C18 21 13 12 8 5 C15 11 19 17 22 24 C25 17 29 11 36 5 C31 12 26 21 22 33Z"/><path d="M22 30 C21 20 21 10 22 1 C23 10 23 20 22 30Z"/><circle cx="7" cy="17" r="2.6"/><circle cx="37" cy="15" r="2.6"/><circle cx="14" cy="4" r="1.8"/><circle cx="31" cy="3" r="1.8"/></g></svg>');
  A(ctx, s, [{ opacity: 0, transform: `translate(${x}px,${y}px) scale(${0.3 * size})` }, { opacity: 1, transform: `translate(${x}px,${y}px) scale(${size})`, offset: 0.25 }, { opacity: 0, transform: `translate(${x}px,${y - 8}px) scale(${1.2 * size})` }], 800, delay);
  for (const [d0, op, sc] of [[0, 0.95, 1.9], [160, 0.7, 1.4]]) { if (d0 && !ctx.rich) continue; const r = mk(ctx, 'smfx-ripple', 0, 0); A(ctx, r, [{ opacity: op, transform: `translate(${x}px,${y + 12 * size}px) scale(.3)` }, { opacity: 0, transform: `translate(${x}px,${y + 12 * size}px) scale(${sc * size})` }], 1000, delay + d0); }
}
/** A hit on a token: a tongue of fire on the deck holds till the chart goes. */
function smHurt(ctx: FxCtx, C: Chart, tk: Token, delay: number) {
  const p = tk.p, fl = mk(ctx, 'smfx-hurt', 0, 0, '<svg viewBox="0 0 20 26" width="20" height="26"><path d="M10 25 C3 23 2 15 6 10 C6 14 8 15 9 14 C8 9 10 4 14 1 C13 6 17 9 17 15 C17 21 14 24 10 25Z" fill="#e2552f" stroke="#7a1f14" stroke-width=".8"/><path d="M10 24 C7 22 7 18 9 15 C10 18 12 18 12 16 C14 19 13 23 10 24Z" fill="#ffd98a"/></svg>');
  A(ctx, fl, [{ opacity: 0, transform: `translate(${p.x - 6}px,${p.y - 16}px) scale(.3)` }, { opacity: 1, transform: `translate(${p.x - 6}px,${p.y - 16}px) scale(1)`, offset: 0.08 }, { opacity: 0.85, transform: `translate(${p.x - 6}px,${p.y - 17}px) scale(.9,1.08)`, offset: 0.5 }, { opacity: 1, transform: `translate(${p.x - 6}px,${p.y - 16}px) scale(1)` }], 2400, delay, 'ease-in-out', 'forwards');
  C.extras.push(fl);
}
/** The course: in ink over the chart from the token to the zone of arrival, with a head; it goes out after arrival. */
function smCourse(ctx: FxCtx, C: Chart, pts: Pt[], t0: number, d: number) {
  const ox = C.x0, oy = C.y0, sv = mk(ctx, 'smfx-course', 0, 0);
  const pth = pts.map((p, i) => `${i ? 'L' : 'M'}${(p.x - ox).toFixed(1)} ${(p.y - oy + 6).toFixed(1)}`).join(' ');
  const a = pts[pts.length - 2] || pts[0], b = pts[pts.length - 1], ang = Math.atan2(b.y - a.y, b.x - a.x);
  const hx = b.x - ox - Math.cos(ang) * 14, hy = b.y - oy + 6 - Math.sin(ang) * 14, h1 = ang + 2.6, h2 = ang - 2.6;
  sv.innerHTML = `<svg width="${C.cw}" height="${C.ch}" viewBox="0 0 ${C.cw} ${C.ch}"><path d="${pth}" fill="none" stroke="#fffaf0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/><path d="${pth}" fill="none" stroke="#3b2414" stroke-width="1.8" stroke-dasharray="6 5" stroke-linecap="round" stroke-linejoin="round"/><path d="M${(hx + Math.cos(h1) * 9).toFixed(1)} ${(hy + Math.sin(h1) * 9).toFixed(1)} L${hx.toFixed(1)} ${hy.toFixed(1)} L${(hx + Math.cos(h2) * 9).toFixed(1)} ${(hy + Math.sin(h2) * 9).toFixed(1)}" fill="none" stroke="#3b2414" stroke-width="2" stroke-linecap="round"/></svg>`;
  A(ctx, sv, [{ opacity: 0, transform: `translate(${ox}px,${oy}px)` }, { opacity: 1, transform: `translate(${ox}px,${oy}px)`, offset: 0.15 }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: `translate(${ox}px,${oy}px)` }], d + 900, t0 - 300);
}
/** Dark powder smoke: a puff grows and goes up with the wind. */
function smSmoke(ctx: FxCtx, x: number, y: number, delay: number) { const p = mk(ctx, 'smfx-smoke', 0, 0); A(ctx, p, [{ opacity: 0, transform: `translate(${x}px,${y}px) scale(.35)` }, { opacity: 0.9, offset: 0.15 }, { opacity: 0, transform: `translate(${x - 10}px,${y - 18}px) scale(2)` }], 1600, delay); }

/** Wreckage: the chest opens, a glint, kegs of Powder fly to the team's Hold. */
function lootFx(ctx: FxCtx, C: Chart, z: number, side: Side, n: number, t0: number) {
  const [cx, cy] = smZoneCentre(C.m, z), x = C.x0 + (14 + cx + 18) * C.k, y = C.y0 + (14 + cy - 4) * C.k;
  const open = mk(ctx, 'smfx-chest', 0, 0, '<svg viewBox="-12 -14 24 24" width="30" height="30"><path d="M-7 -1 h14 v8 h-14 z" fill="#8a5a2b" stroke="#3b2414" stroke-width="1"/><path d="M-7 -1 L-5 -10 L9 -8 L7 -1 Z" fill="#a06a33" stroke="#3b2414" stroke-width="1"/><circle cx="-2" cy="-2" r="2" fill="#2a241d"/><circle cx="2.5" cy="-2.5" r="2" fill="#2a241d"/><path d="M-7 3 h14" stroke="#c8a24a" stroke-width="1"/></svg>');
  A(ctx, open, [{ opacity: 0, transform: `translate(${x - 15}px,${y - 15}px) scale(.8)` }, { opacity: 1, transform: `translate(${x - 15}px,${y - 15}px) scale(1.12)` }], 300, t0, 'cubic-bezier(.2,.9,.3,1.3)', 'forwards');
  ring(ctx, x, y, t0 + 120, 0.8, '#e0a800');
  burst(ctx, 'gold-dust', x, y - 4, t0 + 150, ctx.rich ? 8 : 3, 4, 20, 700, -Math.PI, 0);
  capTag(ctx, C, `Обломки: +${n} Пороха`, t0 + 200, 'gold', 1500);
  return gainKegs(ctx, side, n, { x, y }, t0 + 450, false);
}

/** A move on the sea map: the chart at the middle of the table, the tokens, the way, the zone of arrival; a reef's damage — then on the plank. */
async function playSeaMove(c: SeaMoveClip, ctx: FxCtx): Promise<void> {
  const m = chartMapOf(ctx);
  if (!m) { await wait(ctx, 300); return; }
  // the wreckage taken in this clip is still on the picture: the chest opens on it
  const lootZone = c.loot > 0 ? c.moves[c.moves.length - 1].to : -1;
  const loot = [...new Set([...(ctx.seaMap?.loot ?? []), ...(lootZone >= 0 ? [lootZone] : [])])].sort((a, b) => a - b);
  const C = await chartCard(ctx, m, loot);
  chartTokens(ctx, C, 120);
  let t = 780;
  const first = c.moves[0];
  hint(ctx, first.reason === 'current' ? 'Течение несёт корабли' : first.reason === 'sword' ? `Меч Тритона толкает ${nick(ctx, first.ship)}` : first.reason === 'jack' ? `${nick(ctx, first.ship)} ускользает` : first.reason === 'whirl' ? `Водоворот затягивает ${nick(ctx, first.ship)}` : first.reason === 'turn' ? `${nick(ctx, first.ship)} разворачивается на месте` : `${nick(ctx, first.ship)} идёт: ${zoneLabel(C.m, first.to)}`);
  if (c.cost) { const tk = C.tokens[first.ship]; if (tk) capTag(ctx, C, `На вёслах −${c.cost} Пороха`, t - 200, 'sm', 1000); payKegs(ctx, c.side, c.cost, t - 200, false); }
  for (const mv of c.moves) {
    const tk = C.tokens[mv.ship];
    // a turn on the spot: the same squeeze of the hull as a change of course
    if (mv.reason === 'turn') { if (tk) t = turnToken(ctx, tk, t); continue; }
    if (mv.reason === 'current') t = currentStreams(ctx, C, mv.from, t);
    const path = mv.reason === 'move' ? smPath(C.m, mv.from, mv.to) : [mv.from, mv.to];
    const shoal = C.m.cells[mv.to].type === 'shoal';
    t = sailToken(ctx, C, mv.ship, path, t, mv.reason === 'current' ? 700 : shoal ? 560 : 420, mv.reason);
    const type = C.m.cells[mv.to].type;
    const hit = c.hits.find((h) => h.ship === mv.ship);
    if (tk && hit) t = reefHit(ctx, C, tk, hit.amount + hit.toHull, t);
    else if (tk && type === 'shoal') t = shoalSand(ctx, C, tk.p, t);
    else if (tk && type === 'fog') t = fogBanks(ctx, C, mv.to, tk, t);
    t += 120;
  }
  if (c.loot > 0) t = Math.max(t, lootFx(ctx, C, c.moves[c.moves.length - 1].to, c.side, c.loot, t));
  chartOut(ctx, C, t + 350);
  let end = t + 700;
  for (const h of c.hits) end = Math.max(end, weatherHit(ctx, h, t + 450, '#7d6a55') + 700);
  await wait(ctx, end);
}

/** A fort fires: a flash at the walls, a ball flies to the ship, splinters; the damage — on the plank. */
async function playFort(c: FortClip, ctx: FxCtx): Promise<void> {
  const m = chartMapOf(ctx);
  if (!m) { await wait(ctx, 300); return; }
  const C = await chartCard(ctx, m, ctx.seaMap?.loot ?? []);
  chartTokens(ctx, C, 120);
  const fz = C.m.cells.findIndex((x) => x.type === 'fort');
  const f = C.icon(fz >= 0 ? fz : 0);
  hint(ctx, 'Форт стреляет по кораблям у своих стен');
  let t = 700;
  c.hits.forEach((h, i) => {
    const tk = C.tokens[h.ship];
    const to = tk ? tk.p : f, t0 = t + i * 700;
    flash(ctx, f.x, f.y - 6, t0, 1.3); smSmoke(ctx, f.x + 6, f.y - 12, t0 + 40); smSmoke(ctx, f.x - 6, f.y - 14, t0 + 120); smSmoke(ctx, f.x + 1, f.y - 20, t0 + 220);
    // a high arc: the ball goes up over the chart and falls on the ship — by the walls the way is short, the arc makes it seen
    const top = Math.min(f.y, to.y) - 70, path = Array.from({ length: 17 }, (_, j) => { const u = j / 16, v = 1 - u; return { x: v * v * f.x + 2 * u * v * (f.x + to.x) / 2 + u * u * to.x, y: v * v * (f.y - 6) + 2 * u * v * top + u * u * to.y }; });
    const ball = mk(ctx, 'ball big', 0, 0);
    fly(ctx, ball, path, 620, t0 + 80, { lift: 0.4 });
    if (ctx.rich) for (const [q, op] of [[1, 0.4], [2, 0.22], [3, 0.12]]) { const gh = mk(ctx, 'ball trail', 0, 0); A(ctx, gh, path.map((p, j) => ({ offset: j / (path.length - 1), opacity: j === path.length - 1 ? 0 : op, transform: `translate(${p.x}px,${p.y}px) scale(${1 - q * 0.18})` })), 620, t0 + 80 + q * 30, 'cubic-bezier(.3,0,.75,1)', 'forwards'); }
    flash(ctx, to.x, to.y, t0 + 700, 1.1); smSplash(ctx, to.x + 12, to.y - 4, t0 + 700); burst(ctx, 'splinter lg', to.x, to.y, t0 + 700, ctx.rich ? 9 : 3, 6, 26, 560); smSmoke(ctx, to.x, to.y - 6, t0 + 740);
    capTag(ctx, C, `Форт: −${h.amount + h.toHull} Корпус`, t0 + 740, 'sm', 1800);
    if (tk) smHurt(ctx, C, tk, t0 + 720);
    if (tk) A(ctx, tk.el, [{ transform: `translate(${to.x}px,${to.y}px)` }, { transform: `translate(${to.x + 3}px,${to.y - 1}px) rotate(6deg)` }, { transform: `translate(${to.x}px,${to.y}px)` }], 300, t0 + 700, 'ease-in-out', 'forwards');
  });
  // smoke over the walls and over the ship holds — the middle of the clip shows the fort fired and hit
  if (ctx.rich) for (let k = 0; k < 3; k++) smSmoke(ctx, f.x + (k - 1) * 8, f.y - 14, 700 + 380 * k + c.hits.length * 200);
  t += c.hits.length * 700 + 1500;
  chartOut(ctx, C, t);
  let end = t + 400;
  for (const h of c.hits) end = Math.max(end, weatherHit(ctx, h, t + 120, '#a3341f') + 700);
  await wait(ctx, end);
}

/** A flag over a fort: a pole, the team's flag goes up and flutters (two frames). */
async function playFlag(c: FlagClip, ctx: FxCtx): Promise<void> {
  const m = chartMapOf(ctx);
  if (!m) { await wait(ctx, 300); return; }
  const C = await chartCard(ctx, m, ctx.seaMap?.loot ?? []);
  chartTokens(ctx, C, 120);
  // the galleon is in the zone of the ship that takes it
  const gz = c.galleon && c.ship ? C.tokens[c.ship]?.z : undefined;
  const fz = gz ?? C.m.cells.findIndex((x) => x.type === 'fort');
  const what = c.galleon ? 'галеоном' : 'фортом';
  const f = C.icon(fz >= 0 ? fz : 0);
  const pir = c.side === 'ПИРАТЫ';
  hint(ctx, `${c.ship ? nick(ctx, c.ship) + ': ' : ''}флаг над ${what} — ${pir ? 'Пираты' : 'Компания'}`);
  const pole = mk(ctx, 'smfx-pole', 0, 0, '<svg viewBox="0 0 6 40" width="8" height="54"><rect x="2" y="0" width="2" height="40" fill="#5a3f14"/><rect x="2" y="0" width="1" height="40" fill="#c8a24a" opacity=".7"/><circle cx="3" cy="1.5" r="2" fill="#e3c46a"/></svg>');
  A(ctx, pole, [{ opacity: 0, transform: `translate(${f.x - 4}px,${f.y - 60}px) scaleY(.2)` }, { opacity: 1, transform: `translate(${f.x - 4}px,${f.y - 60}px) scaleY(1)` }], 300, 450, 'ease-out', 'forwards');
  const cloth = (frame: number) => `<svg viewBox="0 0 26 16" width="36" height="22"><path d="${frame ? 'M0 1 Q7 -1 13 2 T26 2 L26 14 Q19 16 13 13 T0 14 Z' : 'M0 1 Q7 4 13 1 T26 3 L26 15 Q19 12 13 15 T0 14 Z'}" fill="${pir ? '#1f1a17' : '#f3efe4'}" stroke="${pir ? '#0d0b0a' : '#24465c'}" stroke-width=".8"/>${pir ? '<g fill="#efe6d2"><circle cx="11" cy="6.5" r="2.6"/><path d="M6 11 L16 8 M6 8 L16 11" stroke="#efe6d2" stroke-width="1.3"/></g>' : '<path d="M0 8 H26 M10 1 V15" stroke="#b23a2e" stroke-width="2.4"/><path d="M0 8 H26 M10 1 V15" stroke="#24465c" stroke-width=".8"/>'}</svg>`;
  const f1 = mk(ctx, 'smfx-flag', 0, 0, cloth(0)), f2 = mk(ctx, 'smfx-flag', 0, 0, cloth(1));
  const top = `translate(${f.x + 1}px,${f.y - 60}px)`, low = `translate(${f.x + 1}px,${f.y - 20}px)`;
  A(ctx, f1, [{ opacity: 1, transform: low }, { opacity: 1, transform: top }], 850, 700, 'cubic-bezier(.3,0,.3,1)', 'forwards');
  // it flutters: two frames ready-made, swapped by opacity
  for (let k = 0; k < 4; k++) A(ctx, f2, [{ opacity: 0, transform: top }, { opacity: 1, transform: top, offset: 0.3 }, { opacity: 1, transform: top, offset: 0.7 }, { opacity: 0, transform: top }], 320, 1600 + k * 320, 'linear', 'none');
  ring(ctx, f.x + 18, f.y - 49, 1550, 0.9, pir ? '#2a241d' : '#24465c');
  capTag(ctx, C, `Флаг над ${what}: ${pir ? 'Пираты' : 'Компания'}`, 1500, pir ? 'plus' : '', 1500);
  chartOut(ctx, C, 3000);
  A(ctx, pole, [{ opacity: 1 }, { opacity: 0 }], 260, 3000, 'ease-in', 'forwards');
  A(ctx, f1, [{ opacity: 1, transform: top }, { opacity: 0, transform: top }], 260, 3000, 'ease-in', 'forwards');
  await wait(ctx, 3350);
}

export const PLAY_SEAMAP = { seaMove: playSeaMove as unknown as ClipPlayer, fort: playFort as unknown as ClipPlayer, flag: playFlag as unknown as ClipPlayer };
