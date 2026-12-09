// 2 · Лоция и латунь — a navigator's chart at night under a lamp; brass plates, enamel, engraved type.
(function () {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const loop = (cx, cy, R, ph) => { let d = ''; for (let i = 0; i <= 72; i++) { const t = i / 72 * Math.PI * 2; const r = R * (1 + .16 * Math.sin(3 * t + ph) + .07 * Math.sin(5 * t + ph * 2)); d += (i ? 'L' : 'M') + (cx + r * Math.cos(t)).toFixed(1) + ' ' + (cy + r * .8 * Math.sin(t)).toFixed(1); } return d + 'Z'; };
  const isles = [[180, 260, 1.1], [820, 180, .9], [640, 760, 1.3], [120, 880, .8]];
  const iso = isles.map(([x, y, k], j) => [1, 2, 3, 4, 5].map(n => `<path d="${loop(x, y, (26 + n * 34) * k, j + n * .4)}" stroke-width="${n === 1 ? 1.6 : 1}" ${n > 3 ? 'stroke-dasharray="6 5"' : ''}/>`).join('') + `<path d="${loop(x, y, 20 * k, j)}" fill="#6d5a37" fill-opacity=".55" stroke="#c9a96a" stroke-width="1.4"/>`).join('');
  const rose = (cx, cy, R) => { let o = `<g transform="translate(${cx} ${cy})"><circle r="${R}" fill="none" stroke="#c9a96a" stroke-width="1.2"/><circle r="${R * .86}" fill="none" stroke="#c9a96a" stroke-width=".6"/>`;
    for (let i = 0; i < 64; i++) { const a = i * Math.PI / 32, l = i % 8 ? (i % 4 ? .04 : .07) : .1; o += `<path d="M${(Math.cos(a) * R).toFixed(1)} ${(Math.sin(a) * R).toFixed(1)}L${(Math.cos(a) * R * (1 - l)).toFixed(1)} ${(Math.sin(a) * R * (1 - l)).toFixed(1)}" stroke="#c9a96a" stroke-width=".8"/>`; }
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, L = i % 2 ? R * .5 : R * .8, w = R * .09; const x = Math.cos(a), y = Math.sin(a), px = -y, py = x;
      o += `<path d="M0 0L${(px * w).toFixed(1)} ${(py * w).toFixed(1)}L${(x * L).toFixed(1)} ${(y * L).toFixed(1)}Z" fill="#e2c486" fill-opacity="${i % 2 ? .5 : .85}"/><path d="M0 0L${(-px * w).toFixed(1)} ${(-py * w).toFixed(1)}L${(x * L).toFixed(1)} ${(y * L).toFixed(1)}Z" fill="#7a6136" fill-opacity="${i % 2 ? .5 : .85}"/>`; }
    o += `<text y="${-R * .9}" text-anchor="middle" font-size="${R * .14}" fill="#e2c486" font-family="Old Standard TT">N</text></g>`;
    let rl = ''; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; rl += `M${cx} ${cy}L${(cx + Math.cos(a) * 1800).toFixed(0)} ${(cy + Math.sin(a) * 1800).toFixed(0)}`; }
    return `<path d="${rl}" stroke="#c9a96a" stroke-width=".7" stroke-opacity=".35"/>` + o; };
  const sound = Array.from({ length: 70 }, () => `<text x="${(rnd() * 1000).toFixed(0)}" y="${(rnd() * 1000).toFixed(0)}">${Math.round(4 + rnd() * 60)}</text>`).join('');
  const grid = Array.from({ length: 9 }, (_, i) => `<path d="M${i * 125} 0V1000M0 ${i * 125}H1000"/>`).join('');
  const chart = `<svg class="ch-map" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g stroke="#9fc7c0" stroke-opacity=".16" stroke-width="1">${grid}</g>
    <g fill="none" stroke="#8fc4bb" stroke-opacity=".3">${iso}</g>
    ${rose(560, 470, 150)}${rose(110, 120, 60)}
    <g fill="#a9d3cb" fill-opacity=".35" font-family="Old Standard TT" font-style="italic" font-size="13">${sound}</g>
    <g fill="#e2c486" fill-opacity=".55" font-family="Old Standard TT" font-size="20" letter-spacing="6"><text x="640" y="822">ТОРТУГА</text><text x="70" y="300">М. ЯМАЙКА</text><text x="760" y="110">ПОРТ-РОЯЛ</text></g>
    <path d="M150 640C300 560 420 620 520 540S760 420 900 470" fill="none" stroke="#e05a3a" stroke-opacity=".55" stroke-width="2" stroke-dasharray="10 7"/></svg>`;
  window.LOOK = {
    id: 'chart', num: 2, title: 'Лоция и латунь', world: 'развитие «Лоции и приборов» (proto/look)',
    mood: 'Ночь, штурманская рубка. На столе — морская карта: изобаты, румбы, роза ветров, отметки глубин, проложенный курс. Над картой — тёплое пятно лампы. Всё, что можно нажать или прочитать, — латунные таблички с винтами и эмалью, как на приборах; числа — гравировка и стрелки.',
    palette: [{ c: '#0d2427', n: 'Ночная карта' }, { c: '#8fc4bb', n: 'Изобаты' }, { c: '#c9a24a', n: 'Латунь' }, { c: '#f3e6c6', n: 'Слоновая кость' }, { c: '#c8452c', n: 'Пираты — киноварь' }, { c: '#3f8fb8', n: 'Компания — эмаль' }],
    fonts: 'Fira Sans Condensed 500/700 — числа и надписи; Old Standard TT — названия на карте.',
    materials: 'Карта ночью (бумага в тени, бирюзовые линии), латунь (градиент, блик, винты), эмаль (красная и синяя), слоновая кость шкал, тёплый свет лампы.',
    icon: { manner: 'brass', ink: '#20170a', hues: { wood: '#c9a24a', cloth: '#e8d6a8', cloth2: '#c9a24a', iron: '#9aa3a6', skin: '#d8b48a', hat: '#5b4a2c', side: '#c8452c', side2: '#3f8fb8', fire: '#d8552c', fire2: '#f0b84a', ghost: '#7fc7b5', gold: '#d8b25a', gold2: '#f5e2a8', red: '#b8392a', good: '#3f9a6a', paper: '#e8d6a8', brass: '#c9a24a', ink: '#20170a' } },
    ships: { light: 'night' },
    decorBack: `<div class="ch-paper"></div>${chart}<div class="ch-lamp"></div><div class="ch-edge"></div>`,
    decorFront: ''
  };
})();
