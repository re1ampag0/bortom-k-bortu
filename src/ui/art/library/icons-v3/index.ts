// Icons v3 of the drawing library (window «Свод рисунка», wave 3): the tracks of the table and the zones of the sea map,
// painted in the manner of the ships v3 and the track cells: 24×24 grid, light from the upper left, three line weights
// (outline 1.2, strokes .7, hairlines .35), read at 16–24 px. Written by scripts/art-icons-v3.mjs — rebuild, do not edit.
// Nothing here is used by the game until a window that owns a screen imports it.

export type IconV3 = 'hull' | 'sails' | 'guns' | 'crew' | 'powder' | 'sea' | 'island' | 'reef' | 'shoal' | 'current' | 'fog' | 'fort' | 'wreck';
export const ICON_V3_TITLES: Record<IconV3, string> = {"hull":"Корпус","sails":"Паруса","guns":"Пушки","crew":"Команда","powder":"Порох","sea":"Открытое море","island":"Остров","reef":"Риф","shoal":"Мель","current":"Течение","fog":"Туман","fort":"Форт","wreck":"Обломки"};
const FILES = import.meta.glob<string>('./*.svg', { eager: true, query: '?url', import: 'default' });
/** The URL of a v3 icon. */
export const iconV3 = (name: IconV3): string => FILES[`./${name}.svg`];
