// 6 · Масло и позолота — an old-master sea battle: brush strokes, canvas, varnish, craquelure; gilt frames for the UI.
(function () {
  let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const stroke = (x, y, L, w, c, o, a = 0) => `<path d="M${x.toFixed(1)} ${y.toFixed(1)}q${(L / 2).toFixed(1)} ${((rnd() - .5) * w * 1.5 + a).toFixed(1)} ${L.toFixed(1)} ${(a * 2).toFixed(1)}" stroke="${c}" stroke-width="${w.toFixed(1)}" stroke-opacity="${o}"/>`;
  const HZ = 300;
  let sky = '', sea = '';
  for (let i = 0; i < 260; i++) { const y = Math.pow(rnd(), .8) * HZ, near = y / HZ; const c = near > .75 ? pick(['#f4c27a', '#e8a85c', '#d88e52', '#fbe0a8']) : near > .45 ? pick(['#a6785a', '#c48e62', '#8a6a5a', '#d6a070']) : pick(['#3e3430', '#544238', '#6a5244', '#2e2826']); sky += stroke(rnd() * 440 - 20, y, 30 + rnd() * 70, 6 + rnd() * 12, c, (.35 + rnd() * .4).toFixed(2), (rnd() - .5) * 3); }
  for (let i = 0; i < 340; i++) { const t = rnd(), y = HZ + Math.pow(t, 1.4) * 560, near = (y - HZ) / 560; const c = near < .15 && rnd() < .6 ? pick(['#d8a868', '#b88a5a', '#9a8a70']) : rnd() < .12 ? pick(['#c8b89a', '#e0d0b0']) : pick(['#2e3a34', '#3a4a40', '#24302c', '#46584c', '#1c2622', '#55644e']); sea += stroke(rnd() * 440 - 20, y, 20 + rnd() * 60 * (.5 + near), 3 + near * 9, c, (.4 + rnd() * .45).toFixed(2), -1 - rnd() * 2); }
  const crack = Array.from({ length: 60 }, () => { let x = rnd() * 400, y = rnd() * 860, d = `M${x.toFixed(0)} ${y.toFixed(0)}`; for (let k = 0; k < 4; k++) { x += (rnd() - .5) * 60; y += (rnd() - .5) * 60; d += `L${x.toFixed(0)} ${y.toFixed(0)}`; } return d; }).join('');
  const paint = `<svg class="oi-paint" viewBox="0 0 400 860" preserveAspectRatio="none" aria-hidden="true"><defs>
    <linearGradient id="oiSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2220"/><stop offset=".55" stop-color="#6a5040"/><stop offset=".85" stop-color="#d49a5c"/><stop offset="1" stop-color="#f2c88a"/></linearGradient>
    <linearGradient id="oiSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a6a58"/><stop offset=".15" stop-color="#34423a"/><stop offset="1" stop-color="#141c1a"/></linearGradient>
    <filter id="oiBrush" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9 .06" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="6"/></filter></defs>
    <rect width="400" height="${HZ}" fill="url(#oiSky)"/><rect y="${HZ}" width="400" height="${860 - HZ}" fill="url(#oiSea)"/>
    <g fill="none" stroke-linecap="round" filter="url(#oiBrush)">${sky}${sea}</g>
    <ellipse cx="290" cy="${HZ - 30}" rx="70" ry="38" fill="#fff0c8" opacity=".35" filter="url(#oiBrush)"/>
    <path d="${crack}" fill="none" stroke="#1a120c" stroke-width=".5" stroke-opacity=".35" vector-effect="non-scaling-stroke"/></svg>`;
  window.LOOK = {
    id: 'oil', num: 6, title: 'Масло и позолота', world: 'новый мир',
    mood: 'Батальная марина старых мастеров: тяжёлое небо с прорывом золотого света у горизонта, тёмно-зелёное море густыми мазками, корабли в дыму, всё под тёплым лаком с паутинкой кракелюра. Интерфейс — как зал музея: золочёные рамы, тёмный бархат, латунные таблички с названиями кораблей, числа — гравированным антиквенным шрифтом.',
    palette: [{ c: '#1c1612', n: 'Лак и тень' }, { c: '#34423a', n: 'Море' }, { c: '#f2c88a', n: 'Свет' }, { c: '#c9a24a', n: 'Позолота' }, { c: '#8e2a20', n: 'Пираты — краплак' }, { c: '#2e5a7a', n: 'Компания — берлинская лазурь' }],
    fonts: 'Cormorant Garamond 600/700 — числа, названия, заголовки; Alegreya Sans — мелкие подписи.',
    materials: 'Холст (переплетение нитей), мазки, лак (тёплая плёнка, затемнение к краям), кракелюр; золочёная резная рама, бархат, латунь.',
    icon: { manner: 'gilt', ink: '#2b1808', hues: { wood: '#c9a24a', cloth: '#e8d6a8', cloth2: '#c9a24a', iron: '#8a8a7a', skin: '#d8b48a', hat: '#4a3020', side: '#a8342a', side2: '#3a6a8a', fire: '#d8622a', fire2: '#f6c45a', ghost: '#8ac8b0', gold: '#d8b25a', gold2: '#f5e2a8', red: '#9a2a20', good: '#5a8a4a', paper: '#e8d6a8', brass: '#d8b25a', ink: '#2b1808' } },
    ships: { own: true, light: 'oil' },
    decorBack: paint + '<div class="oi-canvas"></div><div class="oi-varnish"></div>',
    decorFront: '<div class="oi-frame"></div>'
  };
})();
