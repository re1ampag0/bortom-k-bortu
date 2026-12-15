// «Фичи онлайн 2», item 6: the icons of the site installed on a phone, drawn here (no pictures of others): two ships
// broadside to broadside at night, the smoke of a Volley between them, a brass edge. Writes public/icons/icon.svg and
// the PNGs: 192 and 512 («any», rounded corners), 512 «maskable» (full bleed, the picture inside the safe 80 %),
// 180 for iPhone (apple-touch-icon, full bleed). Run: node scripts/pwa-icons.mjs
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

/** One ship facing right; the other one is its mirror. Waterline at y 368. */
const SHIP = `
  <g>
    <path d="M118 150 L118 326 M168 128 L168 326 M214 162 L214 326" stroke="#2a1a0e" stroke-width="7" stroke-linecap="round"/>
    <path d="M214 162 L262 300" stroke="#2a1a0e" stroke-width="5" stroke-linecap="round"/>
    <g fill="url(#sail)" stroke="#8a7458" stroke-width="2.5">
      <path d="M92 168 Q118 160 144 168 Q140 194 144 220 Q118 212 92 220 Q96 194 92 168 Z"/>
      <path d="M88 230 Q118 222 148 230 Q143 260 148 290 Q118 282 88 290 Q93 260 88 230 Z"/>
      <path d="M138 146 Q168 138 198 146 Q193 176 198 206 Q168 198 138 206 Q143 176 138 146 Z"/>
      <path d="M134 216 Q168 208 202 216 Q196 250 202 284 Q168 276 134 284 Q140 250 134 216 Z"/>
      <path d="M192 182 Q214 176 236 182 Q232 206 236 230 Q214 224 192 230 Q196 206 192 182 Z"/>
      <path d="M218 238 L218 300 L258 300 Z"/>
    </g>
    <path d="M110 140 L132 146 L110 152 Z M160 118 L184 124 L160 130 Z" fill="#9a1f16"/>
    <path d="M58 296 L104 296 L104 318 L58 318 Z" fill="url(#hull)" stroke="#1a0f07" stroke-width="3"/>
    <path d="M52 318 L262 318 Q256 352 226 370 L86 370 Q62 352 52 318 Z" fill="url(#hull)" stroke="#1a0f07" stroke-width="3.5"/>
    <path d="M56 330 L258 330" stroke="#c9a04a" stroke-width="4"/>
    <g fill="#1a0f07" stroke="#c9a04a" stroke-width="1.6">
      <rect x="96" y="337" width="11" height="10" rx="1.5"/><rect x="128" y="337" width="11" height="10" rx="1.5"/>
      <rect x="160" y="337" width="11" height="10" rx="1.5"/><rect x="192" y="337" width="11" height="10" rx="1.5"/>
      <rect x="224" y="337" width="11" height="10" rx="1.5"/>
    </g>
  </g>`;

function art() {
  return `
  <g>
    ${SHIP}
    <use href="#ship" transform="translate(512 0) scale(-1 1)"/>
    <g fill="#f4efe6">
      <circle cx="256" cy="330" r="20" opacity=".92"/><circle cx="240" cy="312" r="15" opacity=".85"/>
      <circle cx="274" cy="310" r="16" opacity=".85"/><circle cx="256" cy="292" r="13" opacity=".7"/>
      <circle cx="262" cy="272" r="9" opacity=".5"/>
    </g>
    <circle cx="256" cy="334" r="7" fill="#ffd36b"/>
    <path d="M40 384 Q76 372 112 384 T184 384 T256 384 T328 384 T400 384 T472 384" fill="none" stroke="#7fb2c2" stroke-width="5" stroke-linecap="round" opacity=".75"/>
    <path d="M70 410 Q106 398 142 410 T214 410 T286 410 T358 410 T430 410" fill="none" stroke="#7fb2c2" stroke-width="4" stroke-linecap="round" opacity=".45"/>
  </g>`;
}

const DEFS = `
  <defs>
    <radialGradient id="sky" cx="50%" cy="38%" r="70%">
      <stop offset="0" stop-color="#2f5a6c"/><stop offset=".6" stop-color="#1b3440"/><stop offset="1" stop-color="#101e25"/>
    </radialGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16303b"/><stop offset="1" stop-color="#0b161b"/></linearGradient>
    <linearGradient id="hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4526"/><stop offset="1" stop-color="#3a2414"/></linearGradient>
    <linearGradient id="sail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d8c9a8"/><stop offset=".5" stop-color="#f6eedb"/><stop offset="1" stop-color="#d8c9a8"/></linearGradient>
  </defs>`;

/** The mirrored ship needs the first one under an id: the art draws it once inside <g id="ship">. */
const withId = (s) => s.replace('<g>\n    <path d="M118', '<g id="ship">\n    <path d="M118');

/** «any»: a rounded plate with a brass edge; «full»: the whole square, the picture scaled into the safe zone. */
export function iconSvg(kind) {
  const body = withId(art());
  if (kind === 'any') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${DEFS}
  <rect x="8" y="8" width="496" height="496" rx="104" fill="url(#sky)"/>
  <path d="M8 344 H504 V400 Q504 504 400 504 H112 Q8 504 8 400 Z" fill="url(#sea)"/>
  <g transform="translate(256 256) scale(.92) translate(-256 -262)">${body}</g>
  <rect x="20" y="20" width="472" height="472" rx="94" fill="none" stroke="#c9a04a" stroke-width="8"/>
</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${DEFS}
  <rect width="512" height="512" fill="url(#sky)"/>
  <rect y="330" width="512" height="182" fill="url(#sea)"/>
  <g transform="translate(256 256) scale(.78) translate(-256 -262)">${body}</g>
</svg>`;
}

const OUT = new URL('../public/icons/', import.meta.url);

async function main() {
  await writeFile(new URL('icon.svg', OUT), iconSvg('any'));
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const shots = [
    ['icon-192.png', 'any', 192],
    ['icon-512.png', 'any', 512],
    ['icon-maskable-512.png', 'full', 512],
    ['apple-touch-icon.png', 'full', 180],
  ];
  for (const [file, kind, size] of shots) {
    await page.setViewportSize({ width: size, height: size });
    const svg = iconSvg(kind).replace('<svg ', `<svg width="${size}" height="${size}" `);
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await page.locator('svg').screenshot({ path: new URL(file, OUT).pathname, omitBackground: true });
  }
  await browser.close();
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
