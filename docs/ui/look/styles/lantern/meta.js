window.LOOK = {
  num: '4 / 7',
  title: 'Ночь и фонари',
  idea: 'Тёмное море под луной, а всё, что важно, — светится: фонари на кормах, Порох в Трюме горит огоньками, числа — как в свете лампы.',
  palette: [{ c: '#0a1022', n: 'Ночь' }, { c: '#ffc56a', n: 'Фонарь' }, { c: '#c9d8f0', n: 'Луна' }],
  sides: [{ c: '#ff7a52', n: 'Пираты' }, { c: '#8fc2ff', n: 'Компания' }],
  fonts: [{ css: "font-family:'Alegreya';font-weight:800", sample: 'Ход окончен 9/11', n: 'Alegreya 800' }, { css: "font-family:'Alegreya Sans';font-weight:500", sample: 'Залпы только по кораблю напротив', n: 'Alegreya Sans 500' }],
  materials: 'Тьма и два света: тёплый фонарь (ваше, активное, ресурс) и холодная луна (враг, фон). Ничего не нарисовано рамкой — края светятся. Карты в руке — тёмные с круглым «иллюминатором», через который видна сцена.',
  like: 'Ночная вылазка: на экране мало света, и он всегда показывает, куда смотреть. Чей ход — видно по тому, чья сторона залита тёплым.',
  refs: [{ name: 'Sunless Sea', take: 'тёмное море, где свет — это и настроение, и ресурс' }, { name: 'Hollow Knight', take: 'глубокий тёмно-синий, светящиеся акценты, силуэты' }],
  notlike: ['хоррор', 'неоновый киберпанк', 'чёрный экран с жёлтым текстом'],
  heavy: 'Свечение — статичные radial-gradient и text-shadow; не анимировать тени (по RULES.md). Мерцание фонарей — только opacity у отдельного слоя.',
  shipLight: { all: 'night' }, cards: 'art', icons: 'line',
  decorBack: '<div class="ln-sky"></div><div class="ln-moon"></div><div class="ln-path"></div><div class="ln-fog"></div><div class="ln-warm"></div>',
  tileBack: '<div class="ln-sky"></div><div class="ln-moon"></div><div class="ln-fog"></div>'
};
