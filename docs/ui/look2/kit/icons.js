// Look 2 icons: ONE geometry on a 48 × 48 grid for all 14 game icons, drawn in the manner of a style.
// A layer: { t: 'f' (filled path) | 's' (stroked path) | 'c' (filled circle [cx, cy, r]), d, hue, role, w }.
// role: 'body' (the main mass), 'acc' (a second mass), 'det' (inner lines), 'ink' (small dark marks).
// hue: a key of the style's icon palette (LOOK.icon.hues) — the manner makes light and dark tones from it.
(function () {
  const star = (cx, cy, n, r1, r2, rot = -90, jitter = 0) => {
    let d = '';
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? r2 : r1 * (1 - (jitter && i % 4 === 0 ? jitter : 0));
      const a = (rot + i * 180 / n) * Math.PI / 180;
      d += (i ? 'L' : 'M') + (cx + r * Math.cos(a)).toFixed(2) + ' ' + (cy + r * Math.sin(a)).toFixed(2);
    }
    return d + 'Z';
  };
  const spokes = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return `M${(24 + 5 * Math.cos(a)).toFixed(2)} ${(24 + 5 * Math.sin(a)).toFixed(2)}L${(24 + 21 * Math.cos(a)).toFixed(2)} ${(24 + 21 * Math.sin(a)).toFixed(2)}`; }).join('');
  const knobs = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return { t: 'c', c: [24 + 21 * Math.cos(a), 24 + 21 * Math.sin(a), 2.7], hue: 'wood', role: 'acc' }; });

  const GEO = {
    hull: { n: 'Корпус', L: [
      { t: 'f', d: 'M4 13.5H17V21H4Z', hue: 'wood', role: 'acc' },
      { t: 'f', d: 'M3 21H45L41.6 33C40.1 38.4 36.6 41 31.2 41H16C10.6 41 7.6 38.2 6 33Z', hue: 'wood', role: 'body' },
      { t: 's', d: 'M5.4 27H42.6M8.2 34H39.8', hue: 'wood', role: 'det', w: 1.6 },
      { t: 'c', c: [15, 30.5, 1.7], hue: 'ink', role: 'ink' }, { t: 'c', c: [22, 30.5, 1.7], hue: 'ink', role: 'ink' }, { t: 'c', c: [29, 30.5, 1.7], hue: 'ink', role: 'ink' }, { t: 'c', c: [36, 30.5, 1.7], hue: 'ink', role: 'ink' },
      { t: 's', d: 'M30 21V8M30 8L38 11L30 14', hue: 'side', role: 'det', w: 2 } ] },
    sails: { n: 'Паруса', L: [ // one square sail on a yard: reads at 20 px
      { t: 's', d: 'M24 3.5V45.5M7.5 10.5H40.5', hue: 'wood', role: 'det', w: 2.6 },
      { t: 'f', d: 'M9.5 12C17 11 31 11 38.5 12C36.4 21 36.6 30 40 39.5C31 42 17 42 8 39.5C11.4 30 11.6 21 9.5 12Z', hue: 'cloth', role: 'body' },
      { t: 's', d: 'M11.6 26C19 24.6 29 24.6 36.4 26', hue: 'cloth', role: 'det', w: 1.3 },
      { t: 'f', d: 'M24 2.5L35 5.2L24 7.9Z', hue: 'side', role: 'acc' } ] },
    guns: { n: 'Пушки', L: [
      { t: 'f', d: 'M9.5 25.5H31.5L29.4 33.4H11.6Z', hue: 'wood', role: 'acc' },
      { t: 'f', d: 'M5 19.6L33 14.6C35 14.2 36 14.7 36.4 15.6L38.6 15.1C40.6 14.7 42.6 16.1 42.9 18.1C43.2 20.3 41.8 22.1 39.8 22.4L37.7 22.8C37.5 23.8 36.7 24.5 35.5 24.6L5.6 27.6C3.6 27.8 2.6 26.3 2.6 23.7C2.6 21.3 3.4 19.9 5 19.6Z', hue: 'iron', role: 'body' },
      { t: 's', d: 'M12.2 18.4L13.3 26.2M26.6 15.9L27.6 24.9', hue: 'iron', role: 'det', w: 1.6 },
      { t: 'c', c: [14, 36.5, 6], hue: 'wood', role: 'acc' }, { t: 'c', c: [28, 36.5, 6], hue: 'wood', role: 'acc' },
      { t: 'c', c: [14, 36.5, 1.8], hue: 'ink', role: 'ink' }, { t: 'c', c: [28, 36.5, 1.8], hue: 'ink', role: 'ink' } ] },
    crew: { n: 'Команда', L: [
      { t: 'f', d: 'M7.5 45C8 33.5 14.6 28.6 24 28.6C33.4 28.6 40 33.5 40.5 45Z', hue: 'cloth2', role: 'body' },
      { t: 'c', c: [24, 18.5, 8.4], hue: 'skin', role: 'body' },
      { t: 'f', d: 'M9.8 14.6C13.6 4.6 34.4 4.6 38.2 14.6C33.8 12 29.4 11.4 24 13C18.6 11.4 14.2 12 9.8 14.6Z', hue: 'hat', role: 'acc' },
      { t: 's', d: 'M18.4 29.4L24 36.4L29.6 29.4', hue: 'cloth2', role: 'det', w: 2 } ] },
    powder: { n: 'Порох', L: [
      { t: 'f', d: 'M14 5H34C38.6 13 39.6 18 39.6 24C39.6 30 38.6 35 34 43H14C9.4 35 8.4 30 8.4 24C8.4 18 9.4 13 14 5Z', hue: 'wood', role: 'body' },
      { t: 's', d: 'M19 5.6C17.4 18 17.4 30 19 42.4M29 5.6C30.6 18 30.6 30 29 42.4M24 5V43', hue: 'wood', role: 'det', w: 1.5 },
      { t: 's', d: 'M10.6 13.6C19 15.4 29 15.4 37.4 13.6M10.6 34.4C19 32.6 29 32.6 37.4 34.4', hue: 'iron', role: 'acc', w: 3.4 } ] },
    fire: { n: 'Пожар', L: [
      { t: 'f', d: 'M24 3C27 11 38 16 38 29.5A14 14 0 0 1 10 29.5C10 22 14 17.5 17.5 14.5C17.5 20 19.5 23 22.5 24.5C20.5 17 21.5 9.5 24 3Z', hue: 'fire', role: 'body' },
      { t: 'f', d: 'M24.5 23.5C27 28 31 30.5 31 35.5A7 7 0 0 1 17 35.5C17 31.5 19.5 30 21 28C21.5 30.5 22.5 31.5 24 32C23.2 29 23.5 26 24.5 23.5Z', hue: 'fire2', role: 'acc' } ] },
    souls: { n: 'Души', L: [
      { t: 'f', d: 'M24 4.5C33 4.5 38.6 11.2 38.6 20.8V41.5L34 37.6L29.4 42.2L24 37.6L18.6 42.2L14 37.6L9.4 41.5V20.8C9.4 11.2 15 4.5 24 4.5Z', hue: 'ghost', role: 'body' },
      { t: 'f', d: 'M15.4 19.8C15.4 16.6 21.4 16.6 21.4 19.8C21.4 23.6 18.4 25.4 18.4 25.4C18.4 25.4 15.4 23.6 15.4 19.8Z', hue: 'ink', role: 'ink' },
      { t: 'f', d: 'M26.6 19.8C26.6 16.6 32.6 16.6 32.6 19.8C32.6 23.6 29.6 25.4 29.6 25.4C29.6 25.4 26.6 23.6 26.6 19.8Z', hue: 'ink', role: 'ink' },
      { t: 's', d: 'M20 30.6Q24 33.4 28 30.6', hue: 'ink', role: 'det', w: 1.8 } ] },
    legend: { n: 'Легенда', L: [
      { t: 'f', d: 'M15.6 29L10.6 45L17.2 42.2L20.8 47L24.6 33ZM32.4 29L37.4 45L30.8 42.2L27.2 47L23.4 33Z', hue: 'red', role: 'acc' },
      { t: 'c', c: [24, 20, 15.2], hue: 'gold', role: 'body' },
      { t: 's', d: 'M24 9.2A10.8 10.8 0 1 1 23.99 9.2Z', hue: 'gold', role: 'det', w: 1.4 },
      { t: 'f', d: star(24, 20.4, 5, 8.2, 3.5), hue: 'gold2', role: 'acc' } ] },
    volley: { n: 'Залп', L: [
      { t: 'f', d: star(24, 24, 12, 21, 10.5, -90, .18), hue: 'fire', role: 'body' },
      { t: 'f', d: star(24, 24, 8, 12, 6.4, -68), hue: 'fire2', role: 'acc' },
      { t: 'c', c: [24, 24, 4.2], hue: 'ink', role: 'ink' } ] },
    swap: { n: 'Перестроение', L: [
      { t: 'f', d: 'M6 11.5H29V5L42.5 15L29 25V18.5H6Z', hue: 'side', role: 'body' },
      { t: 'f', d: 'M42 29.5H19V23L5.5 33L19 43V36.5H42Z', hue: 'side2', role: 'acc' } ] },
    ready: { n: 'Готов', L: [
      { t: 'c', c: [24, 24, 19], hue: 'good', role: 'body' },
      { t: 's', d: 'M14.6 24.6L21 31L34 17.6', hue: 'paper', role: 'mark', w: 5 } ] },
    log: { n: 'Журнал', L: [
      { t: 'f', d: 'M4 10.5C11 8 18 8.5 24 12C30 8.5 37 8 44 10.5V38.5C37 36 30 36.5 24 40C18 36.5 11 36 4 38.5Z', hue: 'paper', role: 'body' },
      { t: 's', d: 'M24 12V40M9 16.6C13 15.6 16.6 15.8 19.6 17M9 22.6C13 21.6 16.6 21.8 19.6 23M9 28.6C13 27.6 16.6 27.8 19.6 29M28.4 23C31.4 21.8 35 21.6 39 22.6M28.4 29C31.4 27.8 35 27.6 39 28.6', hue: 'paper', role: 'det', w: 1.6 },
      { t: 'f', d: 'M32 9.4V21.5L34.6 19.2L37.2 21.5V8.9Z', hue: 'red', role: 'acc' } ] },
    rules: { n: 'Правила', L: [
      { t: 'f', d: 'M11 9H37V39H11Z', hue: 'paper', role: 'body' },
      { t: 'f', d: 'M9 4.8H39A4.2 4.2 0 0 1 39 13.2H9A4.2 4.2 0 0 1 9 4.8ZM9 34.8H39A4.2 4.2 0 0 1 39 43.2H9A4.2 4.2 0 0 1 9 34.8Z', hue: 'wood', role: 'acc' },
      { t: 's', d: 'M15.5 18H32.5M15.5 23H32.5M15.5 28H25', hue: 'paper', role: 'det', w: 1.7 },
      { t: 'c', c: [31.5, 29.5, 4.8], hue: 'red', role: 'acc' } ] },
    settings: { n: 'Настройки', L: [
      { t: 's', d: spokes, hue: 'wood', role: 'acc', w: 3.2 },
      { t: 'f', d: 'M24 8A16 16 0 1 0 24.01 8ZM24 12.6A11.4 11.4 0 1 1 23.99 12.6Z', hue: 'wood', role: 'body', rule: 'evenodd' },
      ...knobs,
      { t: 'c', c: [24, 24, 5], hue: 'brass', role: 'body' } ] }
  };
  const ORDER = ['hull', 'guns', 'sails', 'crew', 'powder', 'fire', 'souls', 'legend', 'volley', 'swap', 'ready', 'log', 'rules', 'settings'];

  // ——— colour helpers ———
  const hx = c => { c = c.replace('#', ''); if (c.length === 3) c = c.split('').map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16)); };
  const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const A = hx(a), B = hx(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
  const lt = (c, t) => mix(c, '#ffffff', t), dk = (c, t) => mix(c, '#000000', t);

  let uid = 0;
  const shape = (l, a) => l.t === 'c' ? `<circle cx="${l.c[0].toFixed(2)}" cy="${l.c[1].toFixed(2)}" r="${l.c[2]}" ${a}/>` : `<path d="${l.d}" ${l.rule ? `fill-rule="${l.rule}"` : ''} ${a}/>`;
  const isFill = l => l.t !== 's';

  // ——— the manners ———
  const MANNERS = {
    // thin glowing HUD lines: outline + a faint fill; hue only on the second mass
    line(G, P, id) {
      const ink = P.ink || 'currentColor', W = P.weight || 1;
      return G.L.map(l => {
        const c = P.hues[l.hue] || ink;
        if (l.t === 's') return shape(l, `fill="none" stroke="${l.role === 'mark' ? ink : (l.role === 'det' ? ink : c)}" stroke-width="${(l.w || 2) * .9 * W}" stroke-linecap="round" stroke-linejoin="round"`);
        if (l.role === 'ink') return shape(l, `fill="${ink}"`);
        if (l.role === 'acc') return shape(l, `fill="${c}" fill-opacity=".9" stroke="${ink}" stroke-width="${1.4 * W}" stroke-linejoin="round"`);
        return shape(l, `fill="${ink}" fill-opacity="${P.fill || .14}" stroke="${ink}" stroke-width="${2.2 * W}" stroke-linejoin="round"`);
      }).join('');
    },
    // brass plate: metal gradient, stamped edge, engraved lines with a light lip
    brass(G, P, id) {
      const dark = P.ink || '#2a1e0e';
      let defs = '', out = '';
      G.L.forEach((l, i) => {
        const c = P.hues[l.hue] || '#c9a24a';
        if (l.t === 's') { out += shape(l, `transform="translate(0 .9)" fill="none" stroke="${lt(c, .55)}" stroke-opacity=".55" stroke-width="${(l.w || 2) * .8}" stroke-linecap="round"`) + shape(l, `fill="none" stroke="${l.role === 'mark' ? (P.mark || lt(c, .2)) : dark}" stroke-width="${(l.w || 2)}" stroke-linecap="round" stroke-linejoin="round"`); return; }
        if (l.role === 'ink') { out += shape(l, `fill="${dark}"`); return; }
        if (P.enamel && P.enamel.includes(l.hue)) { // a flat enamel inlay in the brass
          out += shape(l, `fill="${c}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round"`); return; }
        const g = `${id}g${i}`;
        defs += `<linearGradient id="${g}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${lt(c, .55)}"/><stop offset=".42" stop-color="${c}"/><stop offset=".7" stop-color="${dk(c, .28)}"/><stop offset="1" stop-color="${lt(c, .12)}"/></linearGradient>`;
        out += shape(l, `transform="translate(.6 1.4)" fill="${dark}" fill-opacity=".55"`) + shape(l, `fill="url(#${g})" stroke="${dk(c, .62)}" stroke-width="1.3" stroke-linejoin="round"`);
      });
      return `<defs>${defs}</defs>${out}`;
    },
    // a sticker of a mobile game: dark outline, white rim, glossy top
    sticker(G, P, id) {
      const ink = P.ink || '#1d2b3a';
      const fills = G.L.filter(isFill).filter(l => l.role !== 'ink');
      let defs = '', out = '';
      out += G.L.map(l => l.t === 's' && l.role !== 'det' ? shape(l, `fill="none" stroke="${ink}" stroke-width="${(l.w || 2) + 5}" stroke-linecap="round" stroke-linejoin="round"`) : '').join('');
      out += fills.map(l => shape(l, `fill="${ink}" stroke="${ink}" stroke-width="6.4" stroke-linejoin="round"`)).join('');
      out += fills.map(l => shape(l, `fill="#fff" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"`)).join('');
      G.L.forEach((l, i) => {
        const c = P.hues[l.hue] || '#888';
        if (l.t === 's') { out += shape(l, `fill="none" stroke="${l.role === 'det' ? dk(c, .45) : (l.role === 'mark' ? '#fff' : c)}" stroke-width="${l.w || 2}" stroke-linecap="round" stroke-linejoin="round"`); return; }
        if (l.role === 'ink') { out += shape(l, `fill="${ink}"`); return; }
        const g = `${id}g${i}`;
        defs += `<linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lt(c, .3)}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${dk(c, .22)}"/></linearGradient>`;
        out += shape(l, `fill="url(#${g})"`);
      });
      const body = G.L.find(l => l.role === 'body' && isFill(l));
      if (body) { defs += `<clipPath id="${id}c">${shape(body, '')}</clipPath>`; out += `<g clip-path="url(#${id}c)"><ellipse cx="18" cy="10" rx="22" ry="9" fill="#fff" fill-opacity=".38" transform="rotate(-14 18 10)"/></g>`; }
      return `<defs>${defs}</defs>${out}`;
    },
    // stained glass: lead came around every piece, jewel glass lit from behind, streaks in the glass
    glass(G, P, id) {
      const lead = P.ink || '#17130f';
      let defs = '', out = '';
      const fills = G.L.filter(isFill);
      out += G.L.map(l => l.t === 's' ? shape(l, `fill="none" stroke="${lead}" stroke-width="${(l.w || 2) + 2.6}" stroke-linecap="round" stroke-linejoin="round"`) : '').join('');
      out += fills.map(l => shape(l, `fill="${lead}" stroke="${lead}" stroke-width="3.6" stroke-linejoin="round"`)).join('');
      G.L.forEach((l, i) => {
        const c = P.hues[l.hue] || '#888';
        if (l.t === 's') { out += shape(l, `fill="none" stroke="${l.role === 'mark' || l.role === 'acc' ? lt(c, .1) : lead}" stroke-width="${(l.w || 2) * (l.role === 'mark' || l.role === 'acc' ? 1 : .9)}" stroke-linecap="round" stroke-linejoin="round"`); return; }
        if (l.role === 'ink') { out += shape(l, `fill="${lead}"`); return; }
        const g = `${id}g${i}`;
        defs += `<radialGradient id="${g}" cx=".38" cy=".32" r=".78"><stop offset="0" stop-color="${lt(c, .55)}"/><stop offset=".35" stop-color="${lt(c, .12)}"/><stop offset=".8" stop-color="${c}"/><stop offset="1" stop-color="${dk(c, .35)}"/></radialGradient>`;
        out += shape(l, `fill="url(#${g})"`);
      });
      const body = G.L.find(l => l.role === 'body' && isFill(l));
      if (body) { defs += `<clipPath id="${id}c">${shape(body, '')}</clipPath>`; out += `<g clip-path="url(#${id}c)" stroke="#fff" stroke-linecap="round" fill="none"><path d="M6 30L30 6M14 40L40 14" stroke-opacity=".28" stroke-width="1.2"/><path d="M10 26L26 10" stroke-opacity=".5" stroke-width=".7"/></g>`; }
      return `<defs>${defs}</defs>${out}`;
    },
    // a travel poster: flat masses, offset print shadow, halftone dots, cream lines
    poster(G, P, id) {
      const sh = P.ink || '#13233a', paper = P.paper || '#f3e6c8';
      const fills = G.L.filter(isFill).filter(l => l.role !== 'ink');
      let out = fills.map(l => shape(l, `transform="translate(2.2 2.4)" fill="${sh}"`)).join('')
        + G.L.filter(l => l.t === 's' && l.role !== 'det').map(l => shape(l, `transform="translate(2.2 2.4)" fill="none" stroke="${sh}" stroke-width="${l.w || 2}" stroke-linecap="round"`)).join('');
      let defs = `<pattern id="${id}p" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="1.6" cy="1.6" r=".75" fill="${sh}" fill-opacity=".55"/></pattern><linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".75" stop-color="#fff"/></linearGradient><mask id="${id}k"><rect width="48" height="48" fill="url(#${id}m)"/></mask>`;
      G.L.forEach(l => {
        const c = P.hues[l.hue] || '#888';
        if (l.t === 's') { out += shape(l, `fill="none" stroke="${l.role === 'det' ? paper : c}" stroke-width="${l.w || 2}" stroke-linecap="round" stroke-linejoin="round"`); return; }
        if (l.role === 'ink') { out += shape(l, `fill="${sh}"`); return; }
        out += shape(l, `fill="${c}"`);
        if (l.role === 'body') out += `<g mask="url(#${id}k)">${shape(l, `fill="url(#${id}p)"`)}</g>`;
      });
      return `<defs>${defs}</defs>${out}`;
    },
    // gilt relief on a dark varnish: gold gradient, warm dark edge, lacquer second colour
    gilt(G, P, id) {
      const dark = P.ink || '#2b1808';
      let defs = '', out = '';
      G.L.forEach((l, i) => {
        const c = P.hues[l.hue] || '#c9a24a';
        if (l.t === 's') { out += shape(l, `transform="translate(0 .8)" fill="none" stroke="${lt(c, .6)}" stroke-opacity=".5" stroke-width="${(l.w || 2) * .7}" stroke-linecap="round"`) + shape(l, `fill="none" stroke="${l.role === 'mark' ? lt(c, .35) : dark}" stroke-width="${l.w || 2}" stroke-linecap="round" stroke-linejoin="round"`); return; }
        if (l.role === 'ink') { out += shape(l, `fill="${dark}"`); return; }
        if (P.enamel && P.enamel.includes(l.hue)) { // a flat enamel inlay in the brass
          out += shape(l, `fill="${c}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round"`); return; }
        const g = `${id}g${i}`;
        defs += `<linearGradient id="${g}" x1=".1" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${lt(c, .62)}"/><stop offset=".3" stop-color="${lt(c, .18)}"/><stop offset=".55" stop-color="${c}"/><stop offset=".8" stop-color="${dk(c, .4)}"/><stop offset="1" stop-color="${dk(c, .15)}"/></linearGradient>`;
        out += shape(l, `transform="translate(.8 1.6)" fill="${dark}" fill-opacity=".6"`) + shape(l, `fill="url(#${g})" stroke="${dk(c, .6)}" stroke-width="1.1" stroke-linejoin="round"`);
      });
      return `<defs>${defs}</defs>${out}`;
    },
    // an engraving: ink outline, pale tint, cross-hatched shade on the lower right
    engraving(G, P, id) {
      const ink = P.ink || '#2a1c12';
      let defs = `<pattern id="${id}h" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V2.6" stroke="${ink}" stroke-width=".8"/></pattern><linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1"><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#fff"/></linearGradient><mask id="${id}k"><rect width="48" height="48" fill="url(#${id}m)"/></mask>`;
      let out = '';
      G.L.forEach(l => {
        const c = P.hues[l.hue] || '#d9c79e';
        if (l.t === 's') { out += shape(l, `fill="none" stroke="${l.role === 'mark' ? c : ink}" stroke-width="${(l.w || 2) * .85}" stroke-linecap="round" stroke-linejoin="round"`); return; }
        if (l.role === 'ink') { out += shape(l, `fill="${ink}"`); return; }
        out += shape(l, `fill="${c}" stroke="${ink}" stroke-width="1.7" stroke-linejoin="round"`) + `<g mask="url(#${id}k)">${shape(l, `fill="url(#${id}h)"`)}</g>`;
      });
      return `<defs>${defs}</defs>${out}`;
    }
  };

  function icon(name, P, cls = '') {
    const G = GEO[name]; if (!G) return '';
    const id = 'i' + (++uid).toString(36);
    const m = MANNERS[(P && P.manner) || 'line'];
    return `<svg class="ic ic-${name} ${cls}" viewBox="-2 -2 52 52" aria-hidden="true">${m(G, P || { hues: {} }, id)}</svg>`;
  }
  window.ICONS = { GEO, ORDER, MANNERS, icon, mix, lt, dk };
})();
