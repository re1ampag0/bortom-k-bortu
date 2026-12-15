#!/usr/bin/env node
// act.mjs (copy of docs/ui/ux2/tools/act.mjs for the full UI) — the only way the Novice touches the prototype.
// Needs a static server at the repo root: python3 -m http.server 8765 --bind 127.0.0.1. Query = page and params, e.g. "app.html?look=chart#menu".
// Every call is written to <dir>/act-log.txt.
//   node act.mjs start <dir> phone|pc [query]   open the prototype (default query: ?) and keep the browser
//   node act.mjs shot                           screenshot -> path printed (look at it)
//   node act.mjs tap X Y | hold X Y [ms] | drag X1 Y1 X2 Y2 | hover X Y | key Name | type TEXT | scroll X Y DY | wait MS
//   node act.mjs task N "text"                  mark the start of task N in the log
//   node act.mjs stop                           close the browser, print the summary
// Every call needs ACT_ID=<name> in the environment (one browser per name), e.g. ACT_ID=phone node act.mjs shot
// Coordinates are CSS pixels of the screenshot divided by its scale (shots are 1:1).
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGE = 'http://127.0.0.1:8765/docs/ui/full/';
const ID = process.env.ACT_ID || '';
if (!ID) { console.log('Задайте ACT_ID, например: ACT_ID=phone node act.mjs shot'); process.exit(1); }
const SESSION = path.resolve(HERE, '../../../../report/udobstvo/.act-session-' + ID + '.json');
const [cmd, ...args] = process.argv.slice(2);

if (cmd === 'serve') serve(...args);
else if (cmd === 'start') start(...args);
else send(cmd, args);

async function start(dir, device = 'phone', query = '') {
  dir = path.resolve(dir); fs.mkdirSync(dir, { recursive: true });
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'serve', dir, device, query], { detached: true, stdio: 'ignore' });
  child.unref();
  for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 200)); if (fs.existsSync(SESSION) && JSON.parse(fs.readFileSync(SESSION)).pid === child.pid) break; }
  send('shot', []);
}

function send(c, a) {
  if (!fs.existsSync(SESSION)) { console.log('Нет открытой сессии: сначала start'); process.exit(1); }
  const { port } = JSON.parse(fs.readFileSync(SESSION));
  const req = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/' }, res => { let b = ''; res.on('data', d => b += d); res.on('end', () => console.log(b)); });
  req.on('error', e => console.log('Сессия не отвечает: ' + e.message));
  req.end(JSON.stringify({ c, a }));
}

async function serve(dir, device, query) {
  const { chromium } = require('playwright');
  const vp = device === 'pc' ? { width: 1366, height: 768 } : { width: 390, height: 844 };
  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  const page = await browser.newPage({ viewport: vp });
  await page.goto(PAGE + (query || ''));
  await page.waitForTimeout(300);
  const log = path.join(dir, 'act-log.txt');
  const t0 = Date.now(); let n = 0, task = 0, evSeen = await page.evaluate(() => (window.__ev || []).length), cur = { x: vp.width / 2, y: vp.height / 2 };
  const stats = {};
  const line = s => fs.appendFileSync(log, s + '\n');
  line(`# start ${new Date().toISOString()} device=${device} ${vp.width}x${vp.height} query=${query || '-'}`);
  const under = (x, y) => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); if (!e) return 'nothing';
    const bt = e.closest('a[href],button:not([data-k])'); if (bt && !bt.closest('#app')) return 'button:' + (bt.textContent || bt.getAttribute('aria-label') || '').trim().slice(0, 30);
    const k = e.closest('[data-k]'); if (k) return k.dataset.k + ':' + (k.textContent || '').trim().slice(0, 30);
    const s = e.closest('[data-src],[data-drop],[data-info],[data-card]'); if (s) return 'object:' + (s.dataset.src || s.dataset.drop || s.dataset.info || s.dataset.card);
    return 'table'; }, [x, y]);
  const glide = async (to, ms) => { const steps = Math.max(8, Math.round(ms / 16)), f = { ...cur }; for (let i = 1; i <= steps; i++) { await page.mouse.move(f.x + (to.x - f.x) * i / steps, f.y + (to.y - f.y) * i / steps); await page.waitForTimeout(16); } cur = to; };
  const shot = async () => { const p = path.join(dir, String(++n).padStart(3, '0') + '-shot.png'); await page.screenshot({ path: p }); return p; };
  const events = async () => { const all = await page.evaluate(() => (window.__ev || []).map(e => ({ ...e }))); if (all.length < evSeen) evSeen = 0; const ev = all.slice(evSeen); evSeen += ev.length; return ev.filter(e => !['select'].includes(e.type)).map(e => e.type + (e.detail ? '(' + e.detail + ')' : '')).join(', '); };
  const srv = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', async () => {
    const { c, a } = JSON.parse(b || '{}'); const num = a.map(Number); let out = '', what = '';
    const T = ((Date.now() - t0) / 1000).toFixed(1);
    try {
      if (c === 'tap') { what = await under(num[0], num[1]); await glide({ x: num[0], y: num[1] }, 120); await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up(); }
      else if (c === 'hold') { what = await under(num[0], num[1]); await glide({ x: num[0], y: num[1] }, 120); await page.mouse.down(); await page.waitForTimeout(num[2] || 800); out = 'пока держу: ' + await shot() + '\n'; await page.mouse.up(); }
      else if (c === 'drag') { what = await under(num[0], num[1]) + ' -> ' + await under(num[2], num[3]); await glide({ x: num[0], y: num[1] }, 120); await page.mouse.down(); await page.waitForTimeout(60); await glide({ x: num[2], y: num[3] }, 500); await page.waitForTimeout(250); out = 'перед отпусканием: ' + await shot() + '\n'; await page.mouse.up(); }
      else if (c === 'hover') { what = await under(num[0], num[1]); await glide({ x: num[0], y: num[1] }, 200); }
      else if (c === 'type') { what = 'type'; await page.keyboard.type(a.join(' '), { delay: 30 }); }
      else if (c === 'scroll') { what = await under(num[0], num[1]); await glide({ x: num[0], y: num[1] }, 100); await page.mouse.wheel(0, num[2] || 300); }
      else if (c === 'key') { what = 'key ' + a[0]; await page.keyboard.press(a[0]); }
      else if (c === 'wait') { await page.waitForTimeout(Math.min(num[0] || 1000, 15000)); line(`${T}s task=${task} wait ${num[0] || 1000}`); }
      else if (c === 'task') { task = num[0]; line(`## task ${task} ${a.slice(1).join(' ')} t=${T}s`); }
      if (['tap', 'hold', 'drag', 'hover', 'key', 'type', 'scroll', 'wait', 'shot', 'stop'].includes(c)) { await page.waitForTimeout(c === 'shot' || c === 'stop' ? 0 : 700); out += await shot(); }
      if (['tap', 'hold', 'drag', 'key', 'hover', 'type', 'scroll'].includes(c)) { const ev = await events(); stats[task] = stats[task] || { actions: 0, noEffect: 0, buttons: 0 }; const st = stats[task]; st.actions++;
        if (!ev) st.noEffect++; if (/^button/.test(what)) st.buttons++;
        line(`${T}s task=${task} ${c} ${a.join(' ')} | под пальцем: ${what} | события: ${ev || '-'}`); }
      else if (c === 'shot') line(`${T}s task=${task} shot`);
      if (c === 'stop') { line('# stop ' + T + 's ' + JSON.stringify(stats)); out = 'Сводка по заданиям: ' + JSON.stringify(stats); }
    } catch (e) { out = 'Ошибка: ' + e.message; line(`${T}s ERROR ${c} ${e.message}`); }
    res.end(out);
    if (c === 'stop') { await browser.close(); srv.close(); fs.rmSync(SESSION, { force: true }); process.exit(0); }
  }); });
  srv.listen(0, '127.0.0.1', () => fs.writeFileSync(SESSION, JSON.stringify({ port: srv.address().port, pid: process.pid, dir })));
}
