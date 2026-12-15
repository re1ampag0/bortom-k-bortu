// «Бортом к борту» — own sounds, synthesised with WebAudio (no files): tap, cannon, coins, bell, wood, splash, sea.
// Volumes come from Настройки (localStorage bkb-ui: music 0–100, fx 0–100, turnSound). Audio starts only after the
// first touch (browser rule). Everything is short and quiet; nothing plays while the tab is hidden.
(function () {
  let ctx = null, master = null, sea = null;
  const ui = () => JSON.parse(localStorage.getItem('bkb-ui') || '{}');
  const vol = k => { const v = ui()[k]; return (v === undefined ? (k === 'music' ? 60 : 80) : v) / 100; };
  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = .9; master.connect(ctx.destination);
    return ctx;
  }
  // one 4-second noise buffer made once and reused: no per-sound work on the main thread during animations
  let NB = null;
  const noise = () => { if (!NB) { NB = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = ctx.createBufferSource(); s.buffer = NB; return s; };
  const env = (g, t, a, peak, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
  function tone(freq, type, peak, dec, at = 0, slide = 0) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dec);
    env(g, t, .005, peak, dec); o.connect(g); g.connect(master); o.start(t); o.stop(t + dec + .05);
  }
  function burst(fType, f, q, peak, dec, at = 0) {
    const t = ctx.currentTime + at, n = noise(dec + .1), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    fl.type = fType; fl.frequency.value = f; fl.Q.value = q; env(g, t, .004, peak, dec); n.connect(fl); fl.connect(g); g.connect(master); n.start(t, Math.random() * 2.5); n.stop(t + dec + .1);
  }
  const FX = {
    tap: k => { tone(1800, 'triangle', .05 * k, .05); tone(900, 'sine', .04 * k, .06); },                          // a brass click
    wood: k => { burst('bandpass', 900, 4, .18 * k, .07); tone(220, 'triangle', .06 * k, .08); },                    // a card on the table
    cannon: k => { burst('lowpass', 420, .7, .9 * k, .9); tone(70, 'sine', .7 * k, .7, 0, .45); burst('highpass', 2500, .5, .12 * k, .25, .02); },
    hit: k => { burst('bandpass', 600, 1.2, .5 * k, .35); tone(140, 'square', .08 * k, .2, 0, .6); },               // timber cracks
    coin: k => { [0, .09, .18].forEach((d, i) => { tone(2400 + i * 260, 'sine', .07 * k, .25, d); tone(3600 + i * 300, 'sine', .03 * k, .15, d); }); },
    bell: k => { [[880, .14], [1320, .06], [2215, .03]].forEach(([f, p]) => tone(f, 'sine', p * k, 1.6)); },
    splash: k => { burst('bandpass', 1400, .8, .3 * k, .6); },
    swap: k => { burst('bandpass', 500, 1.5, .12 * k, .5); tone(330, 'sine', .04 * k, .4, .05, 1.3); }
  };
  // audio is prepared on the player's first touch, in a quiet moment, never in the middle of an animation;
  // before any touch the browser would keep it silent anyway
  const warm = () => { removeEventListener('pointerdown', warm, true); removeEventListener('keydown', warm, true); if (!init()) return; (window.requestIdleCallback || setTimeout)(() => noise()); };
  addEventListener('pointerdown', warm, true); addEventListener('keydown', warm, true);
  function play(name) {
    if (!ctx || document.hidden) return;
    if (ctx.state === 'suspended') ctx.resume();
    const k = vol('fx'); if (k <= 0 || !FX[name]) return;
    if (name === 'bell' && ui().turnSound === false) return;
    FX[name](k);
  }
  // the sea of the menu: filtered noise that swells like waves, very quiet
  function seaOn() {
    if (!ctx || sea) return; const k = vol('music'); if (k <= 0) return;
    const n = noise(4); n.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    const g = ctx.createGain(); g.gain.value = .0001; const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = .11; lg.gain.value = .035 * k; lfo.connect(lg); lg.connect(g.gain);
    n.connect(lp); lp.connect(g); g.connect(master); g.gain.setTargetAtTime(.045 * k, ctx.currentTime, 1.5); n.start(); lfo.start();
    sea = { n, g, lfo };
  }
  function seaOff() { if (!sea) return; const s = sea; sea = null; s.g.gain.setTargetAtTime(.0001, ctx.currentTime, .4); setTimeout(() => { s.n.stop(); s.lfo.stop(); }, 1500); }
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });
  window.SND = { play, seaOn, seaOff };
})();
