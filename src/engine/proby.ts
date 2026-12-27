// «Пробы» (the author, 27.12.2026): new rules, cards and site features that are played before the author says «да» or
// «нет». Every one is off by default and opens only by the address: «?proby» shows the block «Пробы» when a game is set
// up, «?proby=<id>,<id>» also ticks these. Without the key the game is the same: npm run sim = the Pirates 46.5 %.
//
// To add a proba, add one line to PROBY. Pure functions, no React and no Node API: the browser, the server and the
// simulations play the same proby (GameOptions.proby).
import { BALANS_CARDS, balansCards } from './balansCards';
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
}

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
    redesign: { team: { squadron: true, squadCost: 2, squadFlat: true } },
  },
  {
    id: 'zavtra',
    name: 'Грабёж и приказ на завтра',
    note: 'Пираты бьют слабее и забирают карту или Порох, Компания заранее кладёт открытый приказ на следующий ход',
    redesign: { loot: true, morrow: true },
  },
  {
    id: 'bezbiletnik',
    name: 'Безбилетник',
    note: 'Капитан утонувшего корабля пробирается на вражеский корабль и вредит там, пока его не поймают; дважды на один корабль не пробраться',
    redesign: { stowaway: true },
  },
  {
    id: 'pole',
    name: 'Живое поле',
    note: 'Только на морской карте: корабль бьёт бортом, а не носом, и у каждой карты своё — галеон или водоворот. Опытным игрокам ровнее вместе с «Балансом».',
    redesign: { pole: true },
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
    redesign: {
      sideCover: { cost: 0, pearlFree: true, lone: 1, loneCut: 2, side: 'ПИРАТЫ', free: true },
      perekos: { surfaceReact: 'swap' },
      balans: { signal: 'always' },
    },
    data: {
      ...balansCards(Object.keys(BALANS_CARDS)),
      abilities: {
        Ж: { 'Быстрее ветра': 'Раз за ход противника, когда он объявил Залп, ваши корабли могут <b>бесплатно поменяться местами</b>: Залп примет тот, кто встал на место цели.' },
        Г: {
          Погружение:
            'Вместо своего Залпа уйдите под воду (жетон «Под водой»), все ваши Пожары гаснут. До вашего следующего хода вас <b>нельзя выбрать целью</b> Залпа или карты противника, а вы не играете Реакции. Всплыв, первый Залп в ход: <b>+1 урон</b> и <b>без Реакций</b>. Перестроиться под ним можно.',
        },
      },
    },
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
];

/** Only the known ids, each once, in the order of the list: for the address, the settings of a room, old storage. */
export function cleanProby(ids: unknown, list: readonly Proba[] = PROBY): string[] {
  return Array.isArray(ids) ? list.filter((p) => ids.includes(p.id)).map((p) => p.id) : [];
}

/** One word of an address for several proby: «?proby=mehaniki» ticks the three new mechanics. */
const GROUPS: Record<string, string[]> = { mehaniki: ['eskadra', 'zavtra', 'bezbiletnik'] };

/** «?proby=a,b» of an address: null — no key at all (the block is hidden), [] — the key alone. */
export function probyFromSearch(search: string, list: readonly Proba[] = PROBY): string[] | null {
  const v = new URLSearchParams(search).get('proby');
  return v === null ? null : cleanProby(v.split(',').flatMap((x) => GROUPS[x.trim()] ?? [x.trim()]), list);
}

/** The proby of a game; an unknown id is an error (a game saved with a proba that is gone cannot be replayed). */
export function probyOf(ids: readonly string[] | undefined, list: readonly Proba[] = PROBY): Proba[] {
  for (const id of ids ?? []) if (!list.some((p) => p.id === id)) throw new Error(`Пробы «${id}» больше нет в игре`);
  return list.filter((p) => ids?.includes(p.id));
}

/** «Легенды, Баланс» — for the notes before the game. */
export const probyNames = (ids: readonly string[] | undefined, list: readonly Proba[] = PROBY): string =>
  list.filter((p) => ids?.includes(p.id)).map((p) => `«${p.name}»`).join(', ');

/** The rules of the game with its proby over `base` (the sea map, a run of the simulations); undefined — the main game. */
export function probyRedesign(ids: readonly string[] | undefined, base?: Redesign, list: readonly Proba[] = PROBY): Redesign | undefined {
  const on = probyOf(ids, list).filter((p) => p.redesign);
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
      const ship = { ...s, ...patch.ships?.[s.code] };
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
  const on = probyOf(ids, list).filter((p) => p.data);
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
