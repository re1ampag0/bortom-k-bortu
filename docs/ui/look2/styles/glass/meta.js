// 4 · Витраж — the sea and sky built of coloured glass in lead came, lit from behind; jewel panes for the UI.
(function () {
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const W = 400, H = 860, HZ = 190;
  const SKY = ['#f2b45a', '#e88a4a', '#d8604a', '#f6d27a', '#c84a5a', '#ffd98a'];
  const SEA = ['#1f4fa0', '#2a66b8', '#1a3f86', '#2f86b0', '#16607e', '#3a7fc8', '#123a72', '#2aa0a8'];
  const bands = []; // wavy band edges
  let y = 0; const ys = [0];
  while (y < H) { y += y < HZ ? 34 + rnd() * 18 : 30 + rnd() * 26 + (y - HZ) * .05; ys.push(Math.min(y, H)); }
  const curve = (y0, ph, A) => x => y0 + (y0 > 4 && y0 < H - 4 ? A * Math.sin(x / 60 + ph) + A * .5 * Math.sin(x / 23 + ph * 2) : 0);
  const edges = ys.map((y0, i) => curve(y0, rnd() * 6, y0 < HZ ? 3 : 6 + (y0 - HZ) * .012));
  let pieces = '';
  for (let b = 0; b < edges.length - 1; b++) {
    const top = edges[b], bot = edges[b + 1], y0 = ys[b];
    let x = 0; const sky = y0 < HZ - 10;
    while (x < W) {
      const w = (sky ? 40 : 36) + rnd() * 60, x2 = Math.min(W, x + w), sl = (rnd() - .5) * 18, sl2 = (rnd() - .5) * 18;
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
