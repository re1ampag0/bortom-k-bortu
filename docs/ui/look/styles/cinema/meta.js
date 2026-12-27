window.LOOK = {
  num: '3 / 7',
  title: 'Закат и пороховой дым',
  idea: 'Стол — живое море на закате: враг на горизонте, ваши корабли рядом, над водой дым залпов; интерфейс тонкий, как в кино.',
  palette: [{ c: '#0d1a24', n: 'Глубина' }, { c: '#f2a65a', n: 'Закат' }, { c: '#f4efe6', n: 'Дым' }],
  sides: [{ c: '#ff6b4a', n: 'Пираты' }, { c: '#6fb3ff', n: 'Компания' }],
  fonts: [{ css: "font-family:'Alegreya Sans';font-weight:700;letter-spacing:.02em", sample: 'Ход окончен 9/11', n: 'Alegreya Sans 700' }, { css: "font-family:'Alegreya';font-weight:500;font-style:italic", sample: 'Видно только того, кто напротив', n: 'Alegreya 500 курсив' }],
  materials: 'Нет материалов — есть воздух: небо, вода, отражения, дым. Свет контровой, солнце у горизонта; на кораблях тёплые кромки, тени холодные. Интерфейс — белые числа и тонкие линии прямо по сцене, тёмная дымка внизу под рукой.',
  like: 'Кадр из фильма про морской бой, на который положили минимум цифр. Враг далеко у горизонта, вы — у зрителя: глубина сама говорит, где чьи корабли.',
  refs: [{ name: 'Assassin’s Creed IV: Black Flag', take: 'тонкий интерфейс поверх живого моря, крупные числа без рамок' }, { name: 'Sea of Thieves', take: 'закатный свет, тёплые паруса, холодная вода' }],
  notlike: ['мобильная донатная игра', 'серый военный симулятор', 'стоковое фото'],
  heavy: 'Небо, вода и дым — CSS-градиенты в одном неподвижном слое; отражения — копия картинки корабля. На слабом телефоне: дым и отражения выключать (уровень low).',
  shipLight: { all: 'dusk' }, cards: 'art', icons: 'line',
  decorBack: '<div class="cin-sky"></div><div class="cin-sun"></div><div class="cin-sea"></div><div class="cin-glit"></div><div class="cin-smoke s1"></div><div class="cin-smoke s2"></div><div class="cin-smoke s3"></div><div class="cin-low"></div>',
  tileBack: '<div class="cin-sky"></div><div class="cin-sun"></div><div class="cin-sea"></div><div class="cin-glit"></div><div class="cin-smoke s1"></div><div class="cin-low"></div>',
  after(root) { root.querySelectorAll('.ship-img, .menu-ship').forEach(i => { const r = i.cloneNode(); r.className = i.className.replace(/(ship-img|menu-ship)/, '$1 refl'); r.alt = ''; i.after(r); }); }
};
