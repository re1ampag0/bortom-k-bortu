// Window «Поле боя» (docs/rules-2/battlefield.md): the variants of the battlefield, shared by scripts/sim-rules2.ts and
// scripts/smart-bots.ts. Bot games only; the main game is untouched.
import { SET_0912 } from '../src/engine/rules2';
import type { Redesign } from '../src/engine/state';

/** Window «Легенда 4»: the final numbers of the recommended pair (docs/rules-2/legend-ideas.md). */
export const L4_NUMBERS: Record<string, number> = {
  boardV2: 1, boardFixed: 1, boardCap: 3, boardCapFull: 4, boardFull: 2, boardDrawCost: 1,
  ambushTokens: 1, flagWeak: 0, flagFull: 1, flagNoRepeat: 1, hookV2: 1, hookPlus: 0,
  depthBefore: 1, depthPayNow: 1, depthWeak: 1, depthFull: 3, dealAnswer: 1, dealMinus: 1,
  wagerV2: 1, wagerMin: 10, wagerLoot: 1, wagerCharges: 1, crossFull: 0,
};
/** Window «Поле боя»: the set of 09.12 + Legend 4 «На абордаж всей командой» / «Удар из глубины» + «Последний бой» (+1, by Guns). */
export const FULL: Redesign = { ...SET_0912, legend3: { p: 'boarding', c: 'depth', n: L4_NUMBERS }, survival: { lastStand: { volley: 1, gunsOnly: true } } };


export interface BfConfig {
  name: string;
  off?: string[];
  redesign?: Redesign;
}

export const BF_CONFIGS: Record<string, BfConfig> = {
  full: { name: 'Набор 09.12 + Легенда 4 (абордаж / удар из глубины) + Последний бой', off: ['trick:regroup'], redesign: FULL },
  // ---- Д. «Поле в три колонки» (docs/rules-2/battlefield-concepts/D.md).
  gridA: { name: 'Д как написано: 3 колонки, Манёвр команды + шаг «Жемчужины», вёсла 1, Меч сдвигает или меняет', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'grid3', pearl: 'extra', oars: 1, swordSwap: true } } },
  gridB: { name: 'Д после проверки: 1 Манёвр (Жемчужина на 2 клетки), только до Залпов, Меч только сдвигает', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'grid3', pearl: 'long', oars: 1, beforeVolley: true } } },
  // ---- А and Б as reference points (the card texts of the concepts are not modelled).
  anyA: { name: 'А (близко): раз за ход бесплатная смена мест в любой момент', off: ['trick:regroup'], redesign: { ...FULL, maneuver: 'anytime' } },
  openB: { name: 'Б (близко): без мест — все бьют всех в полную силу, смены мест нет, Меч никого не двигает', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'open' } } },
  // ---- В «Дистанция»: one marker on the strip «Далеко» — «Пушечный выстрел» — «Борт к борту» (critic's fixes: the shift
  // and the Sword only before the first Volley, the Sword instead of the shift; the Pearl two cells only away).
  rangeV: { name: 'В «Дистанция»: Далеко −1 / Пушечный 0 / Борт к борту +1, встречный залп', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'range', close: 1, counter: true, pearlBack: true, beforeVolley: true } } },
  rangeV0: { name: 'В «Дистанция» без +1 у борта (клетка даёт только абордаж)', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'range', close: 0, counter: true, pearlBack: true, beforeVolley: true } } },
  rangeM: { name: 'В «Дистанция», шкала −2 / −1 / 0 (у борта — полная сила и абордаж)', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'range', close: 0, mid: -1, farExtra: -1, counter: true, pearlBack: true, beforeVolley: true } } },
  rangeM1: { name: 'В «Дистанция», шкала −1 / −1 / 0', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'range', close: 0, mid: -1, counter: true, pearlBack: true, beforeVolley: true } } },
  rangeMn: { name: 'В «Дистанция», шкала −2 / −1 / 0, без встречного залпа', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'range', close: 0, mid: -1, farExtra: -1, pearlBack: true, beforeVolley: true } } },
  rangeVn: { name: 'В «Дистанция», шкала −1 / 0 / +1, без встречного залпа', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'range', close: 1, pearlBack: true, beforeVolley: true } } },
  rangeV1: { name: 'В «Дистанция» −1 / 0 / +1, старт «Пушечный выстрел», встречный залп', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'range', start: 1, close: 1, counter: true, pearlBack: true, beforeVolley: true } } },
  rangeM1s: { name: 'В «Дистанция» −2 / −1 / 0, старт «Пушечный выстрел», встречный залп', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'range', start: 1, close: 0, mid: -1, farExtra: -1, counter: true, pearlBack: true, beforeVolley: true } } },
  hookE: { name: 'Е2 «Сцепка»: без мест, крюк раз за ход, рубить концы вместо Залпа', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'hook', cut: 'volley' } } },
  hookEp: { name: 'Е2 «Сцепка»: рубить концы за 1 Порох', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'hook', cut: 'powder' } } },
  hookE1: { name: 'Е2 «Сцепка»: крюк за 1 Порох, рубить концы вместо Залпа', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'hook', cut: 'volley', hookCost: 1 } } },
  hookE2: { name: 'Е2 «Сцепка»: абордаж только по сцепленному с прошлого хода', off: ['trick:regroup'], redesign: { ...FULL, field: { kind: 'hook', cut: 'volley', boardLater: true } } },
  hookOnly: { name: 'Е2 «Сцепка» поверх основной игры', redesign: { field: { kind: 'hook', cut: 'volley' } } },
  openOnly: { name: 'Б «без мест» поверх основной игры', redesign: { field: { kind: 'open' } } },
  rangeOnly: { name: 'В «Дистанция» поверх основной игры', redesign: { field: { kind: 'range', close: 1, counter: true, pearlBack: true, beforeVolley: true } } },
  gridOnly: { name: 'Д (как gridB) поверх основной игры, без набора 09.12', redesign: { field: { kind: 'grid3', pearl: 'long', oars: 1, beforeVolley: true } } },
};
