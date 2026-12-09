// Mock state for the UX prototype. Numbers and card texts are copied from data/game-data.json
// (via docs/ui/proto/shared/data.js); this file only arranges one moment of a game:
// round II, Pirates' turn, you play «Чёрная жемчужина». See docs/ui/ux/JOURNAL.md, "Решения до работы".
window.MOCK = function mockState(caseName) {
  const card = (id, name, type, cost, big, text, deck = 'Ж') => ({ id, name, type, cost, big, text, deck });
  const s = {
    round: 2,
    phase: 'sea', // sea -> pirates -> company -> done
    step: 0, // within a team turn: 0 powder, 1 draw, 2 actions, 3 ready
    me: 'pearl',
    ally: 'revenge',
    sea: { name: 'Туман', when: 'Весь раунд', big: 'только напротив',
      text: 'Залпы по диагонали невозможны.', open: false },
    hold: { pirates: 2, company: 4 },
    cap: 8,
    income: 3,
    regroupDone: false, regroupUndo: null,
    jointUsed: false,
    firstTarget: null, // target of the team's first salvo this turn
    sold: false, passed: false,
    ready: { me: false, ally: false },
    ships: {
      pearl: { id: 'pearl', name: 'Жемчужина', full: '«Чёрная жемчужина»', team: 'pirates', col: 0,
        hull: 7, sails: 3, guns: 2, crew: 3, start: { hull: 9, sails: 3, guns: 2, crew: 3 },
        fires: 0, legend: { name: 'Джек ускользает', played: false }, salvo: false, played: 0, hand: 4,
        abilities: ['Безумный план: до 2 карт в Планы рубашкой вверх; Реакцию из Плана можно вскрыть сверх Парусов.',
          'Быстрее ветра: Перестроение Пиратов не стоит Пороха.'] },
      revenge: { id: 'revenge', name: 'Месть', full: '«Месть королевы Анны»', team: 'pirates', col: 1,
        hull: 10, sails: 2, guns: 3, crew: 3, start: { hull: 11, sails: 2, guns: 3, crew: 3 },
        fires: 0, legend: { name: 'Корабль в бутылке', played: false }, salvo: false, played: 0, hand: 4,
        abilities: ['Греческий огонь: ваши карты ставят Пожары на врагов (до 3).',
          'Меч Тритона: раз в ход за 1 Порох поменяйте вражеские корабли местами.'] },
      dutch: { id: 'dutch', name: 'Голландец', full: '«Летучий голландец»', team: 'company', col: 0,
        hull: 9, sails: 3, guns: 2, crew: 3, start: { hull: 11, sails: 3, guns: 2, crew: 3 },
        fires: 1, souls: 2, under: false, legend: { name: 'Кракен', played: false }, salvo: false, played: 0, hand: 4,
        abilities: ['Вечная служба: Души за урон по Команде врага (до 5).',
          'Погружение: вместо Залпа уйти под воду до своего следующего хода.'] },
      endeavour: { id: 'endeavour', name: 'Индевор', full: '«Индевор»', team: 'company', col: 1,
        hull: 9, sails: 1, guns: 3, crew: 2, start: { hull: 12, sails: 1, guns: 3, crew: 2 },
        fires: 0, legend: { name: 'Армада Компании', played: false }, salvo: false, played: 0, hand: 5,
        abilities: ['Казна Компании: за 2 Пороха ещё одна карта сверх Команды.',
          'Сердце Дейви Джонса: прикажите «Голландцу» дать ещё один Залп.'] },
    },
    hand: [
      card('yadra', 'Ядра', 'ЗАРЯД', 0, '+1 урон', 'Этот Залп наносит +1 урон. План: +2 урона вместо +1.'),
      card('plotnik', 'Плотник', 'РЕМОНТ', 0, '+2 своему', 'Восстановите 2 клетки на любых шкалах своего корабля (можно разделить).'),
      card('grab', 'Ограбление банка', 'ПРИКАЗ', 0, 'Порох врага — ваш', 'Заберите 1 Порох из Трюма противника в свой Трюм.'),
      card('knip', 'Книппели', 'ЗАРЯД', 0, 'по Парусам', 'Этот Залп бьёт по Парусам цели, а не по Корпусу.'),
    ],
    plans: [
      { ...card('sails2', 'Чёрные паруса в ночи', 'РЕАКЦИЯ', 0, 'отмена Залпа',
        'Отмените Залп по «Жемчужине», если он идёт по диагонали. План: отмените любой Залп по «Жемчужине».'),
        committed: true },
    ],
    log: [
      'Раунд I: «Месть» подожгла «Голландца» (Пожар 1).',
      'Раунд I: Компания: Залпы по «Жемчужине» (−2) и «Мести» (−1).',
      'Конец хода Пиратов (раунд I): «Жемчужина» положила 1 карту в План.',
    ],
    allyStatus: 'ждёт начала хода',
    enemyStatus: '',
  };
  if (caseName === 'sunk') {
    // «Месть» sank earlier: her captain is aboard «Жемчужина» (1 card and 1 Reaction for her).
    const r = s.ships.revenge; r.hull = 0; r.sunk = true; r.fires = 0;
    s.allyStatus = 'капитан на борту «Жемчужины»';
  }
  if (caseName === 'two') {
    // One player leads both Pirate ships: two hands, both tiles are "you".
    s.twoShips = true;
    s.hands = { pearl: s.hand, revenge: [
      card('fire', 'Греческий огонь', 'ЗАРЯД', 1, '+1 и Пожар', 'Этот Залп наносит +1 урон и ставит на цель Пожар.', 'М'),
      card('grape', 'Картечь', 'ЗАРЯД', 0, 'по Команде', 'Этот Залп бьёт по Команде цели, а не по Корпусу.', 'М'),
      card('ransom', 'Выкуп за пленников', 'ПРИКАЗ', 0, '+2 Пороха', 'Положите 2 Пороха в Трюм.', 'М'),
      card('cover', 'Прикрыть бортом', 'РЕАКЦИЯ', 0, 'урон на себя', 'Сыграйте, когда противник объявил Залп по союзнику. Залп попадает в ваш корабль, урон −1.', 'М'),
    ] };
  }
  return s;
};
