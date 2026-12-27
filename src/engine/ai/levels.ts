// Stream «Боты» (docs/tasks/boty.md): the four levels of the site's bots, weakest first. «Обычный» is the bot of the
// balance (bot.ts, the Pirates 46.5 %) and never changes here. No React, no Node API, no DOM.
//
//   novice  — noviceSlip (novice.ts): the base bot that slips in 30 % of its decisions;
//   normal  — botTurn (bot.ts): plans the whole turn at its start;
//   skilled — skilledNext (skilled.ts): decides anew after every step and plays as a pair with the ally;
//   strong  — strongMove (strongMove.ts), «Наперёд»: plays the turn out 2 turns ahead, in a Web Worker.
export type BotLevel = 'novice' | 'normal' | 'skilled' | 'strong';

export interface BotLevelDef {
  id: BotLevel;
  /** The button. */
  name: string;
  /** How it plays, in one line under the buttons. */
  line: string;
}

export const BOT_LEVELS: readonly BotLevelDef[] = [
  { id: 'novice', name: 'Новичок', line: 'Знает правила, но часто ошибается: с ним легко начинать.' },
  { id: 'normal', name: 'Обычный', line: 'Берёт лучшее прямо сейчас и вперёд не смотрит.' },
  { id: 'skilled', name: 'Опытный', line: 'Обдумывает каждый шаг заново, корабли помогают друг другу картами.' },
  { id: 'strong', name: 'Сильный', line: 'Думает на два хода вперёд, до 3 секунд за ход.' },
];

/** A level from storage, the address or an old save; anything unknown — null. */
export const cleanBotLevel = (v: unknown): BotLevel | null => BOT_LEVELS.find((x) => x.id === v)?.id ?? null;

export const botLevelName = (id: BotLevel): string => BOT_LEVELS.find((x) => x.id === id)!.name;
