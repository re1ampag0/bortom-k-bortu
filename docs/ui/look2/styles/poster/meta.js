// 5 · Плакат — a 1930s travel poster: flat inks, a sunburst, scalloped waves, halftone, offset misregistration.
(function () {
  const rays = Array.from({ length: 18 }, (_, i) => { const a0 = (i * 20 - 90 - 5) * Math.PI / 180, a1 = (i * 20 - 90 + 5) * Math.PI / 180, R = 1400; return `<path d="M0 0L${(Math.cos(a0) * R).toFixed(0)} ${(Math.sin(a0) * R).toFixed(0)}L${(Math.cos(a1) * R).toFixed(0)} ${(Math.sin(a1) * R).toFixed(0)}Z"/>`; }).join('');
  const waveRow = (y, h, c, ph, n) => { const w = 400 / n; let d = `M-20 ${y + h}`; for (let i = -1; i <= n; i++) { const x = i * w + ph; d += `L${x.toFixed(1)} ${y + h}Q${(x + w / 2).toFixed(1)} ${(y - h * .6).toFixed(1)} ${(x + w).toFixed(1)} ${y + h}`; } return `<path d="${d}V1000H-20Z" fill="${c}"/>`; };
  const rows = [[0, 10, '#3f8a8c', 0, 9], [28, 12, '#2f6f73', 15, 8], [64, 14, '#255a66', 6, 7], [108, 16, '#2a6a70', 20, 6], [160, 18, '#3a8486', 8, 6], [222, 20, '#2f7477', 26, 5], [300, 22, '#225a62', 10, 5]].map(r => waveRow(...r)).join('');
  const crests = Array.from({ length: 7 }, (_, j) => { const y = [0, 28, 64, 108, 160, 222, 300][j], n = [9, 8, 7, 6, 6, 5, 5][j], ph = [0, 15, 6, 20, 8, 26, 10][j], h = [10, 12, 14, 16, 18, 20, 22][j]; const w = 400 / n; let d = ''; for (let i = -1; i <= n; i++) { const x = i * w + ph; d += `M${(x + w * .3).toFixed(1)} ${(y + h * .1).toFixed(1)}Q${(x + w / 2).toFixed(1)} ${(y - h * .45).toFixed(1)} ${(x + w * .72).toFixed(1)} ${(y + h * .25).toFixed(1)}`; } return `<path d="${d}"/>`; }).join('');
  const sky = `<svg class="ps-sky" viewBox="-200 -300 400 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect x="-200" y="-300" width="400" height="300" fill="#f3e2b8"/><g fill="#eec98a">${rays}</g>
    <circle r="56" fill="#e0603a"/><circle r="56" fill="none" stroke="#f3e2b8" stroke-width="5"/><g fill="#f3e2b8"><rect x="-60" y="-34" width="120" height="5"/><rect x="-60" y="-22" width="120" height="4"/><rect x="-60" y="-12" width="120" height="3"/></g>
    <path d="M-200 0L-200 -26C-160 -30 -140 -46 -110 -48C-90 -62 -72 -60 -60 -44C-40 -40 -30 -20 -10 0Z" fill="#1b2a41"/><path d="M-150 -46V-90M-150 -90C-160 -96 -174 -94 -182 -88M-150 -90C-144 -100 -130 -102 -120 -96M-150 -90C-156 -102 -150 -110 -142 -112M-150 -90C-142 -94 -134 -90 -130 -84" stroke="#1b2a41" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M120 0C130 -14 150 -20 170 -18C185 -26 200 -22 200 -22V0Z" fill="#2f6f73"/></svg>`;
  const sea = `<svg class="ps-sea" viewBox="0 0 400 600" preserveAspectRatio="none" aria-hidden="true">${rows}<g fill="none" stroke="#f3e2b8" stroke-opacity=".55" stroke-width="2.2" stroke-linecap="round" vector-effect="non-scaling-stroke">${crests}</g></svg>`;
  window.LOOK = {
    id: 'poster', num: 5, title: 'Плакат', world: 'новый мир',
    mood: 'Туристический плакат 1930-х «Карибы»: огромное солнце с полосами, веер лучей, плоское море из гребешков волн, тёмные силуэты острова и пальмы. Четыре-пять красок, сдвиг печати, полутоновые точки в тенях, крупный узкий шрифт. Каждый экран — как отпечатанный плакат; бой — как обложка приключенческого журнала.',
    palette: [{ c: '#f3e2b8', n: 'Бумага' }, { c: '#1b2a41', n: 'Чернила' }, { c: '#2f6f73', n: 'Бирюза' }, { c: '#eec98a', n: 'Охра' }, { c: '#d9472b', n: 'Пираты — киноварь' }, { c: '#3a6ea5', n: 'Компания — синяя' }],
    fonts: 'Oswald 500/700 — всё узким плакатным шрифтом; Yeseva One — заголовки.',
    materials: 'Бумага (тёплая, с крапом), плоская краска, полутон точками, сдвиг второй краски на 2–3 px; никакого объёма.',
    icon: { manner: 'poster', ink: '#1b2a41', paper: '#f3e2b8', hues: { wood: '#c8783a', cloth: '#f3e2b8', cloth2: '#2f6f73', iron: '#3f5466', skin: '#eec98a', hat: '#1b2a41', side: '#d9472b', side2: '#3a6ea5', fire: '#d9472b', fire2: '#eec98a', ghost: '#8ad0c0', gold: '#e0a040', gold2: '#f3e2b8', red: '#d9472b', good: '#2f6f73', paper: '#f3e2b8', brass: '#e0a040', ink: '#1b2a41' } },
    ships: { own: true, light: 'poster' },
    decorBack: `${sky}${sea}<div class="ps-tone"></div><div class="ps-paper"></div>`,
    decorFront: '<div class="ps-grain"></div>'
  };
})();

// the animation skin of «Плакат»: printed shapes in four inks — a star-shaped muzzle flash, a dotted trajectory,
// two-tone flat smoke puffs, triangle splinters, a three-frame flat flame, a turning sunburst and a red seal with a star.
(function () {
  const R = n => Math.round(n * 10) / 10, P = { ink: '#1b2a41', paper: '#f3e2b8', red: '#d9472b', ochre: '#e0a040', teal: '#2f6f73' };
  const star = (n, r1, r2, rot = 0) => { let d = ''; for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI / n) + rot, r = i % 2 ? r2 : r1; d += (i ? 'L' : 'M') + R(Math.cos(a) * r) + ' ' + R(Math.sin(a) * r); } return d + 'Z'; };
  const puff = (a, b) => `<circle r="40" fill="${a}" stroke="${P.ink}" stroke-width="4"/><circle cx="-8" cy="-10" r="22" fill="${b}"/>`;
  window.LOOK.anim = {
    flash: `<path d="${star(8, 46, 18)}" fill="${P.ochre}" stroke="${P.ink}" stroke-width="4" stroke-linejoin="round"/><path d="${star(8, 26, 11, .2)}" fill="${P.paper}"/>`,
    ring: `<circle r="44" fill="none" stroke="${P.ink}" stroke-width="4" stroke-dasharray="8 8"/>`,
    ball: `<circle r="30" fill="${P.ink}"/><circle cx="-9" cy="-9" r="8" fill="${P.paper}"/>`,
    shadow: `<ellipse rx="40" ry="14" fill="${P.ink}" opacity=".45"/>`,
    trail: `<circle r="22" fill="${P.paper}" stroke="${P.ink}" stroke-width="6"/>`,
    blast: `<path d="${star(10, 48, 22)}" fill="${P.red}" stroke="${P.ink}" stroke-width="4" stroke-linejoin="round"/><path d="${star(10, 30, 14, .3)}" fill="${P.ochre}"/><circle r="10" fill="${P.paper}"/>`,
    splinter: [`<path d="M-30 20L0 -34L30 20Z" fill="${P.ochre}" stroke="${P.ink}" stroke-width="4" stroke-linejoin="round"/>`, `<path d="M-34 -10L30 -22L12 28Z" fill="${P.red}" stroke="${P.ink}" stroke-width="4" stroke-linejoin="round"/>`, `<path d="M-24 -24L28 -6L-14 26Z" fill="${P.paper}" stroke="${P.ink}" stroke-width="4" stroke-linejoin="round"/>`],
    smoke: puff(P.paper, '#ffffff'),
    smokeDark: puff('#5b6472', '#8a93a0'),
    flame: [0, 1, 2].map(k => { const s = [[1, 1, 0], [.92, 1.1, -6], [1.06, .94, 6]][k]; return `<g transform="scale(${s[0]} ${s[1]}) skewX(${s[2]})"><path d="M0 46C-28 46 -36 24 -28 6C-22 -8 -12 -14 -10 -32C2 -20 4 -8 2 0C10 -12 12 -30 6 -48C26 -30 38 -6 34 16C32 36 22 46 0 46Z" fill="${P.red}" stroke="${P.ink}" stroke-width="4" stroke-linejoin="round"/><path d="M0 42C-14 42 -18 32 -14 20C-10 10 -4 8 -2 -2C8 10 14 22 12 30C12 40 8 42 0 42Z" fill="${P.ochre}"/><path d="M0 40C-6 40 -8 34 -6 28C-4 24 -1 22 0 18C4 24 6 30 6 34C6 38 4 40 0 40Z" fill="${P.paper}"/></g>`; }),
    ember: `<rect x="-14" y="-14" width="28" height="28" fill="${P.ochre}" stroke="${P.ink}" stroke-width="5" transform="rotate(45)"/>`,
    splash: `<path d="M-46 10Q-36 -6 -26 10Q-16 -16 -6 10Q4 -26 14 10Q24 -12 34 10Q40 0 46 10Z" fill="${P.paper}" stroke="${P.ink}" stroke-width="4" stroke-linejoin="round"/>`,
    bubble: `<circle r="28" fill="${P.paper}" stroke="${P.ink}" stroke-width="7"/>`,
    debris: [`<rect x="-40" y="-9" width="80" height="18" fill="${P.ochre}" stroke="${P.ink}" stroke-width="4"/>`, `<circle r="30" fill="#a8703a" stroke="${P.ink}" stroke-width="4"/><path d="M-30 -8H30M-30 8H30" stroke="${P.ink}" stroke-width="4"/>`, `<path d="M-30 -24L30 -12L20 26L-26 16Z" fill="${P.paper}" stroke="${P.ink}" stroke-width="4"/>`],
    boat: `<path d="M-44 -4Q-40 14 -16 16L20 16Q40 12 46 -8Q16 -2 -44 -4Z" fill="${P.ochre}" stroke="${P.ink}" stroke-width="4" stroke-linejoin="round"/><circle cx="-14" cy="-12" r="7" fill="${P.paper}" stroke="${P.ink}" stroke-width="3"/><circle cx="8" cy="-12" r="7" fill="${P.paper}" stroke="${P.ink}" stroke-width="3"/>`,
    rays: Array.from({ length: 18 }, (_, i) => { const a0 = (i * 20 - 5) * Math.PI / 180, a1 = (i * 20 + 5) * Math.PI / 180; return `<path d="M0 0L${R(Math.cos(a0) * 50)} ${R(Math.sin(a0) * 50)}L${R(Math.cos(a1) * 50)} ${R(Math.sin(a1) * 50)}Z" fill="${i % 2 ? P.ochre : P.paper}" opacity=".85"/>`; }).join(''),
    seal: `<circle r="46" fill="${P.red}" stroke="${P.ink}" stroke-width="4"/><circle r="38" fill="none" stroke="${P.paper}" stroke-width="3"/><path d="${star(5, 26, 11, -Math.PI / 2)}" fill="${P.paper}"/>`,
    course: (a, c, m) => `<path d="M${a.x} ${a.y}Q${m.x} ${m.y} ${c.x} ${c.y}" fill="none" stroke="${P.ink}" stroke-width="4" stroke-dasharray=".1 10" stroke-linecap="round"/>`,
    band: `<svg viewBox="0 0 400 100" preserveAspectRatio="none" width="100%" height="100%"><path d="M0 20${Array.from({ length: 10 }, (_, i) => `Q${i * 40 + 20} 8 ${i * 40 + 40} 20`).join('')}V82${Array.from({ length: 10 }, (_, i) => `Q${400 - i * 40 - 20} 94 ${400 - i * 40 - 40} 82`).join('')}Z" fill="${P.teal}" stroke="${P.ink}" stroke-width="3" vector-effect="non-scaling-stroke"/><path d="M0 66Q25 56 50 66T100 66T150 66T200 66T250 66T300 66T350 66T400 66" fill="none" stroke="${P.paper}" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>`
  };
})();
