// The pictures of «Живое море» (the menu's live sea, wave 2, item 5): own SVG, drawn once and decoded ahead; on screen
// they are still images and only their wrappers move (transform, opacity — docs/mockups/anim/RULES.md).
// The palette follows the tokens of the new look (src/ui/look/tokens.css: night, sea, lamp, parchment); an image cannot
// read CSS variables, so the hex values are the tokens' own. One light — from the top left (docs/art/RULES.md).

/** Deterministic noise: the picture is the same every time (no Math.random). */
const noise = (i: number) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
const f = (v: number) => v.toFixed(1);

export const SEA_W = 800, SEA_H = 450, HORIZON = 0.56;

/** The sky and the still sea under it: dusk with the lamp's warm light low on the left, engraved lines on the water. */
export function skySVG(): string {
  const W = SEA_W, H = SEA_H, hy = H * HORIZON;
  let lines = '';
  // engraved strokes of the far water: short, thin, denser towards the horizon
  for (let i = 0; i < 90; i++) {
    const t = noise(i * 3 + 1), y = hy + 4 + Math.pow(t, 1.8) * (H - hy - 8), x = noise(i * 3 + 2) * W, w = 14 + (y - hy) * 0.35 * (0.6 + noise(i * 3 + 3));
    lines += `<path d="M${f(x)} ${f(y)} q${f(w / 2)} ${f(-1.6 - (y - hy) * 0.01)} ${f(w)} 0" fill="none" stroke="${noise(i + 7) < 0.3 ? '#f3e6c8' : '#0d1c27'}" stroke-width="${f(0.6 + (y - hy) * 0.006)}" opacity="${noise(i + 7) < 0.3 ? '.35' : '.45'}"/>`;
  }
  // far shore: a low cape on the right with a lighthouse, a smaller one on the left
  const cape = `<path d="M560 ${f(hy)} q40 -22 90 -20 q40 -16 80 -6 q30 4 70 18 L800 ${f(hy)} Z" fill="#1d3442"/><path d="M560 ${f(hy)} q40 -22 90 -20 q40 -16 80 -6" fill="none" stroke="#3a5866" stroke-width="1.2"/>`
    + `<g transform="translate(726 ${f(hy - 30)})"><path d="M-3 0 L-2 -22 L2 -22 L3 0 Z" fill="#132531"/><path d="M-2 -22 L2 -22 L2 -16 L-2 -16 Z" fill="#ffd98a"/></g>`
    + `<path d="M0 ${f(hy)} q30 -10 70 -8 q30 -6 60 8 Z" fill="#1d3442"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="lsSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1c27"/><stop offset=".45" stop-color="#1d3442"/><stop offset=".8" stop-color="#4d5f62"/><stop offset="1" stop-color="#c99a5a"/></linearGradient>
<radialGradient id="lsLamp" cx=".16" cy=".9" r=".55"><stop offset="0" stop-color="#ffd98a" stop-opacity=".55"/><stop offset=".4" stop-color="#ffbe5a" stop-opacity=".18"/><stop offset="1" stop-color="#ffbe5a" stop-opacity="0"/></radialGradient>
<linearGradient id="lsSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c6a74"/><stop offset=".35" stop-color="#1d4a55"/><stop offset="1" stop-color="#0d2530"/></linearGradient>
<radialGradient id="lsPath" cx=".18" cy="0" r=".6"><stop offset="0" stop-color="#ffd98a" stop-opacity=".45"/><stop offset=".5" stop-color="#ffd98a" stop-opacity=".1"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${W}" height="${f(hy)}" fill="url(#lsSky)"/><rect width="${W}" height="${f(hy)}" fill="url(#lsLamp)"/>
${cape}
<rect y="${f(hy)}" width="${W}" height="${f(H - hy)}" fill="url(#lsSea)"/>
<rect y="${f(hy)}" width="${W}" height="${f(H - hy)}" fill="url(#lsPath)"/>
${lines}
<path d="M0 ${f(hy)} H${W}" stroke="#f3e6c8" stroke-width=".8" opacity=".45"/>
</svg>`;
}

/** The water of each band (also the band's background below its crests, so the bands leave no gaps). */
export const WAVE_FILL = ['#245a66', '#1a4652', '#123642'];

/**
 * A band of waves: a seamless tile two periods wide (the wrapper slides by one period). Crests lit from the top left —
 * a light line on the left flank, a dark trough under the right one; foam flecks on some crests.
 */
export function waveSVG(k: number): string {
  const P = 400, W = P * 2, H = 60, amp = 4 + k * 3, n = 5 + k, base = 22;
  const col = WAVE_FILL[k], lit = ['#9cc3c8', '#7fa9b0', '#6a9aa2'][k];
  let body = `M0 ${H}`, crest = '', shade = '', foam = '';
  for (let rep = 0; rep < 2; rep++) for (let i = 0; i < n; i++) {
    const w = P / n, x0 = rep * P + i * w, j = noise(i * 5 + k * 31), a = amp * (0.75 + j * 0.5);
    const y0 = base, xm = x0 + w * 0.45, ym = base - a;
    if (rep === 0 && i === 0) body += ` L0 ${y0}`;
    body += ` Q${f(x0 + w * 0.22)} ${f(ym)} ${f(xm)} ${f(ym)} Q${f(x0 + w * 0.7)} ${f(ym)} ${f(x0 + w)} ${f(y0)}`;
    crest += `<path d="M${f(x0 + w * 0.08)} ${f(y0 - a * 0.35)} Q${f(x0 + w * 0.25)} ${f(ym)} ${f(xm)} ${f(ym)}" fill="none" stroke="${lit}" stroke-width="${f(1.2 + k * 0.5)}" stroke-linecap="round"/>`;
    shade += `<path d="M${f(xm + w * 0.05)} ${f(ym + 1)} Q${f(x0 + w * 0.75)} ${f(ym + 2)} ${f(x0 + w * 0.95)} ${f(y0 + 3)}" fill="none" stroke="#07121a" stroke-width="${f(1 + k * 0.4)}" opacity=".35"/>`;
    if (j > 0.45) foam += `<path d="M${f(xm - 6)} ${f(ym + 1)} q3 -2.5 6 -1 q3 -2 6 0.5" fill="none" stroke="#f3e6c8" stroke-width="${f(0.9 + k * 0.3)}" opacity=".8"/>`;
  }
  body += ` L${W} ${H} Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="none"><path d="${body}" fill="${col}"/>${shade}${crest}${foam}</svg>`;
}

/**
 * A cloud, engraved: uneven heaps clipped flat at the bottom, the light rim on the top left, hatching of the shade on the
 * lower right (the print's way of shading), a few loose wisps.
 */
export function cloudSVG(k: number): string {
  const W = 320, H = 110, flat = 84;
  let heaps = '', rims = '', hatch = '', wisps = '';
  const n = 6 + (k % 2);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), mid = 1 - Math.abs(t - 0.45) * 1.6;
    const cx = 34 + t * 252 + (noise(i + k * 9) - 0.5) * 18, r = 14 + Math.max(0, mid) * 26 + noise(i * 2 + k) * 10, cy = flat - r * 0.7;
    heaps += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(r * 1.2)}" ry="${f(r)}"/>`;
    rims += `<path d="M${f(cx - r * 1.12)} ${f(cy + r * 0.15)} A${f(r * 1.2)} ${f(r)} 0 0 1 ${f(cx + r * 0.35)} ${f(cy - r * 0.95)}" fill="none" stroke="#f3e6c8" stroke-width="${f(1 + mid)}" stroke-linecap="round" opacity=".6"/>`;
  }
  for (let y = 40; y < flat; y += 3.2) hatch += `<path d="M0 ${f(y)} H${W}" stroke="#132531" stroke-width=".7" opacity="${f(0.15 + ((y - 40) / (flat - 40)) * 0.35)}"/>`;
  for (let i = 0; i < 3; i++) { const y = flat + 4 + i * 5, x = 50 + noise(i + k * 4) * 120; wisps += `<path d="M${f(x)} ${f(y)} q${f(40 + i * 10)} -3 ${f(90 + i * 20)} 0" fill="none" stroke="#5c6f78" stroke-width="1.4" stroke-linecap="round" opacity=".55"/>`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><linearGradient id="lsC${k}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#9aa8aa"/><stop offset=".5" stop-color="#5d7079"/><stop offset="1" stop-color="#33464f"/></linearGradient><clipPath id="lsK${k}"><rect width="${W}" height="${flat}"/></clipPath><mask id="lsM${k}"><g fill="#fff" clip-path="url(#lsK${k})">${heaps}</g></mask></defs><g mask="url(#lsM${k})"><rect width="${W}" height="${H}" fill="url(#lsC${k})"/>${hatch}</g><g clip-path="url(#lsK${k})">${rims}</g><path d="M22 ${flat} H298" stroke="#2a3c48" stroke-width="1.2" opacity=".5"/>${wisps}</svg>`;
}

/** A glint on the water: a small four-point star of lamp light. */
export function glintSVG(): string {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 16 16" width="16" height="16"><path d="M0 -7 L1.2 -1.2 L7 0 L1.2 1.2 L0 7 L-1.2 1.2 L-7 0 L-1.2 -1.2 Z" fill="#fff3c8"/><circle r="1.6" fill="#ffffff"/></svg>';
}

export const svgUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
