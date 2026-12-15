// The art library (window «Свод рисунка», scripts/art-library.mjs — do not edit by hand, rebuild instead).
// The best drawings that are not on the site yet, from other branches; nothing here is used by the game until a window
// that owns a screen imports it (behind ?look=v3). Where each piece comes from and its status: docs/art/MAP.md.
// Source: claude/fervent-fermat-pzvh53 (PR #100) @ 99b54b1f.

/** './ships/pearl-sea.webp' → 'pearl-sea.webp' (ships keep the extension: the same ship comes as SVG and WebP). */
const url = (m: Record<string, string>, dir: string, ext = false): Record<string, string> =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => { const n = k.slice(dir.length + 3); return [ext ? n : n.replace(/.svg$/, ''), v]; }));

/** The four ships, light from the upper left: the SVG source, a 600 px WebP (transparent), at sea 800 px WebP, a flat silhouette. */
export const LIBRARY_SHIPS = url(import.meta.glob<string>('./ships/*.{svg,webp}', { eager: true, query: '?url', import: 'default' }), 'ships', true);
export type LibraryShip = "pearl" | "revenge" | "endeavour" | "dutch";
export const SHIP_NAMES: Record<LibraryShip, string> = {"pearl":"Чёрная жемчужина","revenge":"Месть королевы Анны","endeavour":"Индевор","dutch":"Летучий голландец"};
export const shipArt = (kind: LibraryShip, view: 'svg' | 'webp' | 'sea' | 'silhouette' = 'webp'): string =>
  LIBRARY_SHIPS[{ svg: `${kind}.svg`, webp: `${kind}.webp`, sea: `${kind}-sea.webp`, silhouette: `${kind}-silhouette.svg` }[view]];

/** The engraved icons of the print kit, 100×100, sepia. */
export const LIBRARY_ICONS = url(import.meta.glob<string>('./icons/*.svg', { eager: true, query: '?url', import: 'default' }), 'icons');
export type LibraryIcon = "sails" | "crew" | "guns" | "hull" | "fire" | "powder" | "souls" | "reaction" | "plan" | "once" | "cards" | "legend" | "effects" | "seaDeck" | "seaCard" | "underwater" | "surfaced" | "sinking" | "volley" | "phaseSea" | "phasePirates" | "phaseCompany" | "madPlan" | "swiftWind" | "greekFire" | "tritonSword" | "treasury" | "heartChest" | "soulService" | "dive" | "legendJack" | "legendBottle" | "legendArmada" | "legendKraken";
export const ICON_TITLES: Record<LibraryIcon, string> = {"sails":"Паруса","crew":"Команда","guns":"Пушки","hull":"Корпус","fire":"Пожар","powder":"Порох","souls":"Души","reaction":"Реакция","plan":"План","once":"Раз в ход","cards":"Карты","legend":"Легенда","effects":"Эффекты","seaDeck":"Колода моря","seaCard":"Карта моря","underwater":"Под водой","surfaced":"Всплыл","sinking":"Тонет","volley":"Залп дан","phaseSea":"Фаза: Море","phasePirates":"Фаза: ходят Пираты","phaseCompany":"Фаза: ходит Компания","madPlan":"Безумный план","swiftWind":"Быстрее ветра","greekFire":"Греческий огонь","tritonSword":"Меч Тритона","treasury":"Казна Компании","heartChest":"Сердце Дейви Джонса","soulService":"Вечная служба","dive":"Погружение","legendJack":"Легенда: Джек ускользает","legendBottle":"Легенда: Корабль в бутылке","legendArmada":"Легенда: Армада Компании","legendKraken":"Легенда: Кракен"};

/** The Soul flask of the print cards (the type medals are in docs/mockups/menus/assets/icons/). */
export const LIBRARY_TYPES = url(import.meta.glob<string>('./types/*.svg', { eager: true, query: '?url', import: 'default' }), 'types');
