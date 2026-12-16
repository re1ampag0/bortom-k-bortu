// Frame check of the sketches (own Playwright script, the rules of the task):
//  1) every top-level block inside the screen; 2) top-level blocks do not overlap and keep ≥ 8 px between them
//  (the hand counts as the union of its cards); 3) no text and no button over a ship picture
//  (ship pictures: img from gen/out, cut by their clipping frame); [data-art-overlap-ok] marks an intended overlap.
// node check.cjs [k...] [--pc]  → report/koncept/check.json
const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const args = process.argv.slice(2), pc = args.includes('--pc'), ks = args.filter((a) => /^\d$/.test(a)); const list = ks.length ? ks : ['1', '2', '3', '4', '5', '6'];
  const b = await chromium.launch(); const out = {};
  for (const k of list) {
    const p = await b.newPage({ viewport: pc ? { width: 1366, height: 768 } : { width: 430, height: 932 } });
    await p.goto(`http://127.0.0.1:5199/bortom-k-bortu/koncept/index.html?k=${k}${pc ? '&pc' : ''}`, { waitUntil: 'networkidle' }); await p.evaluate(() => window.__ready);
    out['k' + k] = await p.evaluate(() => {
      const f = [], W = innerWidth, H = innerHeight, R = (e) => e.getBoundingClientRect();
      const box = (e) => { if (e.matches('.hand,.tray')) { const cs = [...e.querySelectorAll('.kc')].map(R); if (e.matches('.tray')) return R(e); return { left: Math.min(...cs.map((r) => r.left)), top: Math.min(...cs.map((r) => r.top)), right: Math.max(...cs.map((r) => r.right)), bottom: Math.max(...cs.map((r) => r.bottom)) }; } return R(e); };
      const scr = document.querySelector('.scr'); const tops = [...scr.children].filter((e) => !e.matches('.scene,.chart,.felt,.ground,.room,.night,style') && getComputedStyle(e).display !== 'none');
      const nm = (e) => (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : e.tagName);
      for (const e of tops) { const r = box(e); if (r.left < -0.5 || r.top < -0.5 || r.right > W + 0.5 || r.bottom > H + 0.5) f.push(`за экраном: ${nm(e)} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`); }
      for (let i = 0; i < tops.length; i++) for (let j = i + 1; j < tops.length; j++) { const a = box(tops[i]), c = box(tops[j]);
        if (tops[i].hasAttribute('data-art-overlap-ok') || tops[j].hasAttribute('data-art-overlap-ok')) continue;
        const gx = Math.max(c.left - a.right, a.left - c.right), gy = Math.max(c.top - a.bottom, a.top - c.bottom), gap = Math.max(gx, gy);
        if (gap < 8 - 0.5) f.push(`${gap < 0 ? 'наложение' : 'зазор ' + gap.toFixed(1) + ' px'}: ${nm(tops[i])} × ${nm(tops[j])}`); }
      const clip = (img) => { let r = R(img), e = img.parentElement; while (e && e !== document.body) { const s = getComputedStyle(e); if (s.overflow !== 'visible') { const q = R(e); r = { left: Math.max(r.left, q.left), top: Math.max(r.top, q.top), right: Math.min(r.right, q.right), bottom: Math.min(r.bottom, q.bottom) }; } e = e.parentElement; } return r; };
      const pics = [...document.querySelectorAll('img')].filter((i) => /gen\/out\/(port|hit|pano|sol)/.test(i.src) && !i.closest('.kc')).map((i) => ({ i, r: clip(i) }));
      const texty = [...document.querySelectorAll('body *')].filter((e) => !e.closest('.kc') && !e.closest('style') && ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.matches('button')));
      for (const t of texty) { if (t.closest('[data-art-overlap-ok]')) continue; const a = R(t); if (a.width === 0) continue;
        for (const { i, r } of pics) { if (i.closest('.stand') && t.closest('.stand')) continue; const ox = Math.min(a.right, r.right) - Math.max(a.left, r.left), oy = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top);
          if (ox > 0.5 && oy > 0.5) f.push(`текст/кнопка на рисунке корабля: ${nm(t)} «${t.textContent.trim().slice(0, 24)}»`); } }
      return [...new Set(f)];
    });
    await p.close(); }
  await b.close(); fs.writeFileSync(`/home/user/bortom-k-bortu/report/koncept/check${pc ? '-pc' : ''}.json`, JSON.stringify(out, null, 1));
  for (const [k, v] of Object.entries(out)) console.log(k, v.length, v.slice(0, 12).join(' | ')); })();
