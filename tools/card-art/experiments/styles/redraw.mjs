// Style trials drawn by code (docs/progress/kartinki-kart-2.md, task 6): the scene's own shapes redrawn in another
// medium — not a filter over the finished picture. Every filled shape of the card's SVG is taken in turn (in paint order,
// with its own transform): its colour and tone decide the wash under it and the strokes over it; the strokes are cut to
// the shape and run in the shape's own frame, so a sleeve is hatched along the sleeve, a sail along the sail.
//   engrave — copper engraving with a hand-coloured wash: parchment, a pale wash of the shape's colour, ink hatching
//             (denser and thicker in the dark, crossed in the deep shade), a fine ink contour;
//   chalk   — chalk and charcoal on dark toned paper: the paper is the shade, the light is laid on in chalk strokes
//             (denser where the shape is lighter), a little colour in the chalk, a rough edge to each stroke.
//   node tools/card-art/experiments/styles/redraw.mjs --names "На абордаж!,Право на переговоры" --style engrave [--scale 3.72] [--out report/…]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require('@playwright/test'); } catch { return require('playwright'); } })();
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const names = opt('--names', '').split(',').map(s => s.trim()).filter(Boolean), style = opt('--style', 'engrave');
const scale = +opt('--scale', 3.72), out = path.resolve(opt('--out', 'report/kartinki-kart-2/styles'));
const P = require('../../scenes/portrait.cjs');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});

// runs in the page: restyles the one <svg> on it
function restyle(style) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.querySelector('svg');
  const parse = c => { if (!c) return null; let m = c.match(/^#([0-9a-f]{6})$/i); if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
    m = c.match(/^#([0-9a-f]{3})$/i); if (m) return [0, 1, 2].map(i => parseInt(m[1][i] + m[1][i], 16) );
    m = c.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(',').map(Number); if (v.length > 3 && v[3] === 0) return null; return v.slice(0, 3); }
    const tmp = document.createElement('div'); tmp.style.color = c; document.body.appendChild(tmp); const r = getComputedStyle(tmp).color; tmp.remove(); m = r.match(/rgba?\(([^)]+)\)/); return m ? m[1].split(',').slice(0, 3).map(Number) : null; };
  const colourOf = (paint) => {
    if (!paint || paint === 'none') return null;
    const m = paint.match(/url\("?#([^")]+)"?\)/);
    if (m) { const g = document.getElementById(m[1]); if (!g) return null; const stops = [...g.querySelectorAll('stop')]; if (!stops.length) return null;
      let acc = [0, 0, 0], w = 0; for (const s of stops) { const cs = getComputedStyle(s), c = parse(cs.stopColor), o = +cs.stopOpacity; if (!c) continue; acc = acc.map((v, i) => v + c[i] * o); w += o; }
      return w ? { c: acc.map(v => v / w), a: w / stops.length } : null; }
    const c = parse(paint); return c ? { c, a: 1 } : null; };
  const lum = c => (.299 * c[0] + .587 * c[1] + .114 * c[2]) / 255;
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const sat = (c, k) => { const l = lum(c) * 255; return c.map(v => l + (v - l) * k); };
  const opOf = el => { let o = 1; for (let e = el; e && e !== svg; e = e.parentElement) { const cs = getComputedStyle(e); o *= +cs.opacity; } return o; };
  // a glow or a soft shade (blurred, or a gradient that fades out): no contour, no strokes — only its wash
  const soft = el => { for (let e = el; e && e !== svg; e = e.parentElement) if (e.getAttribute('filter') || e.getAttribute('mask')) return true; return false; };
  const inDefs = el => !!el.closest('defs,clipPath,mask,pattern,marker,symbol,linearGradient,radialGradient,filter');
  const shapes = [...svg.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line')].filter(el => !inDefs(el));
  const PAPER = style === 'engrave' ? [239, 226, 196] : [44, 39, 35], INK = style === 'engrave' ? [38, 26, 18] : [242, 234, 216];
  const layer = document.createElementNS(NS, 'g'); let uid = 0;
  const defs = document.createElementNS(NS, 'defs');
  // chalk: the stroke's rough edge and the paper's tooth
  defs.innerHTML = `<filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="2.2" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${style === 'chalk' ? .9 : .35}" xChannelSelector="R" yChannelSelector="G" result="d"/>`
    + (style === 'chalk' ? `<feTurbulence type="fractalNoise" baseFrequency="3.5" numOctaves="1" seed="9" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -2.2 1.7" result="tm"/><feComposite in="d" in2="tm" operator="in"/>` : '') + `</filter>`
    + `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="5"/><feColorMatrix type="matrix" values="0 0 0 0 ${PAPER[0] / 255}  0 0 0 0 ${PAPER[1] / 255}  0 0 0 0 ${PAPER[2] / 255}  0 0 0 -.9 .55"/></filter>`;
  const vb = svg.viewBox.baseVal;
  const paper = `<rect width="${vb.width}" height="${vb.height}" fill="${hex(PAPER)}"/>`;
  const plan = [];
  for (const el of shapes) {
    const cs = getComputedStyle(el), f = colourOf(cs.fill), st = colourOf(cs.stroke), op = opOf(el) * +cs.fillOpacity;
    let bb; try { bb = el.getBBox(); } catch { continue; }
    const S0 = el.getScreenCTM(); if (!S0) continue; const M = svg.getScreenCTM().inverse().multiply(S0);
    const k = Math.sqrt(Math.abs(M.a * M.d - M.b * M.c)) || 1, area = bb.width * bb.height * k * k;
    plan.push({ el, f, st, op, bb, M, k, area, soft: soft(el) || (f && f.a < .85), sw: (+parseFloat(cs.strokeWidth) || 0) * k, sop: opOf(el) * +cs.strokeOpacity });
  }
  let out = paper;
  for (const q of plan) {
    const { el, f, st, op, bb, M, k, area } = q;
    const clone = el.cloneNode(false); clone.removeAttribute('transform'); clone.removeAttribute('filter'); clone.removeAttribute('clip-path'); clone.removeAttribute('mask'); clone.removeAttribute('style'); clone.removeAttribute('opacity'); clone.removeAttribute('class');
    const mat = `matrix(${M.a} ${M.b} ${M.c} ${M.d} ${M.e} ${M.f})`;
    let g = '';
    if (f && op > .2 && area > .04) {
      const c = f.c, L = lum(c), id = 'k' + (uid++);
      clone.setAttribute('fill', '#000'); clone.removeAttribute('stroke');
      const shp = clone.outerHTML;
      // the wash
      const wash = style === 'engrave' ? mix(PAPER, sat(c, .9), .62) : mix(PAPER, sat(c, .55), .3 + .3 * L);
      g += shp.replace('fill="#000"', `fill="${hex(wash)}" fill-opacity="${Math.min(1, op * f.a * 1.1).toFixed(2)}"`);
      // the strokes, in the shape's own frame: the angle across its long side, the spacing (picture units) by tone
      if (area > .6 && op * f.a > .45 && !q.soft) {
        // the tone of the medium: the engraving lifts the scene's darks (a night sky is a light hatch, not solid ink)
        const tone = style === 'engrave' ? Math.max(0, 1 - Math.pow(L, .8)) : Math.pow(L, .8);   // engrave: ink for the dark; chalk: chalk for the light
        if (tone > .12) {
          const sp = (style === 'engrave' ? .55 + 1.3 * (1 - tone) : .45 + 1.5 * (1 - tone)) / k, w = (style === 'engrave' ? .1 + .3 * tone : .2 + .14 * tone) / k;
          const ang0 = (bb.width > bb.height * 1.4 ? 62 : bb.height > bb.width * 1.4 ? 24 : 40) + ((uid * 37) % 13 - 6);
          const sets = [ang0]; if (tone > .58) sets.push(ang0 + 72); if (tone > .8) sets.push(ang0 - 40);
          const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2, R = Math.hypot(bb.width, bb.height) / 2 + sp;
          let d = '';
          for (const a of sets) { const r = a * Math.PI / 180, ux = Math.cos(r), uy = Math.sin(r), nx = -uy, ny = ux;
            for (let t = -R; t <= R; t += sp) { const j = ((t * 13.7) % 1) * .3 * sp; const x0 = cx + nx * (t + j) - ux * R, y0 = cy + ny * (t + j) - uy * R; d += `M${x0.toFixed(2)} ${y0.toFixed(2)}l${(2 * R * ux).toFixed(2)} ${(2 * R * uy).toFixed(2)}`; } }
          const col = style === 'engrave' ? hex(INK) : hex(mix(INK, sat(c, 1.1), .3)), sop = style === 'engrave' ? .85 : .55 + .45 * tone;
          g += `<clipPath id="${id}">${shp}</clipPath><path d="${d}" clip-path="url(#${id})" stroke="${col}" stroke-width="${w.toFixed(3)}" stroke-opacity="${sop.toFixed(2)}" fill="none"${style === 'chalk' ? ' filter="url(#rough)"' : ''}/>`;
        }
      }
      // the contour: big enough shapes only
      if (area > 2.5 && op > .5 && !q.soft) g += shp.replace('fill="#000"', `fill="none" stroke="${style === 'engrave' ? hex(INK) : hex(mix(INK, PAPER, .15))}" stroke-width="${((style === 'engrave' ? .3 : .22) / k).toFixed(3)}" stroke-opacity="${style === 'engrave' ? .9 : .55}"`);
    }
    // a line drawn as a stroke in the scene (a rope, a mast's stay, an outline): an ink (or chalk) line of its width
    if (st && q.sop > .25 && q.sw > .05) {
      const c2 = clone.cloneNode(false); c2.setAttribute('fill', 'none'); c2.setAttribute('stroke', style === 'engrave' ? hex(mix(INK, st.c, .25)) : hex(mix(INK, st.c, .45)));
      c2.setAttribute('stroke-width', (Math.max(.12, Math.min(q.sw, 1.6)) / k * (style === 'engrave' ? .8 : .7)).toFixed(3)); c2.setAttribute('stroke-opacity', Math.min(1, q.sop).toFixed(2)); c2.setAttribute('stroke-linecap', 'round');
      g += c2.outerHTML;
    }
    if (g) out += `<g transform="${mat}">${g}</g>`;
  }
  if (!window.__nograin)   out += `<rect width="${vb.width}" height="${vb.height}" filter="url(#grain)" opacity="${style === 'engrave' ? .35 : .5}"/>`;
  svg.innerHTML = ''; svg.appendChild(defs); layer.innerHTML = out; svg.appendChild(layer);
  return plan.length;
}

for (const name of names) {
  const W = Math.round(200 * scale), H = Math.round(280 * scale), page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(`<body style="margin:0"><div style="width:${W}px;height:${H}px">${P.portrait(name)}</div></body>`);
  if (process.env.NOGRAIN) await page.evaluate(() => { window.__nograin = 1; });
  const n = await page.evaluate(restyle, style);
  const slug = name.toLowerCase().replace(/[^a-zа-яё0-9]+/g, '-').replace(/^-|-$/g, '');
  const f = path.join(out, `${slug}-${style}.png`); await page.screenshot({ path: f }); await page.close();
  console.log(f, n, 'shapes');
}
await browser.close();
