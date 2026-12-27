// r8 overlap / overflow / covered-text auditor. Usage: node audit.mjs <base-url> <out-dir> <label> [scene,...]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const NODE_PATH = process.env.PW_FROM;
const { chromium } = createRequire(NODE_PATH + '/package.json')('playwright');

const base = process.argv[2], out = process.argv[3], label = process.argv[4];
const onlyScenes = process.argv[5] ? process.argv[5].split(',') : null;
mkdirSync(out, { recursive: true });
const SIZES = (process.env.SIZES || '375x812,430x932,1280x800').split(',').map((s) => s.split('x').map(Number));

const tid = (page, id) => page.locator(`[data-testid="${id}"]:visible`).first();
async function settle(page, ms = 900) { await page.waitForTimeout(ms); }
async function toTable(page) {
  await page.goto(base + '?seed=1&speed=instant');
  await tid(page, 'quick-bots').click(); await tid(page, 'pick-pirates').click(); await tid(page, 'prep-start').click();
  await tid(page, 'placement-done').click(); await settle(page, 2000);
}
async function closeAll(page) { for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } }

const SCENES = {
  menu: async (page) => { await page.goto(base + '?seed=1&speed=instant'); await settle(page, 1500); },
  prep: async (page) => { await page.goto(base + '?seed=1&speed=instant'); await tid(page, 'quick-bots').click(); await settle(page); },
  placement: async (page) => { await page.goto(base + '?seed=1&speed=instant'); await tid(page, 'quick-bots').click(); await tid(page, 'pick-pirates').click(); await tid(page, 'prep-start').click(); await settle(page, 1200); },
  table: async (page) => { await toTable(page); },
  ship: async (page) => {
    await toTable(page);
    await page.getByTestId('plank-Ж').locator('.plank-head').click({ position: { x: 8, y: 8 } });
    await page.getByTestId('ship-sheet').waitFor(); await settle(page, 2500);
  },
  handcard: async (page) => {
    await toTable(page);
    const c = page.locator('[data-testid="hand-card"]:visible, .hand-cards .hcard:visible').first();
    await c.click(); await settle(page, 1200);
  },
  log: async (page) => {
    await toTable(page);
    const b = page.locator('button:visible', { hasText: 'Журнал' }).first();
    if (await b.count()) await b.click(); else await page.getByRole('button', { name: 'Журнал' }).first().click();
    await settle(page, 1200);
  },
  rules: async (page) => {
    await toTable(page);
    await page.locator('button:visible', { hasText: /^\s*Правила\s*$/ }).first().click().catch(async () => page.getByRole('button', { name: 'Правила' }).first().click());
    await settle(page, 1200);
  },
  settings: async (page) => { await toTable(page); await tid(page, 'settings-btn').click(); await settle(page, 1200); },
  volley: async (page) => {
    await toTable(page);
    const v = page.locator('[data-testid^="volley-"]:visible').first();
    if (await v.count()) { await v.click(); await settle(page, 1200); } else throw new Error('no volley button');
  },
};

function analyze() {
  const vw = innerWidth, vh = innerHeight;
  const R = (r) => ({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
  const desc = (el) => {
    if (!el || el.nodeType !== 1) return String(el);
    let s = el.tagName.toLowerCase();
    if (el.dataset && el.dataset.testid) s += `[data-testid=${el.dataset.testid}]`;
    const cls = (typeof el.className === 'string' ? el.className : el.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean).slice(0, 3);
    if (cls.length) s += '.' + cls.join('.');
    const t = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 28);
    if (t) s += ` «${t}»`;
    return s;
  };
  const path = (el) => { const a = []; for (let e = el; e && e !== document.body && a.length < 4; e = e.parentElement) a.unshift(desc(e).replace(/ «.*$/, '')); return a.join(' > '); };
  const visible = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false;
    }
    return true;
  };
  const okMark = (el) => !!el.closest('[data-art-overlap-ok]');
  const isModalCover = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return (el.matches('[data-testid=backdrop],.backdrop,[role=dialog],[aria-modal=true],.sheet,.curtain') || ((cs.position === 'fixed' || cs.position === 'absolute') && r.width * r.height > 0.7 * vw * vh));
  };
  // candidates
  const all = [...document.body.querySelectorAll('*')];
  const items = [];
  for (const el of all) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    if (el.tagName === 'svg' && el.parentElement && el.parentElement.closest('svg')) continue;
    const tag = el.tagName.toLowerCase();
    if (['script', 'style', 'noscript', 'br', 'source', 'template'].includes(tag)) continue;
    let kind = null, rect = null;
    const ownText = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    if (ownText.length) {
      const rg = document.createRange(); let u = null;
      for (const n of ownText) { rg.selectNodeContents(n); const b = rg.getBoundingClientRect(); if (b.width < 1 || b.height < 1) continue; u = u ? { left: Math.min(u.left, b.left), top: Math.min(u.top, b.top), right: Math.max(u.right, b.right), bottom: Math.max(u.bottom, b.bottom) } : { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; }
      if (u) { kind = 'text'; rect = { left: u.left, top: u.top, width: u.right - u.left, height: u.bottom - u.top, right: u.right, bottom: u.bottom }; }
    }
    if (!kind && ['img', 'svg', 'canvas', 'picture', 'video'].includes(tag)) { const b = el.getBoundingClientRect(); if (b.width * b.height < 0.15 * vw * vh) { kind = 'pic'; rect = b; } }
    if (!kind && el.matches('button,a[href],input,select,textarea,[role=button]')) { kind = 'ctl'; rect = el.getBoundingClientRect(); }
    if (!kind) continue;
    if (rect.width < 3 || rect.height < 3) continue;
    if (rect.right < 0 || rect.bottom < 0 || rect.left > vw || rect.top > vh) { /* off-screen: handled in overflow */ }
    if (!visible(el)) continue;
    if (el.closest('.sw-native-scene,[data-sw-layer],.sw-scene-layer')) continue; // pre-composed picture layers
    if (el.closest('.sr-only,.visually-hidden,.vh')) continue;
    { let hid = false; for (let e = el; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); const b = e.getBoundingClientRect(); if ((c.clip && c.clip !== 'auto') || (/(hidden|clip)/.test(c.overflowX) && b.width <= 2 && b.height <= 2)) { hid = true; break; } } if (hid) continue; }
    const cs = getComputedStyle(el);
    const decor = kind === 'pic' && (cs.pointerEvents === 'none' || !!el.closest('[aria-hidden=true]'));
    let vr = { left: Math.max(0, rect.left), top: Math.max(0, rect.top), right: Math.min(vw, rect.right), bottom: Math.min(vh, rect.bottom) };
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const c = getComputedStyle(e); if (c.overflowX === 'visible' && c.overflowY === 'visible') continue;
      const b = e.getBoundingClientRect();
      if (c.overflowX !== 'visible') { vr.left = Math.max(vr.left, b.left); vr.right = Math.min(vr.right, b.right); }
      if (c.overflowY !== 'visible') { vr.top = Math.max(vr.top, b.top); vr.bottom = Math.min(vr.bottom, b.bottom); }
    }
    vr.width = vr.right - vr.left; vr.height = vr.bottom - vr.top;
    items.push({ el, kind, rect, vr, decor });
  }
  const pe = document.createElement('style'); pe.textContent = '*{pointer-events:auto!important}'; document.head.appendChild(pe);
  const anc = (a, b) => a === b || a.contains(b); // a is ancestor-or-self of b
  const opaque = (s) => {
    const t = s.tagName.toLowerCase();
    if (['img', 'picture', 'video'].includes(t)) return true;
    if (s instanceof SVGElement) return t !== 'svg' && t !== 'g';
    const b = s.getBoundingClientRect();
    if (t === 'canvas') return b.width * b.height < 0.5 * vw * vh;
    const c = getComputedStyle(s);
    if (+c.opacity < 0.3) return false;
    const m = c.backgroundColor.match(/rgba?\(([^)]+)\)/); const alpha = m ? (m[1].split(',')[3] !== undefined ? +m[1].split(',')[3] : 1) : 0;
    return alpha >= 0.5 || (c.backgroundImage !== 'none' && !/^linear-gradient\(rgba\(0, 0, 0, 0\)/.test(c.backgroundImage));
  };
  const isModal = (s) => { for (let e = s; e; e = e.parentElement) if (isModalCover(e) || e.matches('.panel,.oak-sheet,.hand-lift,[data-testid=hand-lift],.lbook,.menu-rules-window,.ship-window')) return e; return null; };
  // first opaque thing above el at (x,y); null if el is on top there
  const blocker = (el, x, y) => {
    const st = document.elementsFromPoint(x, y); const i = st.findIndex((s) => anc(el, s));
    if (i < 0) return { gone: true };
    for (let k = 0; k < i; k++) { const s = st[k]; if (anc(s, el)) continue; if (opaque(s)) return { by: s, modal: isModal(s) && !isModal(s).contains(el) ? isModal(s) : null }; }
    return null;
  };
  for (const it of items) {
    const r = it.vr; it.hidden = false;
    if (r.width < 2 || r.height < 2) continue;
    const bl = blocker(it.el, r.left + r.width / 2, r.top + r.height / 2);
    if (bl && bl.modal) it.hidden = true;
  }
  const live = items.filter((i) => !i.hidden);
  // (1) overlaps
  const overlaps = new Map();
  const inter = (a, b) => [Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)];
  const lcaKids = (a, b) => {
    const an = new Set(); for (let e = a; e; e = e.parentElement) an.add(e);
    let pb = b, lca = null; for (let e = b; e; e = e.parentElement) { if (an.has(e)) { lca = e; break; } pb = e; }
    let pa = a; for (let e = a; e && e !== lca; e = e.parentElement) pa = e;
    return [pa, pb];
  };
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const A = live[i], B = live[j];
    if ((A.decor || B.decor) && !(A.kind === 'text' || B.kind === 'text')) continue;
    if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
    if (A.vr.width < 2 || A.vr.height < 2 || B.vr.width < 2 || B.vr.height < 2) continue;
    const [w, h] = inter(A.vr, B.vr); if (w <= 4 || h <= 4) continue;
    let upEl = null;
    { const x = (Math.max(A.vr.left, B.vr.left) + Math.min(A.vr.right, B.vr.right)) / 2, y = (Math.max(A.vr.top, B.vr.top) + Math.min(A.vr.bottom, B.vr.bottom)) / 2;
      const st = document.elementsFromPoint(x, y); const iA = st.findIndex((q) => anc(A.el, q)), iB = st.findIndex((q) => anc(B.el, q));
      if (iA < 0 || iB < 0) continue;
      const up = iA < iB ? A : B, lo = iA < iB ? B : A, iu = Math.min(iA, iB), il = Math.max(iA, iB);
      let hid = false;
      for (let k = 0; k < iu && !hid; k++) { const q = st[k]; if (anc(q, up.el)) continue; if (opaque(q)) hid = true; }
      for (let k = iu + 1; k < il && !hid; k++) { const q = st[k]; if (anc(q, lo.el) || anc(up.el, q)) continue; if (opaque(q)) hid = true; }
      if (hid) continue;
      upEl = up.el;
    }
    const full = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    const nested = full(A.vr, B.vr) || full(B.vr, A.vr);
    const ok = okMark(A.el) || okMark(B.el);
    const [pa, pb] = lcaKids(A.el, B.el);
    const key = desc(pa).replace(/ «.*$/, '') + ' ⟷ ' + desc(pb).replace(/ «.*$/, '') + (nested ? ' (nested)' : '');
    const e = overlaps.get(key) || { key, count: 0, max: 0, nested, ok, sample: null, boxes: [] };
    e.count++;
    if (w * h > e.max) { e.max = w * h; e.sample = { a: desc(A.el), b: desc(B.el), akind: A.kind, bkind: B.kind, area: Math.round(w) + '×' + Math.round(h), aPath: path(A.el), bPath: path(B.el), top: desc(upEl) }; e.boxes = [R(A.vr), R(B.vr)]; }
    overlaps.set(key, e);
  }
  // (2) overflow: viewport and overflow-hidden ancestors, truncated text
  const overflow = [];
  const docScrollH = document.scrollingElement.scrollHeight > vh + 2;
  const scrollAnc = (el) => { for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)) return e; } return null; };
  for (const it of live) {
    if (it.decor) continue;
    const r = it.rect, out = [];
    let xScroll = false, yScroll = docScrollH, clipX = null, clipY = null;
    for (let e = it.el.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (!clipX && !xScroll && cs.overflowX !== 'visible') { if (/(auto|scroll)/.test(cs.overflowX)) xScroll = true; else clipX = e; }
      if (!clipY && !yScroll && cs.overflowY !== 'visible') { if (/(auto|scroll)/.test(cs.overflowY)) yScroll = true; else clipY = e; }
      if ((clipX || xScroll) && (clipY || yScroll)) break;
    }
    for (let e = it.el.parentElement; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowX)) xScroll = true; if (/(auto|scroll)/.test(cs.overflowY)) yScroll = true; }
    if (!xScroll) {
      if (r.left < -2) out.push(`слева за экран на ${Math.round(-r.left)} px`);
      if (r.right > vw + 2) out.push(`справа за экран на ${Math.round(r.right - vw)} px`);
    }
    if (!yScroll) {
      if (r.top < -2 && r.bottom > 0) out.push(`сверху за экран на ${Math.round(-r.top)} px`);
      if (r.bottom > vh + 2 && r.top < vh) out.push(`снизу за экран на ${Math.round(r.bottom - vh)} px`);
    }
    const sides = new Map();
    if (clipX) sides.set(clipX, ['l', 'r']);
    if (clipY) sides.set(clipY, [...(sides.get(clipY) || []), 't', 'b']);
    for (const [e, sd] of sides) {
      const b = e.getBoundingClientRect();
      if (r.right < b.left || r.left > b.right || r.bottom < b.top || r.top > b.bottom) continue;
      const d = Math.max(...sd.map((k) => k === 'l' ? b.left - r.left : k === 'r' ? r.right - b.right : k === 't' ? b.top - r.top : r.bottom - b.bottom));
      if (d > 3) out.push(`обрезан рамкой ${desc(e).replace(/ «.*$/, '')} на ${Math.round(d)} px`);
    }
    if (it.kind === 'text' && it.decor === false) {
      const cs = getComputedStyle(it.el);
      if (/(hidden|clip)/.test(cs.overflowX) && it.el.scrollWidth > it.el.clientWidth + 1) out.push(`текст не влезает: ${it.el.scrollWidth}>${it.el.clientWidth}${cs.textOverflow === 'ellipsis' ? ' (многоточие)' : ''}`);
      if (/(hidden|clip)/.test(cs.overflowY) && it.el.scrollHeight > it.el.clientHeight + 2) out.push(`текст не влезает по высоте: ${it.el.scrollHeight}>${it.el.clientHeight}${cs.webkitLineClamp && cs.webkitLineClamp !== 'none' ? ' (line-clamp)' : ''}`);
    }
    if (out.length) overflow.push({ el: desc(it.el), path: path(it.el), kind: it.kind, what: out, box: R(r) });
  }
  if (document.scrollingElement.scrollWidth > vw + 1) overflow.push({ el: 'страница', what: [`горизонтальная прокрутка ${document.scrollingElement.scrollWidth}>${vw}`], box: { x: 0, y: 0, w: vw, h: 4 } });
  // (3) covered text
  const covered = [];
  for (const it of live) {
    if (it.kind !== 'text') continue;
    const r = it.vr; if (r.width < 2 || r.height < 2) continue;
    const bl = blocker(it.el, r.left + r.width / 2, r.top + r.height / 2);
    if (!bl || bl.gone || bl.modal) continue;
    const h = bl.by;
    covered.push({ text: desc(it.el), path: path(it.el), by: desc(h), byPath: path(h), painted: true, ok: okMark(it.el) || okMark(h), box: R(r), byBox: R(h.getBoundingClientRect()) });
  }
  pe.remove();
  return { vw, vh, overlaps: [...overlaps.values()].sort((a, b) => b.max - a.max), overflow, covered, counts: { items: items.length, live: live.length } };
}

async function draw(page, res) {
  await page.evaluate((res) => {
    const layer = document.createElement('div'); layer.id = 'r8-layer';
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
    const box = (b, color, tag) => { const d = document.createElement('div'); d.style.cssText = `position:absolute;left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;outline:2px solid ${color};background:${color}22`; if (tag) { const t = document.createElement('span'); t.textContent = tag; t.style.cssText = `position:absolute;left:0;top:-13px;font:bold 10px sans-serif;color:#fff;background:${color};padding:0 2px;white-space:nowrap`; d.appendChild(t); } layer.appendChild(d); };
    let n = 0;
    for (const o of res.overlaps.filter((o) => !o.ok && !o.nested).slice(0, 12)) { n++; o.boxes.forEach((b) => box(b, '#ff2020', 'O' + n)); }
    let m = 0;
    for (const o of res.overflow.slice(0, 14)) { m++; box(o.box, '#ff9800', 'X' + m); }
    let k = 0;
    for (const c of res.covered.filter((c) => !c.ok).slice(0, 10)) { k++; box(c.box, '#d500f9', 'T' + k); }
    document.body.appendChild(layer);
  }, res);
}

const browser = await chromium.launch();
const summary = [];
for (const [w, h] of SIZES) {
  for (const [name, go] of Object.entries(SCENES)) {
    if (onlyScenes && !onlyScenes.includes(name)) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    const id = `${label}-${name}-${w}x${h}`;
    try {
      await go(page);
      await page.evaluate(async () => { await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => 0))); });
      const res = await page.evaluate(analyze);
      res.errors = errs;
      writeFileSync(`${out}/${id}.json`, JSON.stringify(res, null, 1));
      await draw(page, res);
      await page.screenshot({ path: `${out}/${id}.png` });
      summary.push({ id, overlaps: res.overlaps.filter((o) => !o.ok && !o.nested).length, nested: res.overlaps.filter((o) => o.nested).length, ok: res.overlaps.filter((o) => o.ok).length, overflow: res.overflow.length, covered: res.covered.length, errs: errs.length });
      console.log(id, JSON.stringify(summary.at(-1)));
    } catch (e) { console.log(id, 'FAIL', e.message.split('\n')[0]); await page.screenshot({ path: `${out}/${id}-fail.png` }).catch(() => 0); }
    await ctx.close();
  }
}
await browser.close();
writeFileSync(`${out}/summary.json`, JSON.stringify(summary, null, 1));
