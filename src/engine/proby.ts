// «Пробы» (the author, 27.12.2026): new rules, cards and site features that are played before the author says «да» or
// «нет». Every one is off by default and opens only by the address: «?proby» shows the block «Пробы» when a game is set
// up, «?proby=<id>,<id>» also ticks these. Without the key the game is the same: npm run sim = the Pirates 46.5 %.
//
// «?nabor=<id>,<id>» turns on any set of single mechanics (docs/rules-2/nabory-29-12.md): the parts of the proby below.
//
// To add a proba, add one line to PROBY. Pure functions, no React and no Node API: the browser, the server and the
// simulations play the same proby (GameOptions.proby).
import { balansCards } from './balansCards';
import type { Redesign } from './state';
import type { Card, Econ, GameData, Rules, SeaCard, Ship } from './types';

/** Numbers and texts laid over data/game-data.json, which itself stays as it is. Values are final, not differences. */
export interface DataPatch {
  econ?: Partial<Econ>;
  rules?: Partial<Rules>;
  /** By ship code. */
  ships?: Record<string, Partial<Ship>>;
  /** New texts of the ship's abilities: by ship code, then by the name of the ability. */
  abilities?: Record<string, Record<string, string>>;
  /** Abilities the ship no longer has, by ship code. */
  drop?: Record<string, string[]>;
  /** By ship code, then by the name of the card in data/game-data.json (all its copies change). */
  decks?: Record<string, Record<string, Partial<Card>>>;
  /** Legends of the ships, by ship code. */
  legends?: Record<string, Partial<Card>>;
  /** By the key of the sea card. */
  sea?: Record<string, Partial<SeaCard>>;
}

export interface Proba {
  /** Latin letters, digits and «-»: the word of «?proby=<id>». Never reuse an id: saved games keep it. */
  id: string;
  /** The row of the block «Пробы», in Russian. */
  name: string;
  /** What is new for the player, one short sentence. */
  note: string;
  /** Every change, a line each: stands first in «Памятка» of the rules during the game. Without it — the note. */
  rules?: string[];
  /** Rules the engine turns on for the game. */
  redesign?: Redesign;
  /** Cards and numbers changed for the game. */
  data?: DataPatch;
  /** A proba made of several mechanics: their ids. It has no `redesign` and no `data` of its own, the parts bring them. */
  parts?: string[];
  /** One mechanic of a proba above: has its own tick with «?nabor», not with «?proby» (unless the address names it). */
  part?: true;
  /** Works only on the sea map. */
  sea?: true;
}

/** The nine cards of the proba «Баланс», a mechanic each: the id of the switch, its card in BALANS_CARDS, the name, the note. */
const CARD_PARTS: [id: string, card: string, name: string, note: string][] = [
  ['k-knippeli', 'chain', 'Книппели («Жемчужина»)', 'Бьют по Корпусу и ещё ломают 2 Паруса.'],
  ['k-oba-borta', 'both', 'Залп с обоих бортов («Жемчужина»)', 'Бесплатный вместо 1 Пороха.'],
  ['k-kalenye', 'burst', 'Калёные ядра («Месть»)', 'Залп +1 и ещё +1 за каждый Пожар на цели, потом её Пожары гаснут.'],
  ['k-kartech-mest', 'grapeM', 'Картечь («Месть»)', 'Бьёт по Корпусу и ещё на 2 по Команде.'],
  ['k-orudiya', 'guns', 'Огонь по орудиям («Месть»)', 'Бьёт по Корпусу и ещё на 1 по Пушкам.'],
  ['k-prikryt', 'coverM', 'Прикрыть бортом («Месть»)', 'Снимает 2 урона вместо 1.'],
  ['k-kartech-indevor', 'grapeI', 'Картечь («Индевор»)', 'Бьёт по Корпусу и ещё на 2 по Команде.'],
  ['k-pehota', 'marines', 'Морская пехота («Индевор»)', 'Ещё и ослабляет на 1 любой Залп по вашим кораблям.'],
  ['k-kartech-gollandec', 'grapeG', 'Картечь («Голландец»)', 'Сильнее на 1, если цель в этот ход уже ранена.'],
];
const CARD_IDS = CARD_PARTS.map(([id]) => id);

/** «Поменяться под Залпом», «Уйти из-под борта»: the one rule `sideCover` with the numbers of the proba «Баланс». */
const SIDE_COVER = { cost: 0, pearlFree: true, lone: 1, loneCut: 2, side: 'ПИРАТЫ', free: true } as const;

export const PROBY: readonly Proba[] = [
  {
    id: 'legendy',
    name: 'Командные Легенды',
    note: 'Команда берёт одну общую Легенду из трёх. В каждой три разные силы: сыграть малую сейчас или копить на большую. Легенды кораблей остаются',
    redesign: { legendy: {} },
  },
  {
    id: 'eskadra',
    name: 'Залп эскадры',
    note: 'Два корабля дают один общий Залп за 2 Пороха; прибавки за совместный Залп больше нет',
    rules: [
      'Раз в ход команда может дать «Залп эскадры»: бьют Пушки обоих кораблей сразу. Цена 2 Пороха за всё, один Заряд, один ответ врага, штрафа за диагональ нет. Второй корабль свой Залп на этом потратил.',
      'Второй корабль должен быть на плаву, не под водой и с Пушками. Первый Залп после всплытия и Залп с Зарядом «без Реакций» эскадрой не дают. После Залпа эскадры в этот ход нет «Сердца Дейви Джонса».',
      'Прибавки +1 за два Залпа в одну цель больше нет.',
    ],
    redesign: { team: { squadron: true, squadCost: 2, squadFlat: true } },
  },
  {
    id: 'zavtra',
    name: 'Грабёж и приказ на завтра',
    note: 'Пираты бьют слабее и забирают карту или Порох, Компания заранее кладёт открытый приказ на следующий ход',
    parts: ['grabezh', 'prikaz-zavtra'],
  },
  {
    id: 'bezbiletnik',
    name: 'Безбилетник',
    note: 'Капитан утонувшего корабля пробирается на вражеский корабль и вредит там, пока его не поймают; дважды на один корабль не пробраться',
    rules: [
      'Капитан утонувшего корабля может перебраться на вражеский корабль. Там раз в ход он делает одно: меняет свою карту на любую карту из руки этого игрока или сбрасывает свою карту и подмачивает Заряды, тогда этот корабль свой следующий ход стреляет без Зарядов.',
      'Пока капитан там, за союзника он не играет ни карт, ни Реакций. Вернуться можно в свой ход.',
      'Хозяин корабля ловит его в свой ход, это стоит одного розыгрыша карты. На корабль, где его поймали, капитан больше не проберётся.',
    ],
    redesign: { stowaway: true },
  },
  {
    id: 'pole',
    name: 'Живое поле',
    note: 'Только на морской карте: корабль бьёт бортом, а не носом, и у каждой карты своё — галеон или водоворот.',
    parts: ['bort', 'galeon', 'vodovorot'],
  },
  // Stream «Боты»: only how the bots play, no rule changes (src/engine/ai/captains.ts, allyBot.ts).
  { id: 'kapitany', name: 'Характеры капитанов', note: 'Боты играют каждый по-своему: Джек уклоняется и хитрит, Борода поджигает, Беккет копит на дорогие удары, Джонс собирает Души.' },
  { id: 'soyuznik', name: 'Бот-союзник', note: 'В игре по сети бот на втором корабле вашей команды говорит, куда ударит, бьёт в вашу цель, передаёт карты и делится Порохом по сигналу.' },
  { id: 'sayt', name: 'Фишки сайта', note: 'В ход врага угадываете, куда он ударит. После партии: «Свежие газеты» и «Играть отсюда» в повторе.' },
  { id: 'zhurnal', name: 'Журнал одной строкой', note: 'На столе только последнее событие и почему бот так сходил. Весь журнал по нажатию, море шире.' },
  { id: 'legenda-ryadom', name: 'Легенда рядом', note: 'Нажали на корабль: видно заряд Легенды и что она сделает прямо сейчас.' },
  // The flow «Баланс» (docs/rules-2/balans-27-12.md)
  {
    id: 'balans',
    name: 'Баланс: стороны и карты',
    note: 'Пираты меняются местами в ход врага, под его Залпом. Компания объявляет Легенду за ход до удара. Девять карт, которые почти не играют, стали сильнее.',
    rules: [
      'Пираты перестраиваются не в свой ход, а под вражеским Залпом. Раз за ход Компании, когда она объявила Залп, пиратские корабли могут бесплатно поменяться местами: Залп примет тот, кто встал на место цели. Это не Реакция, Паруса не тратятся.',
      'Остался один корабль: раз за ход Компании он может за 1 Порох уйти из-под борта на пустое место, и этот Залп слабее на 2.',
      'Поменяться нельзя при «Штиле», под «Блокадой», если у кого-то из ваших кораблей Паруса 0 и когда Реакции запрещены. При «Рифах» каждый корабль теряет 1 Корпус. При «Попутном ветре» можно перестроиться и в свой ход.',
      'На морской карте корабли под Залпом местами не меняются: там они ходят по морю. Остальное в этой пробе действует.',
      '«Армада Компании» и «Кракен» сначала только объявляются. Легенда сработает в начале следующего хода Компании. Если её корабль или цель утонет раньше, она пропадёт.',
      'Первый Залп «Голландца» после всплытия по-прежнему +1 и без Реакций, но перестроиться под ним можно. Залпы с картами «Из пучины» и «Всплытие» по-прежнему без ответа.',
      '«Жемчужина»: «Книппели» бьют по Корпусу и ещё ломают 2 Паруса; «Залп с обоих бортов» бесплатный.',
      '«Месть»: «Калёные ядра» дают +1 и ещё +1 за каждый Пожар на цели, потом её Пожары гаснут; «Картечь» и «Огонь по орудиям» бьют по Корпусу и ещё на 2 по Команде или на 1 по Пушкам; «Прикрыть бортом» снимает 2 урона.',
      '«Индевор»: «Картечь» бьёт по Корпусу и ещё на 2 по Команде; «Морская пехота» ещё и ослабляет на 1 любой Залп по вашим кораблям.',
      '«Голландец»: «Картечь» сильнее на 1, если цель в этот ход уже ранена.',
    ],
    parts: ['mesta', 'odinokiy', 'signal', 'vsplytie', ...CARD_IDS],
  },
  {
    id: 'mech',
    name: 'Меч Тритона: столкнуть корабли',
    note: 'Вместо Залпа «Мести» за 1 Порох: вражеские корабли меняются местами и каждый теряет 2 Корпуса. Вместе с «Балансом» Пираты слишком сильны.',
    rules: [
      '«Меч Тритона» теперь вместо Залпа «Мести», за 1 Порох: вражеские корабли сталкиваются, меняются местами и каждый теряет 2 Корпуса. Ответить на это нельзя.',
      'Нужны два вражеских корабля на воде: одного сталкивать не с кем, под водой не достать.',
      'На морской карте «Меч Тритона» остаётся прежним.',
    ],
    redesign: { balans: { swordRam: 2 } },
    data: { abilities: { М: { 'Меч Тритона': 'Раз в ход <b>вместо своего Залпа</b> за <b>1 Порох</b> столкните вражеские корабли: они меняются местами и каждый теряет <b>2 Корпуса</b>. Ответить на это нельзя. Нужны два вражеских корабля на воде.' } } },
  },
  // The mechanics of the proby above, a switch each (29.12.2026, docs/rules-2/nabory-29-12.md): «?nabor=mesta,signal».
  {
    id: 'mesta',
    part: true,
    name: 'Поменяться под Залпом',
    note: 'Пираты меняются местами не в свой ход, а в ход Компании, когда она уже объявила Залп.',
    rules: [
      'Пираты перестраиваются не в свой ход, а под вражеским Залпом. Раз за ход Компании, когда она объявила Залп, пиратские корабли могут бесплатно поменяться местами: Залп примет тот, кто встал на место цели. Это не Реакция, Паруса не тратятся.',
      'Поменяться нельзя при «Штиле», под «Блокадой», если у кого-то из ваших кораблей Паруса 0 и когда Реакции запрещены. При «Рифах» каждый корабль теряет 1 Корпус. При «Попутном ветре» можно перестроиться и в свой ход.',
      'Остался один корабль: он перестраивается в свой ход, как обычно.',
      'На морской карте корабли под Залпом местами не меняются: там они ходят по морю.',
    ],
    redesign: { sideCover: { ...SIDE_COVER, pair: true } },
    data: { abilities: { Ж: { 'Быстрее ветра': 'Раз за ход противника, когда он объявил Залп, ваши корабли могут <b>бесплатно поменяться местами</b>: Залп примет тот, кто встал на место цели.' } } },
  },
  {
    id: 'odinokiy',
    part: true,
    name: 'Уйти из-под борта',
    note: 'Последний пиратский корабль раз за ход Компании за 1 Порох уходит на пустое место: этот Залп слабее на 2.',
    rules: [
      'Остался один пиратский корабль: раз за ход Компании он может за 1 Порох уйти из-под борта на пустое место, и этот Залп слабее на 2. В свой ход он больше не перестраивается (кроме «Попутного ветра»).',
      'Уйти нельзя при «Штиле», под «Блокадой», с Парусами 0 и когда Реакции запрещены. При «Рифах» корабль теряет 1 Корпус. На морской карте этого правила нет.',
      'Вместе с «Поменяться под Залпом»: за ход Компании что-то одно, или поменяться, или уйти.',
    ],
    redesign: { sideCover: { ...SIDE_COVER, alone: true } },
  },
  {
    id: 'signal',
    part: true,
    name: 'Легенда по сигналу',
    note: '«Армаду» и «Кракена» Компания сначала объявляет, срабатывают они в начале её следующего хода.',
    rules: ['«Армада Компании» и «Кракен» сначала только объявляются. Легенда сработает в начале следующего хода Компании. Если её корабль или цель утонет раньше, она пропадёт.'],
    redesign: { balans: { signal: 'always' } },
  },
  {
    id: 'vsplytie',
    part: true,
    name: 'Ответ на всплытие',
    note: 'Под первым Залпом «Голландца» после всплытия Пираты могут поменяться местами. Работает только вместе с «Поменяться под Залпом» или «Уйти из-под борта».',
    rules: ['Первый Залп «Голландца» после всплытия по-прежнему +1 и без Реакций, но поменяться местами (или уйти из-под борта) под ним можно. Залпы с картами «Из пучины» и «Всплытие» по-прежнему без ответа.'],
    redesign: { perekos: { surfaceReact: 'swap' } },
    data: {
      abilities: {
        Г: {
          Погружение:
            'Вместо своего Залпа уйдите под воду (жетон «Под водой»), все ваши Пожары гаснут. До вашего следующего хода вас <b>нельзя выбрать целью</b> Залпа или карты противника, а вы не играете Реакции. Всплыв, первый Залп в ход: <b>+1 урон</b> и <b>без Реакций</b>. Перестроиться под ним можно.',
        },
      },
    },
  },
  ...CARD_PARTS.map(([id, card, name, note]): Proba => ({ id, part: true, name: `Карта: ${name}`, note, rules: [`${name}: ${note[0].toLowerCase()}${note.slice(1)}`], data: balansCards([card]) })),
  {
    id: 'grabezh',
    part: true,
    name: 'Грабёж',
    note: 'Пираты могут ударить по кораблю напротив на 2 слабее и забрать у него карту или 1 Порох.',
    rules: ['Раз в ход Пираты могут объявить Залп по кораблю напротив «с грабежом»: он бьёт на 2 слабее, зато они берут случайную карту этого игрока или 1 Порох из Трюма Компании. Если урона не осталось, добычи нет, а Залп считается обычным.'],
    redesign: { loot: true },
  },
  {
    id: 'prikaz-zavtra',
    part: true,
    name: 'Приказ на завтра',
    note: 'Компания платит сейчас и кладёт открытый Приказ на следующий ход: он сыграет сверх лимита карт, но сорвётся, если корабль потеряет 6 Корпуса. «Казны Компании» больше нет.',
    rules: ['Раз в ход корабль Компании кладёт лицом вверх один Приказ и сразу платит за него; на команду один такой Приказ. В следующий ход карта возвращается в руку: её можно сыграть даром и сверх лимита карт, не сыграли — сброс. Приказ сорван, если корабль за это время потерял 6 Корпуса или больше. «Казны Компании» в партии нет.'],
    data: { abilities: { И: { 'Казна Компании': 'В этой партии вместо Казны — <b>«Приказ на завтра»</b>: раз в ход ваша команда может положить открытый Приказ и сразу заплатить за него. В следующий ход он играется даром и <b>сверх Команды</b>. Сорвётся, если корабль потеряет 6 Корпуса.' } } },
    redesign: { morrow: true },
  },
  {
    id: 'bort',
    part: true,
    sea: true,
    name: 'Борт и нос',
    note: 'Только на морской карте: корабль бьёт бортом. Носом или кормой стреляет одна Пушка, а по чужому носу или корме Залп сильнее на 1.',
    rules: [
      'Корабль стоит вдоль карты или поперёк: как проплыл, так и встал. Вместо хода его можно развернуть на месте. На дистанции корабль бьёт всеми Пушками только бортом, носом или кормой — одной. Если цель стоит к вам носом или кормой, Залп сильнее на 1. В упор это не считают.',
      'В «Штиль» корабли идут на вёслах: 1 зона за 1 Порох.',
    ],
    redesign: { pole: { bow: true } },
  },
  {
    id: 'galeon',
    part: true,
    sea: true,
    name: 'Галеон',
    note: 'Только на морских картах «Открытое море» и «Клетки»: плывёт галеон, команда поднятого над ним флага каждый раунд получает 2 Пороха.',
    rules: ['Галеон плывёт по пунктиру, по зоне за раунд. Корабль в его зоне может вместо Залпа поднять над ним свой флаг. В начале раунда галеон платит 2 Пороха команде своего флага. Враг перехватывает флаг так же. В последней зоне пути флаг уже не поднять.'],
    redesign: { pole: { galleon: true } },
  },
  {
    id: 'vodovorot',
    part: true,
    sea: true,
    name: 'Водоворот',
    note: 'Только на морских картах «Архипелаг» и «Пролив с фортом»: кто не плыл и стоит рядом, того затягивает, минус 1 Парус.',
    rules: ['Кто в свой ход не плыл и стоит рядом с водоворотом, того в конце хода затягивает. Кто попал в водоворот сам, течением или «Мечом Тритона», сразу теряет 1 Парус, но не чаще раза за раунд.'],
    redesign: { pole: { maelpool: true } },
  },
  // Old rules a set may take away in return («добавил — что-то убрал»): the same list turns them off.
  {
    id: 'bez-mecha',
    part: true,
    name: 'Убрать: Меч Тритона',
    note: 'У «Мести» больше нет «Меча Тритона»: никто не двигает вражеские корабли.',
    data: { drop: { М: ['Меч Тритона'] } },
  },
  {
    id: 'bez-perestroeniya',
    part: true,
    name: 'Убрать: Перестроение',
    note: 'Никто не перестраивается в свой ход. «Поменяться под Залпом», если включено, остаётся.',
    redesign: { noRegroup: true },
  },
];

/** Only the known ids, each once, in the order of the list: for the address, the settings of a room, old storage. */
export function cleanProby(ids: unknown, list: readonly Proba[] = PROBY): string[] {
  return Array.isArray(ids) ? list.filter((p) => ids.includes(p.id)).map((p) => p.id) : [];
}

/** One word of an address for several proby: «?proby=mehaniki» ticks the three new mechanics, «?nabor=karty» — the nine cards. */
const GROUPS: Record<string, string[]> = { mehaniki: ['eskadra', 'zavtra', 'bezbiletnik'], karty: CARD_IDS };

/** The words of a list as ids: a group — its proby; with `split` a proba made of parts — its parts. */
const words = (text: string, list: readonly Proba[], split: boolean): string[] =>
  text
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .flatMap((x) => (Object.hasOwn(GROUPS, x) ? GROUPS[x] : [x]))
    .flatMap((id) => (split && list.find((p) => p.id === id)?.parts) || [id]);

/**
 * «?proby=a,b» and «?nabor=a,b» of an address: null — neither key (the block is hidden), [] — a key alone. «?nabor» is a
 * set of single mechanics: «balans» in it means all its parts, each with its own tick.
 */
export function probyFromSearch(search: string, list: readonly Proba[] = PROBY): string[] | null {
  const q = new URLSearchParams(search);
  const [proby, nabor] = [q.get('proby'), q.get('nabor')];
  return proby === null && nabor === null ? null : cleanProby([...words(proby ?? '', list, false), ...words(nabor ?? '', list, true)], list);
}

/** A set typed by hand («?nabor=» of the address, `--nabor` of the simulator): the mechanics and the words nobody knows. */
export function parseNabor(text: string, list: readonly Proba[] = PROBY): { ids: string[]; unknown: string[] } {
  const all = words(text, list, true);
  return { ids: cleanProby(all, list), unknown: [...new Set(all.filter((id) => !list.some((p) => p.id === id)))] };
}

/** The proby with the ones made of parts replaced by the parts, each once, in the order of the list. */
export function probyParts(ids: readonly string[] | undefined, list: readonly Proba[] = PROBY): Proba[] {
  return probyOf([...new Set(probyOf(ids, list).flatMap((p) => p.parts ?? [p.id]))], list);
}

/** The proby of a game; an unknown id is an error (a game saved with a proba that is gone cannot be replayed). */
export function probyOf(ids: readonly string[] | undefined, list: readonly Proba[] = PROBY): Proba[] {
  for (const id of ids ?? []) if (!list.some((p) => p.id === id)) throw new Error(`Пробы «${id}» больше нет в игре`);
  return list.filter((p) => ids?.includes(p.id));
}

/** «Легенды», «Баланс» — for the notes before the game: a whole proba by its one name, a long set by its first three. */
export function probyNames(ids: readonly string[] | undefined, list: readonly Proba[] = PROBY): string {
  const on = new Set(ids);
  const names: string[] = [];
  const whole = (parts: readonly string[], name: string) => {
    if (!parts.every((id) => on.has(id))) return;
    parts.forEach((id) => on.delete(id));
    names.push(name);
  };
  for (const p of list) if (p.parts) whole(p.parts, p.name);
  whole(CARD_IDS, 'Девять карт');
  names.push(...list.filter((p) => on.has(p.id)).map((p) => p.name));
  return names.slice(0, 3).map((x) => `«${x}»`).join(', ') + (names.length > 3 ? ` и ещё ${names.length - 3}` : '');
}

/** The rules of the game with its proby over `base` (the sea map, a run of the simulations); undefined — the main game. */
export function probyRedesign(ids: readonly string[] | undefined, base?: Redesign, list: readonly Proba[] = PROBY): Redesign | undefined {
  const on = probyParts(ids, list).filter((p) => p.redesign);
  if (on.length === 0) return base;
  // Two proby may turn on parts of one group of rules (Redesign.balans): the groups are joined, a single rule is replaced.
  const out: Record<string, unknown> = { ...base };
  const group = (v: unknown): v is object => typeof v === 'object' && v !== null && !Array.isArray(v);
  for (const p of on) {
    for (const [key, v] of Object.entries(p.redesign!)) out[key] = group(v) && group(out[key]) ? { ...out[key], ...v } : v;
  }
  return out as Redesign;
}

export function patchData(data: GameData, patch: DataPatch): GameData {
  const known = (what: string, key: string, ok: boolean) => {
    if (!ok) throw new Error(`Проба меняет то, чего нет в данных: ${what} «${key}»`);
  };
  for (const code of Object.keys(patch.ships ?? {})) known('корабль', code, data.ships.some((s) => s.code === code));
  for (const [code, texts] of Object.entries(patch.abilities ?? {})) {
    for (const name of Object.keys(texts)) known('особенность', `${code}: ${name}`, !!data.ships.find((s) => s.code === code)?.abilities.some((a) => a.name === name));
  }
  for (const [code, names] of Object.entries(patch.drop ?? {})) {
    for (const name of names) known('особенность', `${code}: ${name}`, !!data.ships.find((s) => s.code === code)?.abilities.some((a) => a.name === name));
  }
  for (const [code, cards] of Object.entries(patch.decks ?? {})) {
    for (const name of Object.keys(cards)) known('карта', `${code}: ${name}`, !!data.decks[code]?.some((c) => c.name === name));
  }
  for (const code of Object.keys(patch.legends ?? {})) known('Легенда', code, code in data.legends);
  for (const key of Object.keys(patch.sea ?? {})) known('карта моря', key, data.sea.some((c) => c.key === key));
  return {
    ...data,
    econ: { ...data.econ, ...patch.econ },
    rules: { ...data.rules, ...patch.rules },
    ships: data.ships.map((s) => {
      const texts = patch.abilities?.[s.code];
      const gone = patch.drop?.[s.code];
      const ship = { ...s, ...patch.ships?.[s.code], ...(gone ? { abilities: s.abilities.filter((a) => !gone.includes(a.name)) } : {}) };
      return texts ? { ...ship, abilities: ship.abilities.map((a) => (texts[a.name] ? { ...a, text: texts[a.name] } : a)) } : ship;
    }),
    decks: Object.fromEntries(Object.entries(data.decks).map(([code, deck]) => [code, deck.map((c) => ({ ...c, ...patch.decks?.[code]?.[c.name] }))])),
    legends: Object.fromEntries(Object.entries(data.legends).map(([code, c]) => [code, { ...c, ...patch.legends?.[code] }])),
    sea: data.sea.map((c) => ({ ...c, ...patch.sea?.[c.key] })),
  };
}

const patched = new WeakMap<GameData, Map<string, GameData>>();

/**
 * The data a game with these proby is played on. Data that already has them comes back as it is, so every entry may ask
 * for it again; without proby that change data it is `data` itself.
 */
export function probyData(data: GameData, ids: readonly string[] | undefined, list: readonly Proba[] = PROBY): GameData {
  if (!ids?.length) return data;
  const on = probyParts(ids, list).filter((p) => p.data);
  const key = on.map((p) => p.id).join(',');
  if (key === '' || data.proby === key) return data;
  if (data.proby) throw new Error(`Данные уже изменены пробами «${data.proby}», а нужны «${key}»`);
  let byKey = patched.get(data);
  if (!byKey) patched.set(data, (byKey = new Map()));
  let out = byKey.get(key);
  if (!out) {
    out = on.reduce((d, p) => patchData(d, p.data!), data);
    out.proby = key;
    byKey.set(key, out);
  }
  return out;
}
