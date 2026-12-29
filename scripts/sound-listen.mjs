// The listening page of the sounds (window «Звук»): every sound by group, «где звучит», buttons «ок / заменить /
// громче / тише» and «Скопировать отзыв». Writes public/sfx/listen.html (in git; the sounds next to it) and
// report/zvuk/listen-full.html — the same page in one file with the sounds inside (base64; not in git).
// Usage: npm run sound:listen
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(readFileSync(join(root, 'src/ui/sound/catalog.json'), 'utf8'));
const measurePath = join(root, 'report/zvuk/measure.json');
const measured = existsSync(measurePath) ? Object.fromEntries(JSON.parse(readFileSync(measurePath, 'utf8')).rows.map((r) => [r.file, r])) : {};

const GROUPS = [
  ['ui', 'Интерфейс'],
  ['battle', 'Бой'],
  ['legend', 'Легенды'],
  ['sea', 'Морская карта'],
  ['amb', 'Фон'],
  ['music', 'Музыка (проба)'],
];
// the default volumes of the game (src/ui/sound/settings.ts) on the square curve of the engine
const CHANNEL = { fx: Math.pow(0.8, 2), amb: Math.pow(0.5, 2), music: Math.pow(0.4, 2) };

function page(srcOf) {
  // wave 4: the look directions — which common sound each own sound replaces (the background replaces both seas)
  const looks = Object.entries(catalog.looks ?? {}).map(([id, l]) => ({ id, name: l.name }));
  const replaces = {};
  for (const [, l] of Object.entries(catalog.looks ?? {})) {
    for (const [from, to] of Object.entries(l.alias)) replaces[to] = catalog.cues.some((c) => c.id === from) ? from : null;
    if (l.amb) replaces[l.amb] = 'amb-table';
  }
  const sounds = catalog.cues.map((c) => ({
    id: c.id, group: c.group, where: c.where, loop: !!c.loop, gain: CHANNEL[c.channel], look: c.look ?? null, replaces: replaces[c.id] ?? null,
    files: Array.from({ length: c.variants }, (_, i) => {
      const f = `${c.id}-${i + 1}.mp3`;
      const m = measured[f];
      return { src: srcOf(f), label: `${i + 1}`, info: m ? `${m.sec} с, ${m.kb} КБ` : '' };
    }),
  }));
  const data = JSON.stringify({ groups: GROUPS, sounds, looks }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Звуки «Бортом к борту» — прослушивание</title>
<style>
  :root { --ink: #2b2118; --paper: #f4ead6; --line: #cdb994; --accent: #7a3b1f; --ok: #2f6b3a; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 16px/1.4 Georgia, 'Times New Roman', serif; color: var(--ink); background: var(--paper); }
  header { padding: 16px; border-bottom: 2px solid var(--line); }
  h1 { font-size: 22px; margin: 0 0 6px; }
  h2 { font-size: 19px; margin: 22px 16px 8px; color: var(--accent); }
  h2.looks { font-size: 22px; margin-top: 34px; padding-top: 14px; border-top: 2px solid var(--line); color: var(--ink); }
  h3 { font-size: 17px; margin: 18px 16px 6px; color: var(--accent); }
  p.sub { margin: 0 16px 10px; font-size: 14px; }
  button.cmp { background: transparent; border-style: dashed; }
  code { white-space: nowrap; font-size: 14px; }
  header a { color: var(--accent); }
  p.note { margin: 4px 0; font-size: 14px; }
  .row { margin: 0 12px 8px; padding: 10px 12px; background: #fffaf0; border: 1px solid var(--line); border-radius: 10px; }
  .where { font-weight: bold; }
  .id { font: 12px/1.2 monospace; color: #6b5a44; margin-left: 6px; }
  .line { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; align-items: center; }
  button { font: inherit; font-size: 15px; min-height: 40px; padding: 6px 12px; border-radius: 8px; border: 1px solid #a88d62; background: #efe2c6; color: var(--ink); cursor: pointer; }
  button.play { background: #3d2a1c; color: #f8eedb; border-color: #3d2a1c; }
  button.play.on { background: var(--accent); }
  button.mark.sel { background: var(--accent); color: #fff; border-color: var(--accent); }
  button.mark.sel[data-v="ок"] { background: var(--ok); border-color: var(--ok); }
  .info { font-size: 12px; color: #6b5a44; }
  input.comment { flex: 1 1 180px; min-height: 40px; font: inherit; font-size: 15px; padding: 6px 8px; border: 1px solid var(--line); border-radius: 8px; background: #fff; }
  footer { position: sticky; bottom: 0; padding: 10px 12px; background: #efe2c6; border-top: 2px solid var(--line); display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  footer textarea { width: 100%; min-height: 70px; font: 13px/1.3 monospace; display: none; }
  footer textarea.shown { display: block; }
  #count { font-size: 14px; }
</style>
</head>
<body>
<header>
  <h1>Звуки игры «Бортом к борту»</h1>
  <p class="note">Все звуки свои: синтезированы кодом, без чужих записей. Громкость здесь — как в игре по умолчанию (эффекты 80, фон 50, музыка 40).</p>
  <p class="note">Нажмите «Слушать», потом отметьте: <b>ок</b>, <b>заменить</b>, <b>громче</b> или <b>тише</b>; можно добавить слово в поле. Внизу — «Скопировать отзыв»: текст для чата.</p>
  ${(catalog.looks ? '<p class="note"><a href="#looks">Направления вида: d1 «Ночная палуба», d2 «Морская карта», d3 «Живое море»</a> — ниже, после общего набора.</p>' : '')}
</header>
<main id="list"></main>
<footer>
  <button id="copy" class="play">Скопировать отзыв</button>
  <button id="stop">Остановить всё</button>
  <span id="count"></span>
  <textarea id="out" readonly></textarea>
</footer>
<script>
const DATA = ${data};
const MARKS = ['ок', 'заменить', 'громче', 'тише'];
const state = {};
let ctx = null;
const buffers = {};
const playing = new Set();
function audio() {
  if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; ctx = new C(); }
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}
async function bufferOf(src) {
  if (buffers[src]) return buffers[src];
  let bytes;
  if (src.startsWith('data:')) {
    const bin = atob(src.slice(src.indexOf(',') + 1));
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    bytes = bytes.buffer;
  } else {
    const r = await fetch(src);
    if (!r.ok) throw new Error(r.status + ' ' + src);
    bytes = await r.arrayBuffer();
  }
  buffers[src] = await new Promise((res, rej) => audio().decodeAudioData(bytes, res, rej));
  return buffers[src];
}
function stopAll() {
  for (const p of playing) { try { p.src.stop(); } catch (e) {} p.btn && p.btn.classList.remove('on'); }
  playing.clear();
}
async function play(s, f, btn) {
  const c = audio();
  if (s.loop) {
    const was = [...playing].find((p) => p.btn === btn);
    if (was) { try { was.src.stop(); } catch (e) {} playing.delete(was); btn.classList.remove('on'); btn.textContent = 'Слушать'; return; }
  }
  try {
    const b = await bufferOf(f.src);
    const src = c.createBufferSource();
    src.buffer = b;
    src.loop = s.loop;
    const g = c.createGain();
    g.gain.value = s.gain;
    src.connect(g).connect(c.destination);
    src.start();
    const p = { src, btn: s.loop ? btn : null };
    playing.add(p);
    src.onended = () => playing.delete(p);
    if (s.loop) { btn.classList.add('on'); btn.textContent = 'Стоп'; }
  } catch (e) {
    btn.textContent = 'не загрузился';
  }
}
function render() {
  const list = document.getElementById('list');
  for (const [g, title] of DATA.groups) {
    const items = DATA.sounds.filter((s) => s.group === g && !s.look);
    if (!items.length) continue;
    const h = document.createElement('h2'); h.textContent = title; list.appendChild(h);
    for (const s of items) row(list, s);
  }
  // wave 4: the look directions — their own background and interface sounds over the common set
  if (DATA.looks.length) {
    const h = document.createElement('h2'); h.className = 'looks'; h.id = 'looks'; h.textContent = 'Направления вида'; list.appendChild(h);
    const p = document.createElement('p'); p.className = 'sub';
    p.innerHTML = 'У каждого направления — свой фон и свои звуки интерфейса поверх общего набора; бой, Легенды и морская карта — общие. В игре включаются адресом <code>?look=d1</code>, <code>?look=d2</code> или <code>?look=d3</code>. Кнопка с пунктиром — общий звук, который этот заменяет: для сравнения.';
    list.appendChild(p);
    for (const l of DATA.looks) {
      const h3 = document.createElement('h3'); h3.id = 'look-' + l.id; h3.textContent = l.id + ' «' + l.name + '»'; list.appendChild(h3);
      for (const s of DATA.sounds.filter((x) => x.look === l.id)) row(list, s);
    }
  }
}
function row(list, s) {
  {
    {
      const row = document.createElement('div'); row.className = 'row';
      const top = document.createElement('div');
      const w = document.createElement('span'); w.className = 'where'; w.textContent = s.where;
      const id = document.createElement('span'); id.className = 'id'; id.textContent = s.id;
      top.append(w, id); row.appendChild(top);
      const line1 = document.createElement('div'); line1.className = 'line';
      for (const f of s.files) {
        const b = document.createElement('button'); b.className = 'play';
        b.textContent = s.loop ? 'Слушать' : (s.files.length > 1 ? 'Слушать ' + f.label : 'Слушать');
        b.onclick = () => play(s, f, b);
        line1.appendChild(b);
      }
      const was = s.replaces && DATA.sounds.find((x) => x.id === s.replaces);
      if (was) {
        const b = document.createElement('button'); b.className = 'cmp';
        b.textContent = was.loop ? 'Общий фон' : 'Общий: ' + was.id;
        b.onclick = () => play(was, was.files[0], b);
        line1.appendChild(b);
      }
      const info = document.createElement('span'); info.className = 'info';
      info.textContent = s.files.map((f) => f.info).filter(Boolean).join(' · ') + (s.files.length > 1 ? ' — варианты чередуются в игре' : '');
      line1.appendChild(info);
      row.appendChild(line1);
      const line2 = document.createElement('div'); line2.className = 'line';
      for (const m of MARKS) {
        const b = document.createElement('button'); b.className = 'mark'; b.textContent = m; b.dataset.v = m;
        b.onclick = () => {
          const st = (state[s.id] ||= { mark: null, text: '' });
          st.mark = st.mark === m ? null : m;
          line2.querySelectorAll('button.mark').forEach((x) => x.classList.toggle('sel', x.dataset.v === st.mark));
          count();
        };
        line2.appendChild(b);
      }
      const inp = document.createElement('input'); inp.className = 'comment'; inp.placeholder = 'слово о звуке (по желанию)';
      inp.oninput = () => { (state[s.id] ||= { mark: null, text: '' }).text = inp.value; count(); };
      line2.appendChild(inp);
      row.appendChild(line2);
      list.appendChild(row);
    }
  }
}
function feedback() {
  const lines = [];
  for (const s of DATA.sounds) {
    const st = state[s.id];
    if (!st || (!st.mark && !st.text.trim())) continue;
    lines.push('- ' + s.id + ' (' + s.where + '): ' + (st.mark || 'заметка') + (st.text.trim() ? ' — ' + st.text.trim() : ''));
  }
  return lines.length ? 'Отзыв о звуках (' + lines.length + '):\\n' + lines.join('\\n') : 'Отзыв о звуках: пока ничего не отмечено.';
}
function count() {
  const n = DATA.sounds.filter((s) => state[s.id] && (state[s.id].mark || state[s.id].text.trim())).length;
  // (the look sounds are in DATA.sounds too: they go into the same feedback, by their id d1-…, d2-…, d3-…)
  document.getElementById('count').textContent = n ? 'отмечено: ' + n : '';
}
document.getElementById('copy').onclick = async () => {
  const text = feedback();
  const out = document.getElementById('out');
  out.value = text; out.classList.add('shown');
  try { await navigator.clipboard.writeText(text); document.getElementById('copy').textContent = 'Скопировано'; }
  catch (e) { out.focus(); out.select(); try { document.execCommand('copy'); document.getElementById('copy').textContent = 'Скопировано'; } catch (e2) { document.getElementById('copy').textContent = 'Выделите текст ниже'; } }
  setTimeout(() => (document.getElementById('copy').textContent = 'Скопировать отзыв'), 2500);
};
document.getElementById('stop').onclick = stopAll;
render();
</script>
</body>
</html>
`;
}

writeFileSync(join(root, 'public/sfx/listen.html'), page((f) => `./${f}`));
mkdirSync(join(root, 'report/zvuk'), { recursive: true });
const full = page((f) => `data:audio/mpeg;base64,${readFileSync(join(root, 'public/sfx', f)).toString('base64')}`);
writeFileSync(join(root, 'report/zvuk/listen-full.html'), full);
console.log(`public/sfx/listen.html — ${(readFileSync(join(root, 'public/sfx/listen.html')).length / 1024).toFixed(1)} КБ`);
console.log(`report/zvuk/listen-full.html — ${(full.length / 1024 / 1024).toFixed(2)} МБ (звуки внутри, один файл)`);
