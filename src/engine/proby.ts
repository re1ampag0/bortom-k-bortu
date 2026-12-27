// «Пробы» (the author, 27.12.2026): new rules, cards and site features that are played before the author says «да» or
// «нет». Every one is off by default and opens only by the address: «?proby» shows the block «Пробы» when a game is set
// up, «?proby=<id>,<id>» also ticks these. Without the key the game is the same: npm run sim = the Pirates 46.5 %.
//
// To add a proba, add one line to PROBY. Pure functions, no React and no Node API: the browser, the server and the
// simulations play the same proby (GameOptions.proby).
import type { Redesign } from './state';
import type { Card, Econ, GameData, Rules, SeaCard, Ship } from './types';

/** Numbers and texts laid over data/game-data.json, which itself stays as it is. Values are final, not differences. */
export interface DataPatch {
  econ?: Partial<Econ>;
  rules?: Partial<Rules>;
  /** By ship code. */
  ships?: Record<string, Partial<Ship>>;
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
    note: 'Только на морской карте: корабль бьёт бортом, а не носом, и у каждой карты своё — галеон или водоворот.',
    redesign: { pole: true },
  },
  // Stream «Боты»: only how the bots play, no rule changes (src/engine/ai/captains.ts, allyBot.ts).
  { id: 'kapitany', name: 'Характеры капитанов', note: 'Боты играют каждый по-своему: Джек уклоняется и хитрит, Борода поджигает, Беккет копит на дорогие удары, Джонс собирает Души.' },
  { id: 'soyuznik', name: 'Бот-союзник', note: 'В игре по сети бот на втором корабле вашей команды говорит, куда ударит, бьёт в вашу цель, передаёт карты и делится Порохом по сигналу.' },
  { id: 'sayt', name: 'Фишки сайта', note: 'В ход врага угадываете, куда он ударит. После партии: «Свежие газеты» и «Играть отсюда» в повторе.' },
  { id: 'zhurnal', name: 'Журнал одной строкой', note: 'На столе только последнее событие и почему бот так сходил. Весь журнал по нажатию, море шире.' },
  { id: 'legenda-ryadom', name: 'Легенда рядом', note: 'Нажали на корабль: видно заряд Легенды и что она сделает прямо сейчас.' },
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
  return on.length === 0 ? base : Object.assign({}, base, ...on.map((p) => p.redesign));
}

export function patchData(data: GameData, patch: DataPatch): GameData {
  const known = (what: string, key: string, ok: boolean) => {
    if (!ok) throw new Error(`Проба меняет то, чего нет в данных: ${what} «${key}»`);
  };
  for (const code of Object.keys(patch.ships ?? {})) known('корабль', code, data.ships.some((s) => s.code === code));
  for (const [code, cards] of Object.entries(patch.decks ?? {})) {
    for (const name of Object.keys(cards)) known('карта', `${code}: ${name}`, !!data.decks[code]?.some((c) => c.name === name));
  }
  for (const code of Object.keys(patch.legends ?? {})) known('Легенда', code, code in data.legends);
  for (const key of Object.keys(patch.sea ?? {})) known('карта моря', key, data.sea.some((c) => c.key === key));
  return {
    ...data,
    econ: { ...data.econ, ...patch.econ },
    rules: { ...data.rules, ...patch.rules },
    ships: data.ships.map((s) => ({ ...s, ...patch.ships?.[s.code] })),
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
