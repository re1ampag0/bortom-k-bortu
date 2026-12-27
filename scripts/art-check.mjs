#!/usr/bin/env node
// art-check: finds drawing that leaves its frame and accidental overlaps (text on icon, icon on icon).
//
//   node scripts/art-check.mjs                       # current site: scenes from scripts/art-check.targets.json
//   node scripts/art-check.mjs --scenes table --sizes 430x932
//   node scripts/art-check.mjs --url 'http://127.0.0.1:4173/bortom-k-bortu/?look=v3' --box '.plank,.hand'
//   node scripts/art-check.mjs --url http://127.0.0.1:8765/page.html     # only [data-art-box] containers
//
// Options:
//   --url <address>     base address (default: targets.base). With a query or a page name and no --scenes,
//                       the address itself is the only scene («page»).
//   --sizes WxH,...     windows (default 375x548,430x932,1366x660)
//   --scenes a,b        scenes from the targets file (default: all)
//   --targets <file>    targets file (default scripts/art-check.targets.json)
//   --box 'sel,sel'     container selectors instead of the scene's ones; [data-art-box] is always added
//   --out <dir>         where shots and report.json go (default report/art-check)
//   --strict            exit code 1 when anything is found
//
// Containers: every element matching the selectors, plus every [data-art-box].
// Findings:
//   overflow — a visible part (text, svg, img, canvas, picture background, button) sticks out of its container by N px;
//   clipped  — text cut by its container (overflow: hidden) by N px;
//   overlap  — the frames of a text and an icon, or of two icons, cross (partly; full nesting is layering, not counted);
//   page     — the page is wider than the window.
// Intended overlaps: put data-art-overlap-ok on the element (or an ancestor inside the container); for files the
// checker's owner may not edit, list them in the targets file under overlapOk with a reason.
// Notes (not counted): text lying fully on a picture — check that it has a backing.
// The shot marks findings with red frames (container dashed).

import { chromium } from 'playwright';
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; };
const flag = (name) => args.includes('--' + name);

const targetsFile = resolve(opt('targets', join(here, 'art-check.targets.json')));
const targets = JSON.parse(readFileSync(targetsFile, 'utf8'));
const sizes = opt('sizes', '375x548,430x932,1366x660').split(',').map((s) => s.split('x').map(Number));
const outDir = resolve(opt('out', 'report/art-check'));
const boxOverride = opt('box', null);
const url = opt('url', targets.base);
const sceneArg = opt('scenes', null);

let scenes;
if (sceneArg) scenes = sceneArg.split(',').map((n) => {
  if (!targets.scenes[n]) throw new Error(`no scene «${n}» in ${targetsFile}`);
  return { name: n, ...targets.scenes[n] };
});
else if (opt('url', null) && /[?#]|\.html?$/.test(url)) scenes = [{ name: 'page', path: '', steps: [], boxes: [] }];
else scenes = Object.entries(targets.scenes).map(([name, s]) => ({ name, ...s }));

const exe = existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {};
mkdirSync(outDir, { recursive: true });

// Runs in the page.
function analyze({ boxSelectors, minPx, pictures, overlapOk }) {
  const okSel = ['[data-art-overlap-ok]', ...overlapOk].join(',');
  const pictureSel = pictures.length ? pictures.join(',') : ':not(*)';
  const boxes = [];
  const seen = new Set();
  const sels = [...boxSelectors, '[data-art-box]'];
  for (const sel of sels) for (const el of document.querySelectorAll(sel)) {
    if (seen.has(el)) continue; seen.add(el); boxes.push({ el, sel });
  }
  const W = innerWidth, H = innerHeight;
  // Not rendered at all (e.g. inside a closed <details>): computed styles alone do not tell.
  const alpha = (el) => { if (el.checkVisibility && !el.checkVisibility()) return 0; let a = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return 0;
    a *= +cs.opacity; } return a; };
  const rectOf = (r) => ({ x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom });
  const inter = (a, b) => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y), r = Math.min(a.r, b.r), bb = Math.min(a.b, b.b);
    return r > x && bb > y ? { x, y, r, b: bb, w: r - x, h: bb - y } : null; };
  const contains = (a, b, t = 0.5) => b.x >= a.x - t && b.y >= a.y - t && b.r <= a.r + t && b.b <= a.b + t;
  const name = (el) => {
    const id = el.dataset?.testid ? `[data-testid=${el.dataset.testid}]` : '';
    const cls = typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    const txt = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim().slice(0, 24);
    return el.tagName.toLowerCase() + id + cls + (txt ? ` «${txt}»` : '');
  };
  const okUp = (el, stop) => { for (let e = el; e && e !== stop.parentElement; e = e.parentElement) if (e.matches?.(okSel)) return true; return false; };
  const directText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const textRect = (el) => {
    let u = null;
    for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) {
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) { if (r.width < 0.5 || r.height < 0.5) continue;
        u = u ? { x: Math.min(u.x, r.left), y: Math.min(u.y, r.top), r: Math.max(u.r, r.right), b: Math.max(u.b, r.bottom) }
              : { x: r.left, y: r.top, r: r.right, b: r.bottom }; }
    }
    return u && { ...u, w: u.r - u.x, h: u.b - u.y };
  };
  const hasBg = (cs) => cs.backgroundImage && cs.backgroundImage !== 'none' && /url\(/.test(cs.backgroundImage);
  const findings = [], notes = [];
  const pairKeys = new Set(), ovKeys = new Set();
  const doc = document.documentElement;
  if (doc.scrollWidth > W + minPx) findings.push({ kind: 'page', px: Math.round(doc.scrollWidth - W), what: 'страница', rects: [] });

  for (const { el: box, sel } of boxes) {
    if (alpha(box) < 0.05) continue;
    const B = rectOf(box.getBoundingClientRect());
    if (B.w < 2 || B.h < 2 || B.r < 0 || B.b < 0 || B.x > W || B.y > H) continue;
    const bcs = getComputedStyle(box);
    const boxClips = bcs.overflowX !== 'visible' || bcs.overflowY !== 'visible';
    const boxScrolls = /auto|scroll/.test(bcs.overflowX + bcs.overflowY);
    const parts = [];
    const els = [];
    // Composed pictures (no text, 3+ images inside) count as one picture: their layers are drawing, not layout.
    const visit = (n) => { for (const el of n.children) {
      const tag = el.tagName.toLowerCase();
      const pic = tag !== 'svg' && !el.textContent.trim() && (el.matches(pictureSel) || el.querySelectorAll('img,svg,canvas').length >= 3);
      els.push({ el, pic });
      if (tag !== 'svg' && !pic) visit(el);
    } };
    visit(box);
    for (const { el, pic } of els) {
      if (alpha(el) < 0.05) continue;
      const cs = getComputedStyle(el);
      const tag = el.tagName.toLowerCase();
      // Inside a scroller between the part and the box: scroll content, not checked against the box.
      let clip = null, scrolled = false;
      for (let a = el.parentElement; a && a !== box; a = a.parentElement) {
        const acs = getComputedStyle(a);
        if (/auto|scroll/.test(acs.overflowX + acs.overflowY)) { scrolled = true; break; }
        if (acs.overflowX !== 'visible' || acs.overflowY !== 'visible') { const ar = rectOf(a.getBoundingClientRect()); clip = clip ? inter(clip, ar) : ar; }
      }
      if (scrolled) continue;
      const isText = directText(el);
      const isIcon = pic || tag === 'svg' || tag === 'img' || tag === 'canvas' || (hasBg(cs) && !el.textContent.trim());
      const isBtn = tag === 'button';
      if (!isText && !isIcon && !isBtn) continue;
      const E = rectOf(el.getBoundingClientRect());
      if (E.w <= 2 || E.h <= 2) continue; // visually hidden (sr-only) or a hairline
      let R = isText ? textRect(el) : E;
      if (!R || R.w < 1 || R.h < 1) continue;
      if (isText && (cs.overflowX !== 'visible' || cs.overflowY !== 'visible')) { R = inter(R, E); if (!R) continue; }
      if (clip) { R = inter(R, clip); if (!R) continue; }
      if (R.r < 0 || R.b < 0 || R.x > W || R.y > H) continue;
      const ok = okUp(el, box);
      parts.push({ el, R, isText, isIcon, ok, bigBg: isIcon && R.w * R.h > 0.5 * B.w * B.h });
      if (ok) continue;
      // Overflow / clipping against the container.
      const out = Math.max(B.x - R.x, B.y - R.y, R.r - B.r, R.b - B.b);
      if (out > minPx) {
        const key = name(el) + '|' + Math.round(R.x) + ',' + Math.round(R.y);
        if (ovKeys.has(key)) continue; ovKeys.add(key);
        if (!boxClips) findings.push({ kind: 'overflow', px: Math.round(out), what: name(el), box: sel + ' ' + name(box), rects: [R, { ...B, box: 1 }] });
        else if (isText && !boxScrolls) findings.push({ kind: 'clipped', px: Math.round(out), what: name(el), box: sel + ' ' + name(box), rects: [R, { ...B, box: 1 }] });
      }
    }
    // Overlaps inside the container.
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i], b = parts[j];
      if (a.ok || b.ok) continue;
      if (!(a.isIcon || b.isIcon)) continue; // text on text is the browser's layout, not drawing
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const I = inter(a.R, b.R); if (!I || I.w < 1.5 || I.h < 1.5 || I.w * I.h < 4) continue;
      const key = [a.el, b.el].map((e) => name(e) + Math.round(e.getBoundingClientRect().x)).sort().join('|');
      if (pairKeys.has(key)) continue; pairKeys.add(key);
      if (a.isIcon && b.isIcon) {
        if (contains(a.R, b.R) || contains(b.R, a.R)) continue; // layered drawing
        findings.push({ kind: 'overlap', px: Math.round(Math.min(I.w, I.h)), what: `${name(a.el)} × ${name(b.el)}`, box: sel + ' ' + name(box), rects: [a.R, b.R] });
      } else {
        if (!a.isText && !b.isText) continue; // a button holding a picture (its own cells, its icon) — not text on a picture
        const t = a.isText ? a : b, ic = a.isText ? b : a;
        if (ic.bigBg || contains(ic.R, t.R)) { notes.push({ kind: 'text-on-picture', what: `${name(t.el)} на ${name(ic.el)}`, box: sel }); continue; }
        findings.push({ kind: 'overlap', px: Math.round(Math.min(I.w, I.h)), what: `${name(t.el)} × ${name(ic.el)}`, box: sel + ' ' + name(box), rects: [a.R, b.R] });
      }
    }
  }
  return { boxes: boxes.length, findings, notes };
}

function mark(findings) {
  const layer = document.createElement('div');
  layer.id = '__art_check';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
  for (const f of findings) for (const r of f.rects) {
    const d = document.createElement('div');
    d.style.cssText = `position:absolute;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;` +
      (r.box ? 'outline:1px dashed rgba(255,0,0,.8)' : 'outline:2px solid #f00;background:rgba(255,0,0,.12)');
    layer.appendChild(d);
  }
  document.body.appendChild(layer);
}

const browser = await chromium.launch(exe);
const report = [];
let total = 0;
for (const [w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 800, hasTouch: w < 800 });
  const page = await ctx.newPage();
  for (const sc of scenes) {
    const target = sc.path ? new URL(sc.path, url).href : url;
    await page.goto(target);
    await page.waitForLoadState('networkidle').catch(() => {});
    for (const st of sc.steps || []) {
      if (st.click) await page.locator(`[data-testid="${st.click}"]:visible`).first().click();
      if (st.clickSelector) await page.locator(st.clickSelector).first().click();
      if (st.wait) await page.waitForTimeout(st.wait);
    }
    await page.waitForTimeout(sc.settle ?? 1500);
    const boxSelectors = boxOverride ? boxOverride.split(',').map((s) => s.trim()).filter(Boolean) : (sc.boxes || []);
    const res = await page.evaluate(analyze, { boxSelectors, minPx: targets.minPx ?? 1, pictures: targets.pictures || [], overlapOk: (targets.overlapOk || []).map((o) => o.selector) });
    const tag = `${sc.name}-${w}x${h}`;
    await page.evaluate(mark, res.findings);
    await page.screenshot({ path: join(outDir, tag + '.png') });
    await page.evaluate(() => document.getElementById('__art_check')?.remove());
    total += res.findings.length;
    report.push({ scene: sc.name, size: `${w}x${h}`, url: target, ...res });
    console.log(`\n== ${tag}: контейнеров ${res.boxes}, находок ${res.findings.length}, заметок ${res.notes.length} → ${join(outDir, tag + '.png')}`);
    const groups = new Map();
    for (const f of res.findings) {
      const k = f.kind + '|' + f.what + '|' + (f.box || '');
      const g = groups.get(k) || { ...f, n: 0, max: 0 }; g.n++; g.max = Math.max(g.max, f.px); groups.set(k, g);
    }
    for (const f of groups.values()) {
      const times = f.n > 1 ? ` (×${f.n})` : '';
      if (f.kind === 'overflow') console.log(`  вылез: ${f.what} — за контейнер ${f.box} на ${f.max} px${times}`);
      else if (f.kind === 'clipped') console.log(`  обрезан: ${f.what} — рамкой ${f.box} на ${f.max} px${times}`);
      else if (f.kind === 'overlap') console.log(`  пересекаются: ${f.what} (в ${f.box}) на ${f.max} px${times}`);
      else console.log(`  страница шире экрана на ${f.max} px`);
    }
    const nn = new Map(); for (const n of res.notes) nn.set(n.what, n);
    for (const n of [...nn.values()].slice(0, 8)) console.log(`  заметка: текст на рисунке — ${n.what} (проверь подложку)`);
    if (nn.size > 8) console.log(`  … ещё заметок: ${nn.size - 8}`);
  }
  await ctx.close();
}
await browser.close();
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report.map((r) => ({ ...r, findings: r.findings.map(({ rects, ...f }) => f) })), null, 1));
console.log(`\nart-check: всего находок ${total}; отчёт ${join(outDir, 'report.json')}`);
if (flag('strict') && total) process.exit(1);
