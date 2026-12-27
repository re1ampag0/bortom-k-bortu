// The pictures of «Живое море» (the menu's live sea, wave 2, item 5): own SVG, drawn once and decoded ahead; on screen
// they are still images and only their wrappers move (transform, opacity — docs/mockups/anim/RULES.md).
// The palette follows the tokens of the new look (src/ui/look/tokens.css: night, sea, lamp, parchment); an image cannot
// read CSS variables, so the hex values are the tokens' own. One light — from the top left (docs/art/RULES.md).

/** Deterministic noise: the picture is the same every time (no Math.random). */
const noise = (i: number) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
const f = (v: number) => v.toFixed(1);

export const SEA_W = 800, SEA_H = 450, HORIZON = 0.56;

/** The sky and the still sea under it: night with the moon high on the left (its light falls from the top left), stars, engraved lines on the water. The capes and the moon are separate stickers (capeSVG, moonSVG): the sky is cropped on a phone, they are not. */
export function skySVG(): string {
  const W = SEA_W, H = SEA_H, hy = H * HORIZON;
  let lines = '', stars = '';
  // engraved strokes of the far water: short, thin, denser towards the horizon
  for (let i = 0; i < 90; i++) {
    const t = noise(i * 3 + 1), y = hy + 4 + Math.pow(t, 1.8) * (H - hy - 8), x = noise(i * 3 + 2) * W, w = 14 + (y - hy) * 0.35 * (0.6 + noise(i * 3 + 3));
    lines += `<path d="M${f(x)} ${f(y)} q${f(w / 2)} ${f(-1.6 - (y - hy) * 0.01)} ${f(w)} 0" fill="none" stroke="${noise(i + 7) < 0.3 ? '#f3e6c8' : '#0d1c27'}" stroke-width="${f(0.6 + (y - hy) * 0.006)}" opacity="${noise(i + 7) < 0.3 ? '.35' : '.45'}"/>`;
  }
  // stars: small crosses and dots, fewer towards the horizon
  for (let i = 0; i < 70; i++) {
    const x = noise(i * 7 + 3) * W, y = Math.pow(noise(i * 7 + 5), 1.6) * hy * 0.8, r = 0.5 + noise(i * 7 + 9) * 1.1, o = 0.35 + noise(i + 41) * 0.5;
    stars += r > 1.25 ? `<path d="M${f(x - r * 2)} ${f(y)} H${f(x + r * 2)} M${f(x)} ${f(y - r * 2)} V${f(y + r * 2)}" stroke="#f3e6c8" stroke-width=".7" opacity="${f(o)}"/>` : `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.6)}" fill="#f3e6c8" opacity="${f(o)}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="lsSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07121a"/><stop offset=".5" stop-color="#132531"/><stop offset=".85" stop-color="#2d4a55"/><stop offset="1" stop-color="#5d7176"/></linearGradient>
<radialGradient id="lsGlow" cx=".18" cy=".12" r=".7"><stop offset="0" stop-color="#ffd98a" stop-opacity=".28"/><stop offset=".45" stop-color="#ffd98a" stop-opacity=".07"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
<linearGradient id="lsSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c6a74"/><stop offset=".35" stop-color="#1d4a55"/><stop offset="1" stop-color="#0d2530"/></linearGradient>
</defs>
<rect width="${W}" height="${f(hy)}" fill="url(#lsSky)"/>${stars}<rect width="${W}" height="${H}" fill="url(#lsGlow)"/>
<rect y="${f(hy)}" width="${W}" height="${f(H - hy)}" fill="url(#lsSea)"/>
${lines}
<path d="M0 ${f(hy)} H${W}" stroke="#f3e6c8" stroke-width=".8" opacity=".45"/>
</svg>`;
}

/** The moon: a disc of lamp light with an engraved shade on its lower right and a soft halo. */
export function moonSVG(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -60 120 120" width="120" height="120"><defs><radialGradient id="lsHalo"><stop offset=".3" stop-color="#ffd98a" stop-opacity=".45"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient><radialGradient id="lsDisc" cx=".38" cy=".34" r=".7"><stop offset="0" stop-color="#fff6d8"/><stop offset=".6" stop-color="#ffe3a0"/><stop offset="1" stop-color="#d9b25a"/></radialGradient><clipPath id="lsMc"><circle r="17"/></clipPath></defs>`
    + `<circle r="58" fill="url(#lsHalo)"/><circle r="17" fill="url(#lsDisc)"/><g clip-path="url(#lsMc)" stroke="#8a6a24" stroke-width=".8" opacity=".45">${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M${-4 + k * 4} 18 L${14 + k * 4} -2"/>`).join('')}</g>`
    + `<circle cx="-5" cy="-3" r="3" fill="#e2c27a" opacity=".55"/><circle cx="6" cy="5" r="2.2" fill="#d4b066" opacity=".5"/><circle r="17" fill="none" stroke="#b8893a" stroke-width=".8" opacity=".7"/></svg>`;
}

/** The moon's path on the water: a column of broken light strokes under the moon, wider towards the viewer. */
export function moonPathSVG(): string {
  const W = 160, H = 300;
  let s = '';
  for (let i = 0; i < 46; i++) {
    const t = i / 45, y = 4 + Math.pow(t, 1.3) * (H - 8), half = 10 + t * 60, x = W / 2 + (noise(i + 3) - 0.5) * 2 * half, w = 6 + t * 26 * (0.5 + noise(i + 11));
    s += `<path d="M${f(x - w / 2)} ${f(y)} q${f(w / 2)} ${f(-1 - t * 2)} ${f(w)} 0" fill="none" stroke="#ffe3a0" stroke-width="${f(0.8 + t * 1.6)}" stroke-linecap="round" opacity="${f(0.75 - t * 0.35)}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="none"><defs><linearGradient id="lsPg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd98a" stop-opacity=".28"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></linearGradient></defs><path d="M${W / 2 - 8} 0 L${W / 2 + 8} 0 L${W} ${H} L0 ${H} Z" fill="url(#lsPg)"/>${s}</svg>`;
}

/** A cape at the edge of the view: a dark headland lit on its top left rim; the right one carries the lighthouse. */
export function capeSVG(right: boolean): string {
  const W = 240, H = 80;
  const land = right ? 'M0 80 Q30 58 70 52 Q100 30 140 28 Q190 24 240 34 L240 80 Z' : 'M240 80 Q200 66 160 62 Q120 48 80 50 Q40 52 0 40 L0 80 Z';
  const rim = right ? 'M10 74 Q34 58 70 52 Q100 30 140 28' : 'M0 40 Q40 52 80 50 Q120 48 160 62';
  const hatch = Array.from({ length: 16 }, (_, k) => `<path d="M${right ? 120 + k * 8 : k * 8} 80 l${right ? 14 : -14} -30" stroke="#07121a" stroke-width=".9" opacity=".5"/>`).join('');
  const light = right ? `<g transform="translate(180 27)"><path d="M-5 0 L-3.5 -34 L3.5 -34 L5 0 Z" fill="#132531" stroke="#07121a" stroke-width=".8"/><path d="M-3.5 -26 H3.5 M-4.2 -16 H4.2 M-4.7 -7 H4.7" stroke="#3a5866" stroke-width="1.4"/><path d="M-4 -34 L0 -40 L4 -34 Z" fill="#07121a"/><rect x="-2.6" y="-33" width="5.2" height="5" fill="#ffd98a"/></g>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><path d="${land}" fill="#132531"/><clipPath id="lsCp${right ? 1 : 0}"><path d="${land}"/></clipPath><g clip-path="url(#lsCp${right ? 1 : 0})">${hatch}</g><path d="${rim}" fill="none" stroke="#5d7a86" stroke-width="1.6" stroke-linecap="round"/>${light}</svg>`;
}

/** The lighthouse's beam: a pale wedge of light (it turns slowly, by transform). */
export function beamSVG(): string {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40" width="200" height="40"><defs><linearGradient id="lsB" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffd98a" stop-opacity=".5"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></linearGradient></defs><path d="M0 20 L200 2 L200 38 Z" fill="url(#lsB)"/></svg>';
}

/** The engraved ripple on a band's own water: thin light and dark strokes, a seamless tile. */
export function rippleSVG(k: number): string {
  const W = 200, H = 60;
  let s = '';
  for (let i = 0; i < 18; i++) {
    const x = noise(i * 3 + k * 17) * W, y = 4 + noise(i * 3 + 1 + k * 17) * (H - 8), w = 10 + noise(i * 3 + 2 + k * 17) * 22, lit = noise(i + k * 5) < 0.35;
    s += `<path d="M${f(x)} ${f(y)} q${f(w / 2)} -2 ${f(w)} 0" fill="none" stroke="${lit ? '#9cc3c8' : '#07121a'}" stroke-width="${f(0.8 + k * 0.25)}" opacity="${lit ? '.45' : '.4'}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

/** Foam at the waterline and at the bow: broken white strokes along the hull. */
export function foamSVG(): string {
  let s = '';
  for (let i = 0; i < 14; i++) { const x = 6 + i * 8.5 + (noise(i + 2) - 0.5) * 4, w = 5 + noise(i + 9) * 6; s += `<path d="M${f(x)} ${f(8 + (noise(i) - 0.5) * 3)} q${f(w / 2)} -2 ${f(w)} 0" fill="none" stroke="#f3e6c8" stroke-width="1.3" stroke-linecap="round" opacity="${f(0.55 + noise(i + 5) * 0.4)}"/>`; }
  s += '<path d="M0 6 q4 -6 10 -3 q4 -4 8 1 M2 11 q5 -3 10 0" fill="none" stroke="#fbf5e7" stroke-width="1.6" stroke-linecap="round"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 16" width="130" height="16">${s}</svg>`;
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
