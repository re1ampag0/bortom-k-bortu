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
    icon: { manner: 'brass', ink: '#20170a', hues: { wood: '#c9a24a', cloth: '#e8d6a8', cloth2: '#c9a24a', iron: '#9aa3a6', skin: '#d8b48a', hat: '#5b4a2c', side: '#c8452c', side2: '#3f8fb8', fire: '#d8b25a', fire2: '#c8452c', ghost: '#d8b25a', gold: '#d8b25a', gold2: '#f5e2a8', red: '#b8392a', good: '#c9a24a', paper: '#e8d6a8', brass: '#c9a24a', ink: '#20170a' }, enamel: ['fire2', 'side', 'side2', 'red'], mark: '#1f5c3c' },
    ships: { light: 'night' },
    decorBack: `<div class="ch-paper"></div>${chart}<div class="ch-lamp"></div><div class="ch-edge"></div>`,
    decorFront: ''
  };
})();
// the animation skin of «Лоция»: the course plotted in vermilion, a brass bearing ring on the target, a compass rose
// instead of rays for a Legend, an enamel-and-brass seal; fire and blasts as in the reference, smoke lit warm.
(function () {
  const rose = (() => { let o = '<circle r="44" fill="none" stroke="#e2c486" stroke-width="1.2" opacity=".9"/><circle r="38" fill="none" stroke="#e2c486" stroke-width=".5"/>';
    for (let i = 0; i < 72; i++) { const a = i * Math.PI / 36, l = i % 9 ? 2 : 5; o += `<path d="M${(Math.cos(a) * 44).toFixed(1)} ${(Math.sin(a) * 44).toFixed(1)}L${(Math.cos(a) * (44 - l)).toFixed(1)} ${(Math.sin(a) * (44 - l)).toFixed(1)}" stroke="#e2c486" stroke-width=".6"/>`; }
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 - Math.PI / 2, L = i % 4 === 0 ? 50 : i % 2 ? 26 : 36, w = i % 4 === 0 ? 5 : 3, x = Math.cos(a), y = Math.sin(a);
      o += `<path d="M0 0L${(-y * w).toFixed(1)} ${(x * w).toFixed(1)}L${(x * L).toFixed(1)} ${(y * L).toFixed(1)}Z" fill="#f6e2a4" opacity=".9"/><path d="M0 0L${(y * w).toFixed(1)} ${(-x * w).toFixed(1)}L${(x * L).toFixed(1)} ${(y * L).toFixed(1)}Z" fill="#8a6220" opacity=".9"/>`; }
    return o + '<circle r="4" fill="#c8452c" stroke="#f6e2a4" stroke-width="1"/>'; })();
  window.LOOK.anim = {
    course: (a, c, m) => `<path d="M${a.x} ${a.y}Q${m.x} ${m.y} ${c.x} ${c.y}" fill="none" stroke="#e05a3a" stroke-width="2.4" stroke-dasharray="7 6" stroke-linecap="round"/><circle cx="${a.x}" cy="${a.y}" r="5" fill="none" stroke="#e05a3a" stroke-width="2"/>`,
    reticle: '<circle r="46" fill="none" stroke="#f0c870" stroke-width="1.6"/><circle r="40" fill="none" stroke="#f0c870" stroke-width=".7" stroke-dasharray="2 3"/>' + [0, 90, 180, 270].map(a => `<path d="M0 -46V-34" stroke="#f0c870" stroke-width="2.4" transform="rotate(${a})"/>`).join('') + '<path d="M-6 0H6M0 -6V6" stroke="#e05a3a" stroke-width="1.6"/>',
    smokeDark: '<defs><radialGradient id="cSD" cx=".4" cy=".35" r=".62"><stop offset="0" stop-color="#c8c0b0"/><stop offset=".5" stop-color="#8a8a80" stop-opacity=".8"/><stop offset="1" stop-color="#4a5450" stop-opacity="0"/></radialGradient></defs><circle r="48" fill="url(#cSD)"/>',
    ball: '<circle r="48" fill="#ff9a3a" opacity=".3"/><circle r="38" fill="#ffc06a" opacity=".35"/><circle r="27" fill="#17130e" stroke="#ffe2a0" stroke-width="4"/><circle cx="-8" cy="-9" r="7" fill="#b8ad98"/>',
    rays: rose,
    seal: '<defs><radialGradient id="cSe" cx=".38" cy=".32"><stop offset="0" stop-color="#f6e2a4"/><stop offset=".5" stop-color="#c9a24a"/><stop offset="1" stop-color="#6a4a14"/></radialGradient><radialGradient id="cEn" cx=".4" cy=".35"><stop offset="0" stop-color="#6fb4d8"/><stop offset="1" stop-color="#1e4a62"/></radialGradient></defs><circle r="46" fill="url(#cSe)" stroke="#3a2a0c" stroke-width="2"/><circle r="34" fill="url(#cEn)" stroke="#3a2a0c" stroke-width="2"/>' + Array.from({ length: 24 }, (_, i) => `<path d="M0 -44V-38" stroke="#5a3f12" stroke-width="1.4" transform="rotate(${i * 15})"/>`).join('') + '<path d="M0 -22L5 -5L22 0L5 5L0 22L-5 5L-22 0L-5 -5Z" fill="#f6e2a4" stroke="#3a2a0c" stroke-width="1"/>'
  };
})();
