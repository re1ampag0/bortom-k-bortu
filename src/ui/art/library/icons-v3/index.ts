// Icons v3 of the drawing library (window «Свод рисунка», wave 3, second pass): the tracks of the table and the zones of
// the sea map, engraved in the manner of the library's engraved icons: flat tones, hatching in the shade, cream highlights,
// one outline; 24×24 grid, light from the upper left, three line weights (outline 1.0, strokes .55, hairlines and hatching
// .28), read at 16–24 px. Written by scripts/art-icons-v3.mjs — rebuild, do not edit.
// Nothing here is used by the game until a window that owns a screen imports it, and only once ICONS_V3_ACCEPTED is true
// (the art director's verdict — docs/progress/svod.md, wave 3).
export const ICONS_V3_ACCEPTED = false;

export type IconV3 = 'hull' | 'sails' | 'guns' | 'crew' | 'powder' | 'sea' | 'island' | 'reef' | 'shoal' | 'current' | 'fog' | 'fort' | 'wreck';
export const ICON_V3_TITLES: Record<IconV3, string> = {"hull":"Корпус","sails":"Паруса","guns":"Пушки","crew":"Команда","powder":"Порох","sea":"Открытое море","island":"Остров","reef":"Риф","shoal":"Мель","current":"Течение","fog":"Туман","fort":"Форт","wreck":"Обломки"};
const FILES = import.meta.glob<string>('./*.svg', { eager: true, query: '?url', import: 'default' });
/** The URL of a v3 icon. */
export const iconV3 = (name: IconV3): string => FILES[`./${name}.svg`];
