// 3 · Тропический полдень — turquoise shallows at noon, caustics on the sand, palm shadows; chunky sticker UI.
(function () {
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const caus = Array.from({ length: 46 }, () => { const x = rnd() * 400, y = rnd() * 400, r = 14 + rnd() * 26; let d = ''; for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI * 2, k = r * (.7 + rnd() * .5); d += (i ? 'Q' + (x + Math.cos(t - .5) * k * 1.2).toFixed(1) + ' ' + (y + Math.sin(t - .5) * k * 1.2).toFixed(1) + ' ' : 'M') + (x + Math.cos(t) * k).toFixed(1) + ' ' + (y + Math.sin(t) * k).toFixed(1); } return `<path d="${d}"/>`; }).join('');
  // stylised water instead of caustic blobs: rows of white curls and small chevrons, like a cartoon sea
  const causSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">
    <path d="M14 30q10-10 20 0q6 6 12 0" stroke-width="3" stroke-opacity=".55"/><path d="M134 22q10-10 20 0q6 6 12 0" stroke-width="3" stroke-opacity=".45"/>
    <path d="M70 70q10-10 20 0q6 6 12 0" stroke-width="3" stroke-opacity=".5"/><path d="M186 82q10-10 20 0q6 6 12 0" stroke-width="3" stroke-opacity=".4"/>
    <path d="M24 118q10-10 20 0q6 6 12 0" stroke-width="3" stroke-opacity=".45"/><path d="M124 132q10-10 20 0q6 6 12 0" stroke-width="3" stroke-opacity=".5"/>
    <path d="M100 40l6-5 6 5M40 90l5-4 5 4M200 130l5-4 5 4M220 40l5-4 5 4M160 100l6-5 6 5" stroke-width="2.2" stroke-opacity=".35"/></g></svg>`;
  const leaf = (x, y, a, L) => { let o = `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0Q${L * .5} -${L * .12} ${L} 0" stroke="#0a4a52" stroke-width="5" fill="none"/>`; for (let i = 1; i < 14; i++) { const t = i / 14, px = L * t, py = -L * .12 * 4 * t * (1 - t) * .5; o += `<path d="M${px.toFixed(1)} ${py.toFixed(1)}q${(L * .08).toFixed(1)} -${(L * .2 * (1 - t * .5)).toFixed(1)} ${(L * .16).toFixed(1)} -${(L * .3 * (1 - t * .6)).toFixed(1)}M${px.toFixed(1)} ${py.toFixed(1)}q${(L * .1).toFixed(1)} ${(L * .16 * (1 - t * .5)).toFixed(1)} ${(L * .18).toFixed(1)} ${(L * .26 * (1 - t * .6)).toFixed(1)}" stroke="#0a4a52" stroke-width="${(9 * (1 - t * .6)).toFixed(1)}" stroke-linecap="round" fill="none"/>`; } return o + '</g>'; };
  const palms = `<svg class="tr-palm" viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g opacity=".22">${leaf(-20, 300, 20, 240)}${leaf(-30, 330, 50, 200)}${leaf(420, 620, 160, 230)}${leaf(430, 600, 200, 190)}${leaf(420, 650, 130, 160)}</g></svg>`;
  window.LOOK = {
    id: 'tropic', num: 3, title: 'Тропический полдень', world: 'новый мир',
    mood: 'Полдень на отмели у острова: бирюзовая вода, на песчаном дне дрожат солнечные блики, по краю — тени пальм. Глубокая синева там, где враг; мелкая лазурь у ваших бортов. Интерфейс — сочные «наклейки» с тёмно-синим контуром и белой кромкой, крупные круглые числа: как хорошая мобильная игра, светлая и весёлая, но не детская.',
    palette: [{ c: '#0f6f8a', n: 'Глубина' }, { c: '#3fd0c9', n: 'Отмель' }, { c: '#f6e2b0', n: 'Песок' }, { c: '#123a52', n: 'Контур' }, { c: '#ff5a4e', n: 'Пираты — коралл' }, { c: '#2f7de1', n: 'Компания — синий' }],
    fonts: 'Rubik 500/700/800 — всё: круглый, жирный, с кириллицей.',
    materials: 'Вода (градиент глубины, блики-каустика, пена), песок, тени пальм. Плашки — белый «пластик» с тёмным контуром и нижней кромкой; главная кнопка — коралловая.',
    icon: { manner: 'sticker', ink: '#123a52', hues: { wood: '#c98a4a', cloth: '#fff4dc', cloth2: '#ff8a5a', iron: '#6d8496', skin: '#ffc89a', hat: '#2a3a4a', side: '#ff5a4e', side2: '#2f7de1', fire: '#ff6a2a', fire2: '#ffd23a', ghost: '#7ff0d8', gold: '#ffc22e', gold2: '#fff0a0', red: '#ff4a5a', good: '#3fcf6a', paper: '#fff4dc', brass: '#ffc22e', ink: '#123a52' } },
    ships: { own: true, light: 'toon' },
    decorBack: `<div class="tr-sea"></div><div class="tr-caus" style="background-image:url('data:image/svg+xml;utf8,${encodeURIComponent(causSvg)}')"></div><div class="tr-sand"></div>${palms}<div class="tr-sun"></div>`,
    decorFront: ''
  };
})();

// the animation skin of «Тропический полдень»: round cartoon puffs with a navy outline, a fat star flash, chunky
// splinters; fire and the sinking stay serious (the reference flame), only outlined; a sticker seal and banner.
(function () {
  const N = '#123a52';
  const puff = (a, b) => `<circle r="40" fill="${a}" stroke="${N}" stroke-width="5"/><circle cx="-10" cy="-12" r="16" fill="${b}"/>`;
  window.LOOK.anim = {
    flash: `<path d="M-20 0L0 -30L8 -10L40 -18L18 0L40 18L8 10L0 30Z" fill="#ffd23f" stroke="${N}" stroke-width="5" stroke-linejoin="round"/><circle cx="2" r="9" fill="#fffdf6"/>`,
    ring: `<circle r="42" fill="none" stroke="#fffdf6" stroke-width="7"/>`,
    ball: `<circle r="30" fill="#2a3440" stroke="${N}" stroke-width="5"/><circle cx="-9" cy="-10" r="8" fill="#fffdf6"/>`,
    trail: `<circle r="24" fill="#fffdf6" stroke="${N}" stroke-width="6"/>`,
    blast: `<path d="M0 -46L12 -16L44 -20L20 4L36 34L4 20L-20 42L-18 10L-46 -4L-14 -14Z" fill="#ff8a3d" stroke="${N}" stroke-width="5" stroke-linejoin="round"/><circle r="14" fill="#ffd23f"/>`,
    splinter: ['<rect x="-36" y="-12" width="72" height="24" rx="10" fill="#d4934e" stroke="#123a52" stroke-width="6"/>', '<path d="M-32 -10L30 -16L36 8L-30 14Z" fill="#b8743a" stroke="#123a52" stroke-width="6" stroke-linejoin="round"/>', '<rect x="-22" y="-22" width="44" height="44" rx="8" fill="#fffdf6" stroke="#123a52" stroke-width="6"/>'],
    smoke: puff('#fffdf6', '#ffffff'),
    smokeDark: puff('#8a98a6', '#b4c0ca'),
    splash: `<path d="M-46 12Q-30 -24 -14 8Q0 -40 14 8Q30 -24 46 12Z" fill="#e6fbff" stroke="${N}" stroke-width="5" stroke-linejoin="round"/>`,
    bubble: `<circle r="26" fill="#e6fbff" stroke="${N}" stroke-width="7"/>`,
    seal: `<circle r="46" fill="#ffd23f" stroke="${N}" stroke-width="6"/><circle r="34" fill="#ff5a4e" stroke="${N}" stroke-width="4"/><path d="M0 -20L6 -6L20 -6L9 3L13 18L0 9L-13 18L-9 3L-20 -6L-6 -6Z" fill="#fffdf6" stroke="${N}" stroke-width="3" stroke-linejoin="round"/>`,
    band: `<svg viewBox="0 0 400 100" preserveAspectRatio="none" width="100%" height="100%"><path d="M0 22Q50 10 100 22T200 22T300 22T400 22V80Q350 92 300 80T200 80T100 80T0 80Z" fill="#0d5f86" fill-opacity=".85" stroke="#fffdf6" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`
  };
})();
