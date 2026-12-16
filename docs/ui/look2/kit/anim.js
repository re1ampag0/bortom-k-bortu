// Look 2 animations: three key moments of the reference (docs/mockups/anim/level1) played on the static table.
// RULES (docs/mockups/anim/RULES.md): only prepared stickers (static SVG in an HTML box) move; WAAPI transform/opacity
// only; all sizes are read first, then the stickers are inserted; the layer takes no presses.
// A style changes only the art: LOOK.anim = { skin overrides } (see SKIN below). Motion and timings are shared.
// URL: table.html?style=<id>&screen=my&anim=volley|sink|legend[&auto=1 — play at once and loop]
(function () {
  const SPEED = 1;
  const R = n => Math.round(n * 10) / 10;
  // ——— the default skin: the reference look (realistic fire, iron balls, oak splinters, grey-white smoke) ———
  const SKIN = {
    flash: `<defs><radialGradient id="aF1"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#fff2b0"/><stop offset=".6" stop-color="#ffb347"/><stop offset="1" stop-color="#e2561e" stop-opacity="0"/></radialGradient>
      <linearGradient id="aF2" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#fff0a8"/><stop offset=".65" stop-color="#ffa53c" stop-opacity=".85"/><stop offset="1" stop-color="#d9481a" stop-opacity="0"/></linearGradient></defs>
      <ellipse cx="10" cy="0" rx="46" ry="22" fill="url(#aF1)" opacity=".7"/><path d="M-20 -6C-4 -22 26 -18 48 0C26 18 -4 22 -20 6Z" fill="url(#aF2)"/>
      <path d="M-20 -3C-8 -10 8 -8 22 0C8 8 -8 10 -20 3Z" fill="#fff6d0"/><path d="M-18 0L-4 -22L-8 -5ZM-18 0L-4 22L-8 5Z" fill="#ffc35a"/><circle cx="-18" r="10" fill="url(#aF1)"/>`,
    ring: '<circle r="44" fill="none" stroke="#ffe7a4" stroke-width="3"/>',
    ball: '<circle r="20" fill="#1a1714"/><circle cx="-6" cy="-7" r="7" fill="#9a948b"/>',
    shadow: '<ellipse rx="40" ry="14" fill="#000" opacity=".35"/>',
    blast: '<defs><radialGradient id="aB"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="#fff2b0"/><stop offset=".55" stop-color="#ffb347"/><stop offset=".8" stop-color="#e2561e" stop-opacity=".7"/><stop offset="1" stop-color="#8a2a0c" stop-opacity="0"/></radialGradient></defs><circle r="48" fill="url(#aB)"/>',
    splinter: ['<rect x="-40" y="-11" width="80" height="22" rx="4" fill="#a8703a" stroke="#3a2412" stroke-width="3"/><path d="M-14 -11V11M14 -11V11" stroke="#6b4422" stroke-width="3"/>',
      '<path d="M-36 -8L30 -14L40 0L28 12L-34 8Z" fill="#8a5a32" stroke="#3a2412" stroke-width="3"/>',
      '<path d="M-20 -20L24 -10L16 22L-24 12Z" fill="#e8dcc0" stroke="#22190f" stroke-width="3"/>'],
    smoke: '<defs><radialGradient id="aS" cx=".42" cy=".38" r=".62"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#e9e5dc" stop-opacity=".9"/><stop offset=".8" stop-color="#c8c1b4" stop-opacity=".5"/><stop offset="1" stop-color="#a59d90" stop-opacity="0"/></radialGradient></defs><circle r="48" fill="url(#aS)"/>',
    smokeDark: '<defs><radialGradient id="aSD" cx=".42" cy=".38" r=".62"><stop offset="0" stop-color="#8a847a"/><stop offset=".55" stop-color="#5e5850" stop-opacity=".85"/><stop offset="1" stop-color="#36322c" stop-opacity="0"/></radialGradient></defs><circle r="48" fill="url(#aSD)"/>',
    flame: [0, 1, 2].map(k => `<defs><linearGradient id="aFl${k}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#c8321a"/><stop offset=".45" stop-color="#ff8a2a"/><stop offset=".8" stop-color="#ffd25a"/><stop offset="1" stop-color="#fff4c0"/></linearGradient></defs>
      <path d="M0 46C-26 46 -36 26 -30 8C-26 -6 -14 -12 -12 -30C-2 -18 2 -8 0 2C8 -10 10 -28 4 -48C24 -30 36 -6 34 14C33 34 22 46 0 46Z" fill="url(#aFl${k})" transform="scale(${[1, .92, 1.06][k]} ${[1, 1.08, .94][k]}) skewX(${[0, -6, 5][k]})"/>
      <path d="M0 44C-12 44 -16 34 -13 24C-10 14 -4 12 -2 2C6 12 12 22 12 30C12 40 8 44 0 44Z" fill="#fff0a8" transform="skewX(${[0, 5, -5][k]})"/>`),
    ember: '<circle r="20" fill="#ffd27a"/><circle r="40" fill="#ff8a2a" opacity=".35"/>',
    splash: '<ellipse rx="46" ry="14" fill="none" stroke="#e6f2f4" stroke-width="4"/><path d="M-20 -4Q-16 -30 -8 -8M0 -6Q2 -40 8 -8M14 -4Q22 -26 26 -6" stroke="#e6f2f4" stroke-width="4" fill="none" stroke-linecap="round"/>',
    bubble: '<circle r="30" fill="none" stroke="#e6f2f4" stroke-width="6" opacity=".8"/>',
    debris: ['<rect x="-40" y="-8" width="80" height="16" rx="3" fill="#8a5a32" stroke="#22190f" stroke-width="3"/>',
      '<g><ellipse rx="26" ry="32" fill="#8a5a32" stroke="#3a2412" stroke-width="3"/><path d="M-26 -10H26M-26 10H26" stroke="#3a3530" stroke-width="5"/></g>',
      '<path d="M-30 -26L30 -14L22 26L-26 18Z" fill="#e8dcc0" stroke="#22190f" stroke-width="3"/>'],
    boat: '<path d="M-44 -4Q-40 14 -16 16L20 16Q40 12 46 -8Q16 -2 -44 -4Z" fill="#7a4a26" stroke="#2a1a0c" stroke-width="3"/><circle cx="-14" cy="-12" r="7" fill="#ece4d0" stroke="#2a1a0c" stroke-width="2"/><circle cx="8" cy="-12" r="7" fill="#ece4d0" stroke="#2a1a0c" stroke-width="2"/><path d="M-4 -4L-30 20M18 -4L-6 22" stroke="#6b4422" stroke-width="3"/>',
    band: '<svg viewBox="0 0 400 100" preserveAspectRatio="none" width="100%" height="100%"><defs><linearGradient id="aBd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1c26" stop-opacity="0"/><stop offset=".25" stop-color="#0a1c26" stop-opacity=".92"/><stop offset=".75" stop-color="#0a1c26" stop-opacity=".92"/><stop offset="1" stop-color="#0a1c26" stop-opacity="0"/></linearGradient></defs><rect width="400" height="100" fill="url(#aBd)"/><path d="M0 70Q25 64 50 70T100 70T150 70T200 70T250 70T300 70T350 70T400 70M0 82Q25 76 50 82T100 82T150 82T200 82T250 82T300 82T350 82T400 82" fill="none" stroke="#9fd0e0" stroke-opacity=".35" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>',
    rays: Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8, b = a + .12; return `<path d="M0 0L${R(Math.cos(a - .12) * 50)} ${R(Math.sin(a - .12) * 50)}L${R(Math.cos(b) * 50)} ${R(Math.sin(b) * 50)}Z" fill="#ffe7a0" opacity="${i % 2 ? .35 : .6}"/>`; }).join(''),
    seal: '<defs><radialGradient id="aSe" cx=".38" cy=".32"><stop offset="0" stop-color="#e0604a"/><stop offset=".6" stop-color="#a8281c"/><stop offset="1" stop-color="#5a0e08"/></radialGradient></defs><path d="M0 -48C14 -46 20 -40 32 -36C44 -26 48 -14 46 0C48 16 40 28 32 36C20 44 12 48 0 46C-14 48 -24 42 -34 34C-44 24 -48 12 -46 -2C-48 -16 -42 -28 -32 -36C-22 -44 -12 -48 0 -48Z" fill="url(#aSe)"/><circle r="32" fill="none" stroke="#5a0e08" stroke-width="3"/><path d="M0 -20L6 -6L20 -6L9 3L13 18L0 9L-13 18L-9 3L-20 -6L-6 -6Z" fill="#ffcf9a" opacity=".85"/>'
  };

  let layer, root, rect, run = 0;
  const skin = () => Object.assign({}, SKIN, (window.LOOK && window.LOOK.anim) || {});
  const anim = (el, kf, d, at = 0, e = 'ease-out', it = 1) => el.animate(kf, { duration: d * SPEED, delay: at * SPEED, easing: e, fill: 'both', iterations: it });
  function st(svg, w, h, x, y, cls = '') {
    const d = document.createElement('div'); d.className = 'fx-st ' + cls;
    d.style.cssText = `left:${R(x - w / 2)}px;top:${R(y - h / 2)}px;width:${w}px;height:${h}px`;
    d.innerHTML = `<svg viewBox="-50 -50 100 100" width="${w}" height="${h}" aria-hidden="true">${svg}</svg>`;
    return d;
  }
  function html(cls, text, x, y) { const d = document.createElement('div'); d.className = 'fx-st ' + cls; d.style.cssText = `left:${R(x)}px;top:${R(y)}px`; d.innerHTML = text; return d; }
  const box = el => { const r = el.getBoundingClientRect(); return { x: r.left - rect.left, y: r.top - rect.top, w: r.width, h: r.height, cx: r.left - rect.left + r.width / 2, cy: r.top - rect.top + r.height / 2 }; };
  const ship = k => root.querySelector(`[data-ship="${k}"]`);
  const later = (ms, f) => { const my = run; setTimeout(() => { if (my === run) f(); }, ms * SPEED); };
  function clear() { run++; if (layer) layer.replaceChildren(); root.querySelectorAll('[data-fx-touched]').forEach(e => { e.getAnimations().forEach(a => a.cancel()); }); }

  // the Hull counts down one cell at a time: the number pulses, the cell that goes out blinks
  function rollHull(k, from, to, at, step = 170) {
    for (let v = from - 1; v >= to; v--) later(at + (from - 1 - v) * step, () => {
      const s = ship(k); setHull(k, v);
      const n = s.querySelector('.hull-n'), c = s.querySelectorAll('.hull-track i')[v]; n.dataset.fxTouched = 1;
      anim(n, [{ transform: 'scale(1.4)' }, { transform: 'scale(1)' }], 260, 0, 'cubic-bezier(.3,1.6,.5,1)');
      if (c) { c.dataset.fxTouched = 1; anim(c, [{ opacity: 1, transform: 'scaleY(1.6)' }, { opacity: .25, offset: .5 }, { opacity: 1, transform: 'scaleY(1)' }], 320, 0); }
    });
  }
  function setHull(k, v, max) {
    const s = ship(k); if (!s) return;
    s.querySelector('.hull-n').textContent = v;
    s.querySelectorAll('.hull-track i').forEach((c, i) => c.classList.toggle('on', i < v));
  }
  // a damage plate centred over a point (CSS: translate -50%); b = a box → over its top middle
  function pill(txt, b, at, cls = '', y, icon) {
    const p = html('fx-pill ' + cls, (icon ? window.LOOKKIT.ic(icon) : '') + txt, b.cx, y == null ? b.y - 8 : y); layer.appendChild(p); p.dataset.fxTouched = 1;
    anim(p, [{ opacity: 0, transform: 'translateY(0) scale(.7)' }, { opacity: 1, transform: 'translateY(0) scale(1.2)', offset: .06 }, { opacity: 1, transform: 'translateY(0) scale(1)', offset: .14 }, { opacity: 1, transform: 'translateY(-8px) scale(1)', offset: .82 }, { opacity: 0, transform: 'translateY(-20px) scale(1)' }], 1800, at, 'ease-out');
  }
  function glow(x, y, size, at, d = 520) { const S = skin(); if (!S.glow) return; const g = st(S.glow, size, size, x, y, 'fx-glow'); layer.insertBefore(g, layer.firstChild);
    anim(g, [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 0 }], d, at, 'ease-out'); }
  function shake(el, at, k = 6) { el.dataset.fxTouched = 1; anim(el, [0, -k, k * .8, -k * .6, k * .4, -k * .2, 0].map(x => ({ transform: `translateX(${x}px)` })), 420, at, 'linear'); }
  function smoke(x, y, n, at, dark, size, drift = 30) {
    const S = skin();
    for (let i = 0; i < n; i++) {
      const s0 = size * (.6 + Math.random() * .5), p = st(dark ? S.smokeDark : S.smoke, s0, s0, x + (Math.random() - .5) * size * .6, y + (Math.random() - .5) * size * .4, 'fx-smoke'); layer.appendChild(p);
      const dx = drift * (.5 + Math.random()), dy = -size * (.3 + Math.random() * .6);
      anim(p, [{ opacity: 0, transform: 'translate(0,0) scale(.55)' }, { opacity: .95, transform: `translate(${R(dx * .2)}px,${R(dy * .2)}px) scale(.85)`, offset: .15 }, { opacity: 0, transform: `translate(${R(dx)}px,${R(dy)}px) scale(1.12)` }], 2200 + Math.random() * 900, at + i * 60, 'cubic-bezier(.2,.6,.3,1)');
    }
  }

  // ——— 1. a Volley with a hit: «Жемчужина» → «Индевор», 3 balls, 3 damage to the Hull ———
  function volley() {
    const S = skin(), from = box(ship('pearl').querySelector('.ship-stage')), to = box(ship('endeavour').querySelector('.ship-stage')), hull = box(ship('endeavour').querySelector('.hull'));
    const K = Math.min(1.25, Math.max(.7, from.w / 180));
    const src = [-.18, 0, .18].map(f => ({ x: from.cx + f * from.w, y: from.y + from.h * .7 })), dst = [-.16, .04, .2].map(f => ({ x: to.cx + f * to.w, y: to.y + to.h * .72 }));
    const ang = Math.atan2(dst[1].y - src[1].y, dst[1].x - src[1].x) * 180 / Math.PI;
    // the arc bows away from the straight line: upwards, or — for a shot straight up or down the screen — towards the middle
    const D = { x: dst[1].x - src[1].x, y: dst[1].y - src[1].y }, len = Math.hypot(D.x, D.y) || 1;
    let n = { x: -D.y / len, y: D.x / len }; if (n.y > 0) n = { x: -n.x, y: -n.y };
    if (Math.abs(n.y) < .3) { const mx = (src[1].x + dst[1].x) / 2; if ((rect.width / 2 - mx) * n.x < 0) n = { x: -n.x, y: -n.y }; }
    const lift = () => Math.min(90, 30 + len * .16);
    if (S.course) { // optional: the course plotted from the shooter to the target along the balls' arc; gone before the hits
      const a = src[1], c = dst[1], m = { x: (a.x + c.x) / 2 + n.x * 2 * lift(), y: (a.y + c.y) / 2 + n.y * 2 * lift() }; // the control point of the same parabola
      const x0 = Math.min(a.x, c.x, m.x) - 10, y0 = Math.min(a.y, c.y, m.y) - 10, w = Math.max(a.x, c.x, m.x) - x0 + 10, h = Math.max(a.y, c.y, m.y) - y0 + 10;
      const d = document.createElement('div'); d.className = 'fx-st fx-course'; d.style.cssText = `left:${R(x0)}px;top:${R(y0)}px;width:${R(w)}px;height:${R(h)}px`;
      d.innerHTML = `<svg width="${R(w)}" height="${R(h)}" viewBox="${R(x0)} ${R(y0)} ${R(w)} ${R(h)}">${S.course(a, c, m)}</svg>`; layer.appendChild(d);
      anim(d, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .55 }, { opacity: 0 }], 900, 0, 'linear');
    }
    if (S.reticle) { const rt = st(S.reticle, to.w * .62, to.w * .62, to.cx, to.y + to.h * .62, 'fx-reticle'); layer.appendChild(rt);
      anim(rt, [{ opacity: 0, transform: 'scale(1.12) rotate(-30deg)' }, { opacity: 1, transform: 'scale(1) rotate(0)', offset: .3 }, { opacity: 1, transform: 'scale(1) rotate(8deg)', offset: .75 }, { opacity: 0, transform: 'scale(.95) rotate(12deg)' }], 1400, 0, 'cubic-bezier(.2,.8,.3,1)'); }
    // the shooter lifts a little and its deck glows
    const fs = ship('pearl').querySelector('.ship-stage'); fs.dataset.fxTouched = 1;
    anim(fs, [{ transform: 'translateY(0)' }, { transform: 'translateY(-4px)', offset: .3 }, { transform: 'translateY(0)' }], 900, 0);
    src.forEach((p, i) => {
      const at = 260 + i * 90;
      const f = st(S.flash, 90 * K, 90 * K, p.x, p.y, 'fx-flash'); layer.appendChild(f);
      anim(f, [{ opacity: 0, transform: `rotate(${R(ang)}deg) scale(.5)` }, { opacity: 1, transform: `rotate(${R(ang)}deg) scale(1.05)`, offset: .2 }, { opacity: 0, transform: `rotate(${R(ang)}deg) scale(1)` }], 380, at);
      glow(p.x, p.y, 300 * K, at);
      const r = st(S.ring, 70 * K, 70 * K, p.x, p.y); layer.appendChild(r);
      anim(r, [{ opacity: .9, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(1.1)' }], 420, at);
      smoke(p.x, p.y - 6, 3, at + 60, false, 54 * K, 26);
      // the ball: an arc of keyframes; its shadow runs straight on the water
      const b = st(S.ball, 18 * K, 18 * K, p.x, p.y, 'fx-ball'), sh = st(S.shadow, 18 * K, 7 * K, p.x, p.y + 8); layer.append(sh, b);
      const q = dst[i], dx = q.x - p.x, dy = q.y - p.y, L = lift(), bow = t => L * 4 * t * (1 - t), path = t => ({ x: p.x + dx * t + n.x * bow(t), y: p.y + dy * t + n.y * bow(t) });
      const kf = Array.from({ length: 9 }, (_, j) => { const t = j / 8, o = path(t); return { transform: `translate(${R(o.x - p.x)}px,${R(o.y - p.y)}px) scale(${R(1 + bow(t) / L * .45)})`, opacity: t > .98 ? 0 : 1 }; });
      anim(b, kf, 640, at + 40, 'linear');
      [.2, .38, .56, .74].forEach(t => { const o = path(t), tr = st(S.trail || S.smoke, 11 * K, 11 * K, o.x, o.y, 'fx-trail'); layer.appendChild(tr); // a smoke trail behind the ball
        anim(tr, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: .8, transform: 'scale(.8)', offset: .1 }, { opacity: 0, transform: 'scale(1.5) translateY(-6px)' }], 620, at + 40 + 640 * t, 'ease-out'); }); anim(sh, [{ transform: 'translate(0,0)', opacity: .5 }, { transform: `translate(${R(dx)}px,${R(dy)}px)`, opacity: .2 }], 640, at + 40, 'linear');
      const hit = at + 680;
      glow(q.x, q.y, 280 * K, hit);
      const bl = st(S.blast, 64 * K, 64 * K, q.x, q.y, 'fx-blast'); layer.appendChild(bl);
      anim(bl, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.05)', offset: .25 }, { opacity: 0, transform: 'scale(.9)' }], 460, hit);
      S.splinter.forEach((sv, j) => { const w = st(sv, 16 * K, 16 * K, q.x, q.y); layer.appendChild(w); const a = -Math.PI / 2 + (j - 1) * .9 + (Math.random() - .5) * .5, d = 34 + Math.random() * 26;
        anim(w, [{ opacity: 1, transform: 'translate(0,0) rotate(0)' }, { opacity: 1, transform: `translate(${R(Math.cos(a) * d)}px,${R(Math.sin(a) * d)}px) rotate(${200 + j * 90}deg)`, offset: .55 }, { opacity: 0, transform: `translate(${R(Math.cos(a) * d * 1.3)}px,${R(Math.sin(a) * d + 30)}px) rotate(${320 + j * 90}deg)` }], 900, hit, 'cubic-bezier(.2,.7,.4,1)'); });
      smoke(q.x, q.y - 8, 2, hit + 80, true, 46 * K, 20);
    });
    const hitAll = 260 + 2 * 90 + 680;
    shake(ship('endeavour').querySelector('.ship-stage'), hitAll - 160, 7);
    pill('−3 Корпус', to, hitAll - 80, 'fx-pill--hit', to.y + to.h * .4, 'hull');
    rollHull('endeavour', 10, 7, hitAll);
    return hitAll + 2400;
  }

  // ——— 2. fire and a sinking ship: «Летучий голландец» burns, then goes down; a boat rows away ———
  function sink() {
    const S = skin(), sEl = ship('dutch'), stage = sEl.querySelector('.ship-stage'), b = box(stage), hull = box(sEl.querySelector('.hull'));
    const K = Math.min(1.25, Math.max(.7, b.w / 180));
    [[-.22, .55], [.06, .5], [.28, .6]].forEach(([fx, fy], i) => {
      const x = b.cx + fx * b.w, y = b.y + b.h * fy, at = i * 220;
      const wrap = document.createElement('div'); wrap.className = 'fx-st fx-fire'; wrap.style.cssText = `left:${R(x - 18 * K)}px;top:${R(y - 22 * K)}px;width:${R(36 * K)}px;height:${R(44 * K)}px`;
      S.flame.forEach((fr, k) => { const f = st(fr, 36 * K, 44 * K, 18 * K, 22 * K); wrap.appendChild(f); anim(f, [0, 1, 2, 3].map(j => ({ opacity: (j % 3) === k ? 1 : 0 })), 360, at + k * 0, 'steps(1,end)', 9); });
      layer.appendChild(wrap);
      anim(wrap, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)', offset: .1 }, { opacity: 1, transform: 'scale(1.1)', offset: .8 }, { opacity: 0, transform: 'scale(.9) translateY(10px)' }], 3300, at);
      smoke(x, y - 20 * K, 4, at + 300, true, 50 * K, 36);
      if (S.glow) { const g = st(S.glow, 200 * K, 200 * K, x, y + 10 * K, 'fx-glow'); layer.insertBefore(g, layer.firstChild);
        anim(g, [{ opacity: 0 }, { opacity: .9, offset: .1 }, { opacity: .6, offset: .3 }, { opacity: 1, offset: .5 }, { opacity: .7, offset: .75 }, { opacity: 0 }], 3300, at, 'linear'); }
      for (let e = 0; e < 4; e++) { const em = st(S.ember, 5 * K, 5 * K, x, y); layer.appendChild(em); anim(em, [{ opacity: 1, transform: 'translate(0,0)' }, { opacity: 0, transform: `translate(${R((Math.random() - .3) * 40)}px,${R(-50 - Math.random() * 40)}px)` }], 1100, at + 400 + e * 420, 'ease-out'); }
    });
    pill('−1 Корпус', b, 500, 'fx-pill--fire', b.y + b.h * .4, 'fire'); rollHull('dutch', 8, 7, 700);
    const t0 = 2200;
    pill('Тонет', b, t0, 'fx-pill--hit', b.y + b.h * .4); rollHull('dutch', 7, 0, t0 + 300, 110);
    later(t0 + 2500, () => { // the state after: the plate goes out and is stamped «На дне»
      sEl.classList.add('is-sunk'); const tag = document.createElement('span'); tag.className = 'sunk-stamp'; tag.textContent = 'На дне';
      sEl.querySelector('.ship-info').appendChild(tag); tag.dataset.fxTouched = 1;
      anim(tag, [{ opacity: 0, transform: 'rotate(-8deg) scale(1.8)' }, { opacity: 1, transform: 'rotate(-8deg) scale(.94)', offset: .7 }, { opacity: 1, transform: 'rotate(-8deg) scale(1)' }], 380, 0, 'ease-in'); });
    stage.dataset.fxTouched = 1; stage.style.overflow = 'hidden';
    const img = sEl.querySelector('.ship-img'); img.dataset.fxTouched = 1;
    anim(img, [{ transform: 'translateY(0) rotate(0)', opacity: 1 }, { transform: 'translateY(4%) rotate(-5deg)', opacity: 1, offset: .25 }, { transform: 'translateY(38%) rotate(-11deg)', opacity: 1, offset: .75 }, { transform: 'translateY(62%) rotate(-14deg)', opacity: 0 }], 2600, t0, 'cubic-bezier(.5,0,.8,.6)');
    const wl = b.y + b.h * .9;
    const sp = st(S.splash, 120 * K, 40 * K, b.cx, wl); layer.appendChild(sp);
    anim(sp, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(.9)', offset: .3 }, { opacity: 0, transform: 'scale(1.12)' }], 1400, t0 + 1600);
    for (let i = 0; i < 6; i++) { const bu = st(S.bubble, 9 * K, 9 * K, b.cx + (Math.random() - .5) * b.w * .5, wl); layer.appendChild(bu); anim(bu, [{ opacity: 0, transform: 'translateY(0) scale(.6)' }, { opacity: 1, transform: 'translateY(-6px) scale(1)', offset: .4 }, { opacity: 0, transform: 'translateY(-14px) scale(1.1)' }], 900, t0 + 1200 + i * 220); }
    S.debris.forEach((dv, i) => { const x = b.cx + (i - 1) * b.w * .22, d = st(dv, 22 * K, 22 * K, x, wl - 2); layer.appendChild(d);
      anim(d, [{ opacity: 0, transform: 'translateY(6px) rotate(0)' }, { opacity: 1, transform: 'translateY(0) rotate(8deg)', offset: .15 }, { opacity: 1, transform: 'translateY(3px) rotate(-6deg)', offset: .55 }, { opacity: 0, transform: 'translateY(1px) rotate(4deg)' }], 3200, t0 + 2000 + i * 150, 'ease-in-out'); });
    const boat = st(S.boat, 40 * K, 26 * K, b.cx, wl - 6); layer.appendChild(boat);
    anim(boat, [{ opacity: 0, transform: 'translate(0,0) rotate(0)' }, { opacity: 1, transform: 'translate(10px,-2px) rotate(-3deg)', offset: .2 }, { opacity: 1, transform: `translate(${R(b.w * .42)}px,2px) rotate(3deg)`, offset: .85 }, { opacity: 0, transform: `translate(${R(b.w * .5)}px,2px) rotate(0)` }], 3400, t0 + 1800, 'ease-in-out');
    return t0 + 5600;
  }

  // ——— 3. a Legend: «Армада Компании» (2 to the Hull and 1 to the Sails of every enemy ship) ———
  function legend() {
    const S = skin(), W = rect.width, H = rect.height, K = Math.min(1.4, Math.max(.8, W / 400));
    const ships = ['pearl', 'revenge'].map(k => ({ k, b: box(ship(k).querySelector('.ship-stage')), h: box(ship(k).querySelector('.hull')) }));
    const dim = html('fx-dim', '', 0, 0); layer.appendChild(dim);
    anim(dim, [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .62 }, { opacity: 0 }], 3600, 0);
    const cy = H * .4, ray = st(S.rays, 520 * K, 520 * K, W / 2, cy, 'fx-rays'); layer.appendChild(ray);
    anim(ray, [{ opacity: 0, transform: 'rotate(0) scale(.9)' }, { opacity: 1, transform: 'rotate(8deg) scale(1)', offset: .2 }, { opacity: 1, transform: 'rotate(22deg) scale(1.05)', offset: .7 }, { opacity: 0, transform: 'rotate(28deg) scale(1.05)' }], 3400, 100, 'linear');
    const seal = st(S.seal, 96 * K, 96 * K, W / 2, cy - 58 * K, 'fx-seal'); layer.appendChild(seal);
    anim(seal, [{ opacity: 0, transform: 'scale(.5) rotate(-20deg)' }, { opacity: 1, transform: 'scale(1.1) rotate(4deg)', offset: .12 }, { opacity: 1, transform: 'scale(1) rotate(0)', offset: .2 }, { opacity: 1, transform: 'scale(1) rotate(0)', offset: .82 }, { opacity: 0, transform: 'scale(.9)' }], 3200, 250, 'cubic-bezier(.3,1.4,.5,1)');
    const ban = html('fx-banner', '<small>Легенда «Индевора»</small><b>Армада Компании</b><span>2 урона по Корпусу и 1 по Парусам каждому вашему кораблю</span><i class="fx-glint"></i>', 0, 0);
    ban.style.cssText = `left:50%;top:${R(cy + 8 * K)}px;width:min(560px,86%);margin-left:max(-280px,-43%)`; layer.appendChild(ban);
    anim(ban, [{ opacity: 0, transform: 'translateY(24px) scale(.94)' }, { opacity: 1, transform: 'translateY(0) scale(1)', offset: .14 }, { opacity: 1, transform: 'translateY(0) scale(1)', offset: .84 }, { opacity: 0, transform: 'translateY(-10px) scale(1)' }], 3000, 450, 'cubic-bezier(.2,.8,.3,1)');
    anim(ban.querySelector('.fx-glint'), [{ transform: 'translateX(-120%) skewX(-20deg)', opacity: 0 }, { opacity: 1, offset: .2 }, { transform: 'translateX(520%) skewX(-20deg)', opacity: 0 }], 900, 1100, 'ease-in-out');
    // the Armada: a line of small Company ships crosses the horizon, balls rain on both Pirate ships
    const t1 = 3200, src = window.LOOKKIT.shipSrc('endeavour', false);
    const eb = box(ship('endeavour').querySelector('.ship-stage')), mb = box(ship('pearl').querySelector('.ship-stage')), lane = (eb.y + eb.h + mb.y) / 2;
    // the Armada: three Company ships, the near one bigger, rocking, cross a band of water; the sea card steps back meanwhile
    const w = 104 * K, bandH = w * .95, seaC = root.querySelector('.sea');
    if (seaC) { seaC.dataset.fxTouched = 1; anim(seaC, [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(24px)', offset: .1 }, { opacity: 0, transform: 'translateY(24px)', offset: .9 }, { opacity: 1, transform: 'translateY(0)' }], 3600, t1 - 300, 'ease-in-out'); }
    const band = html('fx-band', S.band || '', 0, lane - bandH * .45); band.style.cssText += `;width:${R(W)}px;height:${R(bandH)}px`; layer.appendChild(band);
    anim(band, [{ opacity: 0, transform: 'scaleY(.2)' }, { opacity: 1, transform: 'scaleY(1)', offset: .12 }, { opacity: 1, transform: 'scaleY(1)', offset: .88 }, { opacity: 0, transform: 'scaleY(.6)' }], 3300, t1 - 300, 'ease-out');
    [[.7, -.18, 0], [.92, .02, 260], [1.25, .24, 520]].forEach(([k, dy, at], i) => { // far → near
      const ww = w * k, im = document.createElement('img'); im.src = src; im.className = 'fx-st fx-armada';
      im.style.cssText = `left:${R(-ww)}px;top:${R(lane + dy * bandH - ww * .62)}px;width:${R(ww)}px;z-index:${i + 1}`; layer.appendChild(im);
      const travel = W + ww + 10, kf = Array.from({ length: 9 }, (_, j) => { const t = j / 8; return { transform: `translate(${R(travel * t)}px,${R(Math.sin(t * Math.PI * 3 + i) * 2.5 * k)}px) rotate(${R(Math.sin(t * Math.PI * 3 + i + .8) * 1.6)}deg)` }; });
      anim(im, kf, 3300, t1 + at, 'linear'); });
    ships.forEach(({ k, b, h }, si) => {
      for (let j = 0; j < 3; j++) { const at = t1 + 500 + si * 200 + j * 160, x = b.cx + (j - 1) * b.w * .2, y = b.y + b.h * .7;
        const ball = st(S.ball, 13 * K, 13 * K, x - 40, y - 160); layer.appendChild(ball);
        anim(ball, [{ opacity: 0, transform: 'translate(0,0)' }, { opacity: 1, transform: 'translate(10px,40px)', offset: .2 }, { opacity: 1, transform: 'translate(40px,160px)' }], 420, at, 'ease-in');
        const bl = st(S.blast, 54 * K, 54 * K, x, y); layer.appendChild(bl);
        anim(bl, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.05)', offset: .25 }, { opacity: 0, transform: 'scale(.9)' }], 420, at + 420);
        smoke(x, y - 6, 1, at + 480, true, 40 * K, 18); }
      const hit = t1 + 500 + si * 200 + 2 * 160 + 420;
      shake(ship(k).querySelector('.ship-stage'), hit - 200, 6);
      const I = window.LOOKKIT.ic; // one plate in two rows on the hull: never on the players' chips
      pill(`<span>${I('hull')}−2 Корпус</span><span>${I('sails')}−1 Паруса</span>`, b, hit - 100, 'fx-pill--hit fx-pill--two', b.y + b.h * .38);
      const s0 = window.LOOKKIT.SHIPS[k]; rollHull(k, s0.hull, s0.hull - 2, hit);
      later(hit + 360, () => { const n = ship(k).querySelector('.st--sails b'); n.textContent = s0.sails - 1; n.dataset.fxTouched = 1; anim(n, [{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], 300, 0); });
    });
    return t1 + 3600;
  }

  const PLAY = { volley, sink, legend };
  function reset() {
    clear();
    const fresh = document.createElement('div');
    const K = window.LOOKKIT; ['pearl', 'revenge', 'endeavour', 'dutch'].forEach(k => { const s = K.SHIPS[k]; setHull(k, s.hull); const n = ship(k).querySelector('.st--sails b'); if (n) n.textContent = s.sails; const st = ship(k).querySelector('.ship-stage'); st.style.overflow = ''; ship(k).classList.remove('is-sunk'); ship(k).querySelectorAll('.sunk-stamp').forEach(e => e.remove()); });
  }
  function play(kind) {
    if (!root) return 0; reset(); rect = root.getBoundingClientRect();
    return (PLAY[kind] || volley)();
  }
  function ready(r, kind) {
    root = r; layer = document.createElement('div'); layer.className = 'fx-layer'; layer.setAttribute('aria-hidden', 'true'); root.appendChild(layer);
    const Q = new URLSearchParams(location.search);
    if (Q.get('auto')) { const loop = () => { const ms = play(kind); setTimeout(loop, ms + 600); }; Promise.all([document.fonts.ready, ...[...root.querySelectorAll('img')].map(i => i.decode().catch(() => 0))]).then(() => setTimeout(loop, 400)); }
  }
  window.ANIM = { ready, play, reset, SKIN };
})();
