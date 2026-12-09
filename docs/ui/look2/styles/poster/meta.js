// 5 · Плакат — a 1930s travel poster: flat inks, a sunburst, scalloped waves, halftone, offset misregistration.
(function () {
  const rays = Array.from({ length: 18 }, (_, i) => { const a0 = (i * 20 - 90 - 5) * Math.PI / 180, a1 = (i * 20 - 90 + 5) * Math.PI / 180, R = 1400; return `<path d="M0 0L${(Math.cos(a0) * R).toFixed(0)} ${(Math.sin(a0) * R).toFixed(0)}L${(Math.cos(a1) * R).toFixed(0)} ${(Math.sin(a1) * R).toFixed(0)}Z"/>`; }).join('');
  const waveRow = (y, h, c, ph, n) => { const w = 400 / n; let d = `M-20 ${y + h}`; for (let i = -1; i <= n; i++) { const x = i * w + ph; d += `L${x.toFixed(1)} ${y + h}Q${(x + w / 2).toFixed(1)} ${(y - h * .6).toFixed(1)} ${(x + w).toFixed(1)} ${y + h}`; } return `<path d="${d}V1000H-20Z" fill="${c}"/>`; };
  const rows = [[0, 10, '#3f8a8c', 0, 9], [28, 12, '#2f6f73', 15, 8], [64, 14, '#255a66', 6, 7], [108, 16, '#1f4a5e', 20, 6], [160, 18, '#1b3d52', 8, 6], [222, 20, '#1b2a41', 26, 5], [300, 22, '#162236', 10, 5]].map(r => waveRow(...r)).join('');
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
