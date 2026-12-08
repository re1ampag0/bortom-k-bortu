// Renders experiment copies of print scenes through the same portrait() pipeline as export.mjs --portrait, without
// touching the accepted scenes: each copy replaces its card in portrait.cjs's PRINT table in this process only.
//   node tools/card-art/experiments/smooth/render.mjs <scene.cjs> [<scene.cjs> …] [--out report/art/exp] [--scale 3] [--suffix -new]
// (PEOPLE_LIB=old makes the copies load the accepted people.cjs — a check that a copy matches its original.)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require('@playwright/test'); } catch { return require('playwright'); } })();
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const files = args.filter((a, i) => a.endsWith('.cjs') && !['--out', '--scale', '--suffix'].includes(args[i - 1]));
const out = path.resolve(opt('--out', 'report/art/exp')), scale = +opt('--scale', 3), suffix = opt('--suffix', '');
const P = require('../../scenes/portrait.cjs');
const style = opt('--style', '');
// --style: a trial of another look laid over the same scene as an SVG filter (so it would apply to every card at once):
//  engrave — a copperplate print: the picture's tone turned into ink lines on parchment, the lines swelling in the
//            darks (a horizontal hatch, a diagonal one over it in the deep shade), like 18th-century sea prints;
//  poster  — a limited-palette print: the tone in four flat inks (night, sea, lamp, paper), the shapes' edges soft
//            before they are cut, so a hand or a face is a clean shape and not a drawing of anatomy.
// engrave is built in SVG itself (feImage tiles do not load in a CSS filter): the scene in grey, a hatch of triangle-
// wave lines laid over it at half strength, the sum cut at the middle grey — the ink where the scene is darker than the
// hatch, so each line is thin in the light and swells in the shade; then the ink and paper colours, and the scene's own
// colours over it, faint, in multiply — a hand-coloured print.
const engrave = svg => { const P1 = 1.15, P2 = 1.7;
  const hatch = (id, per, rotd) => `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${per / 2}" spreadMethod="reflect"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>`
    + `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${per * 8}" height="${per}" patternTransform="rotate(${rotd})"><rect width="${per * 8}" height="${per}" fill="url(#${id}g)"/></pattern>`;
  return `<svg viewBox="0 0 200 280" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"><defs>${hatch('stH1', P1, -14)}${hatch('stH2', P2, 38)}
    <filter id="stGr" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feColorMatrix type="matrix" values=".3 .59 .11 0 0  .3 .59 .11 0 0  .3 .59 .11 0 0  0 0 0 0 1"/>
      <feComponentTransfer><feFuncR type="gamma" amplitude="1.12" exponent=".42" offset="0"/><feFuncG type="gamma" amplitude="1.12" exponent=".42" offset="0"/><feFuncB type="gamma" amplitude="1.12" exponent=".42" offset="0"/></feComponentTransfer></filter>
    <filter id="stTh" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feComponentTransfer><feFuncR type="linear" slope="14" intercept="-6.5"/><feFuncG type="linear" slope="14" intercept="-6.5"/><feFuncB type="linear" slope="14" intercept="-6.5"/></feComponentTransfer>
      <feComponentTransfer><feFuncR type="table" tableValues=".2 .94"/><feFuncG type="table" tableValues=".13 .89"/><feFuncB type="table" tableValues=".08 .76"/></feComponentTransfer></filter></defs>
    <g filter="url(#stTh)"><g filter="url(#stGr)">${svg}</g><rect width="200" height="280" fill="url(#stH1)" opacity=".5"/>
      <g opacity=".5"><g filter="url(#stGr)" opacity=".0">${''}</g></g></g>
    <g style="mix-blend-mode:multiply" opacity=".42">${svg}</g></svg>`; };
const STYLES = {
  poster: sc => ({ id: 'stPos', defs: `<svg width="0" height="0" style="position:absolute"><filter id="stPos" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation="${(.8 * sc).toFixed(2)}" result="b"/>
      <feColorMatrix in="b" type="matrix" values=".3 .59 .11 0 0  .3 .59 .11 0 0  .3 .59 .11 0 0  0 0 0 0 1" result="L"/>
      <feComponentTransfer in="L" result="Lg"><feFuncR type="gamma" amplitude="1" exponent=".55" offset="0"/><feFuncG type="gamma" amplitude="1" exponent=".55" offset="0"/><feFuncB type="gamma" amplitude="1" exponent=".55" offset="0"/></feComponentTransfer>
      <feComponentTransfer in="Lg" result="Q"><feFuncR type="discrete" tableValues="0 .34 .67 1"/><feFuncG type="discrete" tableValues="0 .34 .67 1"/><feFuncB type="discrete" tableValues="0 .34 .67 1"/></feComponentTransfer>
      <feComponentTransfer in="Q" result="map"><feFuncR type="table" tableValues=".09 .2 .78 .95"/><feFuncG type="table" tableValues=".12 .33 .5 .88"/><feFuncB type="table" tableValues=".17 .37 .25 .72"/></feComponentTransfer>
      <feColorMatrix in="b" type="saturate" values="1.2" result="hue"/>
      <feComposite in="map" in2="hue" operator="arithmetic" k1="0" k2=".68" k3=".32" k4="0"/></filter></svg>` })
};
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
for (const file of files) {
  const m = require(path.resolve(file)), key = m.name + (m.variant && m.variant !== 'a' ? '#' + m.variant : '');
  P.PRINT[key] = Object.assign({ file: path.basename(file) }, m, { status: 'accepted' });
  const svg = P.portrait(m.name), W = 200 * scale, H = 280 * scale;
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const st = STYLES[style] ? STYLES[style](scale) : null, body = style === 'engrave' ? engrave(svg) : svg;
  await page.setContent(`<body style="margin:0">${st ? st.defs : ''}<div style="width:${W}px;height:${H}px${st ? `;filter:url(#${st.id})` : ''}">${body}</div></body>`);
  const f = path.join(out, path.basename(file, '.cjs') + suffix + '.png');
    await page.screenshot({ path: f }); await page.close();
  console.log(path.relative(process.cwd(), f), `${W}x${H}`);
}
await browser.close();
