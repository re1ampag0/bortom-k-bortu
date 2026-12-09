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
  gridOnly: { name: 'Д (как gridB) поверх основной игры, без набора 09.12', redesign: { field: { kind: 'grid3', pearl: 'long', oars: 1, beforeVolley: true } } },
};
