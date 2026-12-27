// Builds the sounds of the site (window «Звук»): renders every recipe of scripts/sound-synth/recipes.js in an
// OfflineAudioContext of the preinstalled Chromium, finishes the samples here (start, tail, loop seam, level of the
// group, a soft peak limiter) and encodes mp3 with the system ffmpeg (libmp3lame) into public/sfx/.
// WAV copies go to report/zvuk/wav/ (not in git). Usage: node scripts/sound-build.mjs [id …]
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const SR = 44100;
const catalog = JSON.parse(readFileSync(join(root, 'src/ui/sound/catalog.json'), 'utf8'));
const only = process.argv.slice(2);
const outDir = join(root, 'public/sfx');
const wavDir = join(root, 'report/zvuk/wav');
mkdirSync(outDir, { recursive: true });
mkdirSync(wavDir, { recursive: true });

/** Level of each group: one-shots by the loudest 300 ms (RMS, dBFS), loops by integrated loudness (LUFS). */
const TARGET = { ui: { rms: -22 }, battle: { rms: -13 }, legend: { rms: -15 }, sea: { rms: -15 }, amb: { lufs: -28 }, music: { lufs: -22 } };
const CEILING = -2.0; // dBFS before mp3: the encoder adds a few tenths; the decoded file must stay ≤ −1
const XFADE = 5; // s, the crossfade that closes an ambience loop
const db = (x) => 20 * Math.log10(Math.max(x, 1e-12));
const undb = (d) => Math.pow(10, d / 20);

function writeWav(path, chans) {
  const n = chans[0].length, ch = chans.length;
  const b = Buffer.alloc(44 + n * ch * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * ch * 4, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(ch, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * ch * 4, 28); b.writeUInt16LE(ch * 4, 32); b.writeUInt16LE(32, 34);
  b.write('data', 36); b.writeUInt32LE(n * ch * 4, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { b.writeFloatLE(chans[c][i], o); o += 4; }
  writeFileSync(path, b);
}

function peakOf(chans) { let p = 0; for (const d of chans) for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); return p; }

/** The loudest RMS over windows of `win` s (hop 10 ms), all channels together. */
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
  let best = 0;
  for (let s = 0; s + w <= n; s += hop) {
    let e = 0;
    for (const d of chans) for (let i = s; i < s + w; i++) e += d[i] * d[i];
    best = Math.max(best, Math.sqrt(e / (w * chans.length)));
  }
  return best;
}

function scale(chans, g) { for (const d of chans) for (let i = 0; i < d.length; i++) d[i] *= g; }

/** A soft limiter: gain from a 1.5 ms look-around minimum, released smoothly both ways (no steps, no clicks). */
function limit(chans, ceilDb) {
  const ceil = undb(ceilDb), n = chans[0].length;
  const need = new Float32Array(n).fill(1);
  for (const d of chans) for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > ceil) need[i] = Math.min(need[i], ceil / a); }
  const W = Math.round(0.0015 * SR);
  const mn = new Float32Array(n);
  for (let i = 0; i < n; i++) { let m = 1; for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++) m = Math.min(m, need[j]); mn[i] = m; }
  const rel = 1 - Math.exp(-1 / (0.06 * SR));
  const fw = new Float32Array(n), bw = new Float32Array(n);
  let g = 1;
  for (let i = 0; i < n; i++) { g = Math.min(mn[i], g + (1 - g) * rel); fw[i] = g; }
  g = 1;
  for (let i = n - 1; i >= 0; i--) { g = Math.min(mn[i], g + (1 - g) * rel); bw[i] = g; }
  for (const d of chans) for (let i = 0; i < n; i++) d[i] = Math.max(-ceil, Math.min(ceil, d[i] * Math.min(fw[i], bw[i])));
}

/** One-shot: start at the first sound (≤ 1 ms before it), 5 ms fade-in, tail cut at −60 dB of the peak and faded. */
/** A 4th-order Butterworth high-pass at 30 Hz: no rumble under the sound (it eats the headroom and is not heard on a phone). */
function highPass30(chans) {
  const w = (2 * Math.PI * 30) / SR, c = Math.cos(w);
  const run = (x, q) => { const a = Math.sin(w) / (2 * q), a0 = 1 + a, b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, a1 = (-2 * c) / a0, a2 = (1 - a) / a0;
    const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  return chans.map((d) => run(run(d, 0.5412), 1.3066));
}
function finishShot(raw, dur) {
  const chans = highPass30(raw);
  const n0 = chans[0].length, pk = peakOf(chans);
  let first = 0;
  while (first < n0 && chans.every((d) => Math.abs(d[first]) < pk * 1e-3)) first++;
  first = Math.max(0, first - Math.round(0.001 * SR));
  let last = n0 - 1;
  while (last > first && chans.every((d) => Math.abs(d[last]) < pk * 1e-3)) last--;
  const end = Math.min(n0, last + Math.round(0.03 * SR), first + Math.round((dur + 0.25) * SR));
  const out = chans.map((d) => d.slice(first, end));
  const n = out[0].length;
  const fi = Math.round(0.005 * SR);
  const fo = Math.max(Math.round(0.06 * SR), Math.round(n * 0.2));
  for (const d of out) {
    for (let i = 0; i < fi && i < n; i++) d[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fi);
    for (let i = 0; i < fo && i < n; i++) d[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fo);
  }
  // 10 ms of silence ahead: the mp3 pre-echo of the attack lands there, not on the first sample
  const pad = Math.round(0.01 * SR);
  return out.map((d) => { const o = new Float32Array(d.length + pad); o.set(d, pad); return o; });
}

/** Ambience: L + XFADE rendered; the first XFADE seconds become an equal-power mix with the overhang → a seamless loop. */
function closeLoop(chans, len) {
  const L = Math.round(len * SR), F = Math.round(XFADE * SR);
  return chans.map((d) => {
    const o = d.slice(0, L);
    for (let i = 0; i < F; i++) {
      const a = Math.sin((Math.PI / 2) * (i / F)), b = Math.cos((Math.PI / 2) * (i / F));
      o[i] = d[i] * a + d[L + i] * b;
    }
    return o;
  });
}

/** The RMS (dB) of all channels over [a, b). */
function winDb(chans, a, b) {
  let e = 0;
  for (const d of chans) for (let i = a; i < b; i++) e += d[i] * d[i];
  return 10 * Math.log10(e / (chans.length * (b - a)) + 1e-20);
}
/**
 * A closed loop is a circle: start it where the sea is calm, so that the seam does not fall on a wave. The candidate
 * starts are every 50 ms, 2 s away from the crossfade; the one with the smallest change of loudness across it (20 and
 * 100 ms windows) wins. The samples do not change, only where the file begins.
 */
function calmStart(chans) {
  const n = chans[0].length, w1 = Math.round(0.02 * SR), w2 = Math.round(0.1 * SR);
  let best = 0, bestCost = Infinity;
  for (let k = Math.round((XFADE + 2) * SR); k < n - 2 * SR; k += Math.round(0.05 * SR)) {
    const cost = Math.abs(winDb(chans, k - w1, k) - winDb(chans, k, k + w1)) + Math.abs(winDb(chans, k - w2, k) - winDb(chans, k, k + w2));
    if (cost < bestCost) { bestCost = cost; best = k; }
  }
  return chans.map((d) => { const o = new Float32Array(n); o.set(d.subarray(best)); o.set(d.subarray(0, best), n - best); return o; });
}

function lufsOf(path) {
  // ebur128 prints its summary to stderr
  return spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
}
function parseLufs(text) {
  const sum = text.slice(text.lastIndexOf('Summary:'));
  const I = Number(/I:\s+(-?[\d.]+) LUFS/.exec(sum)?.[1]);
  const tp = Number(/Peak:\s+(-?[\d.inf]+) dBFS/.exec(sum)?.[1]);
  return { I, tp };
}
function measureLufs(chans, tmp) {
  writeWav(tmp, chans);
  const m = parseLufs(lufsOf(tmp));
  if (!Number.isFinite(m.I)) throw new Error(`no loudness for ${tmp}`);
  return m;
}

const browser = await chromium.launch({ executablePath: process.env.SOUND_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
const page = await browser.newPage();
await page.goto('about:blank');
await page.addScriptTag({ path: join(root, 'scripts/sound-synth/recipes.js') });

async function render(id, v, seconds, channels, len, pass) {
  const b64 = await page.evaluate(async ({ id, v, seconds, channels, len, pass, SR }) => {
    const { recipes, kit, hash } = globalThis.SOUND_SYNTH;
    const ac = new OfflineAudioContext(channels, Math.ceil(seconds * SR), SR);
    recipes[id](kit(ac, hash(`${id}#${v}`)), v, len, pass);
    const buf = await ac.startRendering();
    const out = [];
    for (let c = 0; c < channels; c++) {
      const bytes = new Uint8Array(buf.getChannelData(c).buffer);
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      out.push(btoa(s));
    }
    return out;
  }, { id, v, seconds, channels, len, pass, SR });
  return b64.map((s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.length / 4).slice(); });
}

const report = [];
for (const cue of catalog.cues) {
  if (only.length && !only.includes(cue.id)) continue;
  for (let v = 0; v < cue.variants; v++) {
    const file = `${cue.id}-${v + 1}`;
    const ch = cue.stereo ? 2 : 1;
    let chans;
    if (cue.group === 'music') {
      const raw = await render(cue.id, v, cue.dur * 3, ch, cue.dur, 3);
      const L = Math.round(cue.dur * SR);
      chans = raw.map((d) => d.slice(L, 2 * L));
    } else if (cue.loop) {
      chans = calmStart(closeLoop(await render(cue.id, v, cue.dur + XFADE + 0.1, ch, cue.dur + XFADE, 1), cue.dur));
    } else {
      chans = finishShot(await render(cue.id, v, cue.dur + 0.4, ch, cue.dur, 1), cue.dur);
    }
    const t = TARGET[cue.group];
    const tmp = join(wavDir, `${file}.tmp.wav`);
    if (t.rms !== undefined) {
      scale(chans, undb(t.rms) / loudRms(chans));
    } else {
      const m = measureLufs(chans, tmp);
      scale(chans, undb(t.lufs - m.I));
    }
    const before = db(peakOf(chans));
    if (before > CEILING) limit(chans, CEILING);
    const wav = join(wavDir, `${file}.wav`);
    writeWav(wav, chans);
    const mp3 = join(outDir, `${file}.mp3`);
    // effects and music at 128k (a steady top, no «steps» of the encoder), the ambience at 96k; a fixed 15 kHz
    // ceiling so the encoder never cuts the top in steps
    const rate = cue.group === 'amb' ? '96k' : '128k';
    // (not on the loops: a filter starts from silence, the seam would break)
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wav, ...(cue.loop ? [] : ['-af', 'lowpass=f=15000:poles=2']), '-ac', String(ch), '-codec:a', 'libmp3lame', '-b:a', rate, '-ar', String(SR), mp3]);
    report.push({ file, group: cue.group, samples: chans[0].length, peakBeforeLimit: +before.toFixed(2), limited: before > CEILING });
    console.log(`${file.padEnd(18)} ${(chans[0].length / SR).toFixed(2)} s  peak before limiter ${before.toFixed(1)} dBFS${before > CEILING ? ' → limited' : ''}`);
  }
}
await browser.close();
writeFileSync(join(root, 'report/zvuk/build.json'), JSON.stringify(report, null, 1));
execFileSync('sh', ['-c', `rm -f ${JSON.stringify(wavDir)}/*.tmp.wav`]);
