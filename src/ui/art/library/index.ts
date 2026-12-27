// The art library (window «Свод рисунка», scripts/art-library.mjs — do not edit by hand, rebuild instead).
// The best drawings that are not on the site yet, from other branches; nothing here is used by the game until a window
// that owns a screen imports it (behind ?look=v3). Where each piece comes from and its status: docs/art/MAP.md.
// Source: claude/fervent-fermat-pzvh53 (PR #100) @ 99b54b1f.

/** './ships/pearl-sea.webp' → 'pearl-sea.webp' (ships keep the extension: the same ship comes as SVG and WebP). */
const url = (m: Record<string, string>, dir: string, ext = false): Record<string, string> =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => { const n = k.slice(dir.length + 3); return [ext ? n : n.replace(/.svg$/, ''), v]; }));

/** The four ships, light from the upper left: the SVG source, at sea 800 px WebP, a flat silhouette.
 *  A plain raster of the ship alone is in integration: docs/ui/look/assets/ships/<ship>-day.webp. */
export const LIBRARY_SHIPS = url(import.meta.glob<string>('./ships/*.{svg,webp}', { eager: true, query: '?url', import: 'default' }), 'ships', true);
export type LibraryShip = "pearl" | "revenge" | "endeavour" | "dutch";
export const SHIP_NAMES: Record<LibraryShip, string> = {"pearl":"Чёрная жемчужина","revenge":"Месть королевы Анны","endeavour":"Индевор","dutch":"Летучий голландец"};
export const shipArt = (kind: LibraryShip, view: 'svg' | 'sea' | 'silhouette' = 'svg'): string =>
  LIBRARY_SHIPS[{ svg: `${kind}.svg`, sea: `${kind}-sea.webp`, silhouette: `${kind}-silhouette.svg` }[view]];

/** The engraved icons of the print kit that integration lacks, 100×100, sepia
 *  (the other 26 are in docs/ui/proto/assets/svg/icon-<name>.svg). */
export const LIBRARY_ICONS = url(import.meta.glob<string>('./icons/*.svg', { eager: true, query: '?url', import: 'default' }), 'icons');
export type LibraryIcon = "swiftWind" | "tritonSword" | "treasury" | "soulService" | "legendJack" | "legendBottle" | "legendArmada" | "legendKraken";
export const ICON_TITLES: Record<LibraryIcon, string> = {"swiftWind":"Быстрее ветра","tritonSword":"Меч Тритона","treasury":"Казна Компании","soulService":"Вечная служба","legendJack":"Легенда: Джек ускользает","legendBottle":"Легенда: Корабль в бутылке","legendArmada":"Легенда: Армада Компании","legendKraken":"Легенда: Кракен"};

/** The Soul flask of the print cards (the type medals are in docs/mockups/menus/assets/icons/). */
export const LIBRARY_TYPES = url(import.meta.glob<string>('./types/*.svg', { eager: true, query: '?url', import: 'default' }), 'types');
