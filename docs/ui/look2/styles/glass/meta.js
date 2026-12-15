// 4 · Витраж — the sea and sky built of coloured glass in lead came, lit from behind; jewel panes for the UI.
(function () {
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const W = 400, H = 860, HZ = 190;
  const SKY = ['#f2b45a', '#e88a4a', '#d8604a', '#f6d27a', '#c84a5a', '#ffd98a'];
  const SEA = ['#1f4fa0', '#2a66b8', '#1a3f86', '#2f86b0', '#16607e', '#3a7fc8', '#123a72', '#2aa0a8'];
  const bands = []; // wavy band edges
  let y = 0; const ys = [0];
  while (y < H) { y += y < HZ ? 46 + rnd() * 22 : 44 + rnd() * 30 + (y - HZ) * .06; ys.push(Math.min(y, H)); } // bigger panes (round 1)
  const curve = (y0, ph, A) => x => y0 + (y0 > 4 && y0 < H - 4 ? A * Math.sin(x / 60 + ph) + A * .5 * Math.sin(x / 23 + ph * 2) : 0);
  const edges = ys.map((y0, i) => curve(y0, rnd() * 6, y0 < HZ ? 3 : 6 + (y0 - HZ) * .012));
  let pieces = '';
  for (let b = 0; b < edges.length - 1; b++) {
    const top = edges[b], bot = edges[b + 1], y0 = ys[b];
    let x = 0; const sky = y0 < HZ - 10;
    while (x < W) {
      const w = (sky ? 60 : 56) + rnd() * 80, x2 = Math.min(W, x + w), sl = (rnd() - .5) * 18, sl2 = (rnd() - .5) * 18;
      const xa = x === 0 ? 0 : x + sl, xb = x2 >= W ? W : x2 + sl2;
      let d = `M${xa.toFixed(1)} ${top(xa).toFixed(1)}`;
      for (let k = 1; k <= 6; k++) { const xx = xa + (xb - xa) * k / 6; d += `L${xx.toFixed(1)} ${top(xx).toFixed(1)}`; }
      const xc = x2 >= W ? W : x2 - sl2, xd = x === 0 ? 0 : x - sl;
      d += `Q${((xb + xc) / 2 + (rnd() - .5) * 10).toFixed(1)} ${((top(xb) + bot(xc)) / 2).toFixed(1)} ${xc.toFixed(1)} ${bot(xc).toFixed(1)}`;
      for (let k = 1; k <= 6; k++) { const xx = xc + (xd - xc) * k / 6; d += `L${xx.toFixed(1)} ${bot(xx).toFixed(1)}`; }
      d += `Q${((xd + xa) / 2 + (rnd() - .5) * 10).toFixed(1)} ${((bot(xd) + top(xa)) / 2).toFixed(1)} ${xa.toFixed(1)} ${top(xa).toFixed(1)}Z`;
      const pal = sky ? SKY : SEA; let c = pal[Math.floor(rnd() * pal.length)];
      const deep = Math.min(1, Math.max(0, (y0 - HZ) / (H - HZ)));
      if (!sky && rnd() < .07 && deep < .6) c = '#cfe8f0';
      pieces += `<path d="${d}" fill="${c}" fill-opacity="${sky ? .95 : (.95 - deep * .35).toFixed(2)}"/>`;
      x = x2;
    }
  }
  const rose = `<g transform="translate(290 128)"><circle r="46" fill="#ffe7a0"/><circle r="30" fill="#fff4d0"/>${Array.from({ length: 12 }, (_, i) => `<path d="M0 0L${(Math.cos(i * Math.PI / 6) * 46).toFixed(1)} ${(Math.sin(i * Math.PI / 6) * 46).toFixed(1)}"/>`).join('')}<circle r="30" fill="none"/><circle r="46" fill="none"/><circle r="12" fill="#ffd060"/></g>`;
  const glassSvg = `<svg class="gl-win" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs>
    <linearGradient id="glShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".55" stop-color="#000" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></linearGradient></defs>
    <g stroke="#15110e" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke">${pieces.replace(/<path /g, '<path vector-effect="non-scaling-stroke" ')}</g>
    <g stroke="#15110e" stroke-width="3" vector-effect="non-scaling-stroke">${rose.replace(/<(path|circle) /g, '<$1 vector-effect="non-scaling-stroke" ')}</g>
    <rect width="${W}" height="${H}" fill="url(#glShade)"/></svg>`;
  window.LOOK = {
    id: 'glass', num: 4, title: 'Витраж', world: 'новый мир',
    mood: 'Бой как витражное окно: небо — янтарь и розовое стекло вокруг солнца-«розы», море — кобальт, ультрамарин и бирюза, куски в чёрных свинцовых переплётах, свет идёт из-за стекла. Корабли — тоже стекло в свинце. Плашки и кнопки — стёкла-самоцветы в толстой свинцовой раме, буквы — белые, как свет сквозь щель.',
    palette: [{ c: '#15110e', n: 'Свинец' }, { c: '#1f4fa0', n: 'Кобальт' }, { c: '#2aa0a8', n: 'Бирюза' }, { c: '#f2b45a', n: 'Янтарь' }, { c: '#b0283a', n: 'Пираты — рубин' }, { c: '#2a66b8', n: 'Компания — сапфир' }],
    fonts: 'Cormorant Garamond 700 — заголовки и числа; Alegreya Sans 700 — подписи.',
    materials: 'Стекло (радиальный свет изнутри, полосы-свили), свинцовая рама (чёрная, с бликом по кромке), свет из-за окна.',
    icon: { manner: 'glass', ink: '#15110e', hues: { wood: '#c8782a', cloth: '#f4e8c8', cloth2: '#3a7fc8', iron: '#7a8a9a', skin: '#f0b890', hat: '#3a2a4a', side: '#c8283a', side2: '#2a66b8', fire: '#e8562a', fire2: '#ffd040', ghost: '#5fd0b0', gold: '#f2b42a', gold2: '#fff0a0', red: '#c8283a', good: '#2f9a4a', paper: '#f4e8c8', brass: '#f2b42a', ink: '#15110e' } },
    ships: { own: true, light: 'glass' },
    decorBack: glassSvg + '<div class="gl-light"></div>',
    decorFront: ''
  };
})();

// the animation skin of «Витраж»: everything is glass — a hit cracks the pane (a star of lead lines), smoke is grey
// glass shards, fire is flickering amber panes, splinters are coloured shards, the Legend is a rose window.
(function () {
  const L = '#1a1410', R = n => Math.round(n * 10) / 10;
  const shard = (c, d) => `<path d="${d}" fill="${c}" stroke="${L}" stroke-width="5" stroke-linejoin="round"/>`;
  const cells = (cs) => cs.map(([c, d]) => shard(c, d)).join('');
  const rose = (() => { let o = `<circle r="48" fill="${L}"/>`; const cols = ['#c8303a', '#2a66b8', '#f2b45a', '#2aa07a'];
    for (let i = 0; i < 12; i++) { const a0 = i * Math.PI / 6, a1 = a0 + Math.PI / 6, p = (r, a) => `${R(Math.cos(a) * r)} ${R(Math.sin(a) * r)}`;
      o += `<path d="M${p(16, a0)}L${p(44, a0)}A44 44 0 0 1 ${p(44, a1)}L${p(16, a1)}A16 16 0 0 0 ${p(16, a0)}Z" fill="${cols[i % 4]}" stroke="${L}" stroke-width="3"/>`;
      o += `<circle cx="${R(Math.cos(a0 + Math.PI / 12) * 30)}" cy="${R(Math.sin(a0 + Math.PI / 12) * 30)}" r="5" fill="#ffe7a0" stroke="${L}" stroke-width="2"/>`; }
    return o + `<circle r="15" fill="#ffe7a0" stroke="${L}" stroke-width="3"/><circle r="6" fill="#c8303a"/>`; })();
  window.LOOK.anim = {
    blast: cells([['#ffe7a0', 'M0 0L-30 -36L4 -44Z'], ['#f2b45a', 'M0 0L4 -44L40 -20Z'], ['#ffd98a', 'M0 0L40 -20L36 22Z'], ['#e88a4a', 'M0 0L36 22L-4 44Z'], ['#f6d27a', 'M0 0L-4 44L-40 16Z'], ['#ffe7a0', 'M0 0L-40 16L-30 -36Z']]) + `<circle r="6" fill="#fff"/>`,
    ring: `<g fill="none" stroke="${L}" stroke-width="3.5" stroke-linecap="round"><path d="M0 0L-30 -36M0 0L40 -20M0 0L-4 44M0 0L36 22M0 0L-40 16M0 0L4 -44"/><path d="M-14 -17L19 -9L17 10L-2 21L-19 8Z"/></g>`,
    splinter: [shard('#c8303a', 'M-30 20L0 -34L30 20Z'), shard('#2a66b8', 'M-34 -10L30 -22L12 28Z'), shard('#f2b45a', 'M-24 -24L28 -6L-14 26Z')],
    smoke: '<g opacity=".82">' + cells([['#d8dce4', 'M-42 -2L-22 -30L-2 -24L-8 2Z'], ['#b8bec8', 'M-8 2L-2 -24L22 -36L34 -8L10 8Z'], ['#c8ccd6', 'M10 8L34 -8L42 18L18 30Z'], ['#aab0bc', 'M-42 -2L-8 2L10 8L18 30L-16 36Z'], ['#e2e6ec', 'M-22 -30L-6 -44L-2 -24Z']]) + '</g>',
    smokeDark: '<g opacity=".85">' + cells([['#6a7080', 'M-42 -2L-22 -30L-2 -24L-8 2Z'], ['#4a5060', 'M-8 2L-2 -24L22 -36L34 -8L10 8Z'], ['#5a6070', 'M10 8L34 -8L42 18L18 30Z'], ['#525866', 'M-42 -2L-8 2L10 8L18 30L-16 36Z'], ['#7a8090', 'M-22 -30L-6 -44L-2 -24Z']]) + '</g>',
    flame: [0, 1, 2].map(k => cells([[['#c8303a', '#e88a4a', '#c8303a'][k], 'M0 46L-30 20L-16 -6L0 6Z'], [['#e88a4a', '#c8303a', '#f2b45a'][k], 'M0 46L30 20L16 -10L0 6Z'], [['#f2b45a', '#ffd98a', '#e88a4a'][k], 'M-16 -6L0 -46L16 -10L0 6Z'], [['#ffe7a0', '#f2b45a', '#ffe7a0'][k], 'M-8 30L0 12L8 30L0 40Z']])),
    ember: shard('#ffd98a', 'M0 -30L22 0L0 30L-22 0Z'),
    bubble: `<circle r="26" fill="#9ed0e8" stroke="${L}" stroke-width="7"/>`,
    rays: rose,
    seal: `<circle r="46" fill="#c8303a" stroke="${L}" stroke-width="6"/><path d="M0 -30L9 -9L30 -9L13 5L19 28L0 14L-19 28L-13 5L-30 -9L-9 -9Z" fill="#f2b45a" stroke="${L}" stroke-width="4" stroke-linejoin="round"/>`,
    band: `<svg viewBox="0 0 400 100" preserveAspectRatio="none" width="100%" height="100%"><rect y="12" width="400" height="76" fill="#1f4fa0"/>${Array.from({ length: 9 }, (_, i) => `<path d="M${i * 50 - 10} 12L${i * 50 + 20} 88" stroke="${L}" stroke-width="3" vector-effect="non-scaling-stroke"/>`).join('')}<path d="M0 12H400M0 88H400M0 50H400" stroke="${L}" stroke-width="4" vector-effect="non-scaling-stroke"/></svg>`
  };
})();
