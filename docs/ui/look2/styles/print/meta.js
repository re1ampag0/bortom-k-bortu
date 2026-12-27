// 7 · Печатный набор — the table is the Caribbean map of the box: parchment, brass, wax, engraved ships and icons.
(function () {
  const P = window.LOOKKIT ? window.LOOKKIT.PROTO : '../proto/assets/';
  window.LOOK = {
    id: 'print', num: 7, title: 'Печатный набор', world: 'развитие «Печатного набора» (единственный «бумажный» стиль)',
    mood: 'Стол — это карта Карибов из нашей коробки. Поверх неё лежат пергаментные листы с рваным краем, латунные жетоны и сургучные печати; корабли — гравюры, как на планшетах печатного набора. Всё «можно потрогать»: бумага, чернила, латунь, воск. Онлайн-стол выглядит как наша настолка, разложенная на столе.',
    palette: [{ c: '#efe2c2', n: 'Пергамент' }, { c: '#2a1c12', n: 'Чернила' }, { c: '#b8862e', n: 'Латунь' }, { c: '#8e2a1e', n: 'Сургуч' }, { c: '#a8321e', n: 'Пираты' }, { c: '#2c4f7a', n: 'Компания' }],
    fonts: 'Old Standard TT 400/700 — числа и названия; Alegreya SC — заголовки; Alegreya — текст.',
    materials: 'Карта Карибов из коробки, пергамент (пятна, рваный край, тень), гравюрная штриховка, латунь, сургуч, лента.',
    icon: { manner: 'engraving', ink: '#2a1c12', hues: { wood: '#d8b88a', cloth: '#f4ead2', cloth2: '#d8c49a', iron: '#b8b0a0', skin: '#e8c8a0', hat: '#5a4030', side: '#a8321e', side2: '#2c4f7a', fire: '#e0703a', fire2: '#f4d080', ghost: '#bfe0d0', gold: '#d8a840', gold2: '#f4e0a0', red: '#a8321e', good: '#5a8a4a', paper: '#f4ead2', brass: '#d8a840', ink: '#2a1c12' } },
    ships: { light: 'ink' },
    decorBack: `<div class="pr-map" style="background-image:url(${P}art/map.webp)"></div><div class="pr-tint"></div>`,
    decorFront: ''
  };
})();
