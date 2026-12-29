// Measures every sound file of public/sfx (window «Звук», task point 4) and draws its waveform and spectrum.
// Decodes with the system ffmpeg (as a player would, gapless mp3 honoured) and, for the loops, also with
// decodeAudioData of Chromium — the browser the site runs in. Writes report/zvuk/measure.json, measure.md and
// report/zvuk/pics/*.png (not in git). Exit code 1 if any file fails a check.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const SR = 44100;
const catalog = JSON.parse(readFileSync(join(root, 'src/ui/sound/catalog.json'), 'utf8'));
const sfx = join(root, 'public/sfx');
const rep = join(root, 'report/zvuk');
const pics = join(rep, 'pics');
mkdirSync(pics, { recursive: true });
const noPics = process.argv.includes('--no-pics');
const db = (x) => 20 * Math.log10(Math.max(Math.abs(x), 1e-12));

function decode(path, ch) {
  const raw = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', path, '-f', 'f32le', '-ac', String(ch), '-ar', String(SR), '-'], { maxBuffer: 1 << 28 });
  const all = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const n = all.length / ch;
  return Array.from({ length: ch }, (_, c) => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = all[i * ch + c]; return d; });
}
function probe(path) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path], { encoding: 'utf8' }));
  const s = j.streams[0];
  return { codec: s.codec_name, channels: s.channels, rate: Number(s.sample_rate), kbps: Math.round(Number(s.bit_rate ?? j.format.bit_rate) / 1000) };
}
function ebu(path) {
  const t = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const sum = t.slice(t.lastIndexOf('Summary:'));
  return { lufs: Number(/I:\s+(-?[\d.]+) LUFS/.exec(sum)?.[1]), truePeak: Number(/Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(sum)?.[1]) };
}
function rmsDb(chans, a, b) {
  let e = 0, n = 0;
  for (const d of chans) for (let i = Math.max(0, a); i < Math.min(d.length, b); i++) { e += d[i] * d[i]; n++; }
  return n ? db(Math.sqrt(e / n)) : -240;
}
/** K-weighting of ITU-R BS.1770 (the filter of LUFS: a shelf +4 dB above ~1.7 kHz and a cut below ~38 Hz), any sample rate. */
function kWeight(chans) {
  const bq = (x, b0, b1, b2, a1, a2) => { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  let K = Math.tan((Math.PI * 1681.974450955532) / SR), Q = 0.7071752369554193;
  const Vh = Math.pow(10, 3.99984385397 / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const sh = [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  K = Math.tan((Math.PI * 38.13547087602444) / SR); Q = 0.5003270373238773; a0 = 1 + K / Q + K * K;
  const hp = [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  return chans.map((d) => bq(bq(d, ...sh), ...hp));
}
/** The loudest 300 ms (the whole file if shorter), K-weighted RMS. */
function loudRms(raw, win = 0.3) {
  const chans = kWeight(raw);
  const n = chans[0].length, w = Math.min(n, Math.round(win * SR)), hop = Math.round(0.01 * SR);
  let best = -240;
  for (let s = 0; s + w <= n; s += hop) best = Math.max(best, rmsDb(chans, s, s + w));
  return best;
}
/** Share of the energy above 6 kHz, dB below the whole (a check for harsh highs): a 4th-order Butterworth high-pass (24 dB/oct), so the 2–3 kHz body of a sound does not count as "highs". */
function highShare(chans) {
  const biquad = (q) => {
    const w = (2 * Math.PI * 6000) / SR, a = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + a;
    return { b0: (1 + c) / 2 / a0, b1: -(1 + c) / a0, b2: (1 + c) / 2 / a0, a1: (-2 * c) / a0, a2: (1 - a) / a0 };
  };
  const run = (x, f) => {
    const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const v = f.b0 * x[i] + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
    return y;
  };
  let all = 0, hi = 0;
  for (const d of chans) {
    const h = run(run(d, biquad(0.5412)), biquad(1.3066));
    for (let i = 0; i < d.length; i++) { all += d[i] * d[i]; hi += h[i] * h[i]; }
  }
  return 10 * Math.log10(Math.max(hi, 1e-20) / Math.max(all, 1e-20));
}
/** The loudest 10 ms above 12 kHz (4th-order Butterworth high-pass), dB under the file's peak: a click or a hiss burst on an attack. */
function hf12(chans, peak) {
  const w = (2 * Math.PI * 12000) / SR, c = Math.cos(w);
  const bq = (q) => { const a = Math.sin(w) / (2 * q), a0 = 1 + a; return [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, (-2 * c) / a0, (1 - a) / a0]; };
  const run = (x, [b0, b1, b2, a1, a2]) => { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  const win = Math.round(0.01 * SR);
  let best = 0;
  for (const d of chans) {
    const h = run(run(d, bq(0.5412)), bq(1.3066));
    for (let s = 0; s + win <= h.length; s += Math.round(win / 2)) { let e = 0; for (let i = s; i < s + win; i++) e += h[i] * h[i]; best = Math.max(best, Math.sqrt(e / win)); }
  }
  return db(best) - db(peak);
}
function quantile(arr, q) { const s = Float32Array.from(arr).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }

/** Step at the seam of a loop played twice, against the steps inside the file. */
function seam(chans, barSec) {
  let step = 0, p999 = 0;
  for (const d of chans) {
    const n = d.length;
    step = Math.max(step, Math.abs(d[0] - d[n - 1]));
    const diffs = new Float32Array(n - 1);
    for (let i = 1; i < n; i++) diffs[i - 1] = Math.abs(d[i] - d[i - 1]);
    p999 = Math.max(p999, quantile(diffs, 0.999));
  }
  const n = chans[0].length;
  // the jump of the RMS of neighbour windows (20, 100, 500 ms) across the seam, against the same jumps inside the file:
  // a sea is never even, the seam must not stand out — not in the loudest quarter of the file's own jumps (p75)
  const wins = [0.02, 0.1, 0.5].map((sec) => {
    const w = Math.round(sec * SR);
    const jump = Math.abs(rmsDb(chans, n - w, n) - rmsDb(chans, 0, w));
    const jumps = [];
    if (barSec) {
      // music: the seam is a bar line — it must not stand out among the other bar lines of the loop (p75 of their jumps)
      for (let b = 1; b * barSec * SR + w < n; b++) { const s = Math.round(b * barSec * SR); jumps.push(Math.abs(rmsDb(chans, s - w, s) - rmsDb(chans, s, s + w))); }
      return { ms: sec * 1000, jump: +jump.toFixed(2), p75: +quantile(jumps, 0.75).toFixed(2) };
    }
    for (let s = w; s + w <= n; s += Math.round(w / 2)) jumps.push(Math.abs(rmsDb(chans, s - w, s) - rmsDb(chans, s, s + w)));
    return { ms: sec * 1000, jump: +jump.toFixed(2), p75: +quantile(jumps, 0.75).toFixed(2) };
  });
  return { step, p999, wins };
}

// ---- Chromium decode of the loops (the browser the site runs in) ----
let chromiumLoops = {};
{
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ executablePath: process.env.SOUND_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('about:blank');
  for (const cue of catalog.cues.filter((c) => c.loop)) {
    const file = `${cue.id}-1.mp3`;
    const b64 = readFileSync(join(sfx, file)).toString('base64');
    chromiumLoops[file] = await page.evaluate(async ({ b64, SR }) => {
      const bin = atob(b64), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const ac = new OfflineAudioContext(2, SR, SR);
      const buf = await ac.decodeAudioData(u.buffer);
      let step = 0;
      for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); step = Math.max(step, Math.abs(d[0] - d[d.length - 1])); }
      return { samples: buf.length, step };
    }, { b64, SR });
  }
  await browser.close();
}
const built = (() => { try { return Object.fromEntries(JSON.parse(readFileSync(join(rep, 'build.json'), 'utf8')).map((b) => [`${b.file}.mp3`, b])); } catch { return {}; } })();

const rows = [];
let total = 0;
/** Wave 4: the bytes of each look direction's own files (≤ 1.5 MB each) and of the common set. */
const lookKB = {};
const sizeOf = {};
for (const cue of catalog.cues) {
  for (let v = 1; v <= cue.variants; v++) {
    const file = `${cue.id}-${v}.mp3`;
    const path = join(sfx, file);
    const size = statSync(path).size;
    sizeOf[cue.id] = (sizeOf[cue.id] ?? 0) + size;
    if (cue.look) lookKB[cue.look] = (lookKB[cue.look] ?? 0) + size / 1024;
    else total += size;
    const p = probe(path);
    const chans = decode(path, p.channels);
    const n = chans[0].length;
    let peak = 0, clip = 0;
    for (const d of chans) for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); peak = Math.max(peak, a); if (a >= 0.999) clip++; }
    let lead = 0;
    while (lead < n && chans.every((d) => Math.abs(d[lead]) < peak * 0.01)) lead++;
    const f5 = Math.round(0.005 * SR);
    // a click at the start = steps in the first 5 ms steeper than the sound's own body (5–20 ms) and than 0.2
    let jump5 = 0, body = 0, first = 0;
    for (const d of chans) {
      first = Math.max(first, Math.abs(d[0]));
      // from the first audible sample (the file starts with ~10 ms of silence: a window from 0 would see only it)
      for (let i = Math.max(1, lead); i < Math.min(n, lead + f5); i++) jump5 = Math.max(jump5, Math.abs(d[i] - d[i - 1]));
      for (let i = lead + f5; i < Math.min(n, lead + 4 * f5); i++) body = Math.max(body, Math.abs(d[i] - d[i - 1]));
    }
    const e = ebu(path);
    const r = {
      file, group: cue.group, loop: !!cue.loop, sec: +(n / SR).toFixed(2), kb: +(size / 1024).toFixed(1), ...p,
      peak: +db(peak).toFixed(2), truePeak: e.truePeak, clip,
      leadMs: +((lead / SR) * 1000).toFixed(1), firstDb: +db(first).toFixed(1), jump5: +jump5.toFixed(4), body5: +body.toFixed(4),
      tail10: +rmsDb(chans, n - Math.round(0.01 * SR), n).toFixed(1), lastDb: +db(Math.max(...chans.map((d) => Math.abs(d[n - 1])))).toFixed(1),
      loud: +loudRms(chans).toFixed(1), lufs: e.lufs, high6k: +highShare(chans).toFixed(1), hf12: +hf12(chans, peak).toFixed(1),
    };
    if (cue.loop) {
      const s = seam(chans, cue.barSec);
      Object.assign(r, { seamStep: +s.step.toFixed(4), seamP999: +s.p999.toFixed(4), seamWins: s.wins });
      const c = chromiumLoops[file];
      const want = built[file]?.samples;
      Object.assign(r, { chromeSamples: c.samples, builtSamples: want ?? null, chromeSeamStep: +c.step.toFixed(4) });
    }
    // checks (task, point 4)
    const fails = [];
    if (r.peak > -1 || !(r.truePeak <= -1)) fails.push('пик > −1');
    if (clip) fails.push('клиппинг');
    if (r.hf12 > -30) fails.push('выброс выше 12 кГц');
    if (!cue.loop) {
      if (r.leadMs > 20) fails.push('тишина в начале > 20 мс');
      if (r.firstDb > -40 || (r.jump5 > 0.2 && r.jump5 > 1.5 * r.body5)) fails.push('скачок в первые 5 мс');
      if (r.tail10 > -50 || r.lastDb > -50) fails.push('хвост не затухает');
      if (p.channels !== 1) fails.push('не моно');
    } else {
      if (r.seamStep > r.seamP999) fails.push('шов петли: шаг');
      for (const w of r.seamWins) if (w.jump > w.p75) fails.push(`шов петли: громкость, окно ${w.ms} мс`);
      if (r.builtSamples && Math.abs(r.chromeSamples - r.builtSamples) > 0) fails.push(`Chromium: длина ${r.chromeSamples} ≠ ${r.builtSamples}`);
      if (r.chromeSeamStep > r.seamP999) fails.push('шов петли в Chromium');
      const [lo, hi] = cue.group === 'amb' ? [-30, -26] : [-24, -20];
      if (!(r.lufs >= lo && r.lufs <= hi)) fails.push(`LUFS вне ${lo}…${hi}`);
    }
    if (p.codec !== 'mp3' || p.kbps < 90 || p.kbps > 132) fails.push('не mp3 96–128k');
    r.ok = fails.length === 0;
    r.fails = fails;
    rows.push(r);
    if (!noPics) {
      const base = join(pics, file.replace('.mp3', ''));
      execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', path, '-filter_complex', `showwavespic=s=900x200:split_channels=1:colors=#1f4e79|#7a3b1f:scale=lin`, '-frames:v', '1', `${base}-wave.png`]);
      execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', path, '-lavfi', 'showspectrumpic=s=900x260:legend=1:scale=log:fscale=lin', '-frames:v', '1', `${base}-spec.png`]);
    }
  }
}

// groups: the loudest 300 ms, averaged in dB
const groups = {};
for (const r of rows) (groups[r.group] ??= []).push(r.loud);
const groupMean = Object.fromEntries(Object.entries(groups).map(([g, a]) => [g, +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1)]));
const uiBelowBattle = +(groupMean.battle - groupMean.ui).toFixed(1);
// within a group of effects, no file louder or quieter than the group by more than 3 dB (critic's sign 6)
for (const r of rows) {
  if (!['ui', 'battle', 'legend', 'sea'].includes(r.group)) continue;
  r.offGroup = +(r.loud - groupMean[r.group]).toFixed(2);
  if (Math.abs(r.offGroup) > 3) { r.fails.push(`громкость ${r.offGroup > 0 ? '+' : ''}${r.offGroup} дБ от группы`); r.ok = false; }
}
// a look direction: its own files ≤ 1.5 MB; what a player of it loads = the common set without what it replaces + its own
const looks = Object.fromEntries(Object.entries(catalog.looks ?? {}).map(([id, l]) => {
  const replaced = [...Object.keys(l.alias), ...(l.amb ? ['amb-menu', 'amb-table'] : [])].filter((x) => sizeOf[x]);
  const own = +(lookKB[id] ?? 0).toFixed(1);
  const loads = +((total - replaced.reduce((a, x) => a + sizeOf[x], 0)) / 1024 + own).toFixed(1);
  return [id, { name: l.name, ownKB: own, ok: own <= 1536, loadsKB: loads }];
}));
const summary = { files: rows.length, failed: rows.filter((r) => !r.ok).length, totalKB: +(total / 1024).toFixed(1), looks, groupMean, uiBelowBattle, uiBelowBattleOk: uiBelowBattle >= 6 && uiBelowBattle <= 10, totalOk: total <= 4 * 1024 * 1024 && Object.values(looks).every((l) => l.ok) };
writeFileSync(join(rep, 'measure.json'), JSON.stringify({ summary, rows }, null, 1));

const head = '| файл | группа | с | КБ | кан. | кбит/с | пик dBFS | true peak | клип | тишина в начале, мс | 1-й отсчёт dB | скачок 5 мс / тело 5–20 мс | хвост 10 мс dB | громкость 300 мс, dB (K-взвешенная, как в LUFS; у файла короче 300 мс — весь файл) | LUFS | доля выше 6 кГц, dB (фильтр 24 дБ/окт) | выброс выше 12 кГц, dB от пика | шов (шаг / p99.9 шагов; ΔRMS на шве / p75 внутри для окон 20, 100, 500 мс; Chromium отсчёты, шаг) | итог |';
const sep = '|' + '---|'.repeat(18);
const lines = rows.map((r) => `| ${r.file} | ${r.group} | ${r.sec} | ${r.kb} | ${r.channels} | ${r.kbps} | ${r.peak} | ${r.truePeak} | ${r.clip} | ${r.loop ? '—' : r.leadMs} | ${r.loop ? '—' : r.firstDb} | ${r.loop ? '—' : `${r.jump5} / ${r.body5}`} | ${r.loop ? '—' : r.tail10} | ${r.loud} | ${r.sec >= 3 ? r.lufs : `(${r.lufs})`} | ${r.high6k} | ${r.hf12} | ${r.loop ? `${r.seamStep} / ${r.seamP999}; ${r.seamWins.map((w) => `${w.jump}/${w.p75}`).join(', ')}; ${r.chromeSamples}=${r.builtSamples}, ${r.chromeSeamStep}` : '—'} | ${r.ok ? 'ок' : 'НЕТ: ' + r.fails.join(', ')} |`);
const md = [
  `# Замеры звуков (${new Date().toISOString().slice(0, 16)}Z)`, '',
  `Файлов: ${summary.files}, не прошли: ${summary.failed}. Общий набор: ${summary.totalKB} КБ (≤ 4096: ${total <= 4 * 1024 * 1024 ? 'да' : 'НЕТ'}).`,
  ...Object.entries(looks).map(([id, l]) => `Направление ${id} «${l.name}»: свои файлы ${l.ownKB} КБ (≤ 1536: ${l.ok ? 'да' : 'НЕТ'}); игрок с ?look=${id} грузит всего ${l.loadsKB} КБ.`),
  `Средняя громкость (самые громкие 300 мс, K-взвешенная), dB: ${Object.entries(groupMean).map(([g, v]) => `${g} ${v}`).join(', ')}. Интерфейс тише боя на ${uiBelowBattle} дБ (нужно 6–10: ${summary.uiBelowBattleOk ? 'да' : 'НЕТ'}).`,
  'LUFS в скобках — у файлов короче 3 с (там LUFS неточен, сравнение — по громкости 300 мс).',
  'Как мерится: тишина в начале — до первого отсчёта громче 1 % пика; скачок в первые 5 мс — первый отсчёт громче −40 dB или шаг между отсчётами в первые 5 мс от первого слышимого отсчёта > 0,2 и в 1,5 раза больше, чем в следующие 5–20 мс (у чистого высокого тона шаг большой и без щелчка); хвост — последние 10 мс и последний отсчёт тише −50 dB; шов петли — шаг конец→начало не больше 99,9-го перцентиля шагов внутри файла и скачок RMS соседних окон 20, 100 и 500 мс на шве не больше 75-го перцентиля таких же скачков внутри файла (море неровное само по себе: средний скачок 20-мс окон внутри — 1,6 дБ); у музыки шов — тактовая черта, его скачок не больше 75-го перцентиля скачков на остальных тактовых чертах петли; выброс выше 12 кГц — самые громкие 10 мс после фильтра 24 дБ/окт, не громче −30 dB от пика файла, отдельно в декодере Chromium.', '',
  head, sep, ...lines, '',
];
writeFileSync(join(rep, 'measure.md'), md.join('\n'));
console.log(md.slice(0, 5 + Object.keys(looks).length).join('\n'));
for (const r of rows.filter((x) => !x.ok)) console.log('НЕТ', r.file, r.fails.join(', '));
process.exit(summary.failed || !summary.totalOk || !summary.uiBelowBattleOk ? 1 : 0);
