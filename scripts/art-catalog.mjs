#!/usr/bin/env node
// art-catalog: one page with every drawing listed in docs/art/MAP.md — ships, icons, card pictures, posters,
// prototypes — each signed «путь · ветка · статус». Files of other branches are read with `git show`.
//
//   node scripts/art-catalog.mjs                 # → report/svod/catalog.html (+ report/svod/catalog/ files), built from scratch
//   node scripts/art-catalog.mjs --out <dir> --max 40
//
// Rows come from the tables of docs/art/MAP.md: the «Путь» column gives the paths (backticks, {a,b} and * work),
// the «Ветка» column the branch (main / int → integration/2026-12; a deleted PR branch → refs/pull/N/head).
// Drawings made by code (src/ui/game/art/*.ts and *.json) are built with esbuild and every exported SVG string is shown.
// At the end it checks that every MAP.md row is in the catalog.

import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve, extname, basename, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const out = resolve(root, opt('out', 'report/svod'));
const MAX = Number(opt('max', 40));
const filesDir = join(out, 'catalog');
const INT = 'origin/integration/2026-12';

const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 256 << 20 });
const gitBuf = (...a) => execFileSync('git', a, { cwd: root, maxBuffer: 256 << 20 });
const hasRef = (r) => { try { git('rev-parse', '--verify', '-q', r + '^{commit}'); return true; } catch { return false; } };

// ---------- refs ----------
const prHeads = {}; // PR number → ref we can read
function refFor(branchCell, mainInt) {
  const ticks = [...branchCell.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  for (const t of ticks) {
    const name = t.split(':')[0].trim();
    if (/^[\w./-]+$/.test(name) && name.includes('/') && !name.endsWith('/') && !/\.\w+$/.test(name) && !/^(src|docs|tools|scripts|public)\//.test(name)) {
      if (!hasRef('origin/' + name)) { try { execFileSync('git', ['fetch', '-q', 'origin', `${name}:refs/remotes/origin/${name}`], { cwd: root, stdio: 'ignore' }); } catch {} }
      if (hasRef('origin/' + name)) return { ref: 'origin/' + name, label: name };
    }
  }
  const inMain = /^да/.test(mainInt.trim()), inInt = /да\s*$/.test(mainInt.trim());
  if (inMain || inInt) return { ref: INT, label: inMain ? 'main, integration' : 'integration' };
  const pr = branchCell.match(/#(\d+)/);
  if (pr) {
    const n = pr[1], r = `refs/remotes/pr/${n}`;
    if (!prHeads[n]) { if (!hasRef(r)) { try { git('fetch', '-q', 'origin', `pull/${n}/head:${r}`); } catch {} } prHeads[n] = hasRef(r) ? r : null; }
    if (prHeads[n]) return { ref: prHeads[n], label: `PR #${n}` };
  }
  return { ref: INT, label: 'integration' };
}
const lsCache = {};
const ls = (ref) => (lsCache[ref] ||= git('ls-tree', '-r', '--name-only', ref).split('\n').filter(Boolean));

// ---------- MAP.md ----------
function parseMap(text) {
  const rows = []; let h2 = '', h3 = '', header = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) { h2 = line.slice(3).trim(); h3 = ''; header = null; continue; }
    if (line.startsWith('### ')) { h3 = line.slice(4).trim(); header = null; continue; }
    if (!line.startsWith('|')) { header = null; continue; }
    const cells = line.trim().replace(/^\||\|$/g, '').split(' | ').map((c) => c.trim());
    if (!header) { header = cells; continue; }
    if (cells.every((c) => /^-+$/.test(c))) continue;
    const col = (name) => { const i = header.findIndex((h) => h.startsWith(name)); return i >= 0 ? cells[i] || '' : ''; };
    rows.push({ section: h2, sub: h3, what: col('Что'), path: col('Путь'), branch: col('Ветка'), mainInt: col('main'), best: col('Лучшая'), status: col('Статус') });
  }
  return rows.filter((r) => r.path);
}
const expandBraces = (s) => { const m = s.match(/\{([^{}]+)\}/); return m ? m[1].split(',').flatMap((x) => expandBraces(s.replace(m[0], x))) : [s]; };
function patternsOf(pathCell) {
  const ps = [];
  for (const m of pathCell.matchAll(/`([^`]+)`/g)) {
    let p = m[1].trim();
    if (!/[/.]/.test(p) || /\s/.test(p) && !p.includes('/')) continue;
    p = p.replace(/^.*?:(?=[\w.]+\/)/, '');
    for (const e of expandBraces(p)) ps.push(e);
  }
  // bare names after a path in the same cell («…/art/*.ts», `cannon.ts`) — relative to the first path's folder
  const base = ps.find((p) => p.includes('/'));
  return ps.map((p) => (!p.includes('/') && base ? dirname(base) + '/' + p : p));
}
const toRe = (p) => new RegExp('^' + p.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + (p.endsWith('/') ? '.*' : '(/.*)?') + '$');

// ---------- drawings made by code ----------
const IMG = new Set(['.svg', '.webp', '.png', '.jpg', '.jpeg']);
const codeCache = {};
async function svgsFromModule(ref, path) {
  const key = ref + ':' + path; if (codeCache[key]) return codeCache[key];
  const res = [];
  try {
    if (path.endsWith('.json')) {
      const data = JSON.parse(git('show', key));
      for (const [k, v] of Object.entries(data)) if (typeof v === 'string' && /<(path|g|ellipse|defs)\b/.test(v))
        res.push({ name: k, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 78">${v}</svg>` });
    } else if (ref === INT && existsSync(join(root, path))) {
      const { build } = await import('esbuild');
      const tmp = join(filesDir, '_mod', basename(path) + '.mjs');
      await build({ entryPoints: [join(root, path)], bundle: true, format: 'esm', platform: 'node', outfile: tmp, logLevel: 'silent', loader: { '.svg': 'text' } });
      const mod = await import(pathToFileURL(tmp).href + '?' + Date.now());
      const take = (name, v) => { if (typeof v === 'string' && v.includes('<svg')) res.push({ name, svg: v.slice(v.indexOf('<svg'), v.lastIndexOf('</svg>') + 6) }); };
      for (const [k, v] of Object.entries(mod)) {
        take(k, v);
        if (v && typeof v === 'object') for (const [k2, v2] of Object.entries(v)) {
          take(`${k}.${k2}`, v2);
          if (typeof v2 === 'function' && v2.length === 0) { try { take(`${k}.${k2}()`, v2()); } catch {} }
        }
        if (typeof v === 'function' && v.length === 0) { try { take(k + '()', v()); } catch {} }
      }
      const recipe = RECIPES[basename(path)];
      if (recipe) for (const [n, v] of recipe(mod)) { try { take(n, typeof v === 'function' ? v() : v); } catch {} }
    }
  } catch (e) { res.push({ error: String(e.message || e).slice(0, 120) }); }
  return (codeCache[key] = res);
}

// Drawings behind functions with arguments: how to call them for the catalog.
const SHIPS = ['Ж', 'М', 'И', 'Г'];
const RECIPES = {
  'ships.ts': (m) => SHIPS.map((c) => [`shipSvg(${c})`, () => m.shipSvg(c, 116, 56)]),
  'wx.ts': (m) => 'calm wind fog storm wave maelstrom clear mermaids tortuga rum caravan wet reefs thunder fleet moon current'.split(' ').map((k) => [`wxSvg(${k})`, () => m.wxSvg(k, 80, 68)]),
  'status.ts': (m) => [...Object.keys(m.STATUS_ICON || {}).map((k) => [`statusSvg(${k})`, () => m.statusSvg(k, 48)]), ['tridentSvg', () => m.tridentSvg(40)]],
  'status3.ts': (m) => Object.keys(m.ST3 || {}).map((k) => [`stBadge(${k})`, () => m.stBadge(k, 44)]),
  'medal.ts': (m) => [['medalSvg', () => m.medalSvg(80)]],
  'medals.ts': (m) => Object.keys(m.MEDAL || {}).map((k) => [`legendMedal(${k})`, () => m.legendMedal(k, 'c' + k.length)]),
  'oak.ts': (m) => ['anchor', 'muzzle'].map((k) => [`oakMedal(${k})`, () => m.oakMedal(k)]),
  'fan.ts': (m) => [['fanSvg(3)', () => m.fanSvg(3)]],
  'legendArt.ts': (m) => [['bottleArt', () => m.bottleArt({ ship: true, cork: true })], ['compassArt', () => m.compassArt('c1')]],
  'deckTile.ts': (m) => [['deckTileSvg', () => m.deckTileSvg(7)]],
};

// Previews for rows whose drawing is produced by a tool (print kit) and not stored as a picture.
const PREVIEWS = [
  [/tools\/print\/parts\/boards/, 'claude/fervent-fermat-pzvh53', ['docs/mockups/print/V2ship.jpg']],
  [/tools\/print\/parts\/scheme/, 'claude/fervent-fermat-pzvh53', ['docs/mockups/print/V2type.jpg']],
  [/tools\/print\/icons|tools\/print\/parts\/icons/, 'claude/fervent-fermat-pzvh53', ['docs/mockups/print/Icons2.jpg']],
  [/tools\/print\/parts\/tokens|mark-coin/, 'claude/fervent-fermat-pzvh53', ['docs/mockups/print/Backs2.jpg']],
  [/tools\/card-art\/scenes/, 'claude/fervent-fermat-pzvh53', ['docs/mockups/print/art/yadra.jpg', 'docs/mockups/print/art/uyti-po-vetru.jpg', 'docs/mockups/print/art/verf-kompanii.jpg']],
  [/docs\/mockups\/print\/STYLE\.md/, 'claude/fervent-fermat-pzvh53', ['docs/mockups/print/style/da-1-metall-kontur.jpg', 'docs/mockups/print/style/da-2-more-nebo.jpg', 'docs/mockups/print/style/net-1-rovnyy-pol.jpg']],
  [/docs\/ui\/full/, 'coord/board', ['docs/coord/shots/svod/calib-proto-*']],
  [/src\/ui\/CardView\.tsx/, 'integration/2026-12', ['src/ui/art/cards/thumb/*']],
];

// ---------- build ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const md = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
rmSync(join(out, 'catalog.html'), { force: true });
rmSync(filesDir, { recursive: true, force: true });
mkdirSync(join(filesDir, '_mod'), { recursive: true });

const mapText = readFileSync(join(root, 'docs/art/MAP.md'), 'utf8');
const rows = parseMap(mapText);
let fileNo = 0;
const saveBlob = (ref, path) => {
  const name = `${++fileNo}-${basename(path)}`;
  writeFileSync(join(filesDir, name), gitBuf('show', `${ref}:${path}`));
  return 'catalog/' + name;
};
const saveSvg = (svg, label) => { const name = `${++fileNo}-${label.replace(/[^\w.-]+/g, '_')}.svg`; writeFileSync(join(filesDir, name), svg.includes('xmlns') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')); return 'catalog/' + name; };

const sections = [];
const report = [];
for (const r of rows) {
  const { ref, label } = refFor(r.branch, r.mainInt);
  const pats = patternsOf(r.path);
  const tiles = [];
  let total = 0;
  const files = ls(ref);
  for (const p of pats) {
    const re = toRe(p);
    const hits = files.filter((f) => re.test(f));
    for (const f of hits) {
      const ext = extname(f).toLowerCase();
      if (IMG.has(ext)) { total++; if (tiles.length < MAX) tiles.push({ src: saveBlob(ref, f), cap: f }); }
      else if ((ext === '.ts' || ext === '.json') && /src\/ui\/game\/art\//.test(f)) {
        for (const s of await svgsFromModule(ref, f)) {
          if (s.error) { tiles.push({ note: `${f}: ${s.error}` }); continue; }
          total++; if (tiles.length < MAX) tiles.push({ src: saveSvg(s.svg, basename(f) + '-' + s.name), cap: `${f} · ${s.name}` });
        }
      }
    }
  }
  let preview = false;
  if (!total) for (const [re, br, list] of PREVIEWS) if (pats.some((p) => re.test(p))) {
    const pref = 'origin/' + br; const pf = ls(pref);
    for (const l of list) for (const f of pf.filter((x) => toRe(l).test(x)).slice(0, 8)) { total++; preview = true; tiles.push({ src: saveBlob(pref, f), cap: `${f} (${br})` }); }
  }
  report.push({ what: r.what, section: r.section, total, preview });
  sections.push({ ...r, ref, label, tiles, total, preview });
}

const groups = [];
for (const s of sections) { const k = s.section; let g = groups.find((x) => x.k === k); if (!g) groups.push(g = { k, items: [] }); g.items.push(s); }
const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Каталог рисунка — Бортом к борту</title>
<style>
body{margin:0;background:#1b140d;color:#efe3c8;font:15px/1.4 'Alegreya Sans',Georgia,serif}
header{padding:18px 20px;background:linear-gradient(#3a2814,#24180c);border-bottom:2px solid #c9a048}
h1{font:700 28px 'Alegreya SC',Georgia,serif;color:#f0d27a;margin:0}
h2{font:700 22px 'Alegreya SC',Georgia,serif;color:#f0d27a;margin:28px 20px 8px;border-bottom:1px solid #c9a04866}
nav a{color:#e0bd62;margin-right:12px}
.row{margin:10px 20px 18px;padding:12px;background:#2a1e12;border:1px solid #5c4615;border-radius:8px}
.cap{font-size:13px;color:#d8c9a6;margin-bottom:8px}.cap b{color:#f0d27a;font-size:15px}.cap code{color:#e9d7a8;background:#0003;padding:0 3px;border-radius:3px;word-break:break-all}
.st{display:inline-block;margin-top:4px;padding:1px 6px;border-radius:4px;background:#0004}
.st.ok{color:#9fd38a}.st.no{color:#f08a7a}.st.wip{color:#e9c46a}
.grid{display:flex;flex-wrap:wrap;gap:8px}
figure{margin:0;width:150px;background:#f3ead4;border-radius:6px;padding:6px;color:#3b2a14}
figure img{display:block;width:138px;height:104px;object-fit:contain;background:repeating-conic-gradient(#e8dcc0 0 25%,#f6efdd 0 50%) 0 0/16px 16px}
figcaption{font-size:10.5px;line-height:1.2;word-break:break-all;margin-top:4px}
.more{align-self:center;color:#e0bd62}.empty{color:#c9a04899;font-style:italic}
@media(max-width:600px){figure{width:calc(50% - 4px);box-sizing:border-box}figure img{width:100%}.row,h2{margin-left:10px;margin-right:10px}}
</style></head><body>
<header><h1>Каталог рисунка</h1><div>Все позиции <code>docs/art/MAP.md</code>: путь · ветка · статус. Собран ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC скриптом <code>scripts/art-catalog.mjs</code>.</div>
<nav>${groups.map((g, i) => `<a href="#s${i}">${esc(g.k)}</a>`).join('')}</nav></header>
${groups.map((g, i) => `<h2 id="s${i}">${esc(g.k)}</h2>` + g.items.map((s) => {
  const cls = /^\**отвергнуто|^\**отвергнуто/i.test(s.status) || /отвергнуто|снято|не брать/i.test(s.status + s.best) ? 'no' : /^\**принято/i.test(s.status) ? 'ok' : 'wip';
  return `<div class="row" data-what="${esc(s.what)}"><div class="cap"><b>${md(s.what)}</b>${s.sub ? ` <span>(${esc(s.sub)})</span>` : ''}<br>${md(s.path)} · <i>${esc(s.label)}</i>${s.best ? ` · лучшая: ${md(s.best)}` : ''}<br><span class="st ${cls}">${md(s.status)}</span></div>
<div class="grid">${s.tiles.map((t) => t.note ? `<div class="empty">${esc(t.note)}</div>` : `<figure><img loading="lazy" src="${t.src}" alt=""><figcaption>${esc(t.cap)}</figcaption></figure>`).join('')}${s.total > s.tiles.length ? `<div class="more">… ещё ${s.total - s.tiles.length}</div>` : ''}${!s.total ? '<div class="empty">картинок нет: код или документ без рисунка — смотри путь</div>' : ''}${s.preview ? '<div class="empty">(вид — по листу-образцу ветки)</div>' : ''}</div></div>`;
}).join('')).join('')}
</body></html>`;
writeFileSync(join(out, 'catalog.html'), html);
rmSync(join(filesDir, '_mod'), { recursive: true, force: true });

const missing = report.filter((r) => !html.includes(`data-what="${esc(r.what)}"`));
const empty = report.filter((r) => !r.total);
console.log(`art-catalog: позиций в MAP.md ${rows.length}, в каталоге ${rows.length - missing.length}, картинок ${report.reduce((s, r) => s + r.total, 0)} (показано не больше ${MAX} на позицию)`);
if (empty.length) console.log(`без картинок (${empty.length}):\n` + empty.map((r) => `  - ${r.section} · ${r.what}`).join('\n'));
if (missing.length) { console.log('НЕТ В КАТАЛОГЕ:\n' + missing.map((r) => '  - ' + r.what).join('\n')); process.exit(1); }
console.log(`→ ${join(out, 'catalog.html')}`);
