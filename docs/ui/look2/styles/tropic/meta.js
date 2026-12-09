// 3 · Тропический полдень — turquoise shallows at noon, caustics on the sand, palm shadows; chunky sticker UI.
(function () {
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const caus = Array.from({ length: 46 }, () => { const x = rnd() * 400, y = rnd() * 400, r = 14 + rnd() * 26; let d = ''; for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI * 2, k = r * (.7 + rnd() * .5); d += (i ? 'Q' + (x + Math.cos(t - .5) * k * 1.2).toFixed(1) + ' ' + (y + Math.sin(t - .5) * k * 1.2).toFixed(1) + ' ' : 'M') + (x + Math.cos(t) * k).toFixed(1) + ' ' + (y + Math.sin(t) * k).toFixed(1); } return `<path d="${d}"/>`; }).join('');
  const causSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><g fill="none" stroke="#ffffff" stroke-width="2.2" stroke-opacity=".32" stroke-linejoin="round">${caus}</g></svg>`;
  const leaf = (x, y, a, L) => { let o = `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0Q${L * .5} -${L * .12} ${L} 0" stroke="#0a4a52" stroke-width="5" fill="none"/>`; for (let i = 1; i < 14; i++) { const t = i / 14, px = L * t, py = -L * .12 * 4 * t * (1 - t) * .5; o += `<path d="M${px.toFixed(1)} ${py.toFixed(1)}q${(L * .08).toFixed(1)} -${(L * .2 * (1 - t * .5)).toFixed(1)} ${(L * .16).toFixed(1)} -${(L * .3 * (1 - t * .6)).toFixed(1)}M${px.toFixed(1)} ${py.toFixed(1)}q${(L * .1).toFixed(1)} ${(L * .16 * (1 - t * .5)).toFixed(1)} ${(L * .18).toFixed(1)} ${(L * .26 * (1 - t * .6)).toFixed(1)}" stroke="#0a4a52" stroke-width="${(9 * (1 - t * .6)).toFixed(1)}" stroke-linecap="round" fill="none"/>`; } return o + '</g>'; };
  const palms = `<svg class="tr-palm" viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g opacity=".22">${leaf(-20, 300, 20, 240)}${leaf(-30, 330, 50, 200)}${leaf(420, 620, 160, 230)}${leaf(430, 600, 200, 190)}${leaf(420, 650, 130, 160)}</g></svg>`;
  window.LOOK = {
    id: 'tropic', num: 3, title: 'Тропический полдень', world: 'новый мир',
    mood: 'Полдень на отмели у острова: бирюзовая вода, на песчаном дне дрожат солнечные блики, по краю — тени пальм. Глубокая синева там, где враг; мелкая лазурь у ваших бортов. Интерфейс — сочные «наклейки» с тёмно-синим контуром и белой кромкой, крупные круглые числа: как хорошая мобильная игра, светлая и весёлая, но не детская.',
    palette: [{ c: '#0f6f8a', n: 'Глубина' }, { c: '#3fd0c9', n: 'Отмель' }, { c: '#f6e2b0', n: 'Песок' }, { c: '#123a52', n: 'Контур' }, { c: '#ff5a4e', n: 'Пираты — коралл' }, { c: '#2f7de1', n: 'Компания — синий' }],
    fonts: 'Rubik 500/700/800 — всё: круглый, жирный, с кириллицей.',
    materials: 'Вода (градиент глубины, блики-каустика, пена), песок, тени пальм. Плашки — белый «пластик» с тёмным контуром и нижней кромкой; главная кнопка — коралловая.',
    icon: { manner: 'sticker', ink: '#123a52', hues: { wood: '#c98a4a', cloth: '#fff4dc', cloth2: '#ff8a5a', iron: '#6d8496', skin: '#ffc89a', hat: '#2a3a4a', side: '#ff5a4e', side2: '#2f7de1', fire: '#ff6a2a', fire2: '#ffd23a', ghost: '#7ff0d8', gold: '#ffc22e', gold2: '#fff0a0', red: '#ff4a5a', good: '#3fcf6a', paper: '#fff4dc', brass: '#ffc22e', ink: '#123a52' } },
    ships: { own: true, light: 'sun' },
    decorBack: `<div class="tr-sea"></div><div class="tr-caus" style="background-image:url('data:image/svg+xml;utf8,${encodeURIComponent(causSvg)}')"></div><div class="tr-sand"></div>${palms}<div class="tr-sun"></div>`,
    decorFront: ''
  };
})();
