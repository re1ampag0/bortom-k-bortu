window.LOOK = {
  num: '6 / 7',
  title: 'Лоция и приборы',
  idea: 'Стол — тёмная морская лоция с глубинами и румбами, а числа — латунные приборы на ней: Корпус читается как стрелка на шкале.',
  palette: [{ c: '#0e2a30', n: 'Глубина лоции' }, { c: '#cfa55a', n: 'Латунь прибора' }, { c: '#e8f1ea', n: 'Мел штурмана' }],
  sides: [{ c: '#e8553f', n: 'Пираты' }, { c: '#6fc0e8', n: 'Компания' }],
  fonts: [{ css: "font-family:'Old Standard TT';font-weight:700", sample: 'Ход окончен 9/11', n: 'Old Standard TT 700' }, { css: "font-family:'Alegreya Sans';font-weight:500;letter-spacing:.04em", sample: 'КУРС · ГЛУБИНА · 37 САЖЕНЕЙ', n: 'Alegreya Sans 500' }],
  materials: 'Тёмная лоция (изобаты, сетка, румбы) и латунь с гравированными делениями. Свет ровный, как у штурманского стола под лампой; блеск только на латуни. Мелкие подписи — разрядкой, как на картах.',
  like: 'Штурманский стол флота Компании: всё точно, по шкалам, но корабли — живые и цветные. Порох — деления манометра, Корпус — дуга прибора.',
  refs: [{ name: 'Highfleet', take: 'приборы и тактическая карта как интерфейс, разрядка и шкалы' }, { name: 'Sunless Sea', take: 'тёмная карта моря, подписи прямо по воде' }],
  notlike: ['синий чертёж (блюпринт)', 'панель самолёта', 'ворох циферблатов'],
  heavy: 'Шкала Корпуса — conic-gradient (статичный). Узор лоции — один SVG-тайл 2 КБ.',
  shipLight: { all: 'day' }, cards: 'art', icons: 'line',
  decorBack: '<div class="ch-map"></div><div class="ch-rose"></div><div class="ch-lamp"></div>',
  tileBack: '<div class="ch-map"></div><div class="ch-lamp"></div>',
  after(root) {
    root.querySelectorAll('.ship').forEach(s => { const k = s.dataset.ship, S = LOOKKIT.SHIPS[k]; const h = s.querySelector('.hull'); if (h) h.style.setProperty('--f', (S.hull / S.max).toFixed(3)); });
  }
};
