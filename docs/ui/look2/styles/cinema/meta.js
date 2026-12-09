// 1 · Порох и закат — a living sea at sunset, gunsmoke banks, a thin HUD of smoked glass and gold lines.
(function () {
  const clouds = `<svg class="cn-clouds" viewBox="0 0 1200 220" preserveAspectRatio="none" aria-hidden="true"><defs>
    <linearGradient id="cnC1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b3f5e"/><stop offset=".7" stop-color="#9a5f62"/><stop offset="1" stop-color="#e39a68"/></linearGradient>
    <linearGradient id="cnC2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f3150"/><stop offset="1" stop-color="#7d5266"/></linearGradient></defs>
    <path d="M0 120C80 96 150 108 210 92C260 78 330 84 380 100C440 84 520 80 590 98C650 86 700 90 760 104C830 88 920 86 990 102C1060 90 1130 96 1200 86V150H0Z" fill="url(#cnC2)" opacity=".75"/>
    <path d="M0 168C70 150 120 160 190 146C250 134 300 144 350 156C420 140 500 136 560 152C640 138 720 142 780 158C860 146 940 140 1010 154C1080 146 1140 150 1200 140V220H0Z" fill="url(#cnC1)" opacity=".85"/>
    <path d="M90 150C160 140 240 142 300 152M520 146C600 136 690 140 740 150M900 150C960 142 1040 144 1100 150" stroke="#ffc58a" stroke-width="2" fill="none" opacity=".55" stroke-linecap="round"/>
    <path d="M140 106C200 96 260 98 320 108M640 98C700 90 760 92 820 102" stroke="#e7a27a" stroke-width="1.4" fill="none" opacity=".4" stroke-linecap="round"/></svg>`;
  const isles = `<svg class="cn-isles" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 60V44C40 40 70 30 110 33C150 24 175 34 210 40C240 42 260 46 300 48L320 60Z" fill="#3a3550" opacity=".8"/>
    <path d="M760 60C800 52 830 34 870 30C890 18 905 16 920 24C950 20 980 34 1010 42C1050 48 1100 50 1200 52V60Z" fill="#33304a" opacity=".85"/>
    <path d="M880 30V12M880 12C874 8 868 9 864 12M880 12C886 8 893 9 897 12M880 12C878 6 874 4 870 5M880 12C883 6 887 4 891 5" stroke="#2b2a42" stroke-width="2" fill="none"/></svg>`;
  const sea = `<svg class="cn-waves" viewBox="0 0 400 600" preserveAspectRatio="none" aria-hidden="true"><defs>
    <linearGradient id="cnW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd7a0" stop-opacity=".55"/><stop offset=".35" stop-color="#a6c3d6" stop-opacity=".22"/><stop offset="1" stop-color="#a6c3d6" stop-opacity=".08"/></linearGradient></defs>
    <g fill="none" stroke="url(#cnW)" stroke-linecap="round">
    ${Array.from({ length: 34 }, (_, i) => { const y = Math.pow(i / 33, 1.8) * 600; const w = 1 + i * .09; const n = 3 + Math.floor(i / 6); let d = ''; for (let k = 0; k < n; k++) { const x = (k * 400 / n + (i * 53) % 90) % 400; const L = 12 + i * 2.2; d += `M${x.toFixed(1)} ${y.toFixed(1)}q${(L / 2).toFixed(1)} ${(-1.2 - i * .08).toFixed(1)} ${L.toFixed(1)} 0`; } return `<path d="${d}" stroke-width="${w.toFixed(2)}"/>`; }).join('')}</g></svg>`;
  const smoke = `<svg class="cn-smoke" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><defs>
    <radialGradient id="cnS"><stop offset="0" stop-color="#e9ddd0" stop-opacity=".5"/><stop offset=".6" stop-color="#cdbdb0" stop-opacity=".18"/><stop offset="1" stop-color="#cdbdb0" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="70" cy="60" rx="120" ry="26" fill="url(#cnS)"/><ellipse cx="150" cy="48" rx="80" ry="18" fill="url(#cnS)"/><ellipse cx="330" cy="150" rx="140" ry="30" fill="url(#cnS)" opacity=".7"/><ellipse cx="40" cy="210" rx="110" ry="22" fill="url(#cnS)" opacity=".55"/></svg>`;
  window.LOOK = {
    id: 'cinema', num: 1, title: 'Порох и закат', world: 'развитие «Заката и порохового дыма» (proto/look)',
    mood: 'Низкое солнце над Карибами, медь на гребнях волн, над водой висит синеватый пороховой дым. Враг — силуэты у горизонта, ваши корабли — близко, в тёплом контровом свете. Интерфейс — как приборное стекло в кино: дымчатое стекло, тонкие золотые линии, крупные белые числа, уголки-скобки.',
    palette: [{ c: '#0b1820', n: 'Глубина' }, { c: '#f2a65a', n: 'Закат' }, { c: '#ffd9a0', n: 'Блик' }, { c: '#f4efe6', n: 'Дым' }, { c: '#ff6b4a', n: 'Пираты' }, { c: '#7cbcff', n: 'Компания' }],
    fonts: 'Oswald 500/700 — числа и заголовки; Alegreya курсив — подписи.',
    materials: 'Воздух, вода, свет: градиенты неба, слои облаков, острова-силуэты, волны в перспективе, дорожка солнца, дым. Интерфейс — дымчатое стекло с золотой кромкой и уголками.',
    icon: { manner: 'line', ink: '#fff6e8', weight: 1.35, fill: .24, hues: { wood: '#e0a060', cloth: '#ffe7c4', cloth2: '#ffcf96', iron: '#b9c4cf', skin: '#ffcf9e', hat: '#ffb066', side: '#ff6b4a', side2: '#7cbcff', fire: '#ff7a3a', fire2: '#ffd36a', ghost: '#9fe6d2', gold: '#ffc95e', gold2: '#fff0b8', red: '#ff6b4a', good: '#78e0a0', paper: '#f4e6cc', brass: '#ffc95e', ink: '#0b1820' } },
    ships: { light: 'dusk' },
    decorBack: `<div class="cn-sky"></div><div class="cn-sun"></div>${clouds}${isles}<div class="cn-sea"></div>${sea}<div class="cn-glit"></div>${smoke}<div class="cn-low"></div>`,
    decorFront: '<div class="cn-vig"></div>',
    after(root) { root.querySelectorAll('.ship-img, .menu-ship, .win-ship').forEach(i => { const r = i.cloneNode(); r.className = i.className.replace(/(ship-img|menu-ship|win-ship)/, '$1 refl'); r.alt = ''; i.after(r); }); }
  };
})();
// the animation skin of «Порох и закат»: the reference fire and splinters as they are; powder smoke blue-grey and lit
// from the west; every shot and hit throws a warm light on its neighbours; the Legend is a title card under sun rays.
(function () {
  const R = n => Math.round(n * 10) / 10;
  window.LOOK.anim = {
    glow: '<defs><radialGradient id="cnGl"><stop offset="0" stop-color="#ffd9a0" stop-opacity=".55"/><stop offset=".35" stop-color="#ffa860" stop-opacity=".22"/><stop offset="1" stop-color="#ff7a3a" stop-opacity="0"/></radialGradient></defs><circle r="50" fill="url(#cnGl)"/>',
    smoke: '<defs><radialGradient id="cnSm" cx=".36" cy=".34" r=".64"><stop offset="0" stop-color="#fff1dc"/><stop offset=".45" stop-color="#c9c4c8" stop-opacity=".88"/><stop offset=".8" stop-color="#7c8494" stop-opacity=".45"/><stop offset="1" stop-color="#4c5466" stop-opacity="0"/></radialGradient></defs><circle r="48" fill="url(#cnSm)"/>',
    smokeDark: '<defs><radialGradient id="cnSd" cx=".36" cy=".34" r=".64"><stop offset="0" stop-color="#a89890"/><stop offset=".5" stop-color="#4e4a52" stop-opacity=".85"/><stop offset="1" stop-color="#22222c" stop-opacity="0"/></radialGradient></defs><circle r="48" fill="url(#cnSd)"/>',
    ball: '<circle r="48" fill="#ff9a4a" opacity=".28"/><circle r="36" fill="#ffc884" opacity=".3"/><circle r="24" fill="#1a1410" stroke="#ffd9a0" stroke-width="3"/><circle cx="-7" cy="-8" r="6" fill="#a8988a"/>',
    rays: '<defs><linearGradient id="cnRy" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff2d0" stop-opacity=".7"/><stop offset=".5" stop-color="#ffc884" stop-opacity=".22"/><stop offset="1" stop-color="#ff9a5a" stop-opacity="0"/></linearGradient><radialGradient id="cnRc"><stop offset="0" stop-color="#fff6e0" stop-opacity=".8"/><stop offset="1" stop-color="#ffb06a" stop-opacity="0"/></radialGradient></defs>' + Array.from({ length: 14 }, (_, i) => `<path d="M0 -1.6L50 ${-3 - (i % 3) * 2}L50 ${3 + (i % 3) * 2}L0 1.6Z" fill="url(#cnRy)" transform="rotate(${R(i * 25.7 + (i % 2) * 7)})" opacity="${i % 3 ? .55 : .9}"/>`).join('') + Array.from({ length: 22 }, (_, i) => `<circle cx="${R(Math.cos(i * 2.4) * (12 + (i * 7) % 34))}" cy="${R(Math.sin(i * 2.4) * (12 + (i * 7) % 34))}" r="${i % 4 ? .5 : .9}" fill="#fff2d0" opacity=".7"/>`).join('') + '<circle r="16" fill="url(#cnRc)"/>',
    seal: '<defs><radialGradient id="cnSe" cx=".4" cy=".34"><stop offset="0" stop-color="#ffe9c0"/><stop offset=".5" stop-color="#f2b86a"/><stop offset="1" stop-color="#7a4418"/></radialGradient></defs><circle r="44" fill="#0b141b" stroke="url(#cnSe)" stroke-width="4"/><circle r="36" fill="none" stroke="#f2b86a" stroke-width="1" stroke-dasharray="2 3"/><path d="M-22 10L-16 -14L-6 0L0 -22L6 0L16 -14L22 10Z" fill="url(#cnSe)"/><path d="M-24 16H24" stroke="url(#cnSe)" stroke-width="4"/>',
    band: '<svg viewBox="0 0 400 100" preserveAspectRatio="none" width="100%" height="100%"><defs><linearGradient id="cnBd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3550" stop-opacity="0"/><stop offset=".3" stop-color="#5b4c68" stop-opacity=".85"/><stop offset=".55" stop-color="#18303c" stop-opacity=".95"/><stop offset="1" stop-color="#0f222c" stop-opacity="0"/></linearGradient></defs><rect width="400" height="100" fill="url(#cnBd)"/><path d="M0 56H400" stroke="#ffd9a0" stroke-opacity=".55" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>'
  };
})();
