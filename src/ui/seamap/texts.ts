// Window «Поле и мир»: the player texts of the sea map demo (docs/rules-2/sea-map-concepts/2-zones.md).
import { fireReach, galleonZone, reachBetween, seaNumbers, type CellType, type SeaMap, type SeaMech, type SeaRules } from '../../engine/seaMap';
import type { GameData } from '../../engine/types';
import type { GameState, ShipState } from '../../engine/state';

export const ZONE_NAME: Record<CellType, string> = {
  sea: 'Открытое море',
  island: 'Остров',
  reef: 'Риф',
  shoal: 'Мель',
  current: 'Течение',
  fog: 'Туман',
  fort: 'Форт',
  wreck: 'Обломки',
  cove: 'Бухта',
  deep: 'Глубина',
  wind: 'Пассат',
  bay: 'Бухта',
};

export const ZONE_RULE: Record<CellType, string> = {
  sea: 'Ничего особого: просто вода.',
  island: 'Суша: сюда не войти, шаги считают в обход.',
  reef: 'Кто входит сюда (сам, течением или «Мечом Тритона»), получает 1 урон по Корпусу — не чаще раза за раунд.',
  shoal: 'Войти может только корабль, у которого сейчас Паруса 2 или больше. «Индевор» (Паруса 1) не пройдёт.',
  current: 'В конце хода своей команды корабль здесь сносит в зону по стрелке.',
  fog: 'В туман и из тумана бьют в упор и из соседней зоны (−1), дальше — нельзя.',
  fort: 'Корабль здесь или рядом может вместо Залпа поднять флаг. В начале раунда форт бьёт 2 по Корпусу каждый вражеский корабль в этой зоне — если рядом нет корабля хозяина. Ничей форт молчит.',
  wreck: 'Кто первым зашёл сюда своим ходом, забирает жетон: 2 Пороха.',
  cove: 'Бухта (не на этих картах).',
  deep: 'Глубина (не на этих картах).',
  wind: 'Корабль, который начинает ход здесь, идёт на 1 клетку дальше (с картой моря «Попутный ветер» — ещё на 1).',
  bay: 'Залп в упор по кораблю в бухте — с −1, как с дистанции. Абордаж и карты «напротив» — как обычно.',
};

export const LOOT_RULE = 'Обломки: кто первым зашёл сюда своим ходом, забирает жетон — 2 Пороха в Трюм (снос и «Меч» не берут).';

/** What the sea card of the round means on the sea map. */
export const SEA_ON_MAP: Record<string, string> = {
  calm: 'Корабли не двигаются; «Меч Тритона» работает.',
  wind: 'Каждый корабль ходит на одну зону дальше.',
  fog: 'Всё море — туман: бьют только в упор.',
  maelstrom: 'Залпы на дистанции без штрафа.',
  current: 'Течения сносят корабли обеих команд.',
  reefs: 'Риф ранит на 1 больше.',
  clear: 'Залпы в упор +1.',
  storm: 'Каждый Залп на 1 слабее.',
  wave: 'В начале хода каждый корабль ходящей команды теряет 1 Парус.',
  thunder: 'Самые быстрые корабли теряют 2 Паруса.',
};

/** The proba «pole» (calmOars): in «Штиль» a ship still goes on its oars. */
export const CALM_OARS = 'Корабли идут только на вёслах: 1 зона за 1 Порох. Течения и водоворот стоят. «Меч Тритона» работает.';

export const SHORT: Record<string, string> = { Ж: '«Жемчужина»', М: '«Месть»', И: '«Индевор»', Г: '«Голландец»' };

/**
 * Why a Volley of `x` at `e` does what it does (without cards and Reactions): the reach, the penalties, the sum.
 * The same rules as the engine (seaPlay.ts, volley.ts).
 */
export function whyVolley(s: GameState, data: GameData, map: SeaMap, r: SeaRules, x: ShipState, e: ShipState, seaKey: string | null): { can: boolean; text: string[]; dmg: number } {
  // «Бухта» (a hex map): a Volley «в упор» at a ship in a bay counts as one «на дистанции» — fireReach, as the engine.
  const reach = fireReach(map, r, x.pos, e.pos);
  const bay = reach === 1 && reachBetween(map, r, x.pos, e.pos) === 0;
  const hex = map.grid === 'hex';
  const zones = (n: number) => (hex ? (n === 1 ? 'клетка' : n < 5 ? 'клетки' : 'клеток') : n === 1 ? 'зона' : n < 5 ? 'зоны' : 'зон');
  const steps = map.dist[x.pos][e.pos];
  const fog = map.cells[x.pos].type === 'fog' || map.cells[e.pos].type === 'fog';
  const text: string[] = [];
  if (e.submerged) return { can: false, text: [`${SHORT[e.code]} под водой — его нельзя выбрать целью.`], dmg: 0 };
  if (reach === 2) {
    text.push(fog && steps <= seaNumbers(r).far ? `Туман: ${r.fogReach ? `бьют в упор и из соседней ${hex ? 'клетки' : 'зоны'}` : 'бьют только в упор'}, а до цели ${steps} ${zones(steps)}.` : `Вне выстрела: до цели ${steps} ${zones(steps)}, а Пушки бьют не дальше 2.`);
    return { can: false, text, dmg: 0 };
  }
  if (seaKey === 'fog' && reach > 0) return { can: false, text: ['Карта моря «Туман»: всё море — туман, бьют только в упор.'], dmg: 0 };
  let dmg = x.tracks.guns;
  text.push(`Пушки ${SHORT[x.code]}: ${x.tracks.guns}.`);
  if (reach === 0) text.push(`В упор (та же ${hex ? 'клетка' : 'зона'}): полный урон.`);
  else if (bay) {
    dmg -= 1;
    text.push('В упор, но цель в бухте: как с дистанции, −1.');
  } else if (seaKey === 'maelstrom') text.push(`На дистанции (${steps} ${zones(steps)}), но «Мальстрём» снимает штраф.`);
  else {
    dmg -= 1;
    text.push(`На дистанции (${steps} ${zones(steps)}): −1.`);
  }
  const moved = (s.turn.seaMoved ?? []).includes(x.code);
  if (moved && r.moveFire && (!r.moveFireClose || reach === 0)) {
    dmg -= r.moveFire;
    text.push('С хода: корабль двигался в этот ход и бьёт в упор −1.');
  }
  if (reach === 0 && seaKey === 'clear') {
    dmg += data.rules.seaClear;
    text.push('«Ясное небо»: в упор +1.');
  }
  if (seaKey === 'storm') {
    dmg -= data.rules.seaStorm;
    text.push('«Буря»: −1.');
  }
  if (s.turn.firstTarget === e.code && !s.turn.jointUsed && (s.turn.volleys[x.code] ?? 0) === 0) {
    dmg += data.rules.jointBonus;
    text.push('Совместный залп: +1.');
  }
  dmg = Math.max(0, dmg);
  text.push(`Итого ${dmg} по Корпусу (без Зарядов и Реакций).`);
  return { can: true, text, dmg };
}


/** On a hex map («Клетки») a zone is a cell: the generic zone texts say «клетка». */
export function cellWords(text: string, hex: boolean): string {
  if (!hex) return text;
  const w: Record<string, string> = { а: 'клетка', у: 'клетку', ы: 'клетки', е: 'клетке', ой: 'клеткой' };
  return text.replace(/зон(ой|а|у|ы|е)(?![а-яё])/g, (_, end: string) => w[end]);
}

/** New mechanics of wave 3 (behind flags, off by default; docs/rules-2/sea-map.md, «Новые механики»): name and rule line. */
export const MECH_NAME: Record<SeaMech, string> = {
  wind: 'Ветер раунда',
  shelter: 'Бухта-укрытие',
  whirlpool: 'Водоворот',
  treasure: 'Сокровище на мели',
  storm: 'Буря',
  lighthouse: 'Маяк',
  tide: 'Прилив',
  convoy: 'Конвой',
  galleon: 'Галеон',
  maelpool: 'Водоворот',
};

export const MECH_RULE: Record<SeaMech, string> = {
  wind: 'Ход под парусами — на 1 зону дальше, если эта зона лежит по ветру: в нечётный раунд ветер дует на восток, в чётный — на запад. На вёслах ветер не помогает.',
  shelter: 'Залп в упор по кораблю в бухте-укрытии бьёт с −1, как с дистанции.',
  whirlpool: 'В конце каждого хода водоворот затягивает корабли из соседних зон (обеих команд), а корабль в водовороте теряет 1 Парус в конце хода своей команды.',
  treasure: 'Сундук на мели: кто первым зайдёт сюда своим ходом, берёт 3 Пороха (на мель — только с Парусами 2 и больше).',
  storm: 'Буря идёт по кругу, по зоне за раунд; в начале раунда каждый корабль в её зоне теряет 1 Корпус.',
  lighthouse: 'Корабль в зоне маяка или рядом с ней бьёт в туман и из тумана, как по чистой воде.',
  tide: 'В чётные раунды прилив: на мель заходит любой корабль, даже с Парусами 1.',
  convoy: 'Корабль, который начинает ход в одной зоне со своим, идёт на 1 зону дальше.',
  galleon: 'Плывёт по пунктиру, по зоне за раунд. Корабль в его зоне может вместо Залпа поднять над ним свой флаг. В начале раунда галеон платит 2 Пороха команде своего флага. Враг перехватывает флаг так же. В последней зоне пути флаг уже не поднять.',
  maelpool: 'Кто в свой ход не плыл и стоит рядом, того в конце хода затягивает. Кто попал в водоворот — сам, течением или «Мечом Тритона», — сразу теряет 1 Парус (не чаще раза за раунд).',
};

/** What a mechanic does in this round (the side card): wind, tide and storm change from round to round. */
export function mechNow(m: SeaMech, round: number, stormAt: string | null): string | null {
  if (m === 'wind') return `Раунд ${round}: ветер на ${round % 2 ? 'восток' : 'запад'}.`;
  if (m === 'tide') return round % 2 ? `Раунд ${round}: отлив — мели как обычно.` : `Раунд ${round}: прилив — мели открыты всем.`;
  if (m === 'storm') return stormAt ? `Раунд ${round}: буря в зоне «${stormAt}».` : null;
  return null;
}

/**
 * Wave 4, «что даст зона»: a short plaque on each zone the picked ship may go to, so the player sees what a move brings
 * before making it — no tap on the zone needed. At most two words of what happens on arrival or at the end of the turn,
 * the first one the warmest (from here an enemy is in reach). Numbers from the rules (seaNumbers), not from the code.
 */
export function zoneGain(map: SeaMap, r: SeaRules, z: number, loot: readonly number[] | undefined, aim: boolean | readonly string[], round?: number): { text: string; warm: boolean; harm: boolean }[] {
  const c = map.cells[z];
  const n = seaNumbers(r);
  const out: { text: string; warm: boolean; harm: boolean }[] = [];
  // «Залп по И, Г» — the enemies (their letters, as on the tokens) the ship would reach from here (novice, wave 4).
  if (Array.isArray(aim) ? aim.length : aim) out.push({ text: Array.isArray(aim) ? `Залп по ${aim.join(', ')}` : 'Залп', warm: true, harm: false });
  if (loot?.includes(z)) {
    const chest = !!r.mech?.includes('treasure') && !!map.mech.treasure?.includes(z);
    out.push({ text: `+${chest ? (r.treasure ?? 3) : n.loot} Пороха`, warm: false, harm: false });
  }
  if (round !== undefined && galleonZone(map, r, round) === z) out.push({ text: 'галеон', warm: false, harm: false });
  if (r.mech?.includes('maelpool') && map.mech.maelpool?.includes(z)) out.push({ text: `−${n.maelpool} Парус`, warm: false, harm: true });
  if (c.type === 'reef') out.push({ text: `−${n.reefDamage} Корпус`, warm: false, harm: true });
  if (c.type === 'current' && c.to !== null) out.push({ text: 'снос', warm: false, harm: false });
  if (c.type === 'fog') out.push({ text: 'туман', warm: false, harm: false });
  if (c.type === 'shoal') out.push({ text: 'мель', warm: false, harm: false });
  if (c.type === 'fort') out.push({ text: 'форт', warm: false, harm: false });
  if (c.type === 'bay' || (r.mech?.includes('shelter') && map.mech.shelter?.includes(z))) out.push({ text: 'укрытие', warm: false, harm: false });
  if (c.type === 'wind') out.push({ text: 'пассат', warm: false, harm: false });
  return out.slice(0, 2);
}
