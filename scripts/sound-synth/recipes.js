// The recipes of the sounds of the site (window «Звук»): every sound is our own, built in layers in an
// OfflineAudioContext (Chromium through Playwright, scripts/sound-build.mjs). No recordings of anyone else.
// A recipe is (K, v) => void: K is the kit below bound to one OfflineAudioContext, v the variant (0, 1, 2…).
// All randomness comes from a seeded generator (mulberry32 of the sound id and variant), so a build is repeatable.
// Loudness here is only the balance inside one sound: scripts/sound-build.mjs sets the level of each group.
(function () {
  'use strict';

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(s) {
    let h = 2166136261;
    for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function kit(ac, seed) {
    const sr = ac.sampleRate;
    const rnd = mulberry32(seed);
    const r = (a, b) => a + (b - a) * rnd();
    const out = ac.createGain();
    out.connect(ac.destination);
    const buf = (dur, ch = 1) => ac.createBuffer(ch, Math.max(1, Math.ceil(dur * sr)), sr);
    function noiseBuf(dur, color = 'white', ch = 1) {
      const b = buf(dur, ch);
      for (let c = 0; c < ch; c++) {
        const d = b.getChannelData(c);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
        for (let i = 0; i < d.length; i++) {
          const w = rnd() * 2 - 1;
          if (color === 'white') d[i] = w;
          else if (color === 'pink') {
            b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
            b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
            d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
          } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
        }
      }
      return b;
    }
    function src(b) { const s = ac.createBufferSource(); s.buffer = b; return s; }
    function noise(t, dur, color = 'white', ch = 1) { const s = src(noiseBuf(dur + 0.05, color, ch)); s.start(t); return s; }
    function osc(type, f, t, dur) {
      const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + dur * 1.8 + 0.06); return o;
    }
    function filt(type, f, Q = 0.707, gainDb = 0) {
      const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = Q; x.gain.value = gainDb; return x;
    }
    function gain(v = 1) { const g = ac.createGain(); g.gain.value = v; return g; }
    function pan(p) { const n = ac.createStereoPanner(); n.pan.value = p; return n; }
    function chain(...n) { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; }
    /** Attack a (linear from 0), optional hold, then an exponential fall that is ~-35 dB at d. */
    function adsr(param, t, peak, a, d, hold = 0) {
      param.setValueAtTime(0, t);
      param.linearRampToValueAtTime(peak, t + a);
      if (hold) param.setValueAtTime(peak, t + a + hold);
      param.setTargetAtTime(0, t + a + hold, d / 5);
    }
    /** Linear points [[time, value], …]. */
    function ramp(param, pts) {
      param.setValueAtTime(pts[0][1], pts[0][0]);
      for (const [t, v] of pts.slice(1)) param.linearRampToValueAtTime(v, t);
    }
    function sweep(param, t, from, to, dur) { param.setValueAtTime(from, t); param.exponentialRampToValueAtTime(to, t + dur); }
    /** A seeded impulse response: decaying noise, low-passed (darker = more distant). */
    function reverbNode(len = 1.6, decay = 3, lp = 6000, ch = 1, pre = 0) {
      const b = buf(len, ch);
      const k = Math.exp((-2 * Math.PI * lp) / sr);
      for (let c = 0; c < ch; c++) {
        const d = b.getChannelData(c);
        let y = 0;
        for (let i = 0; i < d.length; i++) {
          const tt = i / sr;
          const w = tt < pre ? 0 : (rnd() * 2 - 1) * Math.pow(1 - tt / len, decay);
          y = (1 - k) * w + k * y;
          d[i] = y;
        }
      }
      const cv = ac.createConvolver(); cv.normalize = true; cv.buffer = b; return cv;
    }
    /** A bus: dry to the output plus a reverb send. Returns the input node. */
    function room(len, wet, lp, ch = 1, pre = 0) {
      const bus = gain(1);
      bus.connect(out);
      const rv = reverbNode(len, 3, lp, ch, pre);
      const w = gain(wet);
      chain(bus, rv, w, out);
      return bus;
    }
    function shaper(k) {
      const n = 2048, c = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
      const s = ac.createWaveShaper(); s.curve = c; s.oversample = '4x'; return s;
    }
    /** Karplus-Strong plucked string, rendered to a buffer. */
    function pluckBuf(f, dur, bright = 0.5, damp = 0.996) {
      const b = buf(dur);
      const d = b.getChannelData(0);
      const N = Math.max(2, Math.round(sr / f - 0.5));
      const line = new Float32Array(N);
      let p = 0;
      for (let i = 0; i < N; i++) { p += (rnd() * 2 - 1 - p) * bright; line[i] = p; }
      let mean = 0;
      for (let i = 0; i < N; i++) mean += line[i] / N;
      for (let i = 0; i < N; i++) line[i] -= mean;
      let idx = 0;
      for (let i = 0; i < d.length; i++) {
        const a = line[idx], nb = line[(idx + 1) % N];
        d[i] = a;
        line[idx] = damp * 0.5 * (a + nb);
        idx = (idx + 1) % N;
      }
      // a soft start (no click) and a soft end
      const fi = Math.min(d.length, Math.round(sr * 0.003));
      for (let i = 0; i < fi; i++) d[i] *= i / fi;
      const fo = Math.min(d.length, Math.round(sr * 0.08));
      for (let i = 0; i < fo; i++) d[d.length - 1 - i] *= i / fo;
      return b;
    }
    function pluck(t, f, dur, vol, dest, bright = 0.5, damp = 0.996) {
      // a 2 ms fade-in and a cut at 10 kHz: the first period of the string is raw noise, a click on its own
      const s = src(pluckBuf(f, dur, bright, damp)); const g = gain(0); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.002);
      s.connect(filt('lowpass', 10000)).connect(g).connect(dest); s.start(t); return g;
    }
    /** An inharmonic struck body: partials [[ratio, amplitude, decay s], …]. */
    function modal(t, f, partials, vol, dest, attack = 0.0015) {
      for (const [ratio, a, dc] of partials) {
        if (f * ratio > sr * 0.45) continue;
        const o = osc('sine', f * ratio, t, dc * 1.6 + 0.05);
        const g = gain(0);
        adsr(g.gain, t, a * vol, attack, dc);
        o.connect(g).connect(dest);
      }
    }
    /** Short clicks made sample by sample (splinters, grains, crackle). */
    function clicks(dur, count, at, opts) {
      const b = buf(dur);
      const d = b.getChannelData(0);
      for (let k = 0; k < count; k++) {
        const tt = at(k);
        const i0 = Math.floor(tt * sr);
        const a = opts.amp(tt);
        const f = opts.freq ? opts.freq() : 0;
        const tau = opts.tau();
        const len = Math.ceil(tau * 6);
        for (let j = 0; j < len; j++) {
          const ii = i0 + j;
          if (ii >= d.length) break;
          const carrier = f ? Math.sin((2 * Math.PI * f * j) / sr) : rnd() * 2 - 1;
          d[ii] += a * carrier * Math.exp(-j / tau) * Math.min(1, j / 3);
        }
      }
      return src(b);
    }
    return { ac, sr, rnd, r, out, buf, noiseBuf, src, noise, osc, filt, gain, pan, chain, adsr, ramp, sweep, reverbNode, room, shaper, pluck, pluckBuf, modal, clicks };
  }

  // ---------- shared pieces ----------

  /** One cannon: a crack, a boom of low noise, a falling thump and a rumble. dist: 0 near, 1 far (no crack). */
  function cannon(K, t, dest, size = 1, dist = 0) {
    if (!dist) {
      const n = K.noise(t, 0.05);
      const g = K.gain(0);
      K.adsr(g.gain, t, 0.45 * size, 0.0008, 0.035);
      K.chain(n, K.filt('highpass', 1200), K.filt('lowpass', 6500), g, dest);
    }
    const n2 = K.noise(t, 1.6);
    const g2 = K.gain(0);
    K.adsr(g2.gain, t, 1.0 * size, 0.003, 0.95 * size);
    const lp2 = K.filt('lowpass', 900, 0.8);
    K.sweep(lp2.frequency, t, dist ? 500 : 1500, dist ? 90 : 130, 0.9);
    K.chain(n2, g2, K.shaper(2.2), lp2, dest);
    const o = K.osc('sine', 90, t, 0.9);
    K.sweep(o.frequency, t, 100 * (1.12 - 0.2 * size), 36, 0.6);
    const og = K.gain(0);
    K.adsr(og.gain, t, 1.1 * size, 0.003, 0.65);
    o.connect(og).connect(dest);
    const n3 = K.noise(t + 0.04, 2.3, 'brown');
    const g3 = K.gain(0);
    K.ramp(g3.gain, [[t + 0.04, 0], [t + 0.16, 0.55 * size], [t + 2.3, 0]]);
    K.chain(n3, K.filt('lowpass', 220), g3, dest);
  }

  /** A ship's bell: inharmonic partials, long hum. */
  function bell(K, t, f, vol, dest) {
    K.modal(t, f, [[0.5, 0.35, 1.5], [1, 1, 1.15], [1.19, 0.45, 0.85], [1.5, 0.3, 0.6], [2, 0.4, 0.45], [2.53, 0.15, 0.3], [3.01, 0.1, 0.25], [4.17, 0.05, 0.15]], vol, dest);
    const n = K.noise(t, 0.012);
    const g = K.gain(0);
    K.adsr(g.gain, t, 0.12 * vol, 0.0005, 0.008);
    K.chain(n, K.filt('bandpass', 2600, 1), g, dest);
  }

  /** Two short struck tones (a signal flag hoisted): soft attack, no highs. */
  function signalTones(K, [f1, f2]) {
    const bus = K.room(0.6, 0.12, 5000);
    const lp = K.filt('lowpass', 5000); lp.connect(bus);
    [[0.012, f1, 0.32], [0.15, f2, 0.28]].forEach(([t, f, v]) => K.modal(t, f, [[1, 1, 0.22], [2.01, 0.25, 0.1], [3.02, 0.08, 0.06]], v, lp, 0.004));
  }

  /** A wooden knock. */
  function knock(K, t, f, vol, dest) {
    K.modal(t, f, [[1, 1, 0.09], [2.4, 0.35, 0.04], [3.9, 0.12, 0.025]], vol * 0.5, dest);
    const n = K.noise(t, 0.03);
    const g = K.gain(0);
    K.adsr(g.gain, t, 0.3 * vol, 0.001, 0.02);
    K.chain(n, K.filt('bandpass', f * 2, 2), g, dest);
  }

  /** A few coins falling on wood. */
  function coinRain(K, t0, dest, scale = 1, n = 5) {
    const hits = [[0, 1], [0.1, 0.7], [0.19, 0.8], [0.27, 0.5], [0.36, 0.35], [0.43, 0.25]].slice(0, n);
    for (const [dt, a] of hits) {
      const t = t0 + dt + K.r(0, 0.012);
      const f = K.r(1700, 2300) * scale;
      K.modal(t, f, [[1, 1, 0.28], [1.48, 0.6, 0.2], [2.15, 0.35, 0.13], [2.97, 0.2, 0.08]], a * 0.3, dest);
      K.modal(t, f * 0.5, [[1, 0.25, 0.05]], a * 0.3, dest);
    }
  }

  /** A burst of splash: noise falling in pitch, droplets. */
  function splash(K, t, dest, size = 1, drops = 12) {
    const n = K.noise(t, 0.9 * size);
    const bp = K.filt('bandpass', 1200, 0.6);
    K.sweep(bp.frequency, t, 2400, 650, 0.7 * size);
    const g = K.gain(0);
    K.ramp(g.gain, [[t, 0], [t + 0.015, 1], [t + 0.15 * size, 0.55], [t + 0.85 * size, 0]]);
    K.chain(n, bp, K.filt('lowpass', 6000), g, dest);
    for (let k = 0; k < drops; k++) {
      const tt = t + 0.1 + K.rnd() * 0.6 * size;
      const f = K.r(900, 2400);
      const o = K.osc('sine', f, tt, 0.06);
      K.sweep(o.frequency, tt, f, f * 1.6, 0.045);
      const g2 = K.gain(0);
      K.adsr(g2.gain, tt, K.r(0.04, 0.12) * (1 - (tt - t) / (0.9 * size)), 0.002, 0.04);
      o.connect(g2).connect(dest);
    }
  }

  /** Sea waves for the loops: a steady wash plus swells; stereo (independent noise per channel). */
  function sea(K, len, dest, level = 1) {
    const base = K.noise(0, len, 'pink', 2);
    K.chain(base, K.filt('lowpass', 650), K.gain(0.22 * level), dest);
    let t = 0.3;
    while (t < len - 0.5) {
      const rise = K.r(1.4, 3.0), fall = K.r(2.2, 4.4);
      const n = K.noise(t, rise + fall + 0.2, 'pink', 2);
      const lp = K.filt('lowpass', 400, 0.6);
      K.ramp(lp.frequency, [[t, 350], [t + rise, K.r(1400, 2000)], [t + rise + fall, 380]]);
      const g = K.gain(0);
      const peak = K.r(0.22, 0.55) * level;
      K.ramp(g.gain, [[t, 0], [t + rise, peak], [t + rise + fall, 0]]);
      K.chain(n, lp, g, K.pan(K.r(-0.4, 0.4)), dest);
      t += K.r(2.4, 6.8);
    }
    const hiss = K.noise(0, len, 'white', 2);
    const hg = K.gain(0.018 * level);
    K.chain(hiss, K.filt('bandpass', 3000, 0.4), K.filt('lowpass', 7000), hg, dest);
  }

  function brass(K, t, m, dur, vol, dest) {
    const f = mtof(m);
    const lp = K.filt('lowpass', f * 2, 1.2);
    lp.frequency.setValueAtTime(f * 1.2, t);
    lp.frequency.linearRampToValueAtTime(Math.min(f * 5, 4500), t + 0.07);
    lp.frequency.linearRampToValueAtTime(Math.min(f * 3, 3000), t + dur);
    const g = K.gain(0);
    K.ramp(g.gain, [[t, 0], [t + 0.05, vol], [t + Math.max(0.06, dur - 0.1), vol * 0.8], [t + dur, 0]]);
    for (const det of [-5, 4]) { const o = K.osc('sawtooth', f, t, dur); o.detune.value = det; o.connect(lp); }
    lp.connect(g).connect(dest);
  }

  // ---------- the recipes ----------

  const R = {
    // Interface
    'ui-tap': (K, v) => {
      const lp = K.filt('lowpass', 6500); lp.connect(K.out);
      const f = [2300, 2100, 2500][v];
      K.modal(0.002, f, [[1, 1, 0.05], [1.51, 0.45, 0.035], [2.43, 0.15, 0.02], [0.5, 0.45, 0.06]], 0.5, lp, 0.004);
      const n = K.noise(0.002, 0.01); const g = K.gain(0);
      K.adsr(g.gain, 0.002, 0.12, 0.0015, 0.008);
      K.chain(n, K.filt('bandpass', 3200, 1.2), g, lp);
    },
    'ui-open': (K) => {
      const t = 0.003, d = 0.28;
      const n = K.noise(t, d, 'pink'); const bp = K.filt('bandpass', 600, 1.3);
      K.sweep(bp.frequency, t, 500, 2100, d * 0.8);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.09, 0.8], [t + 0.2, 0.3], [t + d, 0]]);
      K.chain(n, bp, K.filt('lowpass', 6000), g, K.out);
      const o = K.osc('sine', 190, t + 0.07, 0.1); const og = K.gain(0);
      K.adsr(og.gain, t + 0.07, 0.22, 0.004, 0.08); o.connect(og).connect(K.out);
    },
    'ui-close': (K) => {
      const t = 0.003, d = 0.24;
      const n = K.noise(t, d, 'pink'); const bp = K.filt('bandpass', 1800, 1.3);
      K.sweep(bp.frequency, t, 1900, 520, d * 0.8);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.05, 0.6], [t + 0.15, 0.45], [t + d, 0]]);
      K.chain(n, bp, K.filt('lowpass', 6000), g, K.out);
      const o = K.osc('sine', 160, t + 0.15, 0.1); const og = K.gain(0);
      K.adsr(og.gain, t + 0.15, 0.25, 0.004, 0.08); o.connect(og).connect(K.out);
    },
    'card-draw': (K, v) => {
      const t = 0.002, d = [0.2, 0.17, 0.22][v], f = [2100, 2400, 1900][v];
      const n = K.noise(t, d); const bp = K.filt('bandpass', f, 0.8);
      K.sweep(bp.frequency, t, f * 0.8, f * 1.3, d);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.03, 0.4], [t + d * 0.7, 0.55], [t + d, 0]]);
      K.chain(n, bp, K.filt('lowpass', 3800), K.filt('lowpass', 4500), g, K.out);
      const n2 = K.noise(t + d - 0.02, 0.02); const g2 = K.gain(0);
      K.adsr(g2.gain, t + d - 0.02, 0.5, 0.003, 0.02);
      K.chain(n2, K.filt('bandpass', 1800, 2), K.filt('lowpass', 4000), g2, K.out);
    },
    'card-play': (K, v) => {
      const t = 0.002, bus = K.room(0.3, 0.14, 5000);
      const n = K.noise(t, 0.08); const g = K.gain(0);
      K.adsr(g.gain, t, 1, 0.001, 0.05);
      K.chain(n, K.filt('bandpass', [1300, 1100][v], 0.9), g, bus);
      const f = [170, 150][v]; const o = K.osc('sine', f, t, 0.12);
      K.sweep(o.frequency, t, f, 90, 0.1);
      const og = K.gain(0); K.adsr(og.gain, t, 0.7, 0.002, 0.09); o.connect(og).connect(bus);
      K.modal(t, [620, 560][v], [[1, 0.25, 0.08], [1.7, 0.12, 0.05]], 1, bus);
    },
    coins: (K, v) => {
      const bus = K.room(0.5, 0.2, 7000);
      const lp = K.filt('lowpass', 5000); const lp2 = K.filt('lowpass', 6000); lp.connect(lp2).connect(bus);
      coinRain(K, 0.003, lp, v ? 1.08 : 1, 6);
    },
    'powder-hold': (K, v) => {
      const t = 0.003;
      const o = K.osc('sine', 95, t, 0.35); K.sweep(o.frequency, t, 110, 70, 0.3);
      const og = K.gain(0); K.adsr(og.gain, t, 0.9, 0.003, 0.3); o.connect(og).connect(K.out);
      const n = K.noise(t, 0.2); const ng = K.gain(0);
      K.adsr(ng.gain, t, 0.6, 0.002, 0.15); K.chain(n, K.filt('bandpass', 380, 1.5), ng, K.out);
      knock(K, t + 0.004, [240, 265][v], 0.6, K.out);
      const start = 0.12, len = 0.5;
      const s = K.clicks(0.75, 260, () => start + Math.pow(K.rnd(), 1.3) * len, {
        amp: (tt) => 0.4 * Math.min(1, (tt - start) / 0.03) * Math.max(0, 1 - (tt - start) / len) * K.r(0.3, 1),
        tau: () => K.r(5, 10),
      });
      K.chain(s, K.filt('bandpass', 4200, 0.7), K.filt('lowpass', 8000), K.gain(0.35), K.out);
      s.start(0);
    },
    'turn-end': (K) => {
      const bus = K.room(0.6, 0.18, 4000);
      knock(K, 0.003, 820, 1, bus);
      knock(K, 0.17, 700, 0.8, bus);
    },
    'turn-yours': (K) => {
      const bus = K.room(1.4, 0.22, 5500);
      const lp = K.filt('lowpass', 7000); lp.connect(bus);
      bell(K, 0.003, 740, 0.3, lp);
      bell(K, 0.36, 740, 0.25, lp);
    },

    // Battle
    'volley-light': (K, v) => {
      const bus = K.room(2.2, 0.35, 2500);
      cannon(K, 0.003, bus, [0.9, 1][v]);
    },
    volley: (K, v) => {
      const bus = K.room(2.4, 0.35, 2500);
      cannon(K, 0.003, bus, 1);
      cannon(K, [0.24, 0.3][v], bus, 0.9);
    },
    'volley-heavy': (K, v) => {
      const bus = K.room(2.6, 0.38, 2300);
      const times = v ? [0.003, 0.12, 0.29, 0.47, 0.6] : [0.003, 0.15, 0.31, 0.52];
      times.forEach((t, i) => cannon(K, t + (i ? K.r(-0.02, 0.02) : 0), bus, [1.05, 0.9, 1, 0.85, 0.95][i]));
    },
    'hit-hull': (K, v) => {
      const t = 0.003, bus = K.room(0.5, 0.18, 5000);
      const o = K.osc('sine', 130, t, 0.3); K.sweep(o.frequency, t, 145, 60, 0.25);
      const og = K.gain(0); K.adsr(og.gain, t, 0.9, 0.002, 0.25); o.connect(og).connect(bus);
      const n = K.noise(t, 0.15); const g = K.gain(0);
      K.adsr(g.gain, t, 1, 0.001, 0.08); K.chain(n, K.filt('bandpass', [1800, 1500, 2100][v], 0.8), g, bus);
      const s = K.clicks(0.8, 45, () => 0.01 + Math.pow(K.rnd(), 2) * 0.5, {
        amp: (tt) => K.r(0.2, 1) * Math.max(0, 1 - tt / 0.6), freq: () => K.r(1500, 4200), tau: () => K.r(25, 60),
      });
      K.chain(s, K.filt('lowpass', 6500), K.gain(0.35), bus); s.start(0);
      const f = [95, 110, 85][v]; const c = K.osc('sawtooth', f, t + 0.04, 0.45);
      K.sweep(c.frequency, t + 0.04, f, f * 0.72, 0.4);
      const cg = K.gain(0); K.ramp(cg.gain, [[t + 0.04, 0], [t + 0.1, 0.18], [t + 0.45, 0]]);
      K.chain(c, K.filt('bandpass', 600, 3), cg, bus);
    },
    'hit-sails': (K, v) => {
      const t = 0.003, d = [0.45, 0.5][v];
      const n = K.noise(t, d); const bp = K.filt('bandpass', 2200, 0.9);
      K.sweep(bp.frequency, t, 1500, 2900, d);
      const am = K.gain(0);
      const b = K.buf(d + 0.05); const x = b.getChannelData(0);
      let i = 0;
      while (i < x.length) {
        const L = Math.floor(K.r(0.004, 0.014) * K.sr), a = K.r(0.2, 1) * (1 - (i / x.length) * 0.7);
        for (let j = 0; j < L && i < x.length; j++, i++) x[i] = a * Math.sin((Math.PI * j) / L);
      }
      const ms = K.src(b); ms.connect(am.gain); ms.start(t);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.02, 1], [t + d * 0.6, 0.8], [t + d, 0]]);
      K.chain(n, bp, am, K.filt('lowpass', 7000), g, K.out);
      const f = K.noise(t + 0.02, 0.12, 'pink'); const fg = K.gain(0);
      K.adsr(fg.gain, t + 0.02, 0.6, 0.005, 0.1); K.chain(f, K.filt('lowpass', 500), fg, K.out);
    },
    'miss-water': (K, v) => {
      const t = 0.003, bus = K.room(0.6, 0.15, 4000);
      const f = [150, 130][v]; const o = K.osc('sine', f, t, 0.25);
      K.sweep(o.frequency, t, f, 60, 0.2);
      const og = K.gain(0); K.adsr(og.gain, t, 0.7, 0.004, 0.18); o.connect(og).connect(bus);
      splash(K, t, bus, 1, 14);
    },
    boarding: (K) => {
      const bus = K.room(0.9, 0.25, 5000), d = 2.3;
      for (let k = 0; k < 7; k++) {
        const n = K.noise(0, d, 'pink');
        const b1 = K.filt('bandpass', K.r(350, 700), 4), b2 = K.filt('bandpass', K.r(1000, 1800), 6);
        const g = K.gain(0.12);
        const lfo = K.osc('sine', K.r(2, 5), 0, d); const lg = K.gain(0.11); lfo.connect(lg).connect(g.gain);
        const env = K.gain(0); K.ramp(env.gain, [[0, 0], [0.3, 0.5], [d * 0.7, 0.45], [d, 0]]);
        n.connect(b1); n.connect(b2); b1.connect(g); b2.connect(g); g.connect(env).connect(bus);
      }
      for (const [t, a] of [[0.004, 1], [0.42, 0.8], [0.6, 0.7], [1.05, 0.9], [1.5, 0.6]]) {
        const f = K.r(1300, 1800);
        K.modal(t, f, [[1, 1, 0.35], [1.34, 0.6, 0.25], [1.93, 0.45, 0.2], [2.66, 0.25, 0.14], [3.77, 0.15, 0.09]], a * 0.25, bus, 0.005);
        const n = K.noise(t, 0.035); const g = K.gain(0);
        K.adsr(g.gain, t, 0.45 * a, 0.005, 0.022);
        K.chain(n, K.filt('highpass', 2500), K.filt('lowpass', 6000), K.filt('lowpass', 7000), g, bus);
      }
    },
    fire: (K) => {
      const t = 0.003;
      const n = K.noise(t, 0.9, 'pink'); const lp = K.filt('lowpass', 300, 1.2);
      K.sweep(lp.frequency, t, 250, 3200, 0.3);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.25, 1], [t + 0.6, 0.25], [t + 0.9, 0]]);
      K.chain(n, lp, g, K.out);
      const r = K.noise(t + 0.1, 1.7, 'brown'); const rg = K.gain(0);
      K.ramp(rg.gain, [[t + 0.1, 0], [t + 0.4, 0.6], [t + 1.4, 0.45], [t + 1.8, 0]]);
      K.chain(r, K.filt('lowpass', 400), rg, K.out);
      const s = K.clicks(1.8, 90, () => 0.15 + K.rnd() * 1.5, {
        amp: (tt) => K.r(0.1, 1) * Math.pow(K.rnd(), 2) * Math.max(0, 1 - (tt - 0.15) / 1.6), tau: () => K.r(4, 8),
      });
      K.chain(s, K.filt('bandpass', 3000, 0.7), K.filt('lowpass', 7000), K.gain(0.5), K.out); s.start(0);
    },
    sink: (K) => {
      const bus = K.room(1.5, 0.2, 3000), d = 3.5;
      const o = K.osc('sine', 80, 0.003, 0.5); K.sweep(o.frequency, 0.003, 80, 40, 0.4);
      const og = K.gain(0); K.adsr(og.gain, 0.003, 0.6, 0.01, 0.45); o.connect(og).connect(bus);
      const c = K.osc('sawtooth', 62, 0.003, d);
      K.ramp(c.frequency, [[0.003, 62], [1.2, 55], [2.4, 48], [3.3, 40]]);
      const vib = K.osc('sine', 5.5, 0.003, d); const vg = K.gain(1.5); vib.connect(vg).connect(c.frequency);
      const cg = K.gain(0); K.ramp(cg.gain, [[0.003, 0], [0.3, 0.35], [2, 0.3], [3.2, 0]]);
      K.chain(c, K.filt('bandpass', 320, 4), K.filt('lowpass', 900), cg, bus);
      const c2 = K.osc('sawtooth', 140, 0.6, 0.9); K.sweep(c2.frequency, 0.6, 140, 95, 0.8);
      const g2 = K.gain(0); K.ramp(g2.gain, [[0.6, 0], [0.7, 0.15], [1.4, 0]]);
      K.chain(c2, K.filt('bandpass', 900, 5), g2, bus);
      const n = K.noise(0.003, d, 'pink'); const nl = K.filt('lowpass', 600);
      K.ramp(nl.frequency, [[0.003, 300], [1.5, 1200], [3.4, 400]]);
      const ng = K.gain(0); K.ramp(ng.gain, [[0.003, 0], [0.8, 0.5], [2.4, 0.7], [3.5, 0]]);
      K.chain(n, nl, ng, bus);
      for (let k = 0; k < 26; k++) {
        const tt = 1.2 + K.rnd() * 2.1, f = K.r(180, 520);
        const b = K.osc('sine', f, tt, 0.08); K.sweep(b.frequency, tt, f, f * 2.2, 0.06);
        const g = K.gain(0); K.adsr(g.gain, tt, K.r(0.05, 0.16), 0.003, 0.06); b.connect(g).connect(bus);
      }
    },

    // Legends: a short motif each (our own notes)
    'legend-jack': (K) => {
      const room = K.room(1.0, 0.22, 6000);
      // the strings through a soft cut at 7 kHz: the first period of a bright string is a burst of raw noise
      const bus = K.filt('lowpass', 7000); bus.connect(room);
      [62, 65, 69, 72, 73, 74].forEach((m, i) => K.pluck(0.003 + i * 0.085, mtof(m), 0.8, 0.35, bus, 0.6, 0.993));
      const end = 0.003 + 6 * 0.085 + 0.06;
      K.pluck(end, mtof(74), 1.3, 0.4, bus, 0.6, 0.996);
      K.pluck(end + 0.005, mtof(81), 1.3, 0.25, bus, 0.6, 0.996);
      const t = end + 0.2;
      const n = K.noise(t, 0.5, 'pink'); const bp = K.filt('bandpass', 800, 2);
      K.sweep(bp.frequency, t, 700, 3500, 0.45);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.15, 0.18], [t + 0.5, 0]]);
      K.chain(n, bp, g, room);
    },
    'legend-bottle': (K) => {
      const bus = K.room(1.6, 0.35, 8000);
      const lp = K.filt('lowpass', 9000); lp.connect(bus);
      const t = 0.003;
      const o = K.osc('sine', 900, t, 0.06); K.sweep(o.frequency, t, 900, 320, 0.05);
      const g = K.gain(0); K.adsr(g.gain, t, 0.25, 0.001, 0.04); o.connect(g).connect(lp);
      const glass = [[1, 1, 1.1], [2.32, 0.3, 0.5], [4.25, 0.1, 0.25], [6.63, 0.04, 0.12]];
      [88, 83, 79, 76].forEach((m, i) => K.modal(0.09 + i * 0.16, mtof(m), glass, 0.22, lp));
      [76, 83, 88].forEach((m) => K.modal(0.8, mtof(m), [[1, 1, 1.2], [2.32, 0.25, 0.5]], 0.12, lp));
    },
    'legend-armada': (K) => {
      const bus = K.room(1.4, 0.22, 5000);
      const tap = K.noise(0.003, 0.04); const tg = K.gain(0);
      K.adsr(tg.gain, 0.003, 0.4, 0.001, 0.03); K.chain(tap, K.filt('bandpass', 1800, 0.7), tg, bus);
      const n = K.noise(0.003, 0.6); const am = K.gain(0.5);
      const roll = K.osc('sine', 24, 0.003, 0.6); const rg = K.gain(0.5); roll.connect(rg).connect(am.gain);
      const g = K.gain(0); K.ramp(g.gain, [[0.003, 0.05], [0.5, 0.35], [0.56, 0]]);
      K.chain(n, K.filt('bandpass', 1800, 0.6), am, g, bus);
      brass(K, 0.55, 48, 0.28, 0.2, bus); brass(K, 0.55, 55, 0.28, 0.2, bus);
      brass(K, 0.85, 53, 0.28, 0.2, bus); brass(K, 0.85, 60, 0.28, 0.2, bus);
      [[48, 0.22], [55, 0.2], [60, 0.18], [64, 0.13]].forEach(([m, v]) => brass(K, 1.15, m, 1.1, v, bus));
      const tim = K.osc('sine', 90, 1.15, 0.6); K.sweep(tim.frequency, 1.15, 98, 80, 0.5);
      const tmg = K.gain(0); K.adsr(tmg.gain, 1.15, 0.5, 0.004, 0.5); tim.connect(tmg).connect(bus);
    },
    'legend-kraken': (K) => {
      const bus = K.room(2.0, 0.3, 1600);
      const o = K.osc('sine', 55, 0.003, 0.8); K.sweep(o.frequency, 0.003, 70, 34, 0.7);
      const og = K.gain(0); K.adsr(og.gain, 0.003, 0.9, 0.006, 0.7); o.connect(og).connect(bus);
      for (const [f, det] of [[41.2, 0], [49, 6], [61.7, -5]]) {
        const s = K.osc('sawtooth', f, 0.003, 2.8); s.detune.value = det;
        const lp = K.filt('lowpass', 120, 2); K.ramp(lp.frequency, [[0.003, 90], [1.2, 420], [2.8, 120]]);
        const g = K.gain(0); K.ramp(g.gain, [[0.003, 0], [0.08, 0.12], [1.0, 0.3], [2.0, 0.25], [2.8, 0]]);
        K.chain(s, lp, g, bus);
      }
      const n = K.noise(0.2, 2.4, 'pink'); const bp = K.filt('bandpass', 500, 1.5);
      const lfo = K.osc('sine', 1.3, 0.2, 2.4); const lg = K.gain(250); lfo.connect(lg).connect(bp.frequency);
      const ng = K.gain(0); K.ramp(ng.gain, [[0.2, 0], [1.0, 0.25], [2.6, 0]]);
      K.chain(n, bp, ng, bus);
      for (let k = 0; k < 14; k++) {
        const tt = 0.9 + K.rnd() * 1.6, f = K.r(150, 380);
        const b = K.osc('sine', f, tt, 0.1); K.sweep(b.frequency, tt, f, f * 2, 0.08);
        const g = K.gain(0); K.adsr(g.gain, tt, K.r(0.04, 0.1), 0.004, 0.07); b.connect(g).connect(bus);
      }
    },

    // Sea map
    'sea-sail': (K, v) => {
      const d = 1.3;
      const n = K.noise(0.003, d, 'pink'); const bp = K.filt('bandpass', 700, 0.8);
      K.ramp(bp.frequency, [[0.003, 500], [0.6, [1100, 950][v]], [d, 600]]);
      const g = K.gain(0); K.ramp(g.gain, [[0.003, 0.02], [0.15, 0.4], [0.6, 0.8], [d, 0]]);
      K.chain(n, bp, g, K.out);
      for (const tt of v ? [0.2, 0.45, 0.62] : [0.25, 0.55, 0.7]) {
        const f = K.noise(tt, 0.1, 'pink'); const fg = K.gain(0);
        K.adsr(fg.gain, tt, 0.28, 0.018, 0.1); K.chain(f, K.filt('lowpass', 450), fg, K.out);
      }
      const w = K.noise(0.2, 1.0); const wg = K.gain(0);
      K.ramp(wg.gain, [[0.2, 0], [0.6, 0.12], [1.2, 0]]); K.chain(w, K.filt('bandpass', 1600, 0.5), wg, K.out);
    },
    // Wave 3: the scenes of the second wave of «Анимации» (a flag over a fort, «Последний бой», the team Legend)
    // Wave 3, round 1: a signal to the ally (fx/signalFx.ts, cue «signal:<kind>»): two soft struck tones, up — or down for «нет»
    'signal-ping': (K) => signalTones(K, [1047, 1397]),
    'signal-no': (K) => signalTones(K, [988, 740]),
    'sea-flag': (K) => {
      // the halyard: soft pulley ticks quickening, a rope squeak, then the cloth flutters in the wind
      const bus = K.room(0.8, 0.18, 4500);
      const lp = K.filt('lowpass', 4000); lp.connect(bus);
      let t = 0.012;
      for (let k = 0; k < 8; k++) { knock(K, t, K.r(850, 1050), 0.22, lp); t += 0.13 - k * 0.011; }
      const sq = K.osc('sine', 1150, 0.08, 0.75); K.ramp(sq.frequency, [[0.08, 1150], [0.45, 1420], [0.8, 1300]]);
      const sg = K.gain(0); K.ramp(sg.gain, [[0.08, 0], [0.2, 0.025], [0.6, 0.02], [0.82, 0]]);
      K.chain(sq, K.filt('bandpass', 1300, 3), sg, lp);
      const n = K.noise(0.7, 1.15, 'pink'); const bp = K.filt('bandpass', 900, 1);
      const am = K.gain(0.55); const fl = K.osc('sine', 9, 0.7, 1.15); const fg = K.gain(0.4); fl.connect(fg).connect(am.gain);
      const g = K.gain(0); K.ramp(g.gain, [[0.7, 0], [0.85, 0.5], [1.4, 0.4], [1.84, 0]]);
      K.chain(n, bp, am, g, lp);
    },
    'stand-struck': (K) => {
      // the flag comes down: slow pulley ticks falling in pitch, then one muffled toll of a low bell
      const bus = K.room(1.6, 0.25, 3500);
      const lp = K.filt('lowpass', 2500); lp.connect(bus);
      let t = 0.012;
      for (let k = 0; k < 6; k++) { knock(K, t, 1000 - k * 70, 0.2, lp); t += 0.12 + k * 0.012; }
      const n = K.noise(0.05, 0.8, 'pink'); const ng = K.gain(0);
      K.ramp(ng.gain, [[0.05, 0], [0.2, 0.08], [0.7, 0.05], [0.85, 0]]); K.chain(n, K.filt('bandpass', 700, 1), ng, lp);
      bell(K, 0.95, 196, 0.32, lp);
    },
    'stand-tow': (K) => {
      // a tow rope takes the strain: two long creaks of a hawser and the wash of water along the hull
      const bus = K.room(0.9, 0.2, 3000);
      for (const [t0, d, f] of [[0.012, 0.6, 140], [0.75, 0.75, 125]]) {
        const o = K.osc('sawtooth', f, t0, d + 0.05); K.ramp(o.frequency, [[t0, f], [t0 + d * 0.5, f * 1.22], [t0 + d, f * 0.92]]);
        const g = K.gain(0); K.ramp(g.gain, [[t0, 0], [t0 + 0.03, 0.1], [t0 + d * 0.4, 0.07], [t0 + d * 0.7, 0.11], [t0 + d, 0]]);
        K.chain(o, K.filt('bandpass', 900, 4), K.filt('lowpass', 2200), g, bus);
      }
      const w = K.noise(0.15, 1.5, 'pink'); const wg = K.gain(0);
      K.ramp(wg.gain, [[0.15, 0], [0.6, 0.3], [1.2, 0.25], [1.65, 0]]); K.chain(w, K.filt('lowpass', 1100), wg, bus);
    },
    'legend-team': (K) => {
      // the plate of the team Legend: a seal pressed into wax (a low thump), then a dark swell of low brass
      const bus = K.room(1.8, 0.28, 4500);
      const th = K.osc('sine', 75, 0.012, 0.45); K.sweep(th.frequency, 0.012, 75, 48, 0.3);
      const tg = K.gain(0); K.adsr(tg.gain, 0.012, 0.6, 0.006, 0.28); th.connect(tg).connect(bus);
      knock(K, 0.014, 320, 0.35, bus);
      [[43, 0.2], [50, 0.17], [55, 0.14]].forEach(([m, v]) => brass(K, 0.3, m, 1.5, v, bus));
      const tim = K.osc('sine', 98, 0.3, 0.9); K.sweep(tim.frequency, 0.3, 104, 86, 0.7);
      const tmg = K.gain(0); K.adsr(tmg.gain, 0.3, 0.3, 0.008, 0.7); tim.connect(tmg).connect(bus);
    },
    'sea-oars': (K) => {
      const bus = K.room(0.6, 0.15, 4000);
      for (const t of [0.003, 0.6, 1.2]) {
        const n = K.noise(t, 0.35); const bp = K.filt('bandpass', 900, 0.8);
        K.sweep(bp.frequency, t, 1200, 600, 0.3);
        const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.07, 0.6], [t + 0.2, 0.45], [t + 0.34, 0]]);
        K.chain(n, bp, K.filt('lowpass', 3000), K.filt('lowpass', 4000), g, bus);
        const c = K.osc('sawtooth', 280, t + 0.12, 0.24); K.sweep(c.frequency, t + 0.12, 280, 240, 0.15);
        const cg = K.gain(0); K.ramp(cg.gain, [[t + 0.12, 0], [t + 0.17, 0.08], [t + 0.34, 0]]);
        K.chain(c, K.filt('bandpass', 900, 6), K.filt('lowpass', 2500), cg, bus);
      }
    },
    'sea-reef': (K) => {
      const d = 1.2, t = 0.003;
      const n = K.noise(t, d); const bp = K.filt('bandpass', 900, 2);
      K.ramp(bp.frequency, [[t, 1100], [d, 700]]);
      const am = K.gain(0);
      const b = K.buf(d + 0.05); const x = b.getChannelData(0);
      let i = 0;
      while (i < x.length) {
        const L = Math.floor(K.r(0.012, 0.03) * K.sr), a = K.r(0.3, 1);
        for (let j = 0; j < L && i < x.length; j++, i++) x[i] = a * Math.sin((Math.PI * j) / L);
      }
      const ms = K.src(b); ms.connect(am.gain); ms.start(t);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.04, 1], [t + 0.7, 0.7], [d, 0]]);
      K.chain(n, bp, am, K.filt('lowpass', 5000), g, K.out);
      const c = K.osc('sawtooth', 75, t, d); K.ramp(c.frequency, [[t, 75], [d, 58]]);
      const cg = K.gain(0); K.ramp(cg.gain, [[t, 0], [t + 0.1, 0.25], [d, 0]]);
      K.chain(c, K.filt('lowpass', 300), cg, K.out);
    },
    'sea-current': (K) => {
      const d = 1.5, t = 0.003;
      const n = K.noise(t, d, 'pink'); const bp = K.filt('bandpass', 700, 1.8);
      const lfo = K.osc('sine', 2.2, t, d); const lg = K.gain(350); lfo.connect(lg).connect(bp.frequency);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0.02], [0.4, 0.7], [1.0, 0.6], [d, 0]]);
      K.chain(n, bp, g, K.out);
      const w = K.noise(t, d, 'brown'); const wg = K.gain(0);
      K.ramp(wg.gain, [[t, 0.02], [0.5, 0.4], [d, 0]]); K.chain(w, K.filt('lowpass', 500), wg, K.out);
    },
    'sea-fog': (K) => {
      const bus = K.room(2.4, 0.55, 2500, 1, 0.04);
      const lp = K.filt('lowpass', 2400); lp.connect(bus);
      bell(K, 0.003, 560, 0.3, lp);
      bell(K, 1.0, 560, 0.15, lp);
    },
    'sea-fort': (K) => {
      const bus = K.room(2.6, 0.5, 1800, 1, 0.03);
      const lp = K.filt('lowpass', 700); lp.connect(bus);
      const dl = K.ac.createDelay(1); dl.delayTime.value = 0.38; const fb = K.gain(0.28);
      lp.connect(dl); dl.connect(fb).connect(dl); dl.connect(K.gain(0.5)).connect(bus);
      cannon(K, 0.003, lp, 1, 1);
    },
    'sea-loot': (K) => {
      const bus = K.room(0.5, 0.15, 5000);
      knock(K, 0.003, 300, 0.9, bus); knock(K, 0.11, 360, 0.6, bus); knock(K, 0.2, 260, 0.5, bus);
      const lp = K.filt('lowpass', 8000); lp.connect(bus);
      coinRain(K, 0.3, lp, 1, 4);
    },

    // ---------- wave 4: the look directions (d1 «Ночная палуба», d2 «Морская карта», d3 «Живое море») ----------
    // d1: night deck — muffled, dark, wood and rope, a lantern of tin and glass
    'd1-tap': (K, v) => {
      const lp = K.filt('lowpass', 3200); const bus = K.room(0.35, 0.12, 2500); lp.connect(bus);
      knock(K, 0.003, [540, 600][v], 0.9, lp);
    },
    'd1-open': (K) => {
      const room = K.room(0.5, 0.15, 4000); const bus = K.filt('lowpass', 5000); bus.connect(room);
      // the hinge of the lantern's door: a short creak of tin (a buzzy tone through a narrow band, with friction)
      const t = 0.004, d = 0.22;
      const o = K.osc('sawtooth', 620, t, d); K.ramp(o.frequency, [[t, 600], [t + 0.08, 700], [t + 0.15, 660], [t + d, 760]]);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.008, 0.05], [t + 0.12, 0.07], [t + d - 0.06, 0.04], [t + d, 0]]);
      K.chain(o, K.filt('bandpass', 1500, 5), K.filt('lowpass', 3500), g, bus);
      const n = K.noise(t, d, 'pink'); const ng = K.gain(0); K.ramp(ng.gain, [[t, 0], [t + 0.01, 0.08], [t + 0.05, 0.12], [t + d, 0]]);
      K.chain(n, K.filt('bandpass', 1300, 3), ng, bus);
      // the glass rings softly as the door swings open
      K.modal(t + 0.15, 2650, [[1, 1, 0.16], [1.62, 0.4, 0.1]], 0.05, bus, 0.025);
    },
    'd1-close': (K) => {
      const bus = K.room(0.4, 0.14, 4000); const lp = K.filt('lowpass', 3800); const lp2 = K.filt('lowpass', 4200); lp.connect(lp2).connect(bus);
      // the latch: two small metal clicks and the door against the frame
      K.modal(0.004, 1850, [[1, 1, 0.035], [1.47, 0.5, 0.025], [2.3, 0.2, 0.015]], 0.35, lp, 0.005);
      K.modal(0.065, 2300, [[1, 1, 0.03], [1.52, 0.4, 0.02]], 0.28, lp, 0.005);
      knock(K, 0.06, 380, 0.5, lp);
    },
    'd1-draw': (K, v) => {
      const t = 0.003, d = [0.2, 0.18][v], f = [1500, 1700][v];
      const n = K.noise(t, d + 0.25); const bp = K.filt('bandpass', f, 0.8);
      K.sweep(bp.frequency, t, f * 0.8, f * 1.25, d);
      // a soft release (60 ms), not a cut
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.04, 0.35], [t + d * 0.7, 0.45], [t + d, 0.12]]); g.gain.setTargetAtTime(0, t + d, 0.022);
      K.chain(n, bp, K.filt('lowpass', 2600), g, K.out);
    },
    'd1-play': (K, v) => {
      const t = 0.003, bus = K.room(0.4, 0.12, 3000);
      // the card on wet planks: a dull pat
      const n = K.noise(t, 0.07); const g = K.gain(0); K.adsr(g.gain, t, 0.9, 0.002, 0.05);
      K.chain(n, K.filt('bandpass', [800, 700][v], 0.9), K.filt('lowpass', 2500), g, bus);
      const f = [150, 135][v]; const o = K.osc('sine', f, t, 0.12); K.sweep(o.frequency, t, f, 85, 0.1);
      const og = K.gain(0); K.adsr(og.gain, t, 0.6, 0.003, 0.09); o.connect(og).connect(bus);
      // and the water laps at the side, softly
      const t2 = t + 0.1, w = K.noise(t2, 0.4, 'pink'); const bp = K.filt('bandpass', 900, 0.9);
      K.sweep(bp.frequency, t2, 1200, 420, 0.35);
      const wg = K.gain(0); K.ramp(wg.gain, [[t2, 0], [t2 + 0.06, 0.32], [t2 + 0.38, 0]]);
      K.chain(w, bp, K.filt('lowpass', 2500), wg, bus);
    },
    'd1-creak': (K) => {
      const room = K.room(0.8, 0.2, 2500); const bus = K.filt('lowpass', 2600); bus.connect(room);
      // the rigging at night: a rope pulls on a block, twice, slow
      for (const [t, f, d, vol] of [[0.004, 210, 0.34, 1], [0.38, 235, 0.3, 0.75]]) {
        const o = K.osc('sawtooth', f, t, d);
        const pts = []; for (let k = 0; k <= 10; k++) pts.push([t + (k / 10) * d, f * (1 + 0.06 * Math.sin(k * 1.9) + (k / 10) * 0.12)]);
        K.ramp(o.frequency, pts);
        const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.05, 0.12 * vol], [t + d * 0.7, 0.1 * vol], [t + d, 0]]);
        K.chain(o, K.filt('bandpass', 900, 4), K.filt('lowpass', 2200), g, bus);
        const n = K.noise(t, d, 'pink'); const ng = K.gain(0); K.ramp(ng.gain, [[t, 0], [t + 0.05, 0.08 * vol], [t + d, 0]]);
        K.chain(n, K.filt('bandpass', 700, 2), ng, bus);
      }
    },

    // d2: the chart room — paper, quill, wax, brass dividers
    'd2-tap': (K, v) => {
      const t = 0.003;
      // the nib touches the paper: a tiny scratch and the paper's soft tap
      const n = K.noise(t, 0.03); const g = K.gain(0); K.adsr(g.gain, t, 0.5, 0.007, 0.025);
      K.chain(n, K.filt('bandpass', [2600, 3000][v], 2), K.filt('lowpass', 4000), K.filt('lowpass', 4500), g, K.out);
      const n2 = K.noise(t, 0.04, 'pink'); const g2 = K.gain(0); K.adsr(g2.gain, t, 0.6, 0.006, 0.035);
      K.chain(n2, K.filt('bandpass', 900, 1.2), g2, K.out);
    },
    'd2-open': (K) => {
      const t = 0.004, d = 0.4;
      // parchment unrolls: a swish rising and the crackle of the stiff sheet
      const n = K.noise(t, d, 'pink'); const bp = K.filt('bandpass', 700, 1.1); K.sweep(bp.frequency, t, 600, 2600, d * 0.8);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.12, 0.5], [t + 0.3, 0.3], [t + d, 0]]);
      K.chain(n, bp, K.filt('lowpass', 3800), K.filt('lowpass', 4200), g, K.out);
      const s = K.clicks(d + 0.05, 45, () => t + 0.03 + Math.pow(K.rnd(), 0.8) * (d - 0.08), { amp: () => K.r(0.1, 0.35), tau: () => K.r(6, 14) });
      K.chain(s, K.filt('bandpass', 2200, 0.9), K.filt('lowpass', 3500), K.filt('lowpass', 4000), K.gain(0.4), K.out); s.start(0);
    },
    'd2-close': (K) => {
      const t = 0.004, d = 0.34;
      const n = K.noise(t, d, 'pink'); const bp = K.filt('bandpass', 2400, 1.1); K.sweep(bp.frequency, t, 2400, 600, d * 0.8);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.06, 0.45], [t + 0.22, 0.3], [t + d, 0]]);
      K.chain(n, bp, K.filt('lowpass', 3800), K.filt('lowpass', 4200), g, K.out);
      const s = K.clicks(d, 25, () => t + 0.02 + K.rnd() * (d - 0.1), { amp: () => K.r(0.08, 0.28), tau: () => K.r(6, 14) });
      K.chain(s, K.filt('bandpass', 2000, 0.9), K.filt('lowpass', 3500), K.filt('lowpass', 4000), K.gain(0.35), K.out); s.start(0);
      // the roll settles on the table
      const o = K.osc('sine', 170, t + d - 0.06, 0.1); const og = K.gain(0); K.adsr(og.gain, t + d - 0.06, 0.1, 0.006, 0.08); o.connect(og).connect(K.out);
    },
    'd2-draw': (K, v) => {
      // a stroke of the quill: the nib catches the fibres (grains), rising and falling across the stroke
      const t = 0.004, d = [0.24, 0.2][v];
      const s = K.clicks(d + 0.05, 140, (k) => t + (k / 140) * d + K.r(-0.002, 0.002), { amp: (tt) => Math.sin(Math.PI * Math.min(1, Math.max(0, (tt - t) / d))) * K.r(0.4, 1), tau: () => K.r(3, 7) });
      K.chain(s, K.filt('bandpass', [2500, 2900][v], 1.4), K.filt('lowpass', 3800), K.filt('lowpass', 4200), K.gain(0.5), K.out); s.start(0);
      const n = K.noise(t, d); const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + d * 0.4, 0.12], [t + d, 0]]);
      K.chain(n, K.filt('bandpass', 2200, 1.5), K.filt('lowpass', 4000), g, K.out);
    },
    'd2-play': (K) => {
      const t = 0.004, bus = K.room(0.35, 0.12, 4000);
      // the seal pressed into wax: a soft heavy press, the wax gives, a few crackles as it sets
      const o = K.osc('sine', 120, t, 0.2); K.sweep(o.frequency, t, 125, 70, 0.16);
      const og = K.gain(0); K.adsr(og.gain, t, 0.8, 0.006, 0.16); o.connect(og).connect(bus);
      const n = K.noise(t, 0.2, 'pink'); const ng = K.gain(0); K.ramp(ng.gain, [[t, 0], [t + 0.01, 0.5], [t + 0.18, 0]]);
      K.chain(n, K.filt('lowpass', 700), ng, bus);
      knock(K, t + 0.002, 300, 0.4, bus);
      const s = K.clicks(0.5, 6, () => t + 0.1 + K.rnd() * 0.12, { amp: () => K.r(0.1, 0.25), tau: () => K.r(6, 10) });
      K.chain(s, K.filt('bandpass', 1800, 1), K.filt('lowpass', 3200), K.filt('lowpass', 3600), K.gain(0.3), bus); s.start(0);
    },
    'd2-compass': (K) => {
      const bus = K.room(0.4, 0.12, 5000); const lp = K.filt('lowpass', 4500); const lp2 = K.filt('lowpass', 5000); lp.connect(lp2).connect(bus);
      // brass dividers step across the chart: tick — a faint scrape — tick
      K.modal(0.004, 2300, [[1, 1, 0.04], [1.38, 0.4, 0.03]], 0.28, lp, 0.004);
      knock(K, 0.004, 900, 0.25, lp);
      const n = K.noise(0.06, 0.16); const g = K.gain(0); K.ramp(g.gain, [[0.06, 0], [0.12, 0.05], [0.2, 0]]);
      K.chain(n, K.filt('bandpass', 3200, 2), g, lp);
      K.modal(0.23, 2150, [[1, 1, 0.045], [1.41, 0.4, 0.03]], 0.26, lp, 0.004);
      knock(K, 0.23, 850, 0.22, lp);
    },

    // d3: the living sea — water, wind, spray, gulls, thunder
    'd3-tap': (K, v) => {
      // a drop: a short rising bubble tone
      const t = 0.004, f = [700, 820, 620][v];
      const o = K.osc('sine', f, t, 0.08); K.sweep(o.frequency, t, f, f * 2.1, 0.045);
      const g = K.gain(0); K.adsr(g.gain, t, 0.5, 0.003, 0.06); o.connect(g).connect(K.out);
      const n = K.noise(t, 0.02); const ng = K.gain(0); K.adsr(ng.gain, t, 0.08, 0.002, 0.012);
      K.chain(n, K.filt('bandpass', 2500, 1.5), ng, K.out);
    },
    'd3-open': (K) => {
      const t = 0.004, d = 0.42;
      const n = K.noise(t, d, 'pink', 1); const lp = K.filt('lowpass', 300, 0.7);
      K.ramp(lp.frequency, [[t, 700], [t + 0.28, 2600], [t + d, 1200]]);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.02, 0.25], [t + 0.25, 0.7], [t + d, 0]]);
      K.chain(n, lp, g, K.out);
      const h = K.noise(t + 0.15, d - 0.15); const hg = K.gain(0); K.ramp(hg.gain, [[t + 0.15, 0], [t + 0.28, 0.06], [t + d, 0]]);
      K.chain(h, K.filt('bandpass', 3000, 0.9), K.filt('lowpass', 4500), K.filt('lowpass', 5000), hg, K.out);
    },
    'd3-close': (K) => {
      const t = 0.004, d = 0.42;
      const n = K.noise(t, d, 'pink', 1); const bp = K.filt('bandpass', 2200, 0.8);
      K.ramp(bp.frequency, [[t, 2200], [t + d, 380]]);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.05, 0.55], [t + 0.2, 0.4], [t + d, 0]]);
      K.chain(n, bp, K.filt('lowpass', 3500), K.filt('lowpass', 4000), g, K.out);
      // the foam fizzes as it draws back
      const s = K.clicks(d, 60, () => t + 0.05 + K.rnd() * (d - 0.12), { amp: (tt) => K.r(0.05, 0.18) * Math.max(0, 1 - (tt - t) / d), tau: () => K.r(5, 9) });
      K.chain(s, K.filt('bandpass', 2400, 0.8), K.filt('lowpass', 3500), K.filt('lowpass', 4000), K.gain(0.4), K.out); s.start(0);
    },
    'd3-draw': (K, v) => {
      const t = 0.004, d = [0.3, 0.26][v];
      const n = K.noise(t, d + 0.25, 'pink'); const bp = K.filt('bandpass', 500, 2.2);
      K.ramp(bp.frequency, [[t, 450], [t + d * 0.5, [1200, 1400][v]], [t + d, 700]]);
      const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + d * 0.45, 0.8], [t + d, 0.15]]); g.gain.setTargetAtTime(0, t + d, 0.022);
      K.chain(n, bp, K.filt('lowpass', 4500), K.filt('lowpass', 5000), g, K.out);
    },
    'd3-play': (K, v) => {
      const lp = K.filt('lowpass', 2800); const lp2 = K.filt('lowpass', 3200); lp.connect(lp2).connect(K.out);
      splash(K, 0.004, lp, [0.45, 0.4][v], 4);
    },
    'd3-gull': (K) => {
      const bus = K.room(1.2, 0.35, 4000);
      for (const [t, p, n] of [[0.004, -0.2, 2], [0.42, 0.25, 1]]) {
        for (let k = 0; k < n; k++) {
          const tt = t + k * 0.2, f = K.r(1500, 1750);
          const o = K.osc('triangle', f, tt, 0.22);
          K.ramp(o.frequency, [[tt, f * 0.85], [tt + 0.04, f * 1.12], [tt + 0.2, f * 0.78]]);
          const g = K.gain(0); K.ramp(g.gain, [[tt, 0], [tt + 0.025, 0.1], [tt + 0.16, 0.07], [tt + 0.22, 0]]);
          K.chain(o, K.filt('bandpass', 1900, 2), K.filt('lowpass', 3500), K.filt('lowpass', 3800), g, K.pan(p), bus);
        }
      }
    },
    'd3-thunder': (K) => {
      const bus = K.room(2.5, 0.45, 2500);
      // the crack: a few close bursts of bright noise, then the rumble rolling away (brown noise, slow swells)
      for (const [dt, a] of [[0.004, 0.5], [0.05, 0.8], [0.11, 0.45], [0.2, 0.3]]) {
        const n = K.noise(dt, 0.14); const g = K.gain(0); K.adsr(g.gain, dt, a * 0.8, 0.03, 0.1);
        K.chain(n, K.filt('highpass', 300), K.filt('lowpass', 2000), K.filt('lowpass', 2400), g, bus);
      }
      const r = K.noise(0.05, 3.1, 'brown'); const lp = K.filt('lowpass', 900, 0.6);
      K.ramp(lp.frequency, [[0.05, 900], [0.6, 350], [3.1, 160]]);
      const g = K.gain(0);
      K.ramp(g.gain, [[0.05, 0], [0.15, 0.45], [0.3, 1], [0.5, 0.5], [0.9, 0.55], [1.4, 0.28], [1.9, 0.3], [2.5, 0.1], [3.1, 0]]);
      K.chain(r, lp, g, bus);
    },

    'd1-amb': (K, v, len) => {
      // calm water: a low wash and the laps at the side, left and right
      const base = K.noise(0, len, 'pink', 2);
      K.chain(base, K.filt('lowpass', 380), K.gain(0.12), K.out);
      let t = 0.4;
      while (t < len - 0.6) {
        const d = K.r(0.4, 1.3), p = K.r(-0.6, 0.6);
        const n = K.noise(t, d + 0.05, 'pink', 2); const bp = K.filt('bandpass', K.r(500, 800), 1);
        K.sweep(bp.frequency, t, K.r(900, 1300), K.r(350, 500), d);
        const g = K.gain(0); const pk = K.r(0.12, 0.25);
        K.ramp(g.gain, [[t, 0], [t + d * 0.25, pk], [t + d, 0]]);
        K.chain(n, bp, K.filt('lowpass', 2500), g, K.pan(p), K.out);
        t += K.rnd() < 0.25 ? K.r(0.25, 0.45) : K.r(0.8, 3.2);
      }
      // crickets on the far shore: three of them, each its own pitch, chirp and rhythm
      const far = K.room(1.2, 0.5, 6000, 2);
      const crick = K.filt('lowpass', 4500); const crick2 = K.filt('lowpass', 4800); crick.connect(crick2).connect(far);
      for (const [f, p, every, vol] of [[3700, -0.55, 0.62, 0.05], [3950, 0.5, 0.81, 0.04], [3350, 0.05, 1.07, 0.03]]) {
        const o = K.noise(0, len); const am = K.gain(0);
        let c = K.r(0, every);
        while (c < len - 0.3) {
          const n = K.rnd() < 0.3 ? 2 : 3;
          for (let k = 0; k < n; k++) { const tt = c + k * 0.034; K.ramp(am.gain, [[tt, 0], [tt + 0.01, vol], [tt + 0.016, vol], [tt + 0.028, 0]]); }
          // now and then a cricket rests
          c += every * (K.rnd() < 0.15 ? K.r(2, 4) : K.r(0.7, 1.35));
        }
        K.chain(o, K.filt('bandpass', f, 6), K.filt('bandpass', f, 3), am, K.pan(p), crick);
      }
      // the rigging creaks now and then, and the lantern's tin knocks on its hook (away from the seam)
      for (const [t, p, f] of [[6.5, -0.4, 200], [16.2, 0.35, 225], [24.4, 0, 185]]) {
        const d = 0.8, c = K.osc('sawtooth', f, t, d);
        K.ramp(c.frequency, [[t, f], [t + 0.35, f * 1.1], [t + d, f * 0.96]]);
        const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.15, 0.025], [t + 0.6, 0.02], [t + d, 0]]);
        K.chain(c, K.filt('bandpass', 800, 5), K.filt('lowpass', 2200), g, K.pan(p), K.out);
      }
      const lantern = K.room(0.6, 0.25, 5000, 2);
      for (const t of [10.3, 20.8]) K.modal(t, 2400, [[1, 1, 0.12], [1.55, 0.4, 0.08]], 0.02, lantern, 0.008);
    },
    'd2-amb': (K, v, len) => {
      // the sea heard through the hull: dull, low
      const sb = K.gain(1); const lp = K.filt('lowpass', 420, 0.6); sb.connect(lp).connect(K.out);
      sea(K, len, sb, 0.85);
      // the room: a little brown air, a creak of the cabin
      const room = K.noise(0, len, 'brown', 2); K.chain(room, K.filt('lowpass', 250), K.gain(0.05), K.out);
      // the air of the cabin: a faint even hiss (as in the other loops: a too smooth file shows the mp3 edge at the seam)
      const air = K.noise(0, len, 'white', 2); K.chain(air, K.filt('bandpass', 2500, 0.5), K.filt('lowpass', 4500), K.filt('lowpass', 5000), K.gain(0.02), K.out);
      for (const [t, p, f] of [[8.4, 0.3, 160], [21.5, -0.3, 175]]) {
        const d = 0.6, c = K.osc('sawtooth', f, t, d); K.ramp(c.frequency, [[t, f], [t + 0.3, f * 1.07], [t + d, f]]);
        const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.1, 0.018], [t + 0.45, 0.014], [t + d, 0]]);
        K.chain(c, K.filt('bandpass', 700, 6), K.filt('lowpass', 2000), g, K.pan(p), K.out);
      }
      // the navigator writes: a few strokes of the quill, now and then a turned page
      const desk = K.room(0.5, 0.2, 6000, 2);
      for (const [t0, strokes] of [[4.2, 5], [13.0, 4], [19.6, 6]]) {
        let t = t0;
        for (let k = 0; k < strokes; k++) {
          const d = K.r(0.08, 0.22), N = Math.round(d * 500);
          const s = K.clicks(d + 0.03, N, (i) => t + (i / N) * d, { amp: (tt) => Math.sin(Math.PI * Math.min(1, Math.max(0, (tt - t) / d))) * K.r(0.3, 1) * 0.05, tau: () => K.r(3, 7) });
          K.chain(s, K.filt('bandpass', K.r(3600, 4400), 1.1), K.filt('lowpass', 7000), K.pan(0.15), desk); s.start(0);
          t += d + K.r(0.08, 0.3);
        }
      }
      for (const t of [9.8, 25.0]) {
        const d = 0.45, n = K.noise(t, d, 'pink', 1); const bp = K.filt('bandpass', 1200, 1); K.sweep(bp.frequency, t, 800, 2400, d);
        const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.15, 0.03], [t + d, 0]]);
        K.chain(n, bp, K.filt('lowpass', 6000), g, K.pan(-0.1), desk);
      }
    },
    'd3-amb': (K, v, len) => {
      // the open sea: heavy waves, wide
      sea(K, len, K.out, 1.35);
      // breakers: now and then a wave tops over and hisses
      let t = 1.5;
      while (t < len - 1.5) {
        const d = K.r(1.0, 1.8), p = K.r(-0.7, 0.7);
        const n = K.noise(t, d + 0.05, 'white', 2); const bp = K.filt('bandpass', K.r(2500, 3500), 0.6);
        const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.25, K.r(0.015, 0.025)], [t + d, 0]]);
        K.chain(n, bp, K.filt('lowpass', 5000), K.filt('lowpass', 5500), g, K.pan(p), K.out);
        t += K.r(3, 6);
      }
      // the wind: two bands that gust, and a thin whistle in the rigging
      for (const [f0, f1, lvl, p] of [[300, 700, 0.14, -0.3], [700, 1500, 0.07, 0.35]]) {
        const w = K.noise(0, len, 'pink', 2); const bp = K.filt('bandpass', f0, 1.4);
        const pts = []; for (let tt = 0; tt <= len; tt += 2) pts.push([tt, K.r(f0, f1)]);
        K.ramp(bp.frequency, pts);
        const g = K.gain(0); const gp = []; for (let tt = 0; tt <= len; tt += 1.7) gp.push([tt, K.r(0.3, 1) * lvl]);
        K.ramp(g.gain, gp);
        K.chain(w, bp, g, K.pan(p), K.out);
      }
      const wh = K.noise(0, len, 'white', 1); const wbp = K.filt('bandpass', 1100, 25);
      const wf = []; for (let tt = 0; tt <= len; tt += 2.5) wf.push([tt, K.r(950, 1350)]);
      K.ramp(wbp.frequency, wf);
      const wg = K.gain(0); const wgp = []; for (let tt = 0; tt <= len; tt += 2.5) wgp.push([tt, K.r(0, 1) > 0.5 ? K.r(0.05, 0.12) : 0]);
      K.ramp(wg.gain, wgp);
      K.chain(wh, wbp, wg, K.out);
      // gulls, nearer than on the table: four calls in the loop
      const air = K.room(1.5, 0.5, 4000, 2);
      for (const [t0, p, n] of [[5.2, 0.55, 3], [12.7, -0.5, 2], [19.9, 0.2, 3], [26.0, -0.25, 2]]) {
        for (let k = 0; k < n; k++) {
          const tt = t0 + k * K.r(0.26, 0.34), f = K.r(1450, 1800);
          const o = K.osc('sawtooth', f, tt, 0.26);
          K.ramp(o.frequency, [[tt, f * 0.85], [tt + 0.05, f * 1.12], [tt + 0.24, f * 0.78]]);
          const g = K.gain(0); K.ramp(g.gain, [[tt, 0], [tt + 0.03, 0.022], [tt + 0.2, 0.015], [tt + 0.26, 0]]);
          K.chain(o, K.filt('bandpass', 1900, 2), K.filt('lowpass', 3800), g, K.pan(p), air);
        }
      }
    },

    // Loops (stereo). The build adds a crossfade at the seam (ambience) or takes the middle pass (music).
    'amb-menu': (K, v, len) => {
      sea(K, len, K.out, 1);
    },
    'amb-table': (K, v, len) => {
      sea(K, len, K.out, 0.75);
      // wind: slow drifting band of noise
      const w = K.noise(0, len, 'pink', 2); const bp = K.filt('bandpass', 600, 1.2);
      const pts = []; for (let t = 0; t <= len; t += 3) pts.push([t, K.r(380, 900)]);
      K.ramp(bp.frequency, pts);
      const wg = K.gain(0.0); const gp = []; for (let t = 0; t <= len; t += 2.5) gp.push([t, K.r(0.05, 0.12)]);
      K.ramp(wg.gain, gp);
      K.chain(w, bp, wg, K.out);
      // deck creaks (away from the seam)
      for (const [t, p, f] of [[7.2, -0.5, 190], [18.6, 0.4, 215], [24.0, -0.1, 170]]) {
        const c = K.osc('sawtooth', f, t, 0.7); K.ramp(c.frequency, [[t, f], [t + 0.3, f * 1.08], [t + 0.65, f * 0.95]]);
        const g = K.gain(0); K.ramp(g.gain, [[t, 0], [t + 0.1, 0.035], [t + 0.5, 0.03], [t + 0.7, 0]]);
        K.chain(c, K.filt('bandpass', 750, 6), K.filt('lowpass', 2500), g, K.pan(p), K.out);
      }
      // far gulls (two calls in the loop)
      const far = K.room(1.5, 0.6, 3500, 2);
      for (const [t, p] of [[11.0, 0.6], [22.3, -0.55]]) {
        for (let k = 0; k < 3; k++) {
          const tt = t + k * K.r(0.28, 0.36), f = K.r(1500, 1800);
          const o = K.osc('sawtooth', f, tt, 0.26);
          K.ramp(o.frequency, [[tt, f * 0.85], [tt + 0.05, f * 1.12], [tt + 0.25, f * 0.78]]);
          const g = K.gain(0); K.ramp(g.gain, [[tt, 0], [tt + 0.03, 0.012], [tt + 0.2, 0.008], [tt + 0.26, 0]]);
          K.chain(o, K.filt('bandpass', 1900, 2), K.filt('lowpass', 3500), g, K.pan(p), far);
        }
      }
    },
    'music-menu': (K, v, len, pass) => {
      // 3/4, 90 bpm: a bar is 2 s, 16 bars = 32 s. D minor: Dm Dm Bb F Gm Dm A A (two bars each). Our own notes:
      // a slow arpeggio of a plucked string over a soft drone and pad; no melody line.
      const bar = 2, eighth = bar / 6;
      const chords = [
        [50, [50, 53, 57]], [50, [50, 53, 57]], [46, [46, 50, 53]], [41, [45, 48, 53]],
        [43, [46, 50, 55]], [50, [50, 53, 57]], [45, [45, 49, 52]], [45, [45, 49, 52]],
      ];
      const bus = K.room(2.2, 0.28, 5000, 2);
      const pat = [0, 1, 2, 3, 2, 1];
      // the same string buffers in every pass, so the middle pass loops without a seam
      const strings = new Map();
      for (let p = 0; p < pass; p++) {
        const seedFor = mulberry32(777);
        chords.forEach(([root, tones], ci) => {
          const t0 = p * len + ci * 2 * bar;
          // drone/bass: root an octave down, long and soft
          const f = mtof(root - 12);
          // a chord change is a crossfade of equal length both ways (from 0.5 s before to 0.5 s after the bar line):
          // the drone and the pad do not dip between chords, and the seam of the loop is one more chord change
          const x0 = Math.max(0, t0 - 0.5), x1 = t0 + 2 * bar - 0.5;
          for (const [type, vol] of [['triangle', 0.16], ['sine', 0.2]]) {
            const o = K.osc(type, f, x0, 2 * bar + 1.1);
            const g = K.gain(0);
            K.ramp(g.gain, [[x0, 0], [t0 + 0.5, vol], [x1, vol], [x1 + 1.0, 0]]);
            K.chain(o, K.filt('lowpass', 500), g, bus);
          }
          // pad
          for (const m of tones) {
            const o = K.osc('sawtooth', mtof(m), x0, 2 * bar + 1.1); o.detune.value = (m % 3) - 1;
            const g = K.gain(0);
            K.ramp(g.gain, [[x0, 0], [t0 + 0.5, 0.024], [x1, 0.024], [x1 + 1.0, 0]]);
            K.chain(o, K.filt('lowpass', 900, 0.5), g, K.pan(((m % 5) - 2) * 0.2), bus);
          }
          // the arpeggio: chord tones + octave, two bars
          const ar = [tones[0], tones[1], tones[2], tones[0] + 12];
          for (let b = 0; b < 2; b++) {
            for (let k = 0; k < 6; k++) {
              const t = t0 + b * bar + k * eighth + (seedFor() - 0.5) * 0.012;
              const m = ar[pat[k]] + 12;
              const vol = (k === 0 ? 0.32 : 0.22) * (0.9 + seedFor() * 0.2);
              const key = `${ci}-${b}-${k}`;
              if (!strings.has(key)) strings.set(key, K.pluckBuf(mtof(m), 1.6, 0.45, 0.995));
              const s = K.src(strings.get(key));
              const g = K.gain(vol);
              K.chain(s, K.filt('lowpass', 4200), g, K.pan(k % 2 ? 0.25 : -0.25), bus);
              s.start(t);
            }
          }
        });
      }
    },
  };

  globalThis.SOUND_SYNTH = { recipes: R, kit, hash };
})();
